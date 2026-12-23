import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import {sql} from 'kysely';
import {Type} from 'typebox';
import {ERRORS} from '../contracts/errors.ts';
import {PERMISSIONS, ROLES, scopeOf, type Action, type Role} from '../contracts/permissions.ts';
import {PORTAL} from '../contracts/portal.ts';
import {Done, Id, obj, routes, type Routes, Uuid} from '../contracts/route.ts';
import {STAFF} from '../contracts/staff.ts';
import {readConfig} from '../core/config.ts';
import {Problem} from '../core/errors.ts';
import {createRun, type Replays} from '../core/run.ts';
import {createServer, type Handlers} from '../core/server.ts';
import {authenticator, openSession} from '../core/session.ts';
import type {Tx} from '../db/client.ts';
import {mePortal} from '../modules/me/portal.ts';
import {meStaff} from '../modules/me/staff.ts';
import * as t from './pg.ts';

const SITE = {portal: 'https://portal.example.test', staff: 'https://staff.example.test'}, conf = (app: 'portal' | 'staff') => readConfig({APP: app, PORTAL_URL: SITE.portal, STAFF_URL: SITE.staff, PORTAL_DATABASE_URL: 'x', STAFF_DATABASE_URL: 'x', LOG_LEVEL: 'silent'});
const serve = <R extends Routes>(app: 'portal' | 'staff', r: R, h: Handlers<R, Tx>, again: Replays<R, Tx> = {}) => createServer({config: conf(app), healthy: async () => true, log: false, authenticate: authenticator(t[app], app), run: createRun(t[app], app, r, h, again)}, r, h);
const portal = serve('portal', PORTAL, mePortal), staff = serve('staff', STAFF, meStaff), ZERO = '019b0000-0000-7000-8000-000000000001';
const session = async (app: 'portal' | 'staff', id: string, mfa = true) => { const {token} = await t.inTx(t[app], tx => openSession(tx, app, id)); if (app === 'staff' && mfa) await sql`UPDATE staff_sessions SET mfa_at = now() WHERE account_id = ${id}`.execute(t.staff); return {id, cookie: `__Host-iw_${app}=${token}`}; };
type Who = {id: string; cookie: string} | null;
const send = (app: ReturnType<typeof serve>, site: string, who: Who, method: string, url: string, body?: unknown, key = 'khoa-mac-dinh') => app.inject({method: method as 'GET', url: '/api/v1' + url, headers: {host: new URL(site).host, origin: site, 'idempotency-key': key, ...(who && {cookie: who.cookie, 'x-account': who.id}), ...(body !== undefined && {'content-type': 'application/json'})}, ...(body !== undefined && {payload: JSON.stringify(body)})});

