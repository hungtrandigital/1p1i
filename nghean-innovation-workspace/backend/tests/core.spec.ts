import assert from 'node:assert/strict';
import {mkdtemp, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {text} from 'node:stream/consumers';
import {test} from 'node:test';
import {Value} from 'typebox/value';
import {Type} from 'typebox';
import * as M from '../contracts/models.ts';
import {CaseContent, FileName, line, lineOrEmpty, ProblemContent, words} from '../contracts/models.ts';
import {PORTAL} from '../contracts/portal.ts';
import {obj} from '../contracts/route.ts';
import {STAFF} from '../contracts/staff.ts';
import {addressKey} from '../core/address.ts';
import {hashToken, newToken, readToken, setToken} from '../core/cookies.ts';
import {decodeCursor, encodeCursor, page} from '../core/cursor.ts';
import {Problem} from '../core/errors.ts';
import {diskStore} from '../core/files.ts';
import {validator} from '../core/validate.ts';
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
  for (const [ip, key] of [['203.0.113.9', '203.0.113.9'], ['::ffff:203.0.113.9', '203.0.113.9'], ['::FFFF:cb00:7109', '203.0.113.9'], ['0:0:0:0:0:ffff:203.0.113.9', '203.0.113.9'], ['::1', '0:0:0:0::/64'], ['2001:db8::1', '2001:db8:0:0::/64'], ['2001:db8:0:0:5::', '2001:db8:0:0::/64'], ['1:2:3:4:5:6:7:8', '1:2:3:4::/64'], ['1:2:3:4:5:6:7::', '1:2:3:4::/64'], ['fe80::1%eth0', 'fe80:0:0:0::/64'], ['::fffe:203.0.113.9', '0:0:0:0::/64'], ['203.0.113.9:5678', '203.0.113.9'], [' 203.0.113.9 ', '203.0.113.9'], ['[2001:db8::1]:443', '2001:db8:0:0::/64'], ['[2001:db8::1]', '2001:db8:0:0::/64'], ['[::ffff:203.0.113.9]:80', '203.0.113.9']] as const) assert.equal(addressKey(ip), key, ip);
  for (const bad of ['', 'khong phai', 'unknown', '_an', '203.0.113', '203.0.113.9:', '203.0.113.9:a', '203.0.113.9:1:2', '203.0.113.09', '1:2:3:4:5:6:7:8:443', '"203.0.113.9"', '[203.0.113.9', 'example.test:80']) assert.throws(() => addressKey(bad), {code: 'ADDRESS_INVALID'}, bad);
});
test('đoạn văn: nhiều dòng được, ký tự ép chiều chữ, NUL và nửa cặp thay thế thì không; không ô chữ nào bị bỏ sót', () => {
  for (const ok of ['Đoạn một\n\n\tĐoạn hai\r\n- ý 👩\u200d🔬', 'Dán từ web\u200b\u00a0', '']) assert.equal(Value.Check(M.text(100), ok), true, JSON.stringify(ok)); for (const c of [0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069, 0, 0xd800, 0xdfff]) assert.equal(Value.Check(M.text(100), 'A' + String.fromCharCode(c) + 'B'), false, c.toString(16));
  assert.deepEqual([Value.Check(words, 'x'.repeat(9)), Value.Check(words, 'x'.repeat(10)), Value.Check(words, 'mười ký tự\u202e')], [false, true, false]);
  /* Ô được phép không có mẫu: máy chủ chuẩn hóa hoặc băm trước khi dùng; con trỏ thì decodeCursor kiểm. */
  const own = ['password', 'current', 'next', 'phone', 'token', 'cursor'], loose: string[] = [];
  const walk = (s: Record<string, unknown> | undefined, name: string, at: string) => { if (!s || typeof s !== 'object') return; if (s.type === 'string' && !s.enum && !s.format && !s.pattern && !own.includes(name)) loose.push(at); for (const [k, v] of Object.entries(s.properties ?? {})) walk(v as never, k, at + '.' + k); if (s.items) walk(s.items as never, name, at + '[]'); for (const v of (s.anyOf as never[]) ?? []) walk(v, name, at); };
  for (const [app, R] of Object.entries({STAFF, PORTAL})) for (const [n, r] of Object.entries(R)) for (const part of ['body', 'query', 'params'] as const) walk((r as {[k in typeof part]?: never})[part], '', app + '.' + n + '.' + part); assert.deepEqual(loose, []);
});
test('chữ tổ hợp được đưa về NFC trước khi kiểm: tiêu đề 300 chữ là 300 chữ', () => {
  const check = validator(obj({content: CaseContent}), 'body'), body = (title: string) => ({content: Object.fromEntries(Object.keys(CaseContent.properties).map(k => [k, k === 'title' ? title : '']))}), nfd = 'ệ'.normalize('NFD'); assert.equal(nfd.length, 3);
  for (const n of [101, 300]) assert.equal((check(body(nfd.repeat(n))) as {content: {title: string}}).content.title, 'ệ'.repeat(n)); assert.throws(() => check(body(nfd.repeat(301))), (e: Problem) => e.extra.fields?.[0]?.path === 'body/content/title' && e.extra.fields[0].code === 'maxLength');
  assert.deepEqual(validator(M.FileName, 'query')({name: 'ệ.pdf'.normalize('NFD')}), {name: 'ệ.pdf'}); assert.deepEqual(validator(obj({a: Type.Array(Type.Integer()), b: Type.Null()}), 'body')({a: [1], b: null}), {a: [1], b: null});
  let deep: unknown = 'x'; for (let i = 0; i < 200_000; i++) deep = [deep]; assert.throws(() => check(deep), (e: Problem) => e.code === 'invalid_request', 'thân lồng rất sâu thì từ chối, không tràn ngăn xếp');
});
test('tên một dòng: không nhận xuống dòng, ký tự điều khiển, ký tự vô hình; phải có chữ hoặc số', () => {
  for (const ok of ['Nguyễn Văn Mẫu', 'Nguyễn Văn Mẫu'.normalize('NFD'), 'Đỗ-Mẫu (A&B) 🔬', ' x ', 'Tổ 5', '李明', 'O’Mẫu\u00a0B']) { assert.equal(Value.Check(line(), ok), true, ok); assert.equal(Value.Check(lineOrEmpty(), ok), true); }
  for (const bad of ['A\nhttps://x.test', 'A\r\nB', 'A\tB', 'A\u2028B', 'A\u0000', 'A\u0085B', 'A\u202eB', 'A\n']) { assert.equal(Value.Check(line(), bad), false, JSON.stringify(bad)); assert.equal(Value.Check(lineOrEmpty(), bad), false); }
  /* ZWNJ (200C) và ZWJ (200D) cũng bị từ chối: tên tiếng Việt không dùng, mà chèn vào thì hai tên trông y hệt lại khác nhau. */
  for (const c of [0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x061c, 0x2060, 0x00ad, 0xfeff, 0x3164, 0x115f, 0xffa0, 0x034f, 0xfe0f, 0xe0041, 0xe007f, 0x2800, 0xfff9, 0xfffa, 0xfffb]) for (const make of [line, lineOrEmpty]) assert.equal(Value.Check(make(), 'A' + String.fromCodePoint(c) + 'B'), false, c.toString(16));
  for (const blank of ['\u00a0', '\u2800', '\u0301', '---', '\u3164', '\u3000']) assert.equal(Value.Check(line(), blank), false, 'không có gì để đọc'); assert.equal(Value.Check(lineOrEmpty(), '---'), true);
  for (const [name, ok] of [['ban-ve.pdf', true], ['👩\u200d🔬 anh.png', true], ['a\u202efdp.exe', false], ['a\nb.pdf', false], ['  ', false]] as const) assert.equal(Value.Check(FileName, {name}), ok, name);
  for (const S of [CaseContent, ProblemContent]) { const all = (title: string, rest = 'Đoạn một\n\nĐoạn hai') => Object.fromEntries(Object.keys(S.properties).map(k => [k, k === 'title' ? title : rest])); assert.deepEqual([Value.Check(S, all('Tên sáng kiến')), Value.Check(S, all('')), Value.Check(S, all('A\u202eB')), Value.Check(S, all('A\u200bB')), Value.Check(S, all('A\nB'))], [true, true, false, false, false]); }
  for (const route of ['decideCase', 'correctDecision'] as const) assert.deepEqual(['12/QĐ-TT', '', '12\u200b', '12\u202e', '12\n'].map(x => Value.Check(STAFF[route].body.properties.ref, x)), [true, true, false, false, false]);
  assert.deepEqual([Value.Check(line(), '  '), Value.Check(line(), ''), Value.Check(lineOrEmpty(), '')], [false, false, true]);
});
