import assert from 'node:assert/strict';
import {test} from 'node:test';
import {sql} from 'kysely';
import {CASE_STATES, PROBLEM_STATES} from '../contracts/states.ts';
import {ownsCase} from '../core/own.ts';
import {checkPassword} from '../core/password.ts';
import {eraseAccount} from '../core/worker.ts';
import {uid} from '../mock/data.ts';
import {audit} from '../core/audit.ts';
import {allowed, clear, InUse, load, type Login} from '../scripts/sample.ts';
import * as t from './pg.ts';
const count = async () => { const names = (await sql<{t: string}>`SELECT relname t FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' ORDER BY 1`.execute(t.owner)).rows, out: Record<string, number> = {}; for (const {t: n} of names) if (n !== 'code_counters') out[n] = (await sql<{n: number}>`SELECT count(*)::int n FROM ${sql.table(n)}`.execute(t.owner)).rows[0]!.n; return out; };

test('từ chối chạy khi không phải môi trường thử', () => {
  for (const env of [{}, {STAFF_URL: 'https://dev-admin.example.test'}, {APP_ENV: 'dev'}, {APP_ENV: 'dev', STAFF_URL: 'https://admin.example.test'}, {APP_ENV: 'production', STAFF_URL: 'http://staff.localhost:8202'}, {APP_ENV: 'dev', STAFF_URL: 'https://admin.example.test/dev-x'}, {APP_ENV: 'dev', STAFF_URL: 'https://dev-admin.example.test@admin.example.test'}, {APP_ENV: 'stg', STAFF_URL: 'https://dev-admin.example.test'}]) assert.throws(() => allowed(env), /Từ chối/, JSON.stringify(env));
  allowed({APP_ENV: 'dev', STAFF_URL: 'https://dev-admin.example.test'}); allowed({APP_ENV: 'dev', STAFF_URL: 'http://staff.localhost:8202'});
});
test('nạp đủ các bước, chạy lại thì từ chối, xóa sạch rồi nạp lại được', async () => {
  const before = await count(); let logins: Login[] = []; const n = await load(t.owner, async x => { logins = x; }); assert.equal(n.cases, 13);
  const states = async (table: 'cases' | 'problems') => new Set((await t.staff.selectFrom(table).select('status').execute()).map(x => x.status)); assert.deepEqual(await states('cases'), new Set(Object.keys(CASE_STATES))); assert.deepEqual([...Object.keys(PROBLEM_STATES)].filter(s => s !== 'closed').sort(), [...await states('problems')].sort());
  const x = logins.find(l => l.login === '0912000002')!, a = await t.staff.selectFrom('staff_accounts').select('password_hash').where('login', '=', x.login).executeTakeFirstOrThrow(); assert.equal(await checkPassword(x.password, a.password_hash), true);
  assert.deepEqual(await t.inTx(t.staff, async tx => [await ownsCase(tx, {staff: uid('person', 3)}, uid('case', 4)), await ownsCase(tx, {expert: uid('expert', 4)}, uid('case', 6)), await ownsCase(tx, {staff: uid('person', 1)}, uid('case', 4))]), [true, true, false]);
  await assert.rejects(load(t.owner), /Đã có dữ liệu mẫu/);
  /* Người dùng thử làm thêm trên dữ liệu mẫu: vẫn xóa sạch được. */
  const lead = '019b0000-000a-7000-8000-000000000002', extra = await t.draft(lead, uid('unit', 1)), f = await t.file(t.portal, extra, lead); await t.portal.insertInto('case_draft_files').values({case_id: extra, file_id: f}).execute(); await t.submit(extra, lead); const r = await t.round(extra, uid('person', 1), [uid('expert', 1)]); await t.review(extra, r.assignments[0]!, uid('person', 11)); const m = await t.minutes(extra, r.id, uid('person', 3)); await t.decide(extra, r.id, m, uid('person', 3));
  const {rows: [q]} = await sql<{id: string}>`SELECT request_erasure('019b0000-000a-7000-8000-000000000009') id`.execute(t.portal); assert.equal(await eraseAccount(t.staff, q!.id), true);
  const done = await clear(t.owner); assert.equal(done.cases, 14); assert.equal(done.files.length, 1); assert.deepEqual(await count(), before); await load(t.owner); await clear(t.owner); assert.deepEqual(await count(), before);
});
test('người mẫu đã xử lý hồ sơ thật thì từ chối xóa và nêu mã hồ sơ', async () => {
  const u = await t.unit(true), a = await t.author(t.mail('nguoithat')), c = await t.draft(a, u); await t.submit(c, a); await load(t.owner); await t.inTx(t.staff, tx => audit(tx, t.actor('staff', uid('person', 1)), {action: 'note.add', subject: ['case', c], caseId: c}));
  const {code} = await t.staff.selectFrom('cases').select('code').where('id', '=', c).executeTakeFirstOrThrow(), before = await count(); await assert.rejects(clear(t.owner), (e: Error) => e instanceof InUse && e.message.includes('hồ sơ ' + code!)); assert.deepEqual(await count(), before);
  await t.owner.deleteFrom('audit_log').where('staff_account_id', '=', uid('person', 1)).where('case_id', '=', c).execute(); await clear(t.owner);
});
test('dữ liệu thật trỏ tới dữ liệu mẫu thì không xóa gì', async () => {
  await load(t.owner); const a = await t.author(t.mail('nguoithat')), c = await t.draft(a, uid('unit', 1)); await t.submit(c, a); const before = await count(); assert.equal(await t.code(clear(t.owner)), '23503'); assert.deepEqual(await count(), before);
});
