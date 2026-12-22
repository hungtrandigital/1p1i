/* Mỗi tệp test một cơ sở dữ liệu trống riêng, dựng bằng migration thật rồi xóa khi xong. Cần PostgreSQL trong compose.yaml. */
import {randomBytes} from 'node:crypto';
import {after} from 'node:test';
import {sql} from 'kysely';
import pg from 'pg';
import {audit} from '../core/audit.ts';
import {openSession} from '../core/session.ts';
import {connect, type Db, type Tx} from '../db/client.ts';
import {migrate} from '../db/migrate.ts';
try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch { throw new Error('Chưa có .env: chạy npm run setup rồi docker compose up -d --wait'); }
const env = process.env, name = 'iw_test_' + randomBytes(5).toString('hex');
const at = (user: string, password: string, db: string) => `postgres://${user}:${encodeURIComponent(password)}@127.0.0.1:${env.DB_PORT}/${db}`;
const admin = async (db: string, ...q: string[]) => { const c = new pg.Client({connectionString: at(env.POSTGRES_USER!, env.POSTGRES_PASSWORD!, db)}); await c.connect(); try { for (const x of q) await c.query(x); } finally { await c.end(); } };
export const url = {owner: at('iw_owner', env.OWNER_PASSWORD!, name), portal: at('iw_portal', env.PORTAL_PASSWORD!, name), staff: at('iw_staff', env.STAFF_PASSWORD!, name)};
await admin('postgres', `CREATE DATABASE ${name} OWNER iw_owner`, `REVOKE ALL ON DATABASE ${name} FROM PUBLIC`, `GRANT CONNECT ON DATABASE ${name} TO iw_portal, iw_staff`);
await admin(name, 'ALTER SCHEMA public OWNER TO iw_owner', 'REVOKE ALL ON SCHEMA public FROM PUBLIC');
export const firstRun = await migrate(url.owner);
const quiet = () => { /* kết nối bị cắt khi xóa cơ sở dữ liệu */ };
export const owner = connect(url.owner, 'test', quiet, 3), portal = connect(url.portal, 'test', quiet, 5), staff = connect(url.staff, 'test', quiet, 5);
const closing: (() => Promise<unknown>)[] = []; export const onClose = (f: () => Promise<unknown>) => { closing.push(f); };
after(async () => { for (const f of closing) await f(); await Promise.all([owner, portal, staff].map(d => d.destroy())); await admin('postgres', `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`); });

