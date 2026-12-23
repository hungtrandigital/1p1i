import assert from 'node:assert/strict';
import {Writable} from 'node:stream';
import {test} from 'node:test';
import {Type} from 'typebox';
import {widest} from '../contracts/permissions.ts';
import {Id, obj, routes} from '../contracts/route.ts';
import type {Actor} from '../core/actor.ts';
import {readConfig} from '../core/config.ts';
import {Problem} from '../core/errors.ts';
import {join} from '../core/modules.ts';
import {createServer} from '../core/server.ts';

const env = {APP: 'staff', STAFF_URL: 'https://staff.example.test', STAFF_DATABASE_URL: 'postgres://x', TRUST_PROXY: '1'}, config = readConfig(env);
const R = routes({
  open: {method: 'GET', path: '/open', summary: '', access: 'public', query: obj({limit: Type.Optional(Type.Integer({maximum: 100, default: 25}))}), response: Type.Any(), status: 200},
  close: {method: 'POST', path: '/cases/{id}/close', summary: '', access: 'case.close', key: true, params: Id, body: obj({version: Type.Integer(), reason: Type.String()}), response: Type.Any(), status: 200},
  later: {method: 'GET', path: '/later', summary: '', access: 'case.read', response: Type.Any(), status: 200},
  mfa: {method: 'POST', path: '/mfa', summary: '', access: 'pre_mfa', response: Type.Null(), status: 204},
  ip: {method: 'GET', path: '/ip', summary: '', access: 'public', response: Type.Any(), status: 200},
  cookie: {method: 'GET', path: '/cookie', summary: '', access: 'public', query: obj({fail: Type.Optional(Type.Boolean())}), response: Type.Any(), status: 200},
  boom: {method: 'GET', path: '/boom', summary: '', access: 'public', response: Type.Any(), status: 200},
});
const actor = (roles: Actor['roles'], verified = true): Actor => ({app: 'staff', accountId: 'a1', sessionId: 's1', roles, verified});
const people: Record<string, Actor> = {coord: actor(['coordinator']), auth: actor(['authority']), both: actor(['authority', 'coordinator']), half: actor(['coordinator'], false)};
const lines: string[] = [];
const app = createServer({
  config, healthy: async () => true, authenticate: async c => people[c ?? ''] ?? null, run: (_c, h) => h(null),
  log: new Writable({write(x, _, done) { lines.push(String(x)); done(); }}),
}, R, {
  open: async c => c.query, close: async c => ({got: c.body.reason, scope: c.scope}), mfa: async () => null, ip: async c => c.ip,
  cookie: async c => { c.setCookie('a=1'); c.setCookie('b=2'); if (c.query.fail) throw new Problem('unavailable'); return null; },
  boom: async () => { throw Object.assign(new Error('Key (email)=(bi-mat@example.test)'), {code: '23505', detail: 'bi-mat@example.test', constraint: 'u'}); },
});
const ID = '019b0000-0000-7000-8000-000000000001', base = {host: 'staff.example.test'}, write = {...base, origin: 'https://staff.example.test', 'content-type': 'application/json', 'idempotency-key': 'khoa-thu-01', 'x-account': 'a1'};
const send = (method: 'GET' | 'POST', url: string, headers: Record<string, string>, body?: unknown) => app.inject({method, url: '/api/v1' + url, headers, ...(body !== undefined && {payload: JSON.stringify(body)})});
const code = async (p: ReturnType<typeof send>) => { const r = await p; return [r.statusCode, r.json().code]; };
const close = (h: Record<string, string>, body: unknown = {version: 1, reason: 'x'}, id = ID) => send('POST', `/cases/${id}/close`, h, body);

