import assert from 'node:assert/strict';
import {test} from 'node:test';
import {sql} from 'kysely';
import {STAFF} from '../contracts/staff.ts';
import {readConfig} from '../core/config.ts';
import {loginName, phone} from '../core/identity.ts';
import {checkPassword, hashPassword, newPassword, spellings} from '../core/password.ts';
import {createRun} from '../core/run.ts';
import {createServer, type Handlers} from '../core/server.ts';
import {authenticator, openSession} from '../core/session.ts';
import {sweep} from '../core/worker.ts';
import type {Tx} from '../db/client.ts';
import {accountsReplays, accountsStaff, expertView} from '../modules/accounts/staff.ts';
import {meStaff} from '../modules/me/staff.ts';
import * as t from './pg.ts';

const site = 'https://staff.example.test', handlers: Handlers<typeof STAFF, Tx> = {...meStaff, ...accountsStaff({staffMfa: 'required'})}, lines: string[] = [];
const app = createServer({config: readConfig({APP: 'staff', STAFF_URL: site, STAFF_DATABASE_URL: 'x', LOG_LEVEL: 'trace', TRUST_PROXY: '1'}), healthy: async () => true, log: {write: (x: string) => { lines.push(x); return true; }} as unknown as NodeJS.WritableStream, authenticate: authenticator(t.staff, 'staff'), run: createRun(t.staff, 'staff', STAFF, handlers, accountsReplays)}, STAFF, handlers);
type Who = {id: string; cookie: string} | null; let n = 0;
const call = async (who: Who, method: 'GET' | 'POST', url: string, body?: object, key = 'khoa-thu-' + ++n, ip = '203.0.113.5') => {
  const r = await app.inject({method, url: '/api/v1' + url, headers: {host: new URL(site).host, origin: site, 'idempotency-key': key, 'x-forwarded-for': ip, ...(who && {cookie: who.cookie, 'x-account': who.id}), ...(body && {'content-type': 'application/json'})}, ...(body && {payload: JSON.stringify(body)})});
  return {status: r.statusCode, body: r.body ? r.json() : null, cookie: String(r.headers['set-cookie'] ?? '').split(';')[0]!};
};
const sign = async (login: string, password: string, ip?: string) => { const r = await call(null, 'POST', '/auth/login', {login, password}, undefined, ip); return {status: r.status, code: r.body.code as string | undefined, me: r.body, who: {id: r.body.id as string, cookie: r.cookie}}; };
async function officer(roles = ['coordinator'], centre = true) { const id = await t.person('officer', roles, await t.unit(centre)), {token} = await t.inTx(t.staff, tx => openSession(tx, 'staff', id)); await sql`UPDATE staff_sessions SET mfa_at = now() WHERE account_id = ${id}`.execute(t.staff); return {id, cookie: '__Host-iw_staff=' + token}; }

