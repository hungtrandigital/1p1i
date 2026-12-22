import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ApiError} from '../src/api/client.ts';
import {Drafts, draftText, orphans, rebase, same, type Draft} from '../src/rules/drafts.ts';
import {check, explain, prepare, signOn, unsure} from '../src/rules/submit.ts';

const draft = (action: string, values = {reason: 'Đang gõ'}): Draft => ({scope: 'hs1', action, title: 'T', dialog: false, labels: {reason: 'Lý do'}, values, base: {}, at: {version: 1}, pending: null});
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
  let n = 0; const key = () => 'k' + ++n, one = prepare(null, {reason: 'abc'}, {version: 4, round: null}, key);
  assert.deepEqual(prepare(one, {reason: 'abc '}, {version: 5, round: 1}, key), one, 'khoảng trắng thừa không tính là sửa');
  assert.deepEqual(prepare(one, {reason: 'abcd'}, {version: 5}, key), {key: 'k2', values: {reason: 'abcd'}, at: {version: 5}});
  assert.ok(same({a: '1', b: ''}, {a: '1'})); assert.ok(!same({a: '1'}, {a: '2'}));
});
test('người khác sửa trước: ô chưa đụng theo bản mới, ô cùng sửa thì giữ và báo', () => {
  const base = {handler: 'an', urgent: '', note: 'cũ'};
  assert.deepEqual(rebase({base, values: {...base, handler: 'binh'}}, {handler: 'an', urgent: 'yes', note: 'cũ'}), {values: {handler: 'binh', urgent: 'yes', note: 'cũ'}, base: {handler: 'an', urgent: 'yes', note: 'cũ'}, taken: ['urgent'], clash: []});
  const both = rebase({base, values: {...base, note: 'của tôi'}}, {...base, note: 'của họ'}); assert.equal(both.values.note, 'của tôi'); assert.deepEqual(both.clash, ['note']);
  assert.deepEqual(rebase({base, values: {...base, note: 'giống'}}, {...base, note: 'giống'}).clash, []); assert.equal(rebase({base: {}, values: {reason: 'gõ'}}, {}).values.reason, 'gõ');
});
test('lỗi nào còn chưa rõ lệnh đã chạy hay chưa', () => {
  for (const c of ['offline', 'internal', 'unavailable', 'idempotency_in_progress', 'unauthenticated'] as const) assert.ok(unsure(c), c);
  for (const c of ['version_conflict', 'state_conflict', 'rule_failed', 'invalid_request', 'idempotency_mismatch'] as const) assert.ok(!unsure(c), c);
});
test('kiểm ô nhập trước khi gửi', () => {
  assert.ok(check({required: true}, '  ')); assert.equal(check({}, ''), null); assert.ok(check({min: 10}, 'ngắn')); assert.equal(check({required: true, min: 10}, 'đủ mười ký tự'), null);
  for (const v of ['0', '31', '1.5', 'a']) assert.ok(check({int: [1, 30]}, v), v); assert.equal(check({int: [1, 30]}, '30'), null);
});
test('email và số điện thoại', () => { for (const [k, ok, bad] of [['email', 'a@b.vn', 'abc'], ['phone', '+84 912 345 678', '12-34']] as const) { assert.equal(check({like: k}, ok), null); assert.ok(check({like: k}, bad)); assert.equal(check({like: k}, ''), null); } });
test('lỗi máy chủ về đúng ô, phần còn lại thành một câu', () => {
  const e = (fields: ApiError['fields'], code: ApiError['code'] = 'rule_failed') => new ApiError(code, 'Chưa đủ điều kiện.', fields, 'ma-1');
  assert.deepEqual(explain(e([{path: 'body/expertIds/1', code: 'not_available'}]), ['expertIds']).fields, {expertIds: 'Lựa chọn này không còn dùng được. Hãy chọn lại.'});
  assert.equal(explain(e([{path: 'content/outcome', code: 'required'}, {path: 'classes', code: 'required'}]), [], {outcome: 'Mục tiêu'}).general, 'Mục tiêu: còn thiếu. Hồ sơ chưa được phân loại.');
  assert.match(explain(e([{path: 'actor', code: 'same_person'}]), ['reason']).general, /cán bộ khác/); assert.equal(explain(e([])).general, 'Chưa đủ điều kiện.'); assert.deepEqual(explain(e([{path: 'body/author/email', code: 'format'}]), ['author', 'email']).fields, {email: 'Chưa đúng định dạng.'}); assert.deepEqual(explain(e([{path: 'body/author/name', code: 'required'}]), ['author']).fields, {author: 'Hãy điền mục này.'}); assert.deepEqual(explain(e([{path: 'body', code: 'empty'}]), ['file']).fields, {file: 'Tệp trống.'}); assert.match(explain(e([{path: 'body/content', code: 'unchanged'}]), ['title']).general, /chưa có thay đổi/);
  assert.match(explain(e([], 'internal')).general, /ma-1/);
});
test('ký theo thứ đã đọc: chưa hiện lúc gõ thì lấy bản đang hiện, đã đọc rồi thì giữ đúng bản đó', () => {
  const shown = {version: 5, basis: ['b']}; assert.deepEqual(signOn(undefined, shown), shown); assert.deepEqual(signOn({version: 4, basis: []}, shown), {version: 4, basis: ['b']}); assert.deepEqual(signOn({version: 4, basis: ['a']}, shown), {version: 4, basis: ['a']});
});
