import assert from 'node:assert/strict';
import {test} from 'node:test';
import {address, ApiError, createClient, type ErrorCode} from '../src/api/client.ts';

const make = (reply: (r: Request) => Response | Promise<Response>, who = 'an' as string | null) => {
  const sent: Request[] = [], lost: [ErrorCode, string | null][] = [];
  const api = createClient({fetch: async (u, i) => { const r = new Request('http://x' + u, i); sent.push(r); return reply(r); }, account: () => who, lost: (c, w) => { lost.push([c, w]); }}); return {api, sent, lost};
};
const refuse = (status: number, code: string) => Response.json({code, message: 'm', requestId: 'r'}, {status});
const fails = async (p: Promise<unknown>, code: string) => { await assert.rejects(p, (e: ApiError) => e.code === code); };

test('đường dẫn: thay tham số, lặp giá trị mảng, bỏ ô trống', () => {
  assert.equal(address('/cases/{id}/versions/{n}', {id: 'a/b', n: 2}), '/api/v1/cases/a%2Fb/versions/2');
  assert.equal(address('/cases', {}, {status: ['review', 'received'], q: '', urgent: undefined, limit: 5}), '/api/v1/cases?status=review&status=received&limit=5');
  assert.throws(() => address('/cases/{id}'));
});
test('X-Account đi kèm cả đọc và ghi; khóa chỉ khi có; đăng nhập không gửi tài khoản', async () => {
  const {api, sent} = make(() => Response.json({}));
  await api.get('/me'); await api.post('/cases/{id}/start-review', {params: {id: '1'}, body: {version: 3}, key: 'khoa-1234'}); await api.open.post('/auth/login', {body: {email: 'a@b.c', password: 'x'}});
  assert.deepEqual(sent.map(r => [r.method, r.headers.get('x-account'), r.headers.get('idempotency-key')]), [['GET', 'an', null], ['POST', 'an', 'khoa-1234'], ['POST', null, null]]);
  assert.deepEqual(await sent[1]!.json(), {version: 3});
});
test('mất mạng, trang lỗi của proxy và lỗi có mã', async () => {
  await fails(make(() => { throw new TypeError('x'); }).api.get('/me'), 'offline');
  await fails(make(() => new Response('<html>', {status: 502})).api.get('/me'), 'unavailable');
  const {api, lost} = make(() => refuse(409, 'version_conflict')); await fails(api.get('/me'), 'version_conflict'); assert.deepEqual(lost, []);
});
test('phiên hỏng thì báo kèm tài khoản lúc gửi, trừ các yêu cầu mở trang', async () => {
  const {api, lost} = make(() => refuse(401, 'unauthenticated')); await fails(api.get('/cases'), 'unauthenticated'); assert.deepEqual(lost, [['unauthenticated', 'an']]);
  await fails(api.open.get('/me'), 'unauthenticated'); assert.equal(lost.length, 1);
});