test('tên đăng nhập và số điện thoại về một dạng', () => {
  for (const x of ['0912 345 678', '+84 912.345.678', '84912345678', '0084-912-345-678', '+84 (0)912 345 678', '０９１２３４５６７８']) assert.deepEqual(loginName(x), {kind: 'phone', value: '0912345678'}, x);
  assert.equal(phone('+1 202 555 0100'), '+12025550100'); assert.equal(phone('02383 844 000'), '02383844000'); for (const x of ['+84123456', '+841234567890123', '123', '0012', 'abc', '09123456789012']) assert.equal(phone(x), null, x);
  assert.deepEqual(loginName(' Hoa.Le '), {kind: 'name', value: 'hoa.le'}); assert.deepEqual(loginName('Hoa.Le@Example.Test'), {kind: 'email', value: 'hoa.le@example.test'}); for (const x of ['ab', 'hòa', '1abc', 'a b c', 'a@b', '@', 'x'.repeat(31)]) assert.equal(loginName(x), null, x);
});
/* Ký tự vô hình, điều khiển, đảo chiều, nửa cặp thay thế. */
const HIDDEN = [0, 9, 10, 0x1f, 0x7f, 0x85, 0xad, 0x200b, 0x200d, 0x202e, 0x2066, 0x2800, 0x3164, 0xd800, 0xdfff, 0xfeff, 0xfff9, 0xe0041].map(c => String.fromCodePoint(c));
test('tên đăng nhập có ký tự ẩn: từ chối ở đăng nhập, cấp tài khoản, cấp lại; không lỗi máy chủ, không tạo gì', async () => {
  const boss = await officer(), e = await t.expert(null, null), f = await t.expert(null, null), at = (id: string, what: string, version: number, login: string) => call(boss, 'POST', `/experts/${id}/${what}`, {version, login});
  const made = await at(f, 'account', 1, 'an.toan'); assert.equal(made.status, 200); const v = made.body.expert.version, count = async () => (await t.owner.selectFrom('staff_accounts').select('id').execute()).length, before = await count();
  for (const c of HIDDEN) for (const login of [`a${c}b@example.test`, `ab@exa${c}mple.test`, `an.${c}toan`, `${c}an.toan`, `an.toan${c}`, `0912${c}345678`]) {
    const name = JSON.stringify(login); assert.equal(loginName(login), null, name); const all = [await call(null, 'POST', '/auth/login', {login, password: 'mat-khau-sai'}), await at(e, 'account', 1, login), await at(f, 'account/password', v, login)];
    for (const r of all) assert.deepEqual([r.status, r.body.code, r.body.fields[0].path], [400, 'invalid_request', 'body/login'], name);
  }
  assert.equal(await count(), before); assert.equal((await sign('an.toan', made.body.password)).status, 200, 'thử sai kiểu này không khóa tài khoản thật'); assert.equal((await sign(' An.Toan ', made.body.password)).status, 200);
});
test('mật khẩu cấp ra: không ký tự dễ nhầm, bộ gõ tiếng Việt không làm sai, gõ thiếu dấu gạch vẫn nhận', async () => {
  const many = Array.from({length: 2000}, newPassword); assert.equal(new Set(many).size, many.length); for (const p of many) { assert.match(p, /^[b-y2-9]{4}-[b-y2-9]{4}-[b-y2-9]{4}$/); assert.doesNotMatch(p, /[01iloaeuydwz]/); }
  const p = many[0]!, hash = await hashPassword(p); assert.ok(!hash.includes(p)); for (const x of [p, p.replaceAll('-', ''), p.toUpperCase(), p.replaceAll('-', ' ') + ' ']) assert.equal(await checkPassword(x, hash), true, x); assert.equal(await checkPassword(many[1]!, hash), false); assert.equal(await checkPassword(p, null), false);
  assert.deepEqual(spellings('Mật khẩu tự đặt'), ['Mật khẩu tự đặt']);
});

