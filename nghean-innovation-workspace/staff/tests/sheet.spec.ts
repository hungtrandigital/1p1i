import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ApiError} from '../src/api/client.ts';
import {finalBody, gaps, resume, Sheet, sheetOf, total, unfinished, type Task} from '../src/rules/sheet.ts';
import type {Values} from '../src/rules/drafts.ts';

const criteria = [{id: 'fit', name: 'A', description: '', weight: 75}, {id: 'new', name: 'B', description: '', weight: 25}];
const task = (version: number, v: Values = {}) => ({version, criteria, state: 'accepted', live: true, review: null, draft: {scores: criteria.map(k => ({criterion: k.id, score: v['d.' + k.id] ? Number(v['d.' + k.id]) : null, reason: v['r.' + k.id] ?? ''})), recommend: v.recommend ?? null, comment: v.comment ?? '', savedAt: ''}}) as unknown as Task;
const full = {'d.fit': '4', 'r.fit': 'Có cơ sở rõ ràng', 'd.new': '0', 'r.new': 'Đã có người làm', recommend: 'approved', comment: ''};
/* Máy chủ giả: tăng version mỗi lần lưu, `hook` chen vào trước khi trả lời. */
function make(first: Task, kept: {values: Values; base: Values} | null = null) {
  let now = first; const saved: Values[] = [], got: Task[] = [], refused = {n: 0}, keeps: (Values | null)[] = [], io = {hook: async (_n: number) => {}, put: (t: Task) => { now = t; }};
  const s = new Sheet(first, {load: async () => now, keep: v => { keeps.push(v); }, got: x => { got.push(x); }, refused: async () => { refused.n++; }, save: async (version, v) => { if (version !== now.version) throw new ApiError('version_conflict', 'x'); saved.push(v); now = task(version + 1, v); const reply = now; await io.hook(saved.length); return reply; }}, kept);
  return {s, saved, got, refused, keeps, io, server: () => sheetOf(now)};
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
test('chấm ở hai máy: phần khác nhau thì gộp và báo; cùng một ô thì dừng lưu, chờ chọn', async () => {
  const t = make(task(1)); t.s.change('comment', 'máy này'); t.io.put(task(5, {'d.fit': '2'})); assert.equal(await t.s.flush(), true); assert.equal(t.server()['d.fit'], '2'); assert.equal(t.server().comment, 'máy này'); assert.match(t.s.snapshot().note, /máy khác/);
  t.s.change('comment', 'của tôi'); t.io.put(task(9, {'d.fit': '2', comment: 'máy kia'})); assert.equal(await t.s.flush(), false); assert.equal(t.s.snapshot().status, 'clash'); assert.deepEqual(t.s.snapshot().theirs, {comment: 'máy kia'}); assert.equal(t.server().comment, 'máy kia');
  t.s.change('d.new', '3'); assert.equal(await t.s.flush(), false); t.s.choose('comment', true); assert.equal(await t.s.flush(), true); assert.equal(t.server().comment, 'của tôi'); assert.equal(t.server()['d.new'], '3');
  t.s.change('comment', 'x'); t.s.adopt(task(20, {comment: 'y'})); t.s.choose('comment', false); assert.equal(t.s.snapshot().values.comment, 'y'); t.s.adopt(task(3, {comment: 'cũ'})); assert.equal(t.s.snapshot().values.comment, 'y');
});
test('câu trả lời bị mất rồi gõ tiếp cùng ô: không coi chữ của mình là của máy khác', async () => { const t = make(task(1)); t.io.hook = async n => { if (n === 1) throw new ApiError('offline', 'x'); }; t.s.change('comment', 'abc'); await t.s.flush(); t.s.change('comment', 'abcd'); assert.equal(await t.s.flush(), true); assert.equal(t.server().comment, 'abcd'); assert.deepEqual(t.s.snapshot().theirs, {}); });
test('máy khác đã nộp: không xóa câu trả lời, không thử lại, đưa bản đã nộp cho trang', async () => { const t = make(task(1, full)); t.s.change('comment', 'viết thêm'); t.io.put({...task(4), review: {}} as unknown as Task); assert.equal(await t.s.flush(), false); assert.equal(t.s.snapshot().values['d.fit'], '4'); assert.equal(t.got.length, 1); assert.equal(t.saved.length, 0); assert.equal(await t.s.flush(), false); assert.equal(t.got.length, 1); });
test('việc bị thu hồi: nói đúng lý do và tải lại, không đổ cho mạng', async () => { const t = make(task(1)); t.io.hook = async () => { throw new ApiError('not_found', 'Không còn việc này.'); }; t.s.change('comment', 'abc'); assert.equal(await t.s.flush(), false); assert.equal(t.s.snapshot().problem, 'Không còn việc này.'); assert.equal(t.refused.n, 1); assert.equal(t.keeps.at(-1)!.comment, 'abc'); });
test('bản mới tới đúng lúc lượt lưu đang đóng lại: không kẹt ở “Đang lưu”', async () => {
  for (const newer of [false, true]) { const t = make(task(1)); let once = true; t.s.subscribe(() => { if (once && t.s.snapshot().status === 'saved' && t.got.length) { once = false; t.s.adopt(newer ? {...t.got.at(-1)!, version: 50} : t.got.at(-1)!); } }); t.s.change('comment', 'abc'); await t.s.flush(); assert.equal(once, false); await Promise.resolve(); assert.equal(t.s.snapshot().status, 'saved'); }
});
test('chữ còn giữ từ phiên trước được trả lại', () => { const base = sheetOf(task(1)), t = make(task(1), {values: {...base, comment: 'dở dang'}, base}); assert.equal(t.s.snapshot().values.comment, 'dở dang'); assert.equal(t.s.snapshot().status, 'dirty'); const c = make(task(2, {comment: 'máy kia'}), {values: {...base, comment: 'dở dang'}, base}); assert.deepEqual(c.s.snapshot().theirs, {comment: 'máy kia'}); assert.equal(c.s.snapshot().status, 'clash'); });
test('chưa chọn mà rời trang: mở lại vẫn hỏi, kể cả khi tải lại nhiều lần; chọn rồi mới lưu', async () => {
  let kept: {values: Values; base: Values} | null = null; const io = (saved: Values[]) => ({save: async (version: number, values: Values) => { saved.push(values); return task(version + 1, values); }, load: async () => task(5, {comment: 'máy kia'}), keep: (values: Values | null, base: Values) => { kept = values && {values, base}; }, got: () => {}, refused: async () => {}});
  const one: Values[] = [], a = new Sheet(task(1), io(one)); a.change('comment', 'máy này'); a.adopt(task(5, {comment: 'máy kia'})); assert.equal(a.snapshot().status, 'clash');
  for (let i = 0; i < 2; i++) { const b: Sheet = new Sheet(task(5, {comment: 'máy kia'}), io(one), kept); assert.deepEqual(b.snapshot().theirs, {comment: 'máy kia'}); assert.equal(b.snapshot().values.comment, 'máy này'); b.change('d.new', '3'); assert.equal(await b.flush(), false); }
  assert.equal(one.length, 0); const c = new Sheet(task(5, {comment: 'máy kia'}), io(one), kept); c.choose('comment', false); assert.equal(await c.flush(), true); assert.equal(one.at(-1)!.comment, 'máy kia'); assert.equal(one.at(-1)!['d.new'], '3');
});
test('máy chủ đổi dạng chữ khi lưu: chỉ lưu một lần, không báo xung đột', async () => {
  for (const change of [(x: string) => x.normalize('NFC').replace(/[\u202a-\u202e]/g, ''), /* Kiểu đổi mà trang không biết trước. */ (x: string) => x.replace('Đỗ', 'ĐỖ')]) {
    let n = 0; const s: Sheet = new Sheet(task(1), {save: async (version: number, v: Values) => { if (++n > 5) throw new Error('lưu lặp'); return task(version + 1, {...v, comment: change(v.comment ?? '')}); }, load: async () => task(1), keep: () => {}, got: () => {}, refused: async () => {}});
    s.change('comment', 'Đỗ Thị \u202eNgữ'.normalize('NFD')); assert.equal(await s.flush(), true); assert.equal(n, 1); assert.equal(s.snapshot().status, 'saved'); s.adopt(task(3, {comment: change('Đỗ Thị Ngữ')})); assert.deepEqual(s.snapshot().theirs, {});
  }
});
test('câu trả lời của lần lưu cũ tới sau khi máy khác đã sửa cùng ô: chữ đang gõ còn nguyên, vẫn hỏi giữ câu nào', async () => {
  const t = make(task(1)); t.io.hook = async n => { if (n === 1) t.s.adopt(task(3, {comment: 'CHU MAY KIA'})); }; t.s.change('comment', 'CHU CUA TOI'); assert.equal(await t.s.flush(), false);
  assert.equal(t.s.snapshot().values.comment, 'CHU CUA TOI'); assert.deepEqual(t.s.snapshot().theirs, {comment: 'CHU MAY KIA'}); assert.equal(t.s.snapshot().status, 'clash'); assert.equal(t.s.version, 3); assert.equal(t.keeps.at(-1)!.comment, 'CHU CUA TOI');
});
test('câu trả lời cũ không được đẩy ngược ra trang; ô đã xóa đang chờ chọn thì mở lại vẫn hỏi', async () => {
  const t = make(task(1)); t.io.hook = async n => { if (n === 1) t.s.adopt(task(3, {comment: 'máy kia'})); }; t.s.change('comment', 'máy này'); await t.s.flush(); assert.deepEqual(t.got.map(x => x.version), []);
  let kept: {values: Values; base: Values} | null = null; const a = new Sheet(task(1, {comment: 'cũ'}), {save: async () => task(9), load: async () => task(9), keep: (values, base) => { kept = values && {values, base}; }, got: () => {}, refused: async () => {}}); a.change('comment', ''); a.adopt(task(2, {comment: 'máy kia'}));
  const b = make(task(2, {comment: 'máy kia'}), kept); assert.deepEqual(b.s.snapshot().theirs, {comment: 'máy kia'}); assert.equal(b.s.snapshot().values.comment, '');
});
