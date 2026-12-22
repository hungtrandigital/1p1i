import assert from 'node:assert/strict';
import {test} from 'node:test';
import {STAFF} from '../contracts/staff.ts';
import {readConfig} from '../core/config.ts';
import {uid} from '../mock/data.ts';
import {createMock} from '../mock/staff.ts';

const origin = 'http://localhost:5173', config = readConfig({APP: 'staff', STAFF_URL: origin, STAFF_DATABASE_URL: 'x', LOG_LEVEL: 'silent'});
const start = () => {
  const {app, db} = createMock(config); let n = 0;
  const call = async (who: {cookie: string; id: string} | null, method: 'GET' | 'POST', url: string, body?: unknown, key = 'khoa-thu-' + ++n) => {
    const r = await app.inject({method, url: '/api/v1' + url, headers: {host: 'localhost:5173', ...(method === 'POST' && {origin, 'content-type': 'application/json', 'idempotency-key': key}), ...(who && {cookie: who.cookie, 'x-account': who.id})}, ...(body !== undefined && {payload: JSON.stringify(body)})});
    return {status: r.statusCode, body: r.headers['content-type']?.toString().includes('json') && r.body ? r.json() : r.body, cookie: String(r.headers['set-cookie'] ?? '').split(';')[0]!};
  };
  const login = async (name: string) => { const r = await call(null, 'POST', '/auth/login', {email: name + '@example.test', password: 'bat-ky'}); assert.equal(r.status, 200, name); const who = {cookie: r.cookie, id: r.body.id as string}; if (r.body.mfa !== 'ok') assert.equal((await call(who, 'POST', '/auth/mfa', {code: '123456'})).status, 200); return who; };
  const ok = async (...a: Parameters<typeof call>) => { const r = await call(...a); assert.ok(r.status < 300, a[2] + ' ' + r.status + ' ' + JSON.stringify(r.body)); return r.body; };
  return {db, call, ok, login};
};
const LOGINS = ['dieuphoi', 'thamquyen', 'haivaitro', 'donvikhac', 'kythuat', 'chuacai2lop', 'chuyengia1', 'chuyengia2'];

test('mọi route đọc trả đúng hợp đồng hoặc lỗi có mã, với mọi vai trò', async () => {
  const {db, call, login} = start(), reviews = db.cases.flatMap(c => c.rounds.flatMap(r => r.assignments)), served = new Set<string>();
  const ids: [string, string[]][] = [['/cases', db.cases.map(x => x.id)], ['/problems', db.problems.map(x => x.id)], ['/rounds', db.cases.flatMap(c => c.rounds).map(x => x.id)], ['/my/assignments', reviews.map(x => x.id)], ['/reviews', reviews.flatMap(a => a.review ? [a.review.id] : [])], ['/experts', db.experts.map(x => x.id)]];
  for (const name of LOGINS) {
    const who = await login(name);
    for (const [route, r] of Object.entries(STAFF)) if (r.method === 'GET') {
      const set = r.path.includes('{id}') ? ids.find(([p]) => r.path.startsWith(p + '/{id}'))?.[1] ?? [uid('case', 99)] : [''];
      for (const id of set) { const x = await call(who, 'GET', r.path.replace('{id}', id).replace('{n}', '1')); assert.ok([200, 403, 404].includes(x.status), [name, route, x.status, JSON.stringify(x.body)].join(' ')); if (x.status === 200) served.add(route); }
    }
  }
  const never = Object.entries(STAFF).filter(([n, r]) => r.method === 'GET' && !served.has(n)).map(([n]) => n);
  assert.deepEqual(never, ['downloadFile', 'downloadPaper', 'downloadMyFile'], 'chỉ các route tệp chưa có dữ liệu mẫu');
});