test('cấp tài khoản, đăng nhập, cấp lại, khóa, mở; mật khẩu không nằm ở đâu ngoài phản hồi đầu tiên', async () => {
  const boss = await officer(), e = await t.expert(null, null), at = '/experts/' + e + '/account', body = {version: 1, login: '+84 912 000 111'}, made = await call(boss, 'POST', at, body, 'khoa-cap-01'); assert.equal(made.status, 200, JSON.stringify(made.body));
  const first = made.body.password as string; assert.deepEqual([made.body.login, made.body.expert.account, made.body.expert.password.how, made.body.expert.password.by.id], ['0912000111', 'linked', 'issued', boss.id]);
  const again = await call(boss, 'POST', at, body, 'khoa-cap-01'); assert.deepEqual([again.status, again.body.password, again.body.login], [200, null, '0912000111']); assert.equal((await call(boss, 'POST', at, {version: 2, login: 'khac'})).body.code, 'duplicate');
  const s = await sign('0912.000.111', first.replaceAll('-', '')); assert.deepEqual([s.status, s.me.mfa, s.me.email, s.me.expertId], [200, 'ok', null, e]); assert.equal((await call(s.who, 'GET', '/me')).status, 200); assert.equal((await call(s.who, 'POST', at, {version: 2, login: 'x.y.z'})).body.code, 'forbidden');
  const next = await call(boss, 'POST', at + '/password', {version: 2, login: 'Hoa.Le'}), second = next.body.password as string; assert.equal(next.body.login, 'hoa.le'); assert.equal((await call(s.who, 'GET', '/me')).status, 401, 'phiên cũ chết ngay'); assert.equal((await sign('hoa.le', first)).status, 401); assert.equal((await sign('0912000111', second)).status, 401); const s2 = await sign('HOA.LE', second); assert.equal(s2.status, 200);
  /* Tự đổi mật khẩu: tùy chọn, đăng xuất nơi khác, giữ phiên này. */
  const s3 = await sign('hoa.le', second); assert.deepEqual((await call(s3.who, 'POST', '/me/password', {current: 'sai', next: 'mat khau moi 1'})).body.fields, [{path: 'body/current', code: 'wrong'}]); assert.equal((await call(s3.who, 'POST', '/me/password', {current: second, next: 'mat khau moi 1'})).status, 204); assert.deepEqual([(await call(s2.who, 'GET', '/me')).status, (await call(s3.who, 'GET', '/me')).status], [401, 200]);
  const off = await call(boss, 'POST', at + '/suspend', {version: 3}); assert.equal(off.body.account, 'suspended'); assert.deepEqual(off.body.actions, ['updateExpert', 'pauseExpert', 'reissueExpertPassword', 'restoreExpertAccount', 'unlinkExpert']); assert.equal((await call(s3.who, 'GET', '/me')).body.code, 'account_suspended'); assert.deepEqual([(await sign('hoa.le', 'mat khau moi 1')).code, (await sign('hoa.le', 'sai')).code], ['account_suspended', 'unauthenticated'], 'chỉ người biết đúng mật khẩu mới biết tài khoản bị khóa'); assert.equal((await call(boss, 'POST', at + '/suspend', {version: 4})).body.code, 'state_conflict'); assert.equal((await call(boss, 'POST', at + '/restore', {version: 4})).body.account, 'linked'); assert.equal((await call(s3.who, 'GET', '/me')).body.code, 'unauthenticated', 'mở lại thì phiên cũ không sống lại'); assert.equal((await sign('hoa.le', 'mat khau moi 1')).status, 200);
  const log = await t.staff.selectFrom('audit_log').select(['action', 'staff_account_id']).where('subject_id', 'in', [e, s.who.id]).orderBy('id').execute(); assert.deepEqual(log.map(x => x.action), ['expert.account_create', 'expert.password_reissue', 'me.password_change', 'expert.account_suspend', 'expert.account_restore']); assert.ok(log.every(x => x.staff_account_id === (x.action.startsWith('me.') ? s.who.id : boss.id)));
  const cols = (await sql<{s: string; n: string; c: string}>`SELECT table_schema s, table_name n, column_name c FROM information_schema.columns JOIN information_schema.tables USING (table_schema, table_name) WHERE table_schema IN ('public', 'pgboss') AND table_type = 'BASE TABLE'`.execute(t.owner)).rows;
  for (const p of [first, second, 'mat khau moi 1']) { for (const x of cols) assert.equal((await sql`SELECT 1 FROM ${sql.table(x.s + '.' + x.n)} WHERE ${sql.ref(x.c)}::text ILIKE ${'%' + p + '%'} LIMIT 1`.execute(t.owner)).rows.length, 0, x.n + '.' + x.c); assert.ok(!lines.some(l => l.includes(p)), 'log'); } assert.ok(lines.length);
});

