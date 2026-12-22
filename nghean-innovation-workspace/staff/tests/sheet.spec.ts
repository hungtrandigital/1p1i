import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ApiError} from '../src/api/client.ts';
import {finalBody, gaps, resume, Sheet, sheetOf, total, unfinished, type Task} from '../src/rules/sheet.ts';
import type {Values} from '../src/rules/drafts.ts';

const criteria = [{id: 'fit', name: 'A', description: '', weight: 75}, {id: 'new', name: 'B', description: '', weight: 25}];
const task = (version: number, v: Values = {}) => ({version, criteria, draft: {scores: criteria.map(k => ({criterion: k.id, score: v['d.' + k.id] ? Number(v['d.' + k.id]) : null, reason: v['r.' + k.id] ?? ''})), recommend: v.recommend ?? null, comment: v.comment ?? '', savedAt: ''}}) as unknown as Task;
const full = {'d.fit': '4', 'r.fit': 'Có cơ sở rõ ràng', 'd.new': '0', 'r.new': 'Đã có người làm', recommend: 'approved', comment: ''};
/* Máy chủ giả: tăng version mỗi lần lưu, `hook` chen vào trước khi trả lời. */
function make(first: Task, kept: {values: Values; base: Values} | null = null) {
  let now = first; const saved: Values[] = [], keeps: (Values | null)[] = [], io = {hook: async (_n: number) => {}, put: (t: Task) => { now = t; }};
  const s = new Sheet(first, {load: async () => now, keep: v => { keeps.push(v); }, save: async (version, v) => { if (version !== now.version) throw new ApiError('version_conflict', 'x'); saved.push(v); now = task(version + 1, v); const reply = now; await io.hook(saved.length); return reply; }}, kept);
  return {s, saved, keeps, io, server: () => sheetOf(now)};
}
test('điểm 0 là điểm hợp lệ; bước đang dở tính từ dữ liệu', () => {
  assert.deepEqual(gaps(full, 'new'), {}); assert.ok(gaps({'d.new': '0', 'r.new': 'ngắn'}, 'new').reason); assert.ok(gaps({}, 'fit').score);
  assert.equal(resume(sheetOf(task(1)), criteria), 'read'); assert.equal(resume({...full, 'r.new': ''}, criteria), '2'); assert.equal(resume({...full, recommend: ''}, criteria), 'result'); assert.equal(resume(full, criteria), 'check');
  assert.deepEqual(unfinished({...full, recommend: '', 'd.fit': ''}, criteria).map(x => x.step), ['1', 'result']); assert.equal(total(full, criteria), 60); assert.equal(finalBody(full, criteria).scores[1]!.score, 0);
});
test('tự lưu; gõ thêm trong lúc đang lưu thì lưu tiếp và không mất chữ', async () => {
  const t = make(task(1)); t.io.hook = async n => { if (n === 1) t.s.change('comment', 'gõ thêm'); }; t.s.change('d.fit', '4'); assert.equal(t.s.snapshot().status, 'dirty');
  assert.equal(await t.s.flush(), true); assert.equal(t.saved.length, 2); assert.equal(t.server().comment, 'gõ thêm'); assert.equal(t.s.snapshot().status, 'saved'); assert.equal(t.keeps.at(-1), null); await t.s.flush(); assert.equal(t.saved.length, 2);
});
test('mất mạng thì giữ chữ; câu trả lời bị mất thì lần sau tự khớp lại', async () => {
  const t = make(task(1)); t.io.hook = async n => { if (n === 1) throw new ApiError('offline', 'x'); }; t.s.change('comment', 'abc'); assert.equal(await t.s.flush(), false); assert.equal(t.s.snapshot().status, 'failed'); assert.equal(t.keeps.at(-1)!.comment, 'abc');
  t.s.change('d.fit', '3'); assert.equal(await t.s.flush(), true); assert.equal(t.server().comment, 'abc'); assert.equal(t.server()['d.fit'], '3'); assert.equal(t.s.snapshot().note, '');
});
test('chấm ở hai máy: phần khác nhau thì gộp, cùng một ô thì giữ và báo', async () => {
  const t = make(task(1)); t.s.change('comment', 'máy này'); t.io.put(task(5, {'d.fit': '2'})); assert.equal(await t.s.flush(), true); assert.equal(t.server()['d.fit'], '2'); assert.equal(t.server().comment, 'máy này');
  t.s.change('comment', 'của tôi'); t.io.put(task(9, {'d.fit': '2', comment: 'máy kia'})); await t.s.flush(); assert.equal(t.server().comment, 'của tôi');
  t.s.change('comment', 'x'); t.s.adopt(task(20, {comment: 'y'})); assert.match(t.s.snapshot().note, /nơi khác/); t.s.adopt(task(3, {comment: 'cũ'})); assert.equal(t.s.snapshot().values.comment, 'x');
});
test('chữ còn giữ từ phiên trước được trả lại', () => { const base = sheetOf(task(1)), t = make(task(1), {values: {...base, comment: 'dở dang'}, base}); assert.equal(t.s.snapshot().values.comment, 'dở dang'); assert.equal(t.s.snapshot().status, 'dirty'); });
