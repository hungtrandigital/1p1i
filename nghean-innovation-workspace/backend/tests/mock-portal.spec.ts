import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CASE_FIELDS} from '../contracts/catalog.ts';
import {PORTAL} from '../contracts/portal.ts';
import {CASE_STATES} from '../contracts/states.ts';
import {readConfig} from '../core/config.ts';
import {uid} from '../mock/data.ts';
import {createPortalMock, TOKENS} from '../mock/portal.ts';
import {listed} from './listed.ts';

const origin = 'http://localhost:5174', config = readConfig({APP: 'portal', PORTAL_URL: origin, PORTAL_DATABASE_URL: 'x', LOG_LEVEL: 'silent'}), token = (t: string) => t + '-0001';
type Who = {cookie: string; id: string} | null;
const start = (scanMs = 0) => {
  const {app, db, handlers} = createPortalMock(config, undefined, scanMs); let n = 0;
  const call = async (who: Who, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, body?: unknown, key = 'khoa-thu-' + ++n) => {
    const raw = Buffer.isBuffer(body), r = await app.inject({method, url: '/api/v1' + url, headers: {host: 'localhost:5174', ...(method !== 'GET' && {origin, 'idempotency-key': key}), ...(body !== undefined && {'content-type': raw ? 'application/octet-stream' : 'application/json'}), ...(who && {cookie: who.cookie, 'x-account': who.id})}, ...(body !== undefined && {payload: raw ? body : JSON.stringify(body)})});
    listed('portal', PORTAL, method, url, r);
    return {status: r.statusCode, body: r.headers['content-type']?.toString().includes('json') && r.body ? r.json() : r.body, cookie: String(r.headers['set-cookie'] ?? '').split(';')[0]!};
  };
  const ok = async (...a: Parameters<typeof call>) => { const r = await call(...a); assert.ok(r.status < 300, a[2] + ' ' + r.status + ' ' + JSON.stringify(r.body)); return r.body; };
  const login = async (name: string) => { const r = await call(null, 'POST', '/auth/login', {email: name + '@Example.test', password: 'bat-ky'}); assert.equal(r.status, 200, name); return {cookie: r.cookie, id: r.body.id as string}; };
  const code = async (...a: Parameters<typeof call>) => { const r = await call(...a); return r.status < 300 ? 'ok' : r.body.code + (r.body.fields ? ' ' + r.body.fields.map((f: {path: string; code: string}) => f.path + ':' + f.code).join(',') : ''); };
  return {db, handlers, call, ok, login, code};
};
const full = Object.fromEntries(Object.keys(CASE_FIELDS).map(k => [k, 'Nội dung ' + k]));