/* Ma trận chép tay từ thiết kế đã duyệt, độc lập với permissions.ts: đổi quyền thì phải sửa cả hai nơi. c điều phối, a thẩm quyền, e chuyên gia, t kỹ thuật, v khách, u tác giả. */
const EXPECT = `problem.browse:vu account.read:u account.update:u account.erase:u notification.read:u proposal.create:u proposal.read:u proposal.answer:u case.create:u case.read_own:u case.edit_draft:u case.discard_draft:u case.submit:u case.withdraw:u member.manage:u member.accept_invite:u member.offer_lead:u member.accept_lead:u
problem.read:ca problem.create:c problem.edit:c problem.ask_proposer:c problem.submit_publication:c problem.publish:a problem.return_publication:a problem.record_response:c problem.start_test:c problem.close:c problem.reopen:c
case.read:ca case.create_direct:c case.add_direct_version:c case.start_review:c case.classify:c case.set_handler:c case.extend_due:c case.transfer_unit:c case.request_supplement:c case.mark_eligible:c case.close:c case.reopen:c note.read:ca note.add:ca record.add:ca record.add_recognition:a follow.start:c follow.add:c
assignment.read:ca assignment.create:c assignment.withdraw:c assignment.attach_paper:c review.read:ca review.exclude:c minutes.read:ca minutes.create:c minutes.return:a decision.create:a decision.correct:a
assignment.read_own:e assignment.accept:e assignment.recuse:e review.draft:e review.submit:e expert.availability:e expert.read:ca expert.manage:c expert.invite:c rules.read:caet rules.publish:a support.manage:a report.read:ca
me.notifications:caet me.update:caet staff.read:t staff.manage:t unit.manage:t audit.read_case:ca audit.read_system:t`;
const LETTER: Record<Role, string> = {visitor: 'v', author: 'u', coordinator: 'c', authority: 'a', expert: 'e', tech_admin: 't'};
test('bảng quyền khớp từng ô với ma trận chép tay', () => {
  const want = new Map(EXPECT.split(/\s+/).map(x => x.split(':') as [string, string])); assert.deepEqual([...want.keys()].sort(), Object.keys(PERMISSIONS).sort());
  for (const a of Object.keys(PERMISSIONS) as Action[]) for (const r of Object.keys(ROLES) as Role[]) assert.equal(scopeOf(r, a) !== null, want.get(a)!.includes(LETTER[r]), a + ' ' + r);
});
test('từng ô của bảng quyền, qua HTTP với phiên thật: đúng vai trò thì qua, sai thì 401 hoặc 403', async () => {
  const u = await t.unit(true), acc = async (kind: 'officer' | 'tech' | 'expert', role: string) => { const id = await t.person(kind, [role], kind === 'officer' ? u : null); if (kind === 'expert') await t.expert(id); return session('staff', id); };
  const people: Record<Role, Who> = {visitor: null, author: await session('portal', await t.author()), coordinator: await acc('officer', 'coordinator'), authority: await acc('officer', 'authority'), expert: await acc('expert', 'expert'), tech_admin: await acc('tech', 'tech_admin')};
  const both = await session('staff', await t.person('officer', ['coordinator', 'authority'], u)); let cells = 0;
  for (const [app, list, server, roles] of [['portal', PORTAL, portal, ['visitor', 'author']], ['staff', STAFF, staff, ['visitor', 'coordinator', 'authority', 'expert', 'tech_admin']]] as [('portal' | 'staff'), Routes, typeof portal, Role[]][]) for (const [name, r] of Object.entries(list)) {
    if (r.access === 'public' || r.access === 'pre_mfa' || name === 'logout') continue;
    const hit = async (who: Who) => { const x = await send(server, SITE[app], who, r.method, r.path.replace(/\{n\}/, '1').replace(/\{\w+\}/g, ZERO)); return [x.statusCode, x.statusCode >= 400 ? x.json().code : null] as const; };
    for (const role of roles) { const [status, code] = await hit(people[role]), ok = scopeOf(role, r.access); cells++; if (ok) assert.ok(status !== 401 && status !== 403, `${name} ${role} ${status} ${code}`); else assert.deepEqual([status, code], people[role] ? [403, 'forbidden'] : [401, 'unauthenticated'], name + ' ' + role); }
    if (app === 'staff') { const [status] = await hit(both), ok = scopeOf('coordinator', r.access) || scopeOf('authority', r.access); assert.equal(status !== 403, !!ok, name + ' hai vai trò'); }
  }
  assert.ok(cells > 450, String(cells));
});
test('quyền chỉ dành cho trung tâm: cán bộ đơn vị khác bị từ chối ở mọi route, và GET /me không liệt kê', async () => {
  const roles = ['coordinator', 'authority'], at = async (centre: boolean) => session('staff', await t.person('officer', roles, await t.unit(centre))), [out, inn] = [await at(false), await at(true)], centre = (Object.keys(PERMISSIONS) as Action[]).filter(a => roles.some(r => scopeOf(r as Role, a) === 'centre')); assert.deepEqual(centre.sort(), ['expert.invite', 'expert.manage', 'rules.publish', 'support.manage']);
  const hit = async (who: Who, r: Routes[string]) => (await send(staff, SITE.staff, who, r.method, r.path.replace(/\{\w+\}/g, ZERO))).json().code; let n = 0;
  for (const r of Object.values(STAFF) as Routes[string][]) if (centre.includes(r.access as Action)) { n++; assert.equal(await hit(out, r), 'forbidden', r.path); assert.notEqual(await hit(inn, r), 'forbidden', r.path); } assert.equal(n, 13);
  const list = async (who: Who) => (await send(staff, SITE.staff, who, 'GET', '/me')).json().permissions.filter((a: Action) => centre.includes(a)).sort(); assert.deepEqual([await list(out), await list(inn)], [[], centre]);
  assert.deepEqual((await send(staff, SITE.staff, null, 'GET', '/support')).json(), {name: 'Tổ hỗ trợ chuyên gia (mẫu)', phone: '02380000000', email: 'hotro@example.test', version: 1}, 'xem được trước khi đăng nhập');
  const put = async (body: object) => (await send(staff, SITE.staff, inn, 'PUT', '/support', body)).json(), next = {name: 'Tổ chuyên gia', phone: '+84 238 1111 222', email: null}; assert.deepEqual(await put({...next, version: 1}), {name: 'Tổ chuyên gia', phone: '02381111222', email: null, version: 2}); assert.equal((await put({...next, version: 1})).code, 'version_conflict'); assert.equal((await put({...next, phone: '12', version: 2})).fields[0].path, 'body/phone');
  assert.deepEqual((await t.staff.selectFrom('audit_log').select(['staff_account_id', 'fields']).where('action', '=', 'support.update').execute()), [{staff_account_id: inn!.id, fields: ['name', 'phone', 'email']}]);
});
test('phiên hai bên không dùng lẫn; route bên kia không tồn tại; khóa tài khoản có hiệu lực ngay', async () => {
  const id = await t.person('tech', ['tech_admin']), a = await t.author(), s = await session('staff', id), p = await session('portal', a), token = (x: Who) => x!.cookie.split('=')[1]!;
  assert.equal((await send(portal, SITE.portal, p, 'GET', '/me')).statusCode, 200); assert.equal((await send(staff, SITE.staff, s, 'GET', '/me')).json().mfa, 'ok');
  for (const cookie of [p.cookie, '__Host-iw_staff=' + token(p)]) assert.equal((await send(staff, SITE.staff, {id: a, cookie}, 'GET', '/me')).statusCode, 401);
  for (const cookie of [s.cookie, '__Host-iw_portal=' + token(s)]) assert.equal((await send(portal, SITE.portal, {id, cookie}, 'GET', '/me')).statusCode, 401);
  for (const url of ['/staff-accounts', '/org-units', '/my/assignments', '/rounds/' + ZERO + '/reviews']) assert.deepEqual([(await send(portal, SITE.portal, p, 'GET', url)).json().code, (await send(portal, SITE.portal, null, 'GET', '/khong-co')).json().code], ['not_found', 'not_found'], url);
  await t.staff.updateTable('staff_accounts').set({status: 'suspended'}).where('id', '=', id).execute(); const locked = await send(staff, SITE.staff, s, 'GET', '/me'); assert.deepEqual([locked.statusCode, locked.json().code], [401, 'account_suspended']); assert.equal((await send(staff, SITE.staff, {id, cookie: s.cookie + 'x'}, 'GET', '/me')).json().code, 'unauthenticated', 'không giữ phiên thật thì không biết tài khoản bị khóa');
  const half = await session('staff', await t.person('officer', ['coordinator'], await t.unit()), false); assert.equal((await send(staff, SITE.staff, half, 'GET', '/me')).json().mfa, 'enroll'); assert.equal((await send(staff, SITE.staff, half, 'GET', '/cases')).json().code, 'mfa_required');
  const idle = await session('staff', await t.person('tech', ['tech_admin'])); await sql`UPDATE staff_sessions SET last_seen_at = now() - interval '3 hours' WHERE account_id = ${idle.id}`.execute(t.staff); assert.equal((await send(staff, SITE.staff, idle, 'GET', '/me')).statusCode, 401, 'nghỉ quá hai giờ');
  const out = await send(portal, SITE.portal, p, 'POST', '/auth/logout'); assert.equal(out.statusCode, 204); assert.match(String(out.headers['set-cookie']), /Max-Age=0/); assert.equal((await send(portal, SITE.portal, p, 'GET', '/me')).statusCode, 401);
});

