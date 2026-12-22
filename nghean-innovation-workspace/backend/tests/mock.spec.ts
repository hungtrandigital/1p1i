import assert from 'node:assert/strict';
import {test} from 'node:test';
import {STAFF} from '../contracts/staff.ts';
import {readConfig} from '../core/config.ts';
import {uid} from '../mock/data.ts';
import {createMock} from '../mock/staff.ts';
import {EXPERT_EVENTS} from '../contracts/staff/notifications.ts';
import {permissionsOf} from '../contracts/permissions.ts';
import {listed} from './listed.ts';

const origin = 'http://localhost:5173', config = readConfig({APP: 'staff', STAFF_URL: origin, STAFF_DATABASE_URL: 'x', LOG_LEVEL: 'silent'});
/* Mọi lỗi API giả trả ra phải có trong danh sách của OpenAPI. */
const stale = (r: {body: {code: string; fields?: {path: string; code: string}[]}}) => [r.body.code, r.body.fields?.[0]?.path, r.body.fields?.[0]?.code];
const start = () => {
  const {app, db} = createMock(config); let n = 0;
  const call = async (who: {cookie: string; id: string} | null, method: 'GET' | 'POST' | 'PUT', url: string, body?: unknown, key = 'khoa-thu-' + ++n) => {
    const r = await app.inject({method, url: '/api/v1' + url, headers: {host: 'localhost:5173', ...(method !== 'GET' && {origin, 'content-type': 'application/json', 'idempotency-key': key}), ...(who && {cookie: who.cookie, 'x-account': who.id})}, ...(body !== undefined && {payload: JSON.stringify(body)})});
    listed('staff', STAFF, method, url, r);
    return {status: r.statusCode, body: r.headers['content-type']?.toString().includes('json') && r.body ? r.json() : r.body, cookie: String(r.headers['set-cookie'] ?? '').split(';')[0]!};
  };
  const login = async (name: string) => { const r = await call(null, 'POST', '/auth/login', {login: LOGIN[name] ?? name + '@example.test', password: 'bat-ky'}); assert.equal(r.status, 200, name); const who = {cookie: r.cookie, id: r.body.id as string}; if (r.body.mfa !== 'ok') assert.equal((await call(who, 'POST', '/auth/mfa', {code: '123456'})).status, 200); return who; };
  const ok = async (...a: Parameters<typeof call>) => { const r = await call(...a); assert.ok(r.status < 300, a[2] + ' ' + r.status + ' ' + JSON.stringify(r.body)); return r.body; };
  return {db, call, ok, login};
};
const LOGIN: Record<string, string> = {chuyengia2: '+84 912 000 002', chuyengia3: 'ChuyenGia3'};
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

test('dữ liệu mẫu đủ mọi tình trạng: phiếu mới giao, đang soạn, đã nộp, vòng đã xong; chuyên gia chưa có, đang có, bị khóa tài khoản', async () => {
  const {ok, call, login} = start(), e = await login('chuyengia1'), coord = await login('dieuphoi'), out = await login('donvikhac'), mine = (await ok(e, 'GET', '/my/assignments?limit=100')).items as {id: string; state: string; live: boolean}[]; for (const [state, live] of [['pending', true], ['accepted', true], ['submitted', true], ['submitted', false]] as const) assert.ok(mine.some(x => x.state === state && x.live === live), state + live);
  assert.ok((await ok(e, 'GET', '/my/assignments/' + mine.find(x => x.state === 'accepted')!.id)).draft.scores.some((s: {score: number | null}) => s.score === null), 'phiếu soạn dở');
  const experts = (await ok(coord, 'GET', '/experts')).items as {account: string; actions: string[]}[], of = (a: string) => experts.find(x => x.account === a)!.actions; assert.deepEqual([of('none'), of('suspended')], [['updateExpert', 'resumeExpert', 'createExpertAccount', 'inviteExpert'], ['updateExpert', 'pauseExpert', 'reissueExpertPassword', 'restoreExpertAccount', 'unlinkExpert']]); assert.ok(of('linked').includes('suspendExpertAccount') && of('invited').includes('revokeExpertInvite'));
  assert.ok((await ok(out, 'GET', '/experts')).items.every((x: {actions: string[]}) => !x.actions.length)); assert.ok(!(await ok(out, 'GET', '/me')).permissions.includes('expert.manage')); assert.equal((await call(out, 'POST', '/experts', {})).body.code, 'forbidden');
  assert.equal((await call(null, 'POST', '/auth/login', {login: 'chuyengia7@example.test', password: 'x'})).body.code, 'account_suspended'); assert.equal((await ok(null, 'GET', '/support')).phone, '02380000000');
});