test('ai cấp được, trùng tên, và một email không thuộc hai tài khoản', async () => {
  const boss = await officer(), e = await t.expert(null, null), make = (who: Who, login: string, id = e, version = 1) => call(who, 'POST', `/experts/${id}/account`, {version, login}).then(r => r.status < 300 ? 'ok' : r.body.code + (r.body.fields ? ' ' + r.body.fields[0].path : ''));
  assert.equal(await make(await officer(['authority']), 'ai.do'), 'forbidden'); assert.equal(await make(await officer(['coordinator'], false), 'ai.do'), 'forbidden', 'chỉ cán bộ trung tâm'); assert.equal(await make(null, 'ai.do'), 'unauthenticated');
  assert.equal(await make(boss, 'có dấu'), 'rule_failed body/login'); assert.equal(await make(boss, 'ai.do', e, 9), 'version_conflict'); const staffMail = (await t.staff.selectFrom('staff_accounts').select('email').where('id', '=', boss.id).executeTakeFirstOrThrow()).email!; assert.equal(await make(boss, staffMail.toUpperCase()), 'duplicate body/login'); assert.equal(await make(boss, 'ten.rieng', await t.expert(null, staffMail)), 'duplicate email', 'cán bộ không thể đồng thời là chuyên gia');
  const f = await t.expert(null, null), race = await Promise.all([make(boss, 'cung.ten'), make(boss, 'CUNG.TEN', f)]); assert.deepEqual(race.sort(), ['duplicate body/login', 'ok']);
  const put = (v: object) => t.code(t.staff.insertInto('staff_accounts').values({kind: 'expert', name: 'x', status: 'active', ...v}).execute()); assert.equal(await put({login: 'a@example.test'}), '23514', 'login là email thì phải ghi cả email'); assert.equal(await put({login: null}), '23514'); assert.equal(await put({login: 'Chữ Hoa'}), '23514');
  assert.equal(await t.code(t.staff.insertInto('staff_accounts').values({kind: 'tech', name: 'x', login: 'kythuat', status: 'active'}).execute()), '23514', 'cán bộ, quản trị phải có email');
});

test('đăng nhập sai: đếm theo tài khoản và theo địa chỉ, cấp lại thì mở; không lộ tên có thật', async () => {
  const boss = await officer(), e = await t.expert(null, null), {password} = (await call(boss, 'POST', `/experts/${e}/account`, {version: 1, login: 'dem.sai'})).body; for (let i = 0; i < 10; i++) assert.equal((await sign('dem.sai', 'sai', '198.51.100.' + i)).code, 'unauthenticated'); assert.equal((await sign('dem.sai', password, '198.51.100.99')).code, 'too_many', 'đúng mật khẩu cũng phải chờ');
  const next = await call(boss, 'POST', `/experts/${e}/account/password`, {version: 2, login: null}); assert.equal((await sign('dem.sai', next.body.password, '198.51.100.99')).status, 200);
  const known = await sign('dem.sai', 'sai', '198.51.100.50'), unknown = await sign('khong.co', 'sai', '198.51.100.50'); assert.deepEqual([known.status, known.code], [unknown.status, unknown.code]);
  await sql`UPDATE staff_login_limits SET fails = 59 WHERE fails = 2`.execute(t.staff); await sign('ai.khac', 'sai', '198.51.100.50'); assert.equal((await sign('ai.nua', 'sai', '198.51.100.50')).code, 'too_many', 'theo địa chỉ'); assert.equal((await sign('ai.nua', 'sai', '198.51.100.51')).code, 'unauthenticated');
  await sql`UPDATE staff_login_limits SET reset_at = now() - interval '1 second'`.execute(t.staff); assert.equal((await sign('ai.nua', 'sai', '198.51.100.50')).code, 'unauthenticated', 'hết hạn thì thử lại được'); await sql`UPDATE staff_login_limits SET reset_at = now() - interval '1 second'`.execute(t.staff); await sweep(t.staff, {remove: async () => { /* không có tệp */ }}); assert.equal((await t.staff.selectFrom('staff_login_limits').selectAll().execute()).length, 0);
});