test('đi hết một hồ sơ: từ tiếp nhận đến quyết định', async () => {
  const {ok, call, login} = start(), coord = await login('dieuphoi'), auth = await login('thamquyen'), url = '/cases/' + uid('case', 2);
  let c = await ok(coord, 'GET', url); assert.ok(c.actions.includes('case.classify'));
  c = await ok(coord, 'POST', url + '/classify', {version: c.version, classes: {sector: 'urban', area: 'urban', beneficiary: 'citizens', solution: 'digital', maturity: 'prototype', purpose: 'verify'}});
  assert.equal((await call(coord, 'POST', url + '/mark-eligible', {version: c.version - 1})).body.code, 'version_conflict');
  c = await ok(coord, 'POST', url + '/mark-eligible', {version: c.version}); assert.equal(c.status, 'eligible');
  const experts = [uid('expert', 1), uid('expert', 2)], few = await call(coord, 'POST', url + '/assignments', {version: c.version, roundVersion: null, expertIds: experts.slice(0, 1)}); assert.equal(few.body.code, 'rule_failed');
  let r = await ok(coord, 'POST', url + '/assignments', {version: c.version, roundVersion: null, expertIds: experts}); assert.equal(r.assignments.length, 2);
  assert.equal((await call(auth, 'GET', `/rounds/${r.id}/reviews`)).status, 404, 'cấp thẩm quyền chưa xem phiếu trước biên bản');
  for (const [i, name] of ['chuyengia1', 'chuyengia2'].entries()) {
    const e = await login(name), at = '/my/assignments/' + r.assignments[i].id; assert.equal((await call(e, 'GET', url)).status, 403);
    let m = await ok(e, 'POST', at + '/accept', {version: 1, noConflict: true}); const sheet = {scores: m.criteria.map((k: {id: string}) => ({criterion: k.id, score: 4, reason: 'Có cơ sở và nêu rõ cách kiểm chứng.'})), recommend: 'approved', comment: ''};
    m = await ok(e, 'POST', at + '/submit', {version: m.version, ...sheet}); assert.equal(m.review.total, 80); assert.ok(m.live && m.content && m.actions.length === 0, 'nộp rồi vẫn xem được bản hồ sơ, không sửa được'); assert.equal((await call(e, 'POST', at + '/submit', {version: m.version, ...sheet})).body.code, 'state_conflict');
  }
  r = (await ok(coord, 'GET', url + '/rounds')).items[0]; r = await ok(coord, 'POST', `/rounds/${r.id}/minutes`, {version: r.version, summary: 'Hai chuyên gia cùng khuyến nghị chấp thuận.', recommend: 'approved'}); assert.equal(r.state, 'minuted');
  assert.equal((await ok(auth, 'GET', `/rounds/${r.id}/reviews`)).average, 80);
  r = await ok(auth, 'POST', `/rounds/${r.id}/decision`, {version: r.version, outcome: 'approved', ref: 'QD-THU-01', reason: 'Thống nhất với biên bản thẩm định.', authorNote: ''}); assert.equal(r.state, 'decided');
  assert.equal((await ok(coord, 'GET', url)).status, 'decided');
});

test('phạm vi đơn vị, tách người lập biên bản và người quyết định, gửi lặp', async () => {
  const {ok, call, login, db} = start(), other = await login('donvikhac'), both = await login('haivaitro'), coord = await login('dieuphoi');
  assert.deepEqual(new Set((await ok(other, 'GET', '/cases')).items.map((x: {unit: {id: string}}) => x.unit.id)), new Set([uid('unit', 2)])); assert.equal((await call(other, 'GET', '/cases/' + uid('case', 1))).status, 404);
  const c = db.cases[7]!, r = c.rounds[0]!; r.minutes[0]!.by = both.id;
  assert.equal((await call(both, 'POST', `/rounds/${r.id}/decision`, {version: r.version, outcome: 'approved', ref: 'X', reason: 'Thống nhất với biên bản.', authorNote: ''})).body.code, 'rule_failed');
  const note = `/cases/${c.id}/notes`, a = await ok(coord, 'POST', note, {text: 'Đã gọi cho nhóm.'}, 'khoa-gui-lap'), b = await ok(coord, 'POST', note, {text: 'Đã gọi cho nhóm.'}, 'khoa-gui-lap'); assert.equal(a.id, b.id); assert.equal(c.notes.length, 1);
  assert.equal((await call(coord, 'POST', note, {text: 'Khác'}, 'khoa-gui-lap')).body.code, 'idempotency_mismatch');
});

test('chuyên gia được giao hồ sơ của chính nhóm mình: thấy một dòng rút gọn, chỉ khai xung đột được', async () => {
  const {ok, call, login} = start(), e = await login('chuyengia4'), row = (await ok(e, 'GET', '/my/assignments')).items.find((x: {own: boolean}) => x.own); assert.deepEqual([row.code, row.title, row.live], [null, null, true]);
  const at = '/my/assignments/' + row.id; assert.equal((await call(e, 'GET', at)).body.code, 'own_case'); assert.equal((await call(e, 'POST', at + '/accept', {version: row.version, noConflict: true})).body.code, 'own_case');
  assert.deepEqual(await ok(e, 'POST', at + '/recuse', {version: row.version, reason: 'Tôi là thành viên của nhóm.'}), {id: row.id}); assert.ok(!(await ok(e, 'GET', '/my/assignments')).items.some((x: {own: boolean}) => x.own));
});

test('phân trang đi hết danh sách, không lặp không sót', async () => {
  const {ok, login, db} = start(), coord = await login('dieuphoi');
  for (const sort of ['changed', '-changed', 'due', '-due', 'received', '-received']) { const seen: string[] = []; let cursor: string | null = null; do { const p: {items: {id: string}[]; nextCursor: string | null} = await ok(coord, 'GET', `/cases?limit=3&sort=${sort}${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`); seen.push(...p.items.map(x => x.id)); cursor = p.nextCursor; } while (cursor); assert.equal(seen.length, db.cases.length, sort); assert.equal(new Set(seen).size, seen.length, sort); }
});
