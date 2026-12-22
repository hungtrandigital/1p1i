/* Phần chung của hai API giả: phân trang, chống gửi lặp, kiểm phản hồi theo hợp đồng. */
import {createHash, randomUUID} from 'node:crypto';
import type {Readable} from 'node:stream';
import {Compile} from 'typebox/compile';
import type {Routes} from '../contracts/route.ts';
import {decodeCursor, page} from '../core/cursor.ts';
import {Problem} from '../core/errors.ts';
import type {Call} from '../core/server.ts';
/* Kho tệp trong bộ nhớ. */
export function memoryStore() {
  const blobs = new Map<string, Buffer>();
  return {blobs, async put(body: Readable, max: number) { const parts: Buffer[] = []; let size = 0; for await (const x of body) { const b = x as Buffer; size += b.length; if (size > max) throw new Problem('too_large'); parts.push(b); } const key = randomUUID(); blobs.set(key, Buffer.concat(parts)); return {key, size, sha256: createHash('sha256').update(blobs.get(key)!).digest('hex')}; }, async remove(key: string) { blobs.delete(key); }};
}
export const list = <T extends {id: string}, V>(rows: T[], q: {limit?: number; cursor?: string}, sort: (x: T) => string, view: (x: T) => V, desc = true) => {
  const {limit = 25, cursor, ...filter} = q, after = decodeCursor(cursor, filter), order = (a: string[], b: string[]) => (a[0]! < b[0]! ? -1 : a[0]! > b[0]! ? 1 : a[1]! < b[1]! ? -1 : a[1]! > b[1]! ? 1 : 0) * (desc ? -1 : 1);
  const sorted = [...rows].sort((a, b) => order([sort(a), a.id], [sort(b), b.id])).filter(x => !after || order([sort(x), x.id], after) > 0), p = page(sorted.slice(0, limit + 1), limit, x => [sort(x), x.id], filter);
  return {items: p.items.map(view), nextCursor: p.nextCursor};
};
/* again: gửi lại cùng khóa thì đọc lại bản ghi ở trạng thái hiện tại, như máy chủ thật. Trả undefined là dùng phản hồi cũ. */
export function mockRun(routes: Routes, again: (call: Call, first: unknown) => unknown = () => undefined) {
  const done = new Map<string, {hash: string; out: unknown}>(), checks = new Map(Object.entries(routes).filter(([, r]) => !r.download).map(([n, r]) => [n, Compile(r.response)]));
  return async (call: Call, handle: (tx: null) => Promise<unknown>) => {
    const slot = call.key && call.actor!.accountId + ' ' + call.key, hash = JSON.stringify([call.name, call.input.params, call.input.query, call.route.upload ? null : call.input.body]), old = slot ? done.get(slot) : undefined;
    if (old) { if (old.hash !== hash) throw new Problem('idempotency_mismatch'); return structuredClone(again(call, old.out) ?? old.out); }
    const out = structuredClone(await handle(null)), check = checks.get(call.name);
    if (check && !check.Check(out)) throw new Error('Phản hồi giả của ' + call.name + ' lệch hợp đồng: ' + JSON.stringify([...check.Errors(out)].slice(0, 3)));
    if (slot) done.set(slot, {hash, out}); return out;
  };
}