test('đủ mọi route; mọi route đọc trả đúng hợp đồng, có hồ sơ ở mọi bước', async () => {
  const {db, handlers, call, login} = start(), served = new Set<string>(); assert.deepEqual(Object.keys(PORTAL).filter(k => !(k in handlers)), []);
  for (const who of [null, await login('tacgia1'), await login('tacgia2'), await login('tacgia3')]) for (const [name, r] of Object.entries(PORTAL)) if (r.method === 'GET' && name !== 'downloadFile') {
    const ids = !r.path.includes('{id}') ? [''] : (r.path.startsWith('/cases') ? db.cases : db.problems).map(x => x.id);
    for (const id of ids) { const x = await call(who, 'GET', r.path.replace('{id}', id).replace('{n}', '1')); assert.ok([200, 401, 404].includes(x.status), name + ' ' + x.status + ' ' + JSON.stringify(x.body)); if (x.status === 200) served.add(name); }
  }
  assert.deepEqual(Object.entries(PORTAL).filter(([k, r]) => r.method === 'GET' && k !== 'downloadFile' && !served.has(k)), []); assert.deepEqual(new Set(db.cases.map(c => c.status)), new Set(Object.keys(CASE_STATES)));
});
test('khách không thấy bài dành cho người đã đăng nhập, bài hết hạn không nhận hồ sơ', async () => {
  const {ok, login, code} = start(), who = await login('tacgia1'); assert.equal((await ok(null, 'GET', '/problems')).items.length, 2); assert.equal((await ok(who, 'GET', '/problems')).items.length, 3); assert.equal(await code(null, 'GET', '/problems/' + uid('problem', 3)), 'not_found'); assert.equal(await code(who, 'GET', '/problems/' + uid('problem', 5)), 'not_found');
  assert.deepEqual((await ok(null, 'GET', '/problems?open=true')).items.map((p: {id: string}) => p.id), [uid('problem', 1)]); assert.equal(await code(who, 'POST', '/cases', {problemId: uid('problem', 2), title: 'x'}), 'rule_failed body/problemId:closed');
});
test('soạn, thêm tệp, gửi, sửa rồi gửi lại, rút', async () => {
  const {db, call, ok, login, code} = start(40), who = await login('tacgia1'), made = await ok(who, 'POST', '/cases', {problemId: uid('problem', 1), title: 'Thử'}, 'khoa-tao-01'), at = '/cases/' + made.id; assert.equal((await ok(who, 'POST', '/cases', {problemId: uid('problem', 1), title: 'Thử'}, 'khoa-tao-01')).id, made.id);
  assert.match(await code(who, 'POST', at + '/submit', {version: 1, draftVersion: 1, fileIds: []}), /^rule_failed content\/problem:required/); const saved = await ok(who, 'PUT', at + '/draft', {version: 1, content: full}); assert.equal(saved.draft.version, 2); assert.equal(await code(who, 'PUT', at + '/draft', {version: 1, content: full}), 'version_conflict');
  const f = await ok(who, 'POST', at + '/files?name=ban-ve.pdf', Buffer.from('%PDF')); assert.equal(f.scan, 'pending'); assert.equal(await code(who, 'POST', at + '/files?name=chay.exe', Buffer.from('x')), 'unsupported_type'); assert.equal(await code(who, 'POST', at + '/submit', {version: 1, draftVersion: 2, fileIds: [f.id]}), `rule_failed files/${f.id}:scan_pending`); await new Promise(r => setTimeout(r, 60));
  const bad = await ok(who, 'POST', at + '/files?name=virus.pdf', Buffer.from('x')); await new Promise(r => setTimeout(r, 60)); assert.equal(await code(who, 'POST', at + '/submit', {version: 1, draftVersion: 2, fileIds: [f.id, bad.id]}), `rule_failed files/${bad.id}:scan_infected`); assert.equal(await code(who, 'POST', at + '/submit', {version: 1, draftVersion: 2, fileIds: [f.id]}), 'version_conflict body/fileIds:stale', 'tệp thành viên khác vừa thêm'); await ok(who, 'DELETE', at + '/files/' + bad.id);
  const sent = await ok(who, 'POST', at + '/submit', {version: 1, draftVersion: 2, fileIds: [f.id]}); assert.deepEqual([sent.status, /^SK-\d{4}-0012$/.test(sent.code), sent.versions.length], ['received', true, 1]); assert.equal((await ok(who, 'GET', at + '/versions/1')).files.length, 1); assert.equal(await ok(who, 'GET', '/files/' + f.id + '/content'), '%PDF');
  assert.equal((await ok(who, 'POST', at + '/submit', {version: 2, draftVersion: 2, fileIds: [f.id]})).versions.length, 2); assert.equal(await code(who, 'DELETE', at + '?version=3'), 'state_conflict'); const out = await ok(who, 'POST', at + '/withdraw', {version: 3, reason: 'Không làm tiếp nữa.'}); assert.deepEqual([out.status, out.draft], ['closed', null]);
  const back = uid('case', 4); assert.equal((await ok(who, 'GET', '/cases/' + back)).supplement.message.length > 0, true); const d = (await ok(who, 'GET', '/cases/' + back)).draft; await ok(who, 'PUT', `/cases/${back}/draft`, {version: d.version, content: {...d.content, outcome: 'Đo được'}}); assert.equal((await ok(who, 'POST', `/cases/${back}/submit`, {version: 1, draftVersion: 2, fileIds: d.files.map((x: {id: string}) => x.id)})).status, 'review');
  assert.equal(await code(who, 'POST', `/cases/${uid('case', 8)}/withdraw`, {version: 1, reason: 'Không làm tiếp nữa.'}), 'state_conflict', 'đã có biên bản'); assert.ok(!(await ok(who, 'GET', '/cases/' + uid('case', 8))).actions.includes('case.withdraw'));
  assert.equal(await code(who, 'DELETE', `/cases/${uid('case', 12)}?version=1`), 'ok'); assert.ok(!db.cases.some(c => c.id === uid('case', 12))); assert.equal((await call(null, 'GET', '/cases')).status, 401);
});
test('nhóm: mời, nhận lời, chuyển người đứng tên; thành viên không gửi được', async () => {
  const {ok, login, code} = start(), a = await login('tacgia1'), b = await login('tacgia2'), c = await login('tacgia3'), at = '/cases/' + uid('case', 12); assert.equal(await code(c, 'GET', at), 'not_found'); assert.equal(await code(c, 'POST', '/member-invites/accept', {token: 'ma-khong-dung-0000000'}), 'token_invalid');
  const joined = await ok(c, 'POST', '/member-invites/accept', {token: token(TOKENS.member)}); assert.deepEqual([joined.id, joined.role], [uid('case', 12), 'member']); assert.ok(!joined.actions.includes('case.submit')); assert.equal(await code(c, 'POST', at + '/submit', {version: 2, draftVersion: 1, fileIds: []}), 'not_found'); assert.equal(await code(a, 'POST', at + '/members', {version: 2, name: 'Hiên', email: 'TacGia3@example.test'}), 'duplicate body/email:duplicate');
  assert.equal(await code(a, 'PUT', at + '/draft', {version: 1, content: full}), 'version_conflict', 'đồng đội vừa lưu trước'); assert.equal(await code(a, 'PUT', at + '/draft', {version: 2, content: full}), 'ok');
  const lead = '/cases/' + uid('case', 13), seen = await ok(a, 'GET', lead); assert.ok(seen.actions.includes('member.accept_lead')); const mine = await ok(a, 'POST', lead + '/accept-lead', {version: 1}); assert.equal(mine.role, 'lead'); const other = mine.members.find((m: {role: string}) => m.role === 'member'); assert.equal((await ok(b, 'GET', '/notifications?unread=true')).items[0].event, 'member.accept_lead');
  await ok(a, 'POST', lead + '/offer-lead', {version: 2, memberId: other.id}); await ok(a, 'DELETE', `${lead}/members/${other.id}?version=3`); assert.equal(await code(b, 'GET', lead), 'not_found'); assert.equal(await code(a, 'DELETE', `${lead}/members/${mine.members.find((m: {role: string}) => m.role === 'lead').id}?version=4`), 'rule_failed params/memberId:lead');
});
test('tài khoản: đăng ký, xác minh, sai mật khẩu, sửa, xóa; đề xuất bài toán và gửi bổ sung', async () => {
  const {ok, call, login, code} = start(), reg = {email: 'Moi@example.test', password: 'mat-khau-thu', name: 'Người Mới', org: '', phone: '+84 912 000 333'}; assert.equal((await call(null, 'POST', '/auth/register', reg)).status, 202); assert.equal((await call(null, 'POST', '/auth/register', reg)).status, 202, 'trùng email vẫn 202');
  const who = await login('moi'), body = {org: 'Tổ dân phố mẫu', contact: 'Người Mới', sector: 'health', area: 'province', content: {title: 'Bài toán mới', summary: 'Hiện trạng', beneficiary: '', kpi: '', data: '', need: '', criteria: ''}}; assert.equal(await code(who, 'POST', '/proposals', body), 'rule_failed account/email:unverified'); await ok(null, 'POST', '/auth/verify-email', {token: token(TOKENS.verify)});
  const me = await ok(who, 'GET', '/me'); assert.deepEqual([me.emailVerified, me.phone], [true, '0912000333']); assert.equal((await ok(who, 'POST', '/proposals', body)).status, 'proposed'); assert.equal(await code(null, 'POST', '/auth/login', {email: 'moi@example.test', password: 'sai'}), 'unauthenticated'); assert.equal(await code(who, 'PUT', '/me', {version: me.version, name: 'A', org: '', phone: 'abcdefghi'}), 'rule_failed body/phone:format'); assert.equal((await ok(who, 'PUT', '/me', {version: me.version, name: 'Tên Khác', org: '', phone: null})).phone, null);
  const a = await login('tacgia1'), p = '/proposals/' + uid('problem', 6), old = await ok(a, 'GET', p); assert.ok(old.request); const done = await ok(a, 'POST', p + '/answer', {...body, version: 1}); assert.deepEqual([done.status, done.request], ['proposed', null]); assert.equal(await code(who, 'GET', p), 'not_found');
  assert.equal(await code(who, 'POST', '/me/erase', {password: 'sai'}), 'rule_failed body/password:wrong'); assert.equal((await call(who, 'POST', '/me/erase', {password: 'mat-khau-thu'})).status, 202); assert.equal((await call(who, 'GET', '/me')).status, 401);
});