const R = routes({
  add: {method: 'POST', path: '/units', summary: '', access: 'unit.manage', key: true, body: obj({name: Type.String(), wait: Type.Optional(Type.Integer()), fail: Type.Optional(Type.Boolean()), password: Type.Optional(Type.String())}), response: obj({id: Uuid, name: Type.String()}), status: 201},
  hide: {method: 'POST', path: '/units/{id}/hide', summary: '', access: 'unit.manage', key: true, minimal: true, params: Id, response: Done, status: 200},
  drop: {method: 'DELETE', path: '/units/{id}', summary: '', access: 'unit.manage', key: true, minimal: true, params: Id, response: Type.Null(), status: 204},
  sneaky: {method: 'GET', path: '/units', summary: '', access: 'unit.manage', response: Type.Any(), status: 200},
});
const view = async (tx: Tx, id: string) => { const x = await tx.selectFrom('org_units').select(['id', 'name']).where('id', '=', id).where('active', '=', true).executeTakeFirst(); if (!x) throw new Problem('not_found'); return x; };
let runs = 0; const hide = async (tx: Tx, id: string) => { const x = await view(tx, id); await tx.updateTable('org_units').set({active: false}).where('id', '=', x.id).execute(); };
const lab = serve('staff', R, {
  add: async ({tx, body}) => { runs++; const x = await tx.insertInto('org_units').values({name: body.name, kind: 'school'}).returning(['id', 'name']).executeTakeFirstOrThrow(); if (body.wait) await sql`SELECT pg_sleep(${body.wait / 1000})`.execute(tx); if (body.fail) throw new Error('hỏng'); return x; },
  hide: async ({tx, params}) => { await hide(tx, params.id); return {id: params.id}; }, drop: async ({tx, params}) => { await hide(tx, params.id); return null; },
  sneaky: async ({tx}) => { await tx.insertInto('org_units').values({name: 'x', kind: 'school'}).execute(); return null; },
}, {add: async ({tx}, id) => view(tx, id)});
test('gửi lặp: chạy một lần, trả trạng thái hiện tại, không 409 và không 404 khi đã mất quyền xem', async () => {
  const w = await session('staff', await t.person('tech', ['tech_admin'])), w2 = await session('staff', await t.person('tech', ['tech_admin'])), go = (body: object, key: string, who = w) => send(lab, SITE.staff, who, 'POST', '/units', body, key);
  const first = await go({name: 'Một'}, 'khoa-0001'); assert.equal(first.statusCode, 201); const id = first.json().id as string; await t.staff.updateTable('org_units').set({name: 'Đã đổi'}).where('id', '=', id).execute();
  const again = await go({name: 'Một'}, 'khoa-0001'); assert.deepEqual([again.statusCode, again.json()], [201, {id, name: 'Đã đổi'}]); assert.equal(runs, 1);
  assert.equal((await go({name: 'Hai'}, 'khoa-0001')).json().code, 'idempotency_mismatch'); assert.equal((await send(lab, SITE.staff, w, 'POST', `/units/${id}/hide`, undefined, 'khoa-0001')).json().code, 'idempotency_mismatch'); assert.notEqual((await go({name: 'Một'}, 'khoa-0001', w2)).json().id, id, 'khóa riêng từng tài khoản');
  for (let i = 0; i < 2; i++) { const h = await send(lab, SITE.staff, w, 'POST', `/units/${id}/hide`, undefined, 'khoa-0002'); assert.deepEqual([h.statusCode, h.json()], [200, {id}]); } assert.equal((await send(lab, SITE.staff, w, 'POST', `/units/${id}/hide`, undefined, 'khoa-0003')).statusCode, 404);
  const other = (await go({name: 'Ba'}, 'khoa-0004')).json().id; for (let i = 0; i < 2; i++) assert.equal((await send(lab, SITE.staff, w, 'DELETE', '/units/' + other, undefined, 'khoa-0005')).statusCode, 204);
  runs = 0; const two = await Promise.all([go({name: 'Cùng lúc', wait: 300}, 'khoa-0006'), go({name: 'Cùng lúc', wait: 300}, 'khoa-0006')]); assert.equal(runs, 1); assert.equal(two[0]!.json().id, two[1]!.json().id);
  const slow = await Promise.all([go({name: 'Chậm', wait: 3000}, 'khoa-0007'), new Promise(r => setTimeout(r, 200)).then(() => go({name: 'Chậm', wait: 3000}, 'khoa-0007'))]); assert.deepEqual([slow[0]!.statusCode, slow[1]!.json().code], [201, 'idempotency_in_progress']);
  const n = async () => Number((await t.staff.selectFrom('org_units').select(x => x.fn.countAll<string>().as('n')).executeTakeFirstOrThrow()).n), before = await n(); assert.equal((await go({name: 'Hỏng', fail: true}, 'khoa-0008')).statusCode, 500); assert.equal(await n(), before, 'lỗi thì hủy hết'); assert.equal((await go({name: 'Hỏng'}, 'khoa-0008')).statusCode, 201, 'lệnh hỏng không giữ khóa');
  assert.equal((await send(lab, SITE.staff, w, 'GET', '/units')).statusCode, 500, 'lệnh đọc chạy trong giao dịch chỉ đọc');
  assert.throws(() => serve('staff', R, {add: async () => { throw new Error(); }}), /chưa có cách trả lại/);
});