test('danh sách hồ sơ có trạng thái vòng, lọc theo vòng và theo hồ sơ chưa ai phụ trách; lệnh quyết định chỉ hiện khi có biên bản', async () => {
  const {ok, login, db} = start(), coord = await login('dieuphoi'), auth = await login('thamquyen'), list = async (q: string) => (await ok(coord, 'GET', '/cases?limit=100&' + q)).items as {id: string; code: string; round: {state: string; ready: boolean} | null; handler: object | null}[];
  for (const s of ['open', 'minuted', 'decided']) { const x = await list('roundState=' + s); assert.ok(x.length && x.every(c => c.round?.state === s), s); } const none = await list('roundState=none'); assert.ok(none.length && none.every(c => c.round === null));
  const ready = await list('roundState=ready'); assert.ok(ready.length && ready.every(c => c.round?.state === 'open' && c.round.ready)); assert.ok((await list('roundState=minuted')).every(c => !c.round!.ready));
  const free = await list('unassigned=true'), held = await list('unassigned=false'); assert.ok(free.length && free.every(c => !c.handler) && held.every(c => c.handler)); assert.equal(free.length + held.length, db.cases.length);
  const acts = async (n: number) => (await ok(auth, 'GET', '/cases/' + uid('case', n))).actions as string[]; assert.ok(!(await acts(7)).includes('decision.create'), 'vòng còn mở'); assert.ok((await acts(8)).includes('decision.create'));
});

test('bản quét phiếu giấy không lộ sớm cho người có thẩm quyền', async () => {
  const {ok, call, login, db} = start(), coord = await login('dieuphoi'), auth = await login('thamquyen'), c = db.cases[5]!, r = c.rounds[0]!, a = r.assignments.find(x => x.state === 'pending')!, e = await login('chuyengia1');
  const f = {id: uid('other', 900), name: 'quet.pdf', mime: 'application/pdf', size: 9, scan: 'clean' as const, createdAt: new Date().toISOString()}; c.scans.push(f); const get = async (who: typeof auth, url = `/files/${f.id}/content`) => (await call(who, 'GET', url)).status;
  assert.deepEqual([await get(coord), await get(auth)], [200, 404]); const round = await ok(coord, 'POST', `/assignments/${a.id}/paper-review`, {version: r.version, fileId: f.id, recommend: 'approved', conflictStatementSigned: true}); const paper = `/reviews/${a.review!.id}/paper`;
  assert.deepEqual([await get(auth), await get(auth, paper), await get(coord, paper), await get(e, `/my/files/${f.id}/content`)], [404, 404, 200, 404]); for (const who of [coord, auth]) assert.ok(!(await ok(who, 'GET', '/cases/' + c.id)).files.some((x: {id: string}) => x.id === f.id));
  r.assignments = r.assignments.filter(x => x.state === 'submitted'); await ok(coord, 'POST', `/rounds/${r.id}/minutes`, {version: round.version, reviewIds: r.assignments.map(x => x.review!.id), summary: 'Đã đủ hai phiếu hợp lệ.', recommend: 'approved'}); assert.deepEqual([await get(auth), await get(auth, paper)], [200, 200]);
});

test('vòng bật tách người mà không còn ai khác quyết định thì không lập được biên bản; tắt thì lập được', async () => {
  const {ok, call, login, db} = start(), both = await login('haivaitro'), r = db.cases[6]!.rounds[0]!, at = `/rounds/${r.id}/minutes`, body = {version: r.version, reviewIds: r.assignments.filter(x => x.review && !x.review.excluded).map(x => x.review!.id), summary: 'Hai phiếu đủ để kết luận.', recommend: 'approved'}; db.people.find(p => p.login?.startsWith('thamquyen'))!.status = 'suspended';
  r.rules = {...r.rules, separateMinutesDecision: true}; assert.deepEqual((await call(both, 'POST', at, body)).body.fields, [{path: 'actor', code: 'no_decider_left'}]); r.rules = {...r.rules, separateMinutesDecision: false}; assert.equal((await ok(both, 'POST', at, body)).state, 'minuted');
});