test('gõ sai bằng email rồi được cấp lại mật khẩu cho tên đăng nhập: vào được bằng cả hai', async () => {
  const boss = await officer(), e = await t.expert(null, 'hai.ten@example.test'); await call(boss, 'POST', `/experts/${e}/account`, {version: 1, login: 'hai.ten'}); for (let i = 0; i < 10; i++) await sign('hai.ten@example.test', 'sai', '198.51.101.' + i); assert.equal((await sign('hai.ten@example.test', 'sai', '198.51.101.90')).code, 'too_many');
  const {password} = (await call(boss, 'POST', `/experts/${e}/account/password`, {version: 2, login: null})).body; for (const name of ['hai.ten@example.test', 'hai.ten']) assert.equal((await sign(name, password, '198.51.101.91')).status, 200, name);
});
test('email, số điện thoại của một tài khoản chung một số đếm; tên không có thật đếm riêng, cùng mức', async () => {
  const boss = await officer(), e = await t.expert(null, 'chung.dem@example.test'), {password} = (await call(boss, 'POST', `/experts/${e}/account`, {version: 1, login: '0912345670'})).body, at = (i: number) => '198.51.103.' + i;
  for (let i = 0; i < 5; i++) { assert.equal((await sign('chung.dem@example.test', 'sai', at(i))).code, 'unauthenticated'); assert.equal((await sign('+84 912 345 670', 'sai', at(i))).code, 'unauthenticated'); }
  for (const name of ['chung.dem@example.test', '0912345670']) assert.equal((await sign(name, password, at(50))).code, 'too_many', name);
  for (let i = 0; i < 10; i++) assert.equal((await sign('khong.co.that', 'sai', at(60 + i))).code, 'unauthenticated'); assert.equal((await sign('khong.co.that', 'sai', at(80))).code, 'too_many');
});
test('IPv6 đếm theo /64; IPv4 viết kiểu IPv6 là chính IPv4 đó', async () => {
  const reset = () => sql`DELETE FROM staff_login_limits`.execute(t.staff), near = async (ip: string) => { await reset(); await sign('mau.0', 'sai', ip); await sql`UPDATE staff_login_limits SET fails = 60`.execute(t.staff); }; let n = 0; const code = async (ip: string) => (await sign('v6.' + n++, 'sai', ip)).code;
  await near('2001:db8:1:2::1'); assert.deepEqual([await code('2001:db8:1:2:ffff:eeee:dddd:cccc'), await code('2001:0DB8:0001:0002::99'), await code('2001:db8:1:3::1')], ['too_many', 'too_many', 'unauthenticated']);
  await near('198.51.104.7'); assert.deepEqual([await code('::ffff:198.51.104.7'), await code('::ffff:c633:6807'), await code('::ffff:198.51.104.8')], ['too_many', 'too_many', 'unauthenticated']);
  /* Cổng đổi mỗi kết nối nhưng địa chỉ là một; thứ không phải IP thì không được thử. */
  await near('198.51.104.9:1111'); assert.deepEqual([await code('198.51.104.9:2222'), await code('khong-phai-ip')], ['too_many', 'internal']);
  /* Đúng lượt thật: 75 lần sai từ 75 địa chỉ trong một /64. */
  await reset(); const codes = await Promise.all(Array.from({length: 75}, (_, i) => sign('that.' + i, 'sai', '2001:db8:9:9::' + (i + 1).toString(16)))), bad = codes.filter(r => r.code === 'too_many').length; assert.ok(bad >= 10, String(bad)); assert.equal(await code('2001:db8:9:9:aaaa::1'), 'too_many'); await reset();
});
test('một loạt đăng nhập ẩn danh cùng lúc không chiếm cơ sở dữ liệu và tự dừng khi đủ số lần sai', async () => {
  const boss = await officer(), flood = Promise.all(Array.from({length: 200}, (_, i) => sign('lu.' + i, 'sai', '198.51.102.7'))), slow: number[] = []; let done = false; void flood.then(() => { done = true; });
  while (!done) { const at = performance.now(), r = await call(boss, 'GET', '/me'); assert.equal(r.status, 200); slow.push(performance.now() - at); await new Promise(go => setTimeout(go, 20)); }
  const codes = (await flood).map(r => r.code), n = (c: string) => codes.filter(x => x === c).length; assert.equal(n('unauthenticated') + n('too_many'), 200, JSON.stringify([...new Set(codes)])); assert.ok(n('unauthenticated') <= 100, String(n('unauthenticated'))); assert.ok(slow.length > 3 && Math.max(...slow) < 4000, 'GET /me chậm nhất ' + Math.max(...slow));
});
test('cán bộ không quản lý chuyên gia thì không thấy liên hệ, tên đăng nhập, tình trạng tài khoản', async () => {
  const id = await t.expert(await t.person('expert', ['expert'], null, 'kin@example.test'), 'kin@example.test'), actor = (roles: string[], seesAll: boolean, expertId?: string) => ({app: 'staff' as const, accountId: id, sessionId: id, roles: roles as never, ...(!expertId && {unit: {id, seesAll}}), ...(expertId && {expertId}), verified: true});
  const see = async (a: ReturnType<typeof actor>) => { const x = await t.inTx(t.staff, tx => expertView(tx, a, id)); return [x.email, x.login, x.account]; }; const all = ['kin@example.test', 'kin@example.test', 'linked'], none = [null, null, null];
  assert.deepEqual([await see(actor(['coordinator'], true)), await see(actor(['expert'], false, id)), await see(actor(['coordinator'], false)), await see(actor(['authority'], true))], [all, none, none, none]);
});
test('phiếu nộp giữ dấu phiên và lần cấp mật khẩu gần nhất; phiên của người khác thì bị từ chối', async () => {
  const boss = await officer(), e = await t.expert(null, null); await call(boss, 'POST', `/experts/${e}/account`, {version: 1, login: 'ky.phieu'}); const {password} = (await call(boss, 'POST', `/experts/${e}/account/password`, {version: 2, login: null})).body, ex = (await sign('ky.phieu', password)).who.id;
  const u = await t.unit(true), a = await t.author(), c = await t.draft(a, u); await t.submit(c, a); const r = await t.round(c, boss.id, [e]), id = await t.review(c, r.assignments[0]!, ex);
  const x = await t.staff.selectFrom('reviews as v').innerJoin('password_issues as p', 'p.id', 'v.password_issue_id').select(['v.session_id', 'v.session_started_at', 'p.how', 'p.issued_by']).where('v.id', '=', id).executeTakeFirstOrThrow(); assert.deepEqual([x.how, x.issued_by, !!x.session_id, !!x.session_started_at], ['reissued', boss.id, true, true]);
  const d = await t.draft(a, u); await t.submit(d, a); const q = await t.round(d, boss.id, [e]), foreign = await t.staff.selectFrom('staff_sessions').select('id').where('account_id', '=', boss.id).executeTakeFirstOrThrow();
  for (const session_id of [foreign.id, null]) assert.equal(await t.code(t.inTx(t.staff, async tx => { const audit_id = (await tx.insertInto('audit_log').values({actor_kind: 'staff', staff_account_id: ex, action: 'review.submit', subject_kind: 'assignment', case_id: d}).returning('id').executeTakeFirstOrThrow()).id; await tx.insertInto('reviews').values({assignment_id: q.assignments[0]!, channel: 'account', recommend: 'approved', total: '1', submitted_by: ex, session_id, audit_id}).execute(); })), 'IW001');
});
