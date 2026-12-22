import assert from 'node:assert/strict';
import {mkdtemp, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {text} from 'node:stream/consumers';
import {test} from 'node:test';
import {Value} from 'typebox/value';
import {line, lineOrEmpty} from '../contracts/models.ts';
import {addressKey} from '../core/address.ts';
import {hashToken, newToken, readToken, setToken} from '../core/cookies.ts';
import {decodeCursor, encodeCursor, page} from '../core/cursor.ts';
import {Problem} from '../core/errors.ts';
import {diskStore} from '../core/files.ts';
const ID = '019b0000-0000-7000-8000-000000000001', is = (code: string) => (e: unknown) => e instanceof Problem && e.code === code;

test('con trỏ gắn với bộ lọc', () => {
  const c = encodeCursor(['2026-12-22', ID], {status: 'review'}); assert.deepEqual(decodeCursor(c, {status: 'review'}), ['2026-12-22', ID]);
  assert.deepEqual(decodeCursor(encodeCursor(['a', '019b0000-0000-7000-8000-000000000001'], {status: 'x', unit: ['b', 'a']}), {unit: ['a', 'b'], status: 'x', q: undefined}), ['a', '019b0000-0000-7000-8000-000000000001'], 'đổi thứ tự tham số không làm hỏng con trỏ');
  assert.throws(() => decodeCursor(c, {status: 'closed'}), is('cursor_invalid')); assert.throws(() => decodeCursor('hỏng', {}), is('cursor_invalid')); assert.equal(decodeCursor(undefined, {}), null);
  const rows = [1, 2, 3]; assert.deepEqual(page(rows, 3, r => [String(r), ID], {}).nextCursor, null);
  const p = page(rows, 2, r => [String(r), ID], {}); assert.deepEqual(p.items, [1, 2]); assert.deepEqual(decodeCursor(p.nextCursor!, {}), ['2', ID]);
});
test('cookie của hai bên khác tên và không đọc lẫn nhau', () => {
  const t = newToken(), c = setToken('staff', t, 60); assert.match(c, /^__Host-iw_staff=.+; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=60$/);
  const pair = c.split(';')[0]!; assert.equal(readToken('staff', 'a=b; ' + pair), t); assert.equal(readToken('portal', pair), null);
  assert.equal(readToken('staff', pair + '; ' + pair), null); assert.equal(hashToken(t).length, 32);
});
test('kho tệp: ghi, đọc, xóa, giới hạn và khóa lạ', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'iw-')); t.after(() => rm(dir, {recursive: true, force: true})); const s = diskStore(dir);
  const f = await s.put(Readable.from([Buffer.from('xin '), Buffer.from('chào')]), 100); assert.equal(await text(await s.open(f.key)), 'xin chào'); assert.equal(f.size, 9);
  await s.remove(f.key); await s.remove(f.key); await assert.rejects(s.open(f.key));
  await assert.rejects(s.put(Readable.from([Buffer.alloc(101)]), 100), is('too_large'));
  await assert.rejects(s.open('../../etc/passwd'), /sai dạng/);
  const g = await s.put(Readable.from([Buffer.from('x')]), 100), keys = async (at: number) => { const out: string[] = []; for await (const k of s.before(new Date(at))) out.push(k); return out; }; assert.deepEqual([await keys(Date.now() + 5000), await keys(Date.now() - 60_000)], [[g.key], []]); await s.remove(g.key);
  assert.deepEqual((await readdir(dir, {recursive: true, withFileTypes: true})).filter(x => x.isFile()), []);
});
test('địa chỉ để đếm thử sai', () => {
  for (const [ip, key] of [['203.0.113.9', '203.0.113.9'], ['::ffff:203.0.113.9', '203.0.113.9'], ['::FFFF:cb00:7109', '203.0.113.9'], ['0:0:0:0:0:ffff:203.0.113.9', '203.0.113.9'], ['::1', '0:0:0:0::/64'], ['2001:db8::1', '2001:db8:0:0::/64'], ['2001:db8:0:0:5::', '2001:db8:0:0::/64'], ['1:2:3:4:5:6:7:8', '1:2:3:4::/64'], ['1:2:3:4:5:6:7::', '1:2:3:4::/64'], ['fe80::1%eth0', 'fe80:0:0:0::/64'], ['::fffe:203.0.113.9', '0:0:0:0::/64'], ['khong phai', 'khong phai']] as const) assert.equal(addressKey(ip), key, ip);
});
test('tên một dòng: không nhận xuống dòng, ký tự điều khiển, ký tự đảo chiều', () => {
  for (const ok of ['Nguyễn Văn Mẫu', 'Đỗ-Mẫu (A&B) 👩‍🔬', ' x ']) { assert.equal(Value.Check(line(), ok), true, ok); assert.equal(Value.Check(lineOrEmpty(), ok), true); }
  for (const bad of ['A\nhttps://x.test', 'A\r\nB', 'A\tB', 'A\u2028B', 'A\u0000', 'A\u0085B', 'A\u202eB', 'A\n']) { assert.equal(Value.Check(line(), bad), false, JSON.stringify(bad)); assert.equal(Value.Check(lineOrEmpty(), bad), false); }
  assert.deepEqual([Value.Check(line(), '  '), Value.Check(line(), ''), Value.Check(lineOrEmpty(), '')], [false, false, true]);
});