test('cấu hình sai thì không khởi động', () => {
  for (const bad of [{APP: 'x'}, {STAFF_URL: 'https://a.test/'}, {STAFF_URL: 'http://a.test'}, {STAFF_URL: ''}, {STAFF_DATABASE_URL: ''}, {PORT: 'x'}, {TRUST_PROXY: 'true'}]) assert.throws(() => readConfig({...env, ...bad}));
  assert.equal(readConfig({...env, STAFF_URL: 'http://staff.localhost:8202'}).host, 'staff.localhost:8202');
});
test('đường dẫn hỏng, tham số quá dài vẫn trả lỗi theo hợp đồng', async () => {
  for (const url of ['/cases/%E0%A4%A/close', '/cases/%zz/close', '/cases/' + 'a'.repeat(300) + '/close']) { const r = await send('POST', url, {...write, cookie: 'coord'}, {version: 1, reason: 'x'}); assert.equal(r.statusCode, 400, url); assert.equal(r.json().code, 'invalid_request'); assert.equal(r.json().requestId, r.headers['x-request-id']); assert.equal(r.headers['cache-control'], 'no-store'); }
});
test('cookie chỉ gửi khi lệnh đã xong', async () => {
  assert.deepEqual((await send('GET', '/cookie', base)).headers['set-cookie'], ['a=1', 'b=2']); const r = await send('GET', '/cookie?fail=true', base); assert.equal(r.statusCode, 503); assert.equal(r.headers['set-cookie'], undefined);
});
test('hai module cùng nhận một route thì không khởi động', () => { const m = {handlers: {open: async () => null}}; assert.deepEqual(Object.keys(join<typeof R>([m, {handlers: {ip: async () => null}}]).handlers), ['open', 'ip']); assert.throws(() => join<typeof R>([m, m]), /open/); });
test('host lạ bị từ chối, trừ /healthz', async () => {
  assert.deepEqual(await code(send('GET', '/open', {host: 'other.test'})), [421, 'wrong_host']);
  assert.equal((await app.inject({url: '/healthz', headers: {host: 'other.test'}})).statusCode, 200);
});
test('yêu cầu ghi phải có Origin đúng', async () => {
  for (const origin of ['', 'null', 'https://portal.example.test', 'http://staff.example.test']) assert.deepEqual(await code(close({...write, cookie: 'coord', origin})), [403, 'origin_refused']);
  const {origin: _, ...none} = write; assert.deepEqual(await code(close({...none, cookie: 'coord'})), [403, 'origin_refused']);
});
test('phiên, hai lớp, vai trò kiểm trước dữ liệu', async () => {
  assert.deepEqual(await code(close(write, {})), [401, 'unauthenticated']);
  assert.deepEqual(await code(close({...write, cookie: 'half'}, {})), [403, 'mfa_required']);
  assert.deepEqual(await code(close({...write, cookie: 'auth'}, {})), [403, 'forbidden']);
  assert.equal((await send('POST', '/mfa', {...write, cookie: 'half'})).statusCode, 204);
  const ok = await close({...write, cookie: 'coord'}); assert.deepEqual(ok.json(), {got: 'x', scope: 'unit'});
});
test('dữ liệu sai chỉ rõ ô, không tự đổi kiểu trong thân', async () => {
  const r = await close({...write, cookie: 'coord'}, {version: '1', extra: 1}); assert.equal(r.statusCode, 400);
  const paths = r.json().fields.map((f: {path: string}) => f.path); for (const p of ['body/reason', 'body/version', 'body/extra']) assert.ok(paths.includes(p), p + ' trong ' + paths);
  assert.deepEqual(await code(close({...write, cookie: 'coord'}, undefined, 'khong-phai-ma')), [400, 'invalid_request']);
  assert.deepEqual((await send('GET', '/open?limit=7', base)).json(), {limit: 7}); assert.deepEqual((await send('GET', '/open', base)).json(), {limit: 25});
  assert.deepEqual(await code(send('GET', '/open?limit=101', base)), [400, 'invalid_request']);
});
test('đổi tài khoản giữa các tab thì dừng', async () => {
  assert.deepEqual(await code(close({...write, cookie: 'coord', 'x-account': 'a2'})), [409, 'account_changed']);
  assert.deepEqual(await code(send('GET', '/later', {...base, cookie: 'coord', 'x-account': 'a2'})), [409, 'account_changed']);
  const {'x-account': _, ...none} = write; assert.deepEqual(await code(close({...none, cookie: 'coord'})), [400, 'invalid_request']);
});
test('nhiều vai trò trên một tài khoản lấy phạm vi rộng nhất', async () => {
  assert.equal((await close({...write, cookie: 'both'})).statusCode, 200);
  assert.equal(widest({roles: ['authority', 'coordinator']}, 'review.read'), 'unit'); assert.equal(widest({roles: ['authority']}, 'review.read'), 'unit_after_minutes'); assert.equal(widest({roles: ['tech_admin']}, 'review.read'), null);
  const centre = (seesAll: boolean) => widest({roles: ['coordinator', 'authority'], unit: {seesAll}}, 'expert.manage'); assert.deepEqual([centre(true), centre(false), widest({roles: ['authority']}, 'rules.publish')], ['centre', null, null]);
});
test('Idempotency-Key bắt buộc với lệnh có đánh dấu', async () => {
  const {'idempotency-key': _, ...none} = write; assert.deepEqual(await code(close({...none, cookie: 'coord'})), [400, 'idempotency_required']);
});
test('loại nội dung, JSON hỏng, thân quá lớn', async () => {
  const h = {...write, cookie: 'coord'};
  assert.deepEqual(await code(close({...h, 'content-type': 'text/plain'})), [415, 'unsupported_type']);
  const bad = await app.inject({method: 'POST', url: `/api/v1/cases/${ID}/close`, headers: h, payload: '{'}); assert.equal(bad.json().code, 'invalid_request');
  assert.deepEqual(await code(close(h, {version: 1, reason: 'x'.repeat(1100000)})), [413, 'too_large']);
});
test('chưa làm thì 501, không có thì 404', async () => {
  assert.deepEqual(await code(send('GET', '/later', {...base, cookie: 'coord'})), [501, 'not_implemented']);
  assert.deepEqual(await code(send('GET', '/nope', base)), [404, 'not_found']);
});
test('lỗi bất ngờ: có mã yêu cầu, không lộ dữ liệu ra phản hồi hay log', async () => {
  lines.length = 0; const r = await send('GET', '/boom?email=bi-mat', base); assert.equal(r.statusCode, 500);
  assert.equal(r.json().code, 'internal'); assert.equal(r.json().requestId, r.headers['x-request-id']);
  await new Promise(done => setImmediate(done)); const log = lines.join('');
  assert.ok(log.includes(r.json().requestId) && log.includes('23505')); assert.ok(!(log + r.body).includes('bi-mat'));
});
test('IP lấy từ proxy gần nhất, không từ phần người gọi tự ghi', async () => {
  assert.equal((await send('GET', '/ip', {...base, 'x-forwarded-for': '1.1.1.1, 203.0.113.9'})).json(), '203.0.113.9');
});
test('TRUST_PROXY đếm số địa chỉ do proxy của mình ghi; khách tự ghi thêm bao nhiêu cũng không đổi được IP', async () => {
  const at = async (n: string, forwarded: string) => { const x = createServer({config: readConfig({...env, TRUST_PROXY: n}), log: false, healthy: async () => true, authenticate: async () => null, run: async (c, go) => go(null)}, {ip: {method: 'GET', path: '/ip', summary: '', access: 'public', response: Type.String(), status: 200}}, {ip: async c => c.ip}); try { return (await x.inject({url: '/api/v1/ip', headers: {host: 'staff.example.test', 'x-forwarded-for': forwarded}})).json(); } finally { await x.close(); } };
  assert.equal(await at('1', '203.0.113.9'), '203.0.113.9', 'nginx ghi đè'); assert.equal(await at('1', '2001:db8::7'), '2001:db8::7');
  for (const fake of ['', '6.6.6.6, ', '6.6.6.6, 7.7.7.7, ']) assert.equal(await at('2', fake + '203.0.113.9, 172.20.0.3'), '203.0.113.9', 'nginx nối thêm');
  assert.equal(await at('0', '6.6.6.6'), '127.0.0.1', 'không khai proxy thì không đọc header');
});
test('Problem giữ mã HTTP theo bảng', () => { assert.equal(new Problem('version_conflict', {currentVersion: 3}).status, 409); });
