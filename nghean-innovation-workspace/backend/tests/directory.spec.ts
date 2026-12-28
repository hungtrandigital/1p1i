import assert from 'node:assert/strict';
import {test} from 'node:test';
import {sql} from 'kysely';
import {STAFF} from '../contracts/staff.ts';
import {readConfig} from '../core/config.ts';
import {createRun} from '../core/run.ts';
import {createServer, type Handlers} from '../core/server.ts';
import {authenticator, openSession} from '../core/session.ts';
import type {Tx} from '../db/client.ts';
import {accountsReplays, accountsStaff} from '../modules/accounts/staff.ts';
import {directoryStaff} from '../modules/directory/staff.ts';
import {meStaff} from '../modules/me/staff.ts';
import * as t from './pg.ts';

const site = 'https://staff.example.test', handlers: Handlers<typeof STAFF, Tx> = {...meStaff, ...accountsStaff({staffMfa: 'off'}), ...directoryStaff};
const app = createServer({config: readConfig({APP: 'staff', STAFF_URL: site, STAFF_DATABASE_URL: 'x', LOG_LEVEL: 'silent', TRUST_PROXY: '1'}), healthy: async () => true, log: {write: () => true} as unknown as NodeJS.WritableStream, authenticate: authenticator(t.staff, 'staff'), run: createRun(t.staff, 'staff', STAFF, handlers, accountsReplays)}, STAFF, handlers);
type Who = {id: string; cookie: string};
const call = async (who: Who | null, method: 'GET', url: string) => {
  const r = await app.inject({method, url: '/api/v1' + url, headers: {host: new URL(site).host, origin: site, 'x-forwarded-for': '203.0.113.9', ...(who && {cookie: who.cookie, 'x-account': who.id})}});
  return {status: r.statusCode, body: r.body ? r.json() : null};
};
async function officer(unitId: string, seesAll: boolean) {
  const id = await t.person('officer', ['coordinator'], unitId), {token} = await t.inTx(t.staff, tx => openSession(tx, 'staff', id));
  await sql`UPDATE staff_sessions SET mfa_at = now() WHERE account_id = ${id}`.execute(t.staff); void seesAll; return {id, cookie: '__Host-iw_staff=' + token};
}
const rule = (n: number) => sql`INSERT INTO rule_sets (n, criteria, sla, min_reviews, separate_minutes_decision)
  VALUES (${n}, ${JSON.stringify([{id: 'nhu_cau', name: 'Nhu cầu', description: 'Mô tả', weight: 100}])}::jsonb, ${JSON.stringify({received: 7, review: 14, supplement: 7, eligible: 3, evaluating: 21})}::jsonb, 3, false)`.execute(t.owner);

/* Quản trị kỹ thuật: vai trò duy nhất quản lý đơn vị. Không thuộc đơn vị nào. */
async function tech() {
  const id = await t.person('tech', ['tech_admin'], null), {token} = await t.inTx(t.staff, tx => openSession(tx, 'staff', id));
  await sql`UPDATE staff_sessions SET mfa_at = now() WHERE account_id = ${id}`.execute(t.staff); return {id, cookie: '__Host-iw_staff=' + token};
}

test('bộ quy tắc: lấy bộ mới nhất; danh sách phân trang không trùng dòng', async () => {
  const who = await officer(await t.unit(true), true);
  /* Migration đã nạp sẵn bộ số 1. */
  const first = await call(who, 'GET', '/rules'); assert.equal(first.status, 200); assert.equal(first.body.n, 1);
  for (const n of [2, 3]) await rule(n);
  const latest = await call(who, 'GET', '/rules'); assert.equal(latest.status, 200); assert.equal(latest.body.n, 3); assert.equal(latest.body.minReviews, 3); assert.deepEqual(latest.body.sla, {received: 7, review: 14, supplement: 7, eligible: 3, evaluating: 21});
  const seen: number[] = []; let cursor: string | null = null;
  do { const r = await call(who, 'GET', '/rules/history?limit=2' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '')); assert.equal(r.status, 200); seen.push(...r.body.items.map((x: {n: number}) => x.n)); cursor = r.body.nextCursor; } while (cursor);
  assert.deepEqual(seen, [3, 2, 1]);
});

test('đơn vị: danh sách phân trang đủ, không trùng; danh sách chọn chỉ có đơn vị được thấy', async () => {
  const centre = await t.unit(true), school = await t.unit(false), other = await t.unit(false);
  const who = await officer(school, false);
  /* Cán bộ điều phối không quản lý đơn vị: 403. Chỉ quản trị kỹ thuật mới liệt kê được. */
  assert.equal((await call(who, 'GET', '/org-units')).status, 403);
  const admin = await tech();
  const all = await call(admin, 'GET', '/org-units?limit=2'); assert.equal(all.status, 200);
  const ids: string[] = []; let cursor: string | null = all.body.nextCursor; ids.push(...all.body.items.map((x: {id: string}) => x.id));
  while (cursor) { const r = await call(admin, 'GET', '/org-units?limit=2&cursor=' + encodeURIComponent(cursor)); ids.push(...r.body.items.map((x: {id: string}) => x.id)); cursor = r.body.nextCursor; }
  const total = (await t.owner.selectFrom('org_units').select('id').execute()).length;
  assert.equal(new Set(ids).size, ids.length, 'không trùng'); assert.equal(ids.length, total, 'đủ mọi đơn vị');
  const picks = (await call(who, 'GET', '/units')).body.items.map((x: {id: string}) => x.id);
  assert.ok(picks.includes(school), 'đơn vị của mình'); assert.ok(picks.includes(centre), 'trung tâm xem mọi hồ sơ'); assert.ok(!picks.includes(other), 'đơn vị khác không xem được');
});

test('chuyên gia: lọc theo tên, theo lĩnh vực; xem một người; lọc theo hồ sơ chưa làm thì 501', async () => {
  const who = await officer(await t.unit(true), true);
  const a = await t.expert(), b = await t.expert();
  const name = (await t.owner.selectFrom('experts').select('name').where('id', '=', a).executeTakeFirstOrThrow()).name;
  const byName = await call(who, 'GET', '/experts?q=' + encodeURIComponent(name)); assert.equal(byName.status, 200);
  assert.deepEqual(byName.body.items.map((x: {id: string}) => x.id), [a], 'tìm đúng một người');
  const bySector = await call(who, 'GET', '/experts?sector=urban'); assert.ok(bySector.body.items.some((x: {id: string}) => x.id === b));
  const one = await call(who, 'GET', '/experts/' + a); assert.equal(one.status, 200); assert.equal(one.body.id, a);
  assert.equal((await call(who, 'GET', '/experts/' + a + '/')).status, 404, 'đường dẫn lạ không khớp');
  assert.equal((await call(who, 'GET', '/experts?forCase=' + '019b0000-0000-7000-8000-000000000001')).status, 501, 'chưa làm, nói rõ thay vì bỏ qua');
});
