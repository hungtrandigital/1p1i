import assert from 'node:assert/strict';
import {test} from 'node:test';
import {firstTab, goal, message, mine, ready, steps, todo, type CaseDetail, type Round} from '../src/rules/cases.ts';
import {due} from '../src/rules/format.ts';
import {parse} from '../src/rules/route.ts';

const c = (x: Partial<CaseDetail>) => ({status: 'review', missing: [], classes: null, round: null, decision: null, closing: null, supplement: null, ...x}) as unknown as CaseDetail;
const round = (states: string[], minReviews = 2) => ({minReviews, assignments: states.map(s => ({state: s.replace('!', ''), excluded: s.endsWith('!')}))}) as unknown as Round;
test('các bước: hồ sơ kết thúc sớm chỉ đánh dấu phần đã qua', () => {
  assert.deepEqual(steps(c({status: 'supplement'})).slice(0, 3).map(s => [s.label, s.state]), [['Đã tiếp nhận', 'done'], ['Cần bổ sung', 'now'], ['Đủ điều kiện đánh giá', 'next']]);
  assert.deepEqual(steps(c({status: 'closed'})).map(s => s.state), ['done', 'skipped', 'skipped', 'skipped', 'skipped', 'skipped', 'now']);
});
test('đủ điều kiện lập biên bản: đủ phiếu, không còn ai đang chấm, không tính phiếu bị loại', () => {
  assert.ok(ready(round(['submitted', 'submitted', 'recused']))); assert.ok(!ready(round(['submitted', 'submitted', 'accepted']))); assert.ok(!ready(round(['submitted', 'submitted!']))); assert.ok(!ready(round(['submitted'])));
});
test('câu hướng dẫn theo tình trạng', () => {
  assert.match(message(c({missing: ['outcome']}), null), /Mục tiêu/); assert.match(message(c({}), null), /phân loại trước/);
  assert.match(message(c({status: 'evaluating'}), round(['submitted', 'recused'])), /1\/2.*phân công thêm/); assert.match(message(c({status: 'evaluating'}), round(['submitted', 'submitted'])), /có thể lập biên bản/);
  assert.match(message(c({status: 'evaluating'}), round(['submitted', 'submitted']), 'Thiếu ý kiến'), /bị trả lại: Thiếu ý kiến/);
});
test('việc của bạn theo quyền; tab mở đầu theo bước', () => {
  assert.equal(todo('received', () => true), 'Bắt đầu rà soát'); assert.equal(todo('received', () => false), ''); assert.equal(todo('closed', () => true), '');
  assert.equal(firstTab(c({missing: ['title']})), 'dossier'); assert.equal(firstTab(c({})), 'classify'); assert.equal(firstTab(c({status: 'evaluating'})), 'evaluate'); assert.equal(firstTab(c({status: 'closed'})), 'dossier');
});
test('việc của tôi và đường dẫn tới phần cần làm theo lệnh máy chủ cho phép', () => {
  assert.deepEqual(mine(a => a === 'decision.create'), ['evaluating']); assert.deepEqual(mine(a => a === 'minutes.create'), ['evaluating']); assert.deepEqual(mine(() => false), []); assert.equal(todo('supplement', () => true, 'direct'), 'Nhập bản bổ sung'); assert.equal(todo('supplement', () => true, 'portal'), '');
  const r = (states: string[], ...actions: string[]) => ({...round(states), actions}) as unknown as Round, ev = c({status: 'evaluating', actions: ['assignment.create']});
  assert.equal(goal(c({actions: ['case.classify']}), null)?.id, 'do-classify'); assert.equal(goal(c({actions: ['case.classify'], missing: ['outcome']}), null), null); assert.equal(goal(c({status: 'eligible', actions: ['assignment.create']}), null)?.id, 'do-assign');
  assert.equal(goal(ev, r(['submitted', 'submitted'], 'minutes.create', 'assignment.create'))?.id, 'do-minutes'); assert.equal(goal(ev, r(['submitted', 'accepted'], 'minutes.create', 'assignment.create')), null); assert.equal(goal(ev, r(['submitted'], 'assignment.create'))?.id, 'do-assign');
  assert.equal(goal(c({status: 'evaluating', actions: []}), r([], 'decision.create'))?.id, 'do-decide'); assert.equal(goal(c({status: 'evaluating', actions: []}), r([])), null);
});
test('thời hạn và đường dẫn', () => {
  const now = Date.parse('2026-12-22T00:00:00Z'); assert.equal(due(null, false), null); assert.deepEqual(due('2026-12-24T12:00:00Z', false, now), {late: false, text: 'Còn 2 ngày'}); assert.equal(due('2026-12-21T20:00:00Z', true, now)!.text, 'Quá hạn 1 ngày');
  const id = '019b0000-0005-7000-8000-000000000001'; assert.deepEqual(parse('#case/' + id), {page: 'case', id}); assert.deepEqual(parse(''), {page: 'home'}); assert.deepEqual(parse('#review/' + id + '/3'), {page: 'review', id, step: '3'}); assert.equal(parse('#review/x/1').page, 'missing'); for (const x of ['#case/abc', '#x', '#cases/1', '#case/' + id + '/x']) assert.equal(parse(x).page, 'missing', x);
});
