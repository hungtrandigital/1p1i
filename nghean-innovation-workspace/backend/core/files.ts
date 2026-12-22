import {createHash, randomUUID} from 'node:crypto';
import {createReadStream, createWriteStream} from 'node:fs';
import {mkdir, open, readdir, rename, rm, stat} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {Transform, type Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import type {Stored} from '../contracts/route.ts';
import {Problem} from './errors.ts';

/* Kho tệp. Khóa do kho tự đặt, không lấy từ tên người dùng gửi. Bản đầu dùng ổ đĩa; kho khác chỉ cần đủ bốn hàm này. */
export interface FileStore {
  put(body: Readable, maxBytes: number): Promise<Stored>;
  open(key: string): Promise<Readable>;
  /* Xóa lại một khóa đã xóa vẫn thành công, để việc nền chạy lại được. */
  remove(key: string): Promise<void>;
  /* Khóa của mọi tệp ghi trước mốc này, để tìm tệp không còn dòng nào trong cơ sở dữ liệu. */
  before(time: Date): AsyncIterable<string>;
}
const KEY = /^[0-9a-f]{2}\/[0-9a-f-]{36}$/;
export function diskStore(dir: string): FileStore {
  const root = resolve(dir), at = (key: string) => { if (!KEY.test(key)) throw new Error('Khóa tệp sai dạng'); return join(root, key); };
  return {
    async put(body, maxBytes) {
      const id = randomUUID(), key = id.slice(0, 2) + '/' + id, path = at(key), part = path + '.part', hash = createHash('sha256'); let size = 0;
      await mkdir(dirname(path), {recursive: true});
      try {
        await pipeline(body, new Transform({transform(chunk: Buffer, _, done) { size += chunk.length; if (size > maxBytes) return done(new Problem('too_large')); hash.update(chunk); done(null, chunk); }}), createWriteStream(part, {flags: 'wx', mode: 0o600}));
        const f = await open(part, 'r+'); try { await f.sync(); } finally { await f.close(); }
        await rename(part, path);
      } catch (e) { await rm(part, {force: true}); throw e; }
      return {key, size, sha256: hash.digest('hex')};
    },
    async open(key) { const path = at(key); await stat(path); return createReadStream(path); },
    async remove(key) { await rm(at(key), {force: true}); await rm(at(key) + '.part', {force: true}); },
    async *before(time) {
      for (const d of await readdir(root).catch(() => [])) if (/^[0-9a-f]{2}$/.test(d)) for (const f of await readdir(join(root, d))) {
        const key = d + '/' + f.replace(/\.part$/, ''), at = await stat(join(root, d, f)).catch(() => null); if (KEY.test(key) && at && at.mtime < time) yield key;
      }
    },
  };
}