/* Dữ liệu dựng bằng đúng tài khoản ứng dụng, nên quyền và trigger cũng được thử theo. */
let serial = 0; export const mail = (who: string) => `${who}${++serial}@example.test`;
export const inTx = <T>(db: Db, f: (tx: Tx) => Promise<T>) => db.transaction().execute(f);
const one = async (q: Promise<{id: string} | undefined>) => (await q)!.id;
export const unit = (seesAll = false) => one(staff.insertInto('org_units').values({name: 'Đơn vị mẫu ' + ++serial, kind: seesAll ? 'centre' : 'school', sees_all: seesAll}).returning('id').executeTakeFirst());
export async function person(kind: 'officer' | 'tech' | 'expert', roles: string[], unitId: string | null = null, email = mail(kind)) {
  const id = await one(staff.insertInto('staff_accounts').values({kind, login: email, email, name: 'Người mẫu ' + serial, org_unit_id: unitId, status: 'active'}).returning('id').executeTakeFirst());
  if (roles.length) await staff.insertInto('staff_roles').values(roles.map(role => ({account_id: id, kind, role}))).execute(); return id;
}
export const expert = (accountId: string | null = null, email: string | null = null) => one(staff.insertInto('experts').values({account_id: accountId, email, name: 'Chuyên gia mẫu ' + ++serial, sectors: sql`ARRAY['urban']` as never}).returning('id').executeTakeFirst());
export const author = (email = mail('tacgia'), mark = 'Tác giả mẫu') => one(portal.insertInto('portal_accounts').values({email, name: mark, org: mark, password_hash: 'x'}).returning('id').executeTakeFirst());
export const actor = (app: 'portal' | 'staff', accountId: string) => ({actor: {app, accountId, sessionId: accountId, roles: [], verified: true}, requestId: null});
export async function file(db: Db, caseId: string, by: string, clean = true, label = 'tep.pdf') {
  const id = await one(db.insertInto('files').values({storage_key: randomBytes(12).toString('hex'), name: label, mime: 'application/pdf', size_bytes: '10', sha256: randomBytes(32).toString('hex'), case_id: caseId, ...(db === portal ? {uploaded_by_portal: by} : {uploaded_by_staff: by})}).returning('id').executeTakeFirst());
  if (clean) await staff.updateTable('files').set({scan_state: 'clean', scanned_at: sql`now()`}).where('id', '=', id).execute(); return id;
}
export async function draft(lead: string, unitId: string, mark = 'Nội dung mẫu', problemId: string | null = null) {
  return inTx(portal, async tx => {
    const c = await tx.insertInto('cases').values({source: 'portal', org_unit_id: unitId, status: 'draft', problem_id: problemId}).returning('id').executeTakeFirstOrThrow(), a = await tx.selectFrom('portal_accounts').selectAll().where('id', '=', lead).executeTakeFirstOrThrow();
    await tx.insertInto('case_members').values({case_id: c.id, portal_account_id: lead, email: a.email, name: a.name, org: a.org, role: 'lead', state: 'active'}).execute();
    await tx.insertInto('case_drafts').values({case_id: c.id, content: JSON.stringify({title: mark}), saved_by: lead}).execute(); return c.id;
  });
}
export async function join(caseId: string, accountId: string | null, email: string, mark = 'Thành viên mẫu') { return one(portal.insertInto('case_members').values({case_id: caseId, portal_account_id: accountId, email, name: mark, org: mark, role: 'member', state: accountId ? 'active' : 'invited'}).returning('id').executeTakeFirst()); }
/* Gửi hồ sơ như lệnh case.submit: khóa bản soạn thành phiên bản mới. */
export async function submit(caseId: string, lead: string, to = 'received') {
  return inTx(portal, async tx => {
    const c = await tx.selectFrom('cases').selectAll().where('id', '=', caseId).forUpdate().executeTakeFirstOrThrow(), d = await tx.selectFrom('case_drafts').selectAll().where('case_id', '=', caseId).executeTakeFirstOrThrow(), rule = await tx.selectFrom('rule_sets').select('id').orderBy('n', 'desc').limit(1).executeTakeFirstOrThrow();
    const last = await tx.selectFrom('case_versions').select(x => x.fn.max('n').as('n')).where('case_id', '=', caseId).executeTakeFirst(), v = await tx.insertInto('case_versions').values({case_id: caseId, n: (last?.n ?? 0) + 1, submitted_by_portal: lead, rule_set_id: rule.id}).returning('id').executeTakeFirstOrThrow();
    await tx.insertInto('case_version_content').values({version_id: v.id, content: JSON.stringify(d.content)}).execute();
    await tx.insertInto('case_version_members').columns(['version_id', 'member_id', 'role', 'name', 'org', 'email']).expression(tx.selectFrom('case_members').select([sql<string>`${v.id}::uuid`.as('v'), 'id', 'role', 'name', 'org', 'email']).where('case_id', '=', caseId).where('state', '=', 'active')).execute();
    await tx.insertInto('case_version_files').columns(['version_id', 'file_id', 'sha256', 'size_bytes']).expression(tx.selectFrom('case_draft_files as x').innerJoin('files as f', 'f.id', 'x.file_id').select([sql<string>`${v.id}::uuid`.as('v'), 'f.id', 'f.sha256', 'f.size_bytes']).where('x.case_id', '=', caseId)).execute();
    await tx.updateTable('cases').set({status: to, status_at: sql`now()`, current_version_id: v.id, version: c.version + 1, ...(!c.code && {code: sql<string>`next_code('SK')`, received_at: sql`now()`})}).where('id', '=', caseId).execute();
    await audit(tx, actor('portal', lead), {action: 'case.submit', subject: ['case', caseId], caseId, from: c.status, to}); return v.id;
  });
}
export async function round(caseId: string, by: string, experts: string[]) {
  return inTx(staff, async tx => {
    const c = await tx.selectFrom('cases').selectAll().where('id', '=', caseId).forUpdate().executeTakeFirstOrThrow(), v = await tx.selectFrom('case_versions').selectAll().where('id', '=', c.current_version_id!).executeTakeFirstOrThrow(), n = await tx.selectFrom('review_rounds').select(x => x.fn.countAll<string>().as('n')).where('case_id', '=', caseId).executeTakeFirstOrThrow();
    const r = await tx.insertInto('review_rounds').values({case_id: caseId, n: Number(n.n) + 1, case_version_id: v.id, rule_set_id: v.rule_set_id}).returning('id').executeTakeFirstOrThrow();
    const a = await tx.insertInto('assignments').values(experts.map(e => ({round_id: r.id, expert_id: e, assigned_by: by}))).returning('id').execute();
    await tx.updateTable('cases').set({status: 'evaluating', status_at: sql`now()`, current_round_id: r.id, version: c.version + 1}).where('id', '=', caseId).execute(); return {id: r.id, assignments: a.map(x => x.id)};
  });
}
export async function review(caseId: string, assignmentId: string, by: string, mark = 'Có cơ sở rõ ràng.') {
  return inTx(staff, async tx => {
    await openSession(tx, 'staff', by); const session = await tx.selectFrom('staff_sessions').select('id').where('account_id', '=', by).orderBy('id', 'desc').limit(1).executeTakeFirstOrThrow();
    const audit_id = await audit(tx, actor('staff', by), {action: 'review.submit', subject: ['assignment', assignmentId], caseId}, {'score:fit': mark, comment: mark});
    const r = await tx.insertInto('reviews').values({assignment_id: assignmentId, channel: 'account', recommend: 'approved', total: '80', submitted_by: by, session_id: session.id, audit_id}).returning('id').executeTakeFirstOrThrow();
    await tx.insertInto('review_scores').values({review_id: r.id, criterion: 'fit', score: 4}).execute(); await tx.updateTable('assignments').set({state: 'submitted', ended_at: sql`now()`}).where('id', '=', assignmentId).execute(); return r.id;
  });
}
export async function minutes(caseId: string, roundId: string, by: string, mark = 'Biên bản mẫu') {
  return inTx(staff, async tx => {
    const audit_id = await audit(tx, actor('staff', by), {action: 'minutes.create', subject: ['round', roundId], caseId}, {minutes: mark}), n = await tx.selectFrom('minutes').select(x => x.fn.countAll<string>().as('n')).where('round_id', '=', roundId).executeTakeFirstOrThrow();
    const m = await tx.insertInto('minutes').values({round_id: roundId, seq: Number(n.n) + 1, recommend: 'approved', average: '80', spread: '0', review_count: 1, paper_count: 0, created_by: by, audit_id}).returning('id').executeTakeFirstOrThrow();
    await tx.updateTable('review_rounds').set({state: 'minuted'}).where('id', '=', roundId).execute(); return m.id;
  });
}
export async function decide(caseId: string, roundId: string, minutesId: string, by: string, mark = 'Quyết định mẫu', note = true) {
  return inTx(staff, async tx => {
    const same = note && (await tx.selectFrom('minutes').select('created_by').where('id', '=', minutesId).executeTakeFirstOrThrow()).created_by === by;
    const audit_id = await audit(tx, actor('staff', by), {action: 'decision.create', subject: ['round', roundId], caseId, fields: same ? ['same_person'] : []}, {decision: mark, author_note: mark});
    const d = await tx.insertInto('decisions').values({round_id: roundId, seq: 1, minutes_id: minutesId, outcome: 'approved', ref: 'QD-MAU-01', decided_by: by, audit_id}).returning('id').executeTakeFirstOrThrow();
    await tx.updateTable('review_rounds').set({state: 'decided', closed_at: sql`now()`}).where('id', '=', roundId).execute(); await tx.updateTable('cases').set({status: 'decided', status_at: sql`now()`}).where('id', '=', caseId).execute(); return d.id;
  });
}
export async function problem(proposer: string, unitId: string, mark = 'Bài toán mẫu') {
  return inTx(portal, async tx => {
    const p = await tx.insertInto('problems').values({code: sql<string>`next_code('BT')`, org_unit_id: unitId, source: 'portal', kind: 'enterprise', proposer_id: proposer, status: 'proposed'}).returning('id').executeTakeFirstOrThrow();
    const r = await tx.insertInto('problem_revisions').values({problem_id: p.id, n: 1, sector: 'urban', area: 'urban', audience: 'public'}).returning('id').executeTakeFirstOrThrow();
    await tx.insertInto('problem_content').values({revision_id: r.id, content: JSON.stringify({title: mark})}).execute(); await tx.insertInto('problem_contacts').values({revision_id: r.id, org: mark, contact: mark, email: mail('lienhe')}).execute(); return {id: p.id, revision: r.id};
  });
}
export const code = async (p: Promise<unknown>): Promise<string> => p.then(() => 'ok', e => (e as {code?: string}).code ?? String(e));