test('gửi lại cùng khóa thì nhận bản ghi ở trạng thái hiện tại; thông báo không nêu mã hồ sơ của chính mình', async () => {
  const {ok, login, db} = start(), coord = await login('dieuphoi'), url = '/cases/' + uid('case', 1), body = {version: 1}, first = await ok(coord, 'POST', url + '/start-review', body, 'khoa-doc-lai'); await ok(coord, 'POST', url + '/set-handler', {version: first.version, handlerId: coord.id, urgent: true});
  const again = await ok(coord, 'POST', url + '/start-review', body, 'khoa-doc-lai'); assert.deepEqual([again.version, again.urgent, again.id], [first.version + 1, true, first.id]);
  const code = db.cases[3]!.code, both = await login('haivaitro'); assert.ok((await ok(coord, 'GET', '/notifications')).items.some((x: {code: string}) => x.code === code)); assert.ok(!(await ok(both, 'GET', '/notifications')).items.some((x: {code: string}) => x.code === code));
  assert.ok(!(await ok(await login('chuyengia4'), 'GET', '/notifications')).items.some((x: {code: string}) => x.code === db.cases[5]!.code));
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
  const seen = {summary: 'Hai chuyên gia cùng khuyến nghị chấp thuận.', recommend: 'approved'}, ids: string[] = [];
  for (const [i, name] of ['chuyengia1', 'chuyengia2'].entries()) {
    const e = await login(name), at = '/my/assignments/' + r.assignments[i].id; assert.equal((await call(e, 'GET', url)).status, 403);
    let m = await ok(e, 'POST', at + '/accept', {version: 1, noConflict: true}); const sheet = {scores: m.criteria.map((k: {id: string}) => ({criterion: k.id, score: 4, reason: 'Có cơ sở và nêu rõ cách kiểm chứng.'})), recommend: 'approved', comment: '', caseVersion: m.caseVersion, rulesId: m.rulesId};
    for (const [old, path] of [[{caseVersion: m.caseVersion + 1}, 'caseVersion'], [{rulesId: uid('other', 999)}, 'rulesId']] as const) assert.deepEqual(stale(await call(e, 'POST', at + '/submit', {version: m.version, ...sheet, ...old})), ['version_conflict', 'body/' + path, 'stale']);
    m = await ok(e, 'POST', at + '/submit', {version: m.version, ...sheet}); assert.equal(m.review.total, 80); assert.ok(m.live && m.content && m.actions.length === 0, 'nộp rồi vẫn xem được bản hồ sơ, không sửa được'); assert.equal((await call(e, 'POST', at + '/submit', {version: m.version, ...sheet})).body.code, 'state_conflict');
  }
  r = (await ok(coord, 'GET', url + '/rounds')).items[0]; ids.push(...(await ok(coord, 'GET', `/rounds/${r.id}/reviews`)).items.map((x: {id: string}) => x.id));
  for (const reviewIds of [[], ids.slice(1), [...ids, uid('other', 1)]]) assert.deepEqual(stale(await call(coord, 'POST', `/rounds/${r.id}/minutes`, {version: r.version, reviewIds, ...seen})), ['version_conflict', 'body/reviewIds', 'stale']);
  r = await ok(coord, 'POST', `/rounds/${r.id}/minutes`, {version: r.version, reviewIds: ids.toReversed(), ...seen}); assert.equal(r.state, 'minuted');
  assert.equal((await ok(auth, 'GET', `/rounds/${r.id}/reviews`)).average, 80);
  /* Trả lại rồi lập biên bản mới: trang có phiên bản vòng mới nhưng còn hiện biên bản cũ thì không ký, không trả lại được. */
  const top = async () => (await ok(auth, 'GET', `/rounds/${r.id}/minutes`)).items[0].id as string, first = await top(), decide = {outcome: 'approved', ref: 'QD-THU-01', reason: 'Thống nhất với biên bản thẩm định.', authorNote: ''};
  r = await ok(auth, 'POST', `/rounds/${r.id}/return-minutes`, {version: r.version, minutesId: first, reason: 'Ghi rõ hơn căn cứ kết luận.'}); r = await ok(coord, 'POST', `/rounds/${r.id}/minutes`, {version: r.version, reviewIds: ids, ...seen}); const second = await top(); assert.notEqual(second, first);
  for (const [path, body] of [['decision', decide], ['return-minutes', {reason: 'Ghi rõ hơn căn cứ kết luận.'}]] as const) { assert.deepEqual(stale(await call(auth, 'POST', `/rounds/${r.id}/${path}`, {version: r.version, minutesId: first, ...body})), ['version_conflict', 'body/minutesId', 'stale']); assert.equal((await call(auth, 'POST', `/rounds/${r.id}/${path}`, {version: r.version, ...body})).body.code, 'invalid_request'); }
  r = await ok(auth, 'POST', `/rounds/${r.id}/decision`, {version: r.version, minutesId: second, outcome: 'approved', ref: 'QD-THU-01', reason: 'Thống nhất với biên bản thẩm định.', authorNote: ''}); assert.equal(r.state, 'decided');
  assert.equal((await ok(coord, 'GET', url)).status, 'decided');
});

