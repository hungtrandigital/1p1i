import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ApiError} from '../src/api/client.ts';
import {Drafts, draftText, orphans, same, type Draft} from '../src/rules/drafts.ts';
import {check, explain, prepare, unsure} from '../src/rules/submit.ts';

const draft = (action: string, values = {reason: 'Đang gõ'}): Draft => ({scope: 'hs1', action, title: 'T', dialog: false, labels: {reason: 'Lý do'}, values, version: 1, pending: null});
test('chữ đang gõ thuộc về một tài khoản', () => {
  const d = new Drafts(); d.own('an'); d.set('a', draft('case.close')); d.own('an'); assert.equal(d.size, 1, 'đăng nhập lại đúng người thì còn');
  d.own('binh'); assert.equal(d.size, 0, 'người khác thì mất');
  d.set('a', draft('case.close')); d.clear(); d.own('binh'); assert.equal(d.size, 0);
});
test('chữ mất chỗ gửi được tách ra để chép lại', () => {
  const list: [string, Draft][] = [['a', draft('case.close')], ['b', draft('minutes.create')]];
  assert.deepEqual(orphans(list, ['case.close']).map(([k]) => k), ['b']); assert.equal(draftText(draft('x')), 'Đang gõ'); assert.equal(draftText(draft('x', {reason: '  '})), '');
});
test('gửi lại y nguyên thì giữ khóa và version, sửa chữ thì là lần mới', () => {
  let n = 0; const key = () => 'k' + ++n, one = prepare(null, {reason: 'abc'}, 4, key);
  assert.deepEqual(prepare(one, {reason: 'abc '}, 5, key), one, 'khoảng trắng thừa không tính là sửa');
  assert.deepEqual(prepare(one, {reason: 'abcd'}, 5, key), {key: 'k2', values: {reason: 'abcd'}, version: 5});
  assert.ok(same({a: '1', b: ''}, {a: '1'})); assert.ok(!same({a: '1'}, {a: '2'}));
});
test('lỗi nào còn chưa rõ lệnh đã chạy hay chưa', () => {
  for (const c of ['offline', 'internal', 'unavailable', 'idempotency_in_progress', 'unauthenticated'] as const) assert.ok(unsure(c), c);
  for (const c of ['version_conflict', 'state_conflict', 'rule_failed', 'invalid_request', 'idempotency_mismatch'] as const) assert.ok(!unsure(c), c);
});
test('kiểm ô nhập trước khi gửi', () => {
  assert.ok(check({required: true}, '  ')); assert.equal(check({}, ''), null); assert.ok(check({min: 10}, 'ngắn')); assert.equal(check({required: true, min: 10}, 'đủ mười ký tự'), null);
  for (const v of ['0', '31', '1.5', 'a']) assert.ok(check({int: [1, 30]}, v), v); assert.equal(check({int: [1, 30]}, '30'), null);
});
test('lỗi máy chủ về đúng ô, phần còn lại thành một câu', () => {
  const e = (fields: ApiError['fields'], code: ApiError['code'] = 'rule_failed') => new ApiError(code, 'Chưa đủ điều kiện.', fields, 'ma-1');
  assert.deepEqual(explain(e([{path: 'body/expertIds/1', code: 'not_available'}]), ['expertIds']).fields, {expertIds: 'Lựa chọn này không còn dùng được. Hãy chọn lại.'});
  assert.equal(explain(e([{path: 'content/outcome', code: 'required'}, {path: 'classes', code: 'required'}]), [], {outcome: 'Mục tiêu'}).general, 'Mục tiêu: còn thiếu. Hồ sơ chưa được phân loại.');
  assert.match(explain(e([{path: 'actor', code: 'same_person'}]), ['reason']).general, /cán bộ khác/); assert.equal(explain(e([])).general, 'Chưa đủ điều kiện.'); assert.match(explain(e([], 'internal')).general, /ma-1/);
});
