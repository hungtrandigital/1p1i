import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ApiError, type Client, type ErrorCode} from '../src/api/client.ts';
import {Drafts} from '../src/rules/drafts.ts';
import {Session} from '../src/rules/session.ts';

const me = (id: string, mfa = 'ok') => ({id, mfa}), fail = (code: ErrorCode) => new ApiError(code, code);
function start(...replies: (object | ApiError | Promise<object>)[]) {
  const said: string[] = [], calls: string[] = [], next = async (path: string) => { calls.push(path); const r = await replies.shift(); if (r instanceof Error) throw r; return r; };
  const api = {post: next, open: {get: next, post: next}} as unknown as Client, drafts = new Drafts(), s = new Session(() => api, drafts, {post: m => { said.push(m); }});
  const type = () => drafts.set('a', {scope: 'x', action: 'y', title: '', dialog: false, labels: {}, values: {a: 'chữ'}, base: {}, at: {version: 1}, pending: null});
  return {s, drafts, said, calls, type, add: (...r: typeof replies) => { replies.push(...r); }, phase: () => s.snapshot().phase};
}
test('mở trang: chưa đăng nhập, cần hai lớp, vào thẳng, không hỏi được máy chủ', async () => {
  for (const [reply, phase] of [[fail('unauthenticated'), 'out'], [me('an', 'confirm'), 'mfa'], [me('an'), 'in'], [fail('offline'), 'failed']] as const) { const t = start(reply); await t.s.check(); assert.equal(t.phase(), phase); assert.equal(t.s.snapshot().ended, false); }
});
test('rời tab thì che ngay; quay lại chỉ mở khi máy chủ xác nhận đúng người', async () => {
  const t = start(me('an'), me('an'), fail('offline'), me('an')); await t.s.check(); t.s.hide(); assert.ok(t.s.snapshot().covered);
  await t.s.show(); assert.ok(!t.s.snapshot().covered);
  t.s.hide(); await t.s.show(); assert.ok(t.s.snapshot().covered, 'mất mạng thì vẫn che'); assert.ok(t.s.snapshot().problem); assert.equal(t.phase(), 'in');
  await t.s.check(); assert.ok(!t.s.snapshot().covered); assert.equal(t.s.snapshot().problem, null);
});
test('mở trang ở tab nền thì che từ đầu', async () => { const t = start(me('an')); t.s.hide(); await t.s.check(); assert.ok(t.s.snapshot().covered); });
test('rời tab lần nữa trong lúc đang hỏi thì vẫn che', async () => { let go!: (x: object) => void; const t = start(me('an'), new Promise<object>(r => { go = r; })); await t.s.check(); t.s.hide(); const p = t.s.show(); t.s.hide(); go(me('an')); await p; assert.ok(t.s.snapshot().covered); });
test('hết phiên: bỏ dữ liệu, giữ chữ cho đúng người', async () => {
  const t = start(me('an'), me('an')); await t.s.check(); t.type(); t.s.lost('unauthenticated', 'an'); assert.equal(t.phase(), 'out'); assert.equal(t.s.snapshot().me, null); assert.ok(t.s.snapshot().ended); assert.equal(t.drafts.size, 1);
  await t.s.signIn('a', 'b'); assert.equal(t.drafts.size, 1);
  t.s.lost('unauthenticated', 'an'); t.add(me('binh')); await t.s.signIn('b', 'b'); assert.equal(t.drafts.size, 0);
});
test('câu trả lời muộn của tài khoản cũ không đóng phiên mới', async () => { const t = start(me('binh')); await t.s.check(); t.s.lost('unauthenticated', 'an'); assert.equal(t.phase(), 'in'); });
test('rời tab trong lúc xác nhận mã hoặc đăng nhập: mở ra ở trạng thái che', async () => {
  let go!: (x: object) => void; const t = start(me('an', 'confirm'), new Promise<object>(r => { go = r; }), me('an')); await t.s.check(); const p = t.s.confirm('123456'); t.s.hide(); go(me('an')); await p; assert.equal(t.phase(), 'in'); assert.ok(t.s.snapshot().covered);
  await t.s.show(); assert.ok(!t.s.snapshot().covered);
});
test('quay lại tab thì hỏi lại từ đầu, không dùng câu trả lời của câu hỏi cũ', async () => {
  let old!: (x: object) => void; const t = start(me('an'), new Promise<object>(r => { old = r; }), fail('offline')); await t.s.check(); const p = t.s.check(); t.s.hide(); const q = t.s.show(); old(me('an')); await Promise.all([p, q]); assert.equal(t.calls.length, 3); assert.ok(t.s.snapshot().covered);
});
test('câu hỏi gửi trước khi xác nhận mã không kéo về màn hình nhập mã', async () => { let old!: (x: object) => void; const t = start(me('an', 'confirm'), new Promise<object>(r => { old = r; }), me('an')); await t.s.check(); const p = t.s.check(); await t.s.confirm('123456'); old(me('an', 'confirm')); await p; assert.equal(t.phase(), 'in'); });
test('trình duyệt đổi sang tài khoản khác', async () => { const t = start(me('an'), me('binh'), me('binh')); await t.s.check(); t.type(); t.s.hide(); await t.s.show(); assert.equal(t.phase(), 'switched'); assert.equal(t.s.snapshot().me, null); await t.s.check(); assert.equal(t.phase(), 'in'); assert.equal(t.drafts.size, 0); });
test('đăng xuất: xóa chữ, báo tab khác; mất mạng thì ở nguyên', async () => {
  const t = start(me('an'), fail('offline'), {}); await t.s.check(); t.type(); await assert.rejects(t.s.signOut()); assert.equal(t.phase(), 'in'); assert.equal(t.drafts.size, 1); assert.deepEqual(t.said, []);
  await t.s.signOut(); assert.equal(t.phase(), 'out'); assert.equal(t.drafts.size, 0); assert.deepEqual(t.said, ['out']); assert.equal(t.s.snapshot().ended, false);
});
test('phiên đã hết sẵn thì đăng xuất vẫn xong', async () => { const t = start(me('an'), fail('unauthenticated')); await t.s.check(); await t.s.signOut(); assert.equal(t.phase(), 'out'); });
test('tab khác đăng xuất: tab này cũng thoát, có chữ thì giữ lại cho đúng người', async () => { const t = start(me('an')); await t.s.check(); t.type(); t.s.heard('out'); assert.equal(t.phase(), 'out'); assert.ok(t.s.snapshot().ended); assert.equal(t.drafts.size, 1); });
test('đăng xuất trong lúc đang hỏi máy chủ: câu trả lời cũ không mở lại trang', async () => { let go!: (x: object) => void; const t = start(me('an'), new Promise<object>(r => { go = r; }), {}); await t.s.check(); const p = t.s.check(); await t.s.signOut(); go(me('an')); await p; assert.equal(t.phase(), 'out'); });
test('tài khoản bị khóa giữa chừng: thoát và nói rõ lý do', async () => { const t = start(me('an'), me('an'), fail('account_suspended')); await t.s.check(); t.s.lost('account_suspended', 'an'); assert.equal(t.phase(), 'out'); assert.match(t.s.snapshot().problem!, /bị khóa/); await t.s.signIn('a', 'b'); t.s.hide(); await t.s.show(); assert.equal(t.phase(), 'out'); assert.ok(t.s.snapshot().problem); });