test('hai tiến trình thật khởi động, trả lời đúng địa chỉ của mình và dừng êm', {timeout: 90_000}, async () => {
  const win = process.platform === 'win32', run = async (app: 'portal' | 'staff', host: string, other: string) => {
    /* Cổng 0: hệ điều hành tự chọn cổng trống, nên nhiều bộ test chạy cùng lúc được. Host chỉ cần khớp địa chỉ công khai. */
    const site = host + ':8000';
    const env = {PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, APP: app, PORT: '0', [app.toUpperCase() + '_URL']: `http://${site}`, [app.toUpperCase() + '_DATABASE_URL']: t.url[app], FILES_DIR: 'var/test-files'};
    const p = spawn(process.execPath, [fileURLToPath(new URL('../main.ts', import.meta.url))], {env, stdio: ['ignore', 'pipe', 'pipe']}); let out = ''; p.stdout.on('data', x => { out += x; }); p.stderr.on('data', x => { out += x; });
    try {
      for (let i = 0; i < 450 && p.exitCode === null && !out.includes('listening'); i++) await new Promise(r => setTimeout(r, 100)); assert.ok(out.includes('listening'), out); const port = Number(/listening at http:\/\/127\.0\.0\.1:(\d+)/.exec(out)![1]);
      const get = (path: string, h: string) => new Promise<{status: number; body: string}>((ok, no) => { import('node:http').then(({request}) => request({host: '127.0.0.1', port, path, headers: {host: h}}, r => { let b = ''; r.on('data', x => { b += x; }); r.on('end', () => ok({status: r.statusCode!, body: b})); }).on('error', no).end()); });
      assert.deepEqual(JSON.parse((await get('/healthz', 'x')).body), {ok: true, app}); assert.equal((await get('/api/v1/me', site)).status, 401); assert.equal((await get('/api/v1/me', 'khac.test')).status, ERRORS.wrong_host[0]); assert.equal((await get(other, site)).status, 404);
      await new Promise(r => setTimeout(r, 1500)); assert.ok(!/"level":(50|60)/.test(out), out);
    } finally { const gone = once(p, 'exit'); if (p.exitCode === null && p.signalCode === null) { p.kill('SIGTERM'); await gone; } if (!win) assert.equal(p.exitCode, 0, out); }
  };
  await Promise.all([run('portal', 'portal.localhost', '/api/v1/org-units'), run('staff', 'staff.localhost', '/api/v1/proposals')]);
});