test('phạm vi đơn vị, một người làm hai bước, cài đặt tách người, gửi lặp', async () => {
  const {ok, call, login, db} = start(), other = await login('donvikhac'), both = await login('haivaitro'), coord = await login('dieuphoi');
  assert.deepEqual(new Set((await ok(other, 'GET', '/cases')).items.map((x: {unit: {id: string}}) => x.unit.id)), new Set([uid('unit', 2)])); assert.equal((await call(other, 'GET', '/cases/' + uid('case', 1))).status, 404);
  const c = db.cases[7]!, r = c.rounds[0]!, decision = {minutesId: r.minutes[0]!.id, outcome: 'approved', ref: 'X', reason: 'Thống nhất với biên bản.', authorNote: ''}; r.minutes[0]!.by = both.id;
  r.rules = {...r.rules, separateMinutesDecision: true}; assert.ok(!(await ok(both, 'GET', `/cases/${c.id}/rounds`)).items[0].actions.includes('decision.create')); assert.deepEqual((await call(both, 'POST', `/rounds/${r.id}/decision`, {version: r.version, ...decision})).body.fields, [{path: 'actor', code: 'same_person'}]);
  r.rules = {...r.rules, separateMinutesDecision: false}; const v = await ok(both, 'POST', `/rounds/${r.id}/decision`, {version: r.version, ...decision}); assert.equal(v.decision.samePerson, true); assert.deepEqual((await ok(both, 'GET', `/cases/${c.id}/audit`)).items.find((x: {action: string}) => x.action === 'decision.create').fields, ['same_person']);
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

test('cán bộ cấp tài khoản cho chuyên gia: mật khẩu trả một lần, cấp lại thì phiên cũ chết, khóa và mở', async () => {
  const {ok, call, login} = start(), coord = await login('dieuphoi'), at = '/experts/' + uid('expert', 6); let e = await ok(coord, 'GET', at); assert.deepEqual([e.account, e.login], ['none', null]);
  assert.equal((await call(coord, 'POST', at + '/account', {version: e.version, login: '0912.000.002'})).body.code, 'duplicate'); assert.equal((await call(coord, 'POST', at + '/account', {version: e.version, login: 'Tên có dấu'})).body.code, 'rule_failed');
  const body = {version: e.version, login: ' Hoa.Le '}, made = await ok(coord, 'POST', at + '/account', body, 'khoa-tao-tk'); assert.equal(made.login, 'hoa.le'); assert.match(made.password, /^[b-z2-9]{4}-[b-z2-9]{4}-[b-z2-9]{4}$/); assert.equal((await ok(coord, 'POST', at + '/account', body, 'khoa-tao-tk')).password, null);
  const sign = async () => { const r = await call(null, 'POST', '/auth/login', {login: 'HOA.LE', password: 'x'}); return {status: r.status, who: {cookie: r.cookie, id: r.body.id}, mfa: r.body.mfa}; }, first = await sign(); assert.deepEqual([first.status, first.mfa], [200, 'ok']);
  const again = await ok(coord, 'POST', at + '/account/password', {version: made.expert.version, login: null}); assert.ok(again.password && again.password !== made.password); assert.equal(again.expert.password.how, 'reissued'); assert.equal((await call(first.who, 'GET', '/me')).status, 401);
  e = await ok(coord, 'POST', at + '/account/suspend', {version: again.expert.version}); assert.equal(e.account, 'suspended'); assert.equal((await sign()).status, 401); await ok(coord, 'POST', at + '/account/restore', {version: e.version}); assert.equal((await sign()).status, 200);
});

test('hồ sơ của chính cán bộ thì own_case và không có trong danh sách; hồ sơ 3 báo version_conflict ở lần ghi đầu', async () => {
  const {ok, call, login} = start(), both = await login('haivaitro'), coord = await login('dieuphoi'), mine = '/cases/' + uid('case', 4);
  assert.ok(!(await ok(both, 'GET', '/cases?limit=100')).items.some((x: {id: string}) => x.id === uid('case', 4))); assert.equal((await call(both, 'GET', mine)).body.code, 'own_case'); assert.equal((await call(both, 'POST', mine + '/notes', {text: 'x'})).body.code, 'own_case'); assert.equal((await call(coord, 'GET', mine)).status, 200);
  const url = '/cases/' + uid('case', 3), c = await ok(coord, 'GET', url), go = (version: number) => call(coord, 'POST', url + '/extend-due', {version, days: 2, reason: 'Chờ thêm số liệu khảo sát.'}), late = await go(c.version); assert.deepEqual([late.body.code, late.body.currentVersion], ['version_conflict', c.version + 1]); assert.equal((await go(c.version + 1)).status, 200);
});

test('liên hệ và tài khoản chuyên gia chỉ hiện cho người quản lý chuyên gia', async () => {
  const {ok, login} = start(), shown = async (who: string, url = '/experts') => { const x = await ok(await login(who), 'GET', url), list = x.items ?? [x]; return list.some((e: Record<string, unknown>) => ['email', 'phone', 'login', 'password', 'account'].some(k => e[k] !== null)); };
  assert.deepEqual([await shown('dieuphoi'), await shown('donvikhac'), await shown('thamquyen')], [true, false, false]); assert.ok((await ok(await login('donvikhac'), 'GET', '/experts')).items.every((e: {name: string; status: string}) => e.name && e.status), 'vẫn đủ để phân công');
});
test('chuyên gia không nhận được tên cán bộ cấp mật khẩu, phiên đăng nhập, lý do tạm ngừng hay việc phiếu bị loại', async () => {
  const {ok, login, db} = start(), who = await login('chuyengia1'), me = db.people.find(p => p.id === who.id)!, mark = 'DAU-NOI-BO', boss = db.people.find(p => p.roles.includes('coordinator'))!; boss.name = mark; me.password = {how: 'issued', by: boss.id, at: new Date().toISOString()};
  const e = db.experts.find(x => x.id === me.expertId)!, a = db.cases.flatMap(c => c.rounds).flatMap(r => r.assignments).find(x => x.expertId === e.id && x.review)!; a.review!.signedIn = {at: new Date().toISOString(), password: me.password}; a.review!.excluded = {reason: mark, by: boss.id, at: new Date().toISOString()}; Object.assign(e, {status: 'paused', pausedBy: 'staff', pauseReason: mark});
  const mine = await ok(who, 'GET', '/my/availability'), one = await ok(who, 'GET', '/my/assignments/' + a.id); assert.deepEqual(Object.keys(mine).sort(), ['id', 'openAssignments', 'pausedBy', 'status', 'version']); assert.ok(one.review); assert.ok(!('signedIn' in one.review || 'excluded' in one.review));
  assert.ok(!JSON.stringify([mine, one, await ok(who, 'GET', '/my/assignments'), await ok(who, 'GET', '/me')]).includes(mark));
});
test('chuyên gia đọc quy tắc không thấy người ban hành; thông báo chỉ về phân công của chính mình', async () => {
  const {ok, login, db} = start(), auth = await login('thamquyen'), coord = await login('dieuphoi'), one = await login('chuyengia2'), old = await ok(auth, 'GET', '/rules'), boss = db.people.find(p => p.id === auth.id)!;
  const made = await ok(auth, 'POST', '/rules', {basedOn: old.n, criteria: old.criteria, minReviews: 1, separateMinutesDecision: false, sla: old.sla}); assert.equal(made.by.name, boss.name); assert.equal((await ok(coord, 'GET', '/rules')).by.name, boss.name);
  const seen = [await ok(one, 'GET', '/rules'), ...(await ok(one, 'GET', '/rules/history')).items]; assert.equal(seen.length, 3); assert.ok(seen.every(r => r.by === null && r.criteria.length)); assert.ok(!JSON.stringify(seen).includes(boss.name)); assert.equal(db.rules.at(-1)!.by!.name, boss.name, 'dữ liệu gốc không đổi');
  /* Chuyên gia 2 đã nộp, chuyên gia 1 chưa: loại phiếu của 2, thu hồi người khác. */
  const mine = db.people.find(p => p.id === one.id)!.expertId!, c = db.cases[5]!, r = c.rounds.at(-1)!, before = (await ok(one, 'GET', '/notifications?limit=100')).items; r.rules = {...r.rules, minReviews: 1};
  await ok(coord, 'POST', `/reviews/${r.assignments.find(a => a.expertId === mine)!.review!.id}/exclude`, {version: r.version, reason: 'Phát hiện quan hệ với nhóm tác giả.'}); const other = r.assignments.find(a => a.expertId !== mine && ['pending', 'accepted'].includes(a.state))!; await ok(coord, 'POST', `/assignments/${other.id}/withdraw`, {version: r.version, reason: 'Không còn thời gian chấm hồ sơ.'});
  const after = (await ok(one, 'GET', '/notifications?limit=100')).items; assert.deepEqual(after, before, 'loại phiếu và thu hồi người khác không để lại dấu'); assert.ok(after.length > 0 && after.every((n: {event: string; caseId: null}) => (EXPERT_EVENTS as readonly string[]).includes(n.event) && n.caseId === null));
  const items = (await ok(await login('chuyengia1'), 'GET', '/notifications?limit=100')).items.filter((n: {event: string}) => n.event === 'assignment.withdraw'); assert.deepEqual(items.map((n: {code: string}) => n.code), [c.code], 'người bị thu hồi thì được báo');
  /* ID phân công bắt đầu bằng ký tự nào thì hai thông báo vẫn khác ID, và ID không đổi giữa hai lần đọc. */
  for (const first of '0123456789abcdef') { other.id = first + other.id.slice(1); const read = async () => (await ok(await login('chuyengia1'), 'GET', '/notifications?limit=100')).items.map((n: {id: string}) => n.id) as string[], ids = await read(); assert.ok(ids.includes(other.id)); assert.equal(new Set(ids).size, ids.length, first); assert.deepEqual(await read(), ids); }
  assert.ok((await ok(coord, 'GET', '/notifications?limit=100')).items.some((n: {event: string}) => n.event === 'review.exclude'), 'cán bộ vẫn nhận');
});
test('quét mọi route chuyên gia đọc được: không có tên cán bộ, tên chuyên gia khác hay chữ nội bộ', async () => {
  const {call, ok, login, db} = start(), mark = 'NOIBO', auth = await login('thamquyen'), who = ['chuyengia1', 'chuyengia2', 'chuyengia3', 'chuyengia4'], people = await Promise.all(who.map(login)), id = (w: {id: string}) => db.people.find(p => p.id === w.id)!.expertId!;
  for (const p of db.people) if (!p.expertId) p.name = mark + ' cán bộ'; for (const e of db.experts) { e.name = mark + ' ' + e.id; e.pauseReason = mark; }
  for (const c of db.cases) { for (const n of c.notes) n.text = mark; for (const r of c.rounds) { for (const m of r.minutes) { m.summary = mark; if (m.returned) m.returned.reason = mark; } if (r.decision) r.decision.reason = mark; for (const a of r.assignments) if (a.review) { a.review.excluded = {reason: mark, by: auth.id, at: new Date().toISOString()}; a.review.signedIn = {at: new Date().toISOString(), password: {how: 'issued', by: auth.id, at: new Date().toISOString()}}; } } }
  const now = await ok(auth, 'GET', '/rules'); await ok(auth, 'POST', '/rules', {basedOn: now.n, criteria: now.criteria, minReviews: 2, separateMinutesDecision: false, sla: now.sla});
  const reads = Object.values(STAFF).filter(r => r.method === 'GET' && !('download' in r) && (r.access === 'public' || r.access === 'pre_mfa' || (permissionsOf({roles: ['expert']} as never) as string[]).includes(r.access))); assert.ok(reads.length >= 8, String(reads.length));
  for (const w of people) for (const r of reads) for (const url of r.path.includes('{id}') ? db.cases.flatMap(c => c.rounds.flatMap(x => x.assignments)).filter(a => a.expertId === id(w)).map(a => r.path.replace('{id}', a.id)) : [r.path]) {
    const text = JSON.stringify((await call(w, 'GET', url)).body).replaceAll(mark + ' ' + id(w), ''); assert.ok(!text.includes(mark), url + ' lộ chữ nội bộ: ' + text.slice(Math.max(0, text.indexOf(mark) - 80), text.indexOf(mark) + 60)); for (const o of db.experts) if (o.id !== id(w)) assert.ok(!text.includes(o.id), url + ' lộ chuyên gia khác');
  }
});
test('việc của tôi: máy chủ tính theo quyền; người có thẩm quyền chỉ thấy vòng đã có biên bản', async () => {
  const {ok, login, db} = start(), mine = async (who: string) => { const w = await login(who), rows = (await ok(w, 'GET', '/cases?limit=100&mine=true')).items as {code: string; status: string; round: {state: string; ready: boolean} | null; handler: {id: string} | null}[]; assert.equal((await ok(w, 'GET', '/cases/counts?mine=true')).total, rows.length, who); return {w, rows}; };
  const a = await mine('thamquyen'); assert.ok(a.rows.length && a.rows.every(c => c.round?.state === 'minuted')); const c = await mine('dieuphoi'); assert.ok(c.rows.length && c.rows.every(x => x.round?.state !== 'minuted' && !['supplement', 'followup', 'closed'].includes(x.status))); assert.ok(c.rows.some(x => x.round?.ready), 'đủ phiếu thì chờ lập biên bản');
  const both = await mine('haivaitro'); assert.ok(both.rows.some(x => x.round?.state === 'minuted') && both.rows.some(x => x.status === 'received'));
  /* Có người khác phụ trách thì thôi là việc của mình. */
  const row = db.cases.find(x => x.status === 'received')!; row.handlerId = both.w.id; assert.ok(!(await mine('dieuphoi')).rows.some(x => x.code === row.code)); assert.ok((await mine('haivaitro')).rows.some(x => x.code === row.code));
  /* Vòng bật tách người: người đã lập biên bản không quyết định được nên cũng không phải việc của họ. */
  const m = db.cases.find(x => x.rounds.at(-1)?.state === 'minuted')!, r = m.rounds.at(-1)!; r.rules = {...r.rules, separateMinutesDecision: true}; r.minutes.at(-1)!.by = both.w.id; assert.ok(!(await mine('haivaitro')).rows.some(x => x.code === m.code)); assert.ok((await mine('thamquyen')).rows.some(x => x.code === m.code));
});
test('nơi liên hệ hỗ trợ: ai cũng đọc được, chỉ người có thẩm quyền ở trung tâm sửa được, có hiệu lực ngay', async () => {
  const {ok, call, login, db} = start(), auth = await login('thamquyen'), now = await ok(null, 'GET', '/support'); assert.ok(now.name && now.phone); const body = {version: now.version, name: 'Tổ chuyên gia', phone: '+84 238 1111 222', email: null};
  for (const who of ['dieuphoi', 'chuyengia1', 'kythuat', 'donvikhac']) assert.equal((await call(await login(who), 'PUT', '/support', body)).body.code, 'forbidden', who);
  await ok(auth, 'PUT', '/support', body); assert.deepEqual(await ok(null, 'GET', '/support'), {name: 'Tổ chuyên gia', phone: '02381111222', email: null, version: now.version + 1}); assert.equal((await call(auth, 'PUT', '/support', body)).body.code, 'version_conflict'); assert.equal(db.log[0]!.action, 'support.update');
});
