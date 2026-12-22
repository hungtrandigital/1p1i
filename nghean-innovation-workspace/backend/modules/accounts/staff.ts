import {sql} from 'kysely';
import {STAFF} from '../../contracts/staff.ts';
import {widest} from '../../contracts/permissions.ts';
import type {Actor} from '../../core/actor.ts';
import {expertActions, sameVersion} from '../../core/allowed.ts';
import {audit} from '../../core/audit.ts';
import {setToken} from '../../core/cookies.ts';
import {fails, Problem} from '../../core/errors.ts';
import {loginName} from '../../core/identity.ts';
import {checkPassword, hashPassword, newPassword} from '../../core/password.ts';
import {staged, type Replays} from '../../core/run.ts';
import {casesIn, notOwnCase} from '../../core/scope.ts';
import type {Handlers} from '../../core/server.ts';
import type {Services} from '../../core/services.ts';
import {openSession} from '../../core/session.ts';
import type {Db, Tx} from '../../db/client.ts';
import {staffMe} from '../me/view.ts';
import {checkLimits, clearLimits, failed, limit} from './limits.ts';

/* Mật khẩu chỉ tồn tại trong phản hồi của lệnh cấp. Cơ sở dữ liệu có mã băm và một dòng "ai cấp, lúc nào"; nhật ký, việc nền, bản ghi chống gửi lặp chỉ có ID. */
type By = {actor: Actor | null; requestId: string}; type How = 'issued' | 'reissued' | 'self';
async function setPassword(tx: Tx, by: By, accountId: string, hash: string, how: How, action: string, subject: [string, string], fields: string[]) {
  await tx.updateTable('staff_accounts').set({password_hash: hash, version: sql`version + 1`}).where('id', '=', accountId).execute();
  /* Mật khẩu cũ và mọi phiên khác hết hiệu lực ngay; mã đặt lại còn treo cũng vậy. */
  await tx.deleteFrom('staff_sessions').where('account_id', '=', accountId).$if(how === 'self', q => q.where('id', '!=', by.actor!.sessionId)).execute();
  await tx.updateTable('staff_tokens').set({revoked_at: sql`now()`}).where('account_id', '=', accountId).where('used_at', 'is', null).where('revoked_at', 'is', null).execute();
  const audit_id = await audit(tx, by, {action, subject, fields}); await tx.insertInto('password_issues').values({account_id: accountId, how, issued_by: by.actor!.accountId, audit_id}).execute();
}
const taken = (path: string) => new Problem('duplicate', {fields: [{path, code: 'duplicate'}]});
/* Hai cán bộ đặt cùng một tên cùng lúc: ràng buộc duy nhất chặn người sau. */
const clash = (e: unknown): never => { const x = e as {code?: string; constraint?: string}; throw x.code === '23505' ? taken(x.constraint?.includes('email') ? 'email' : 'body/login') : e; };
const readLogin = (text: string) => { const l = loginName(text); if (!l) throw fails('body/login', 'format'); return l; };
async function free(tx: Tx, column: 'login' | 'email', value: string, mine: string | null, path: string) {
  if (await tx.selectFrom('staff_accounts').select('id').where(x => x.or([x('login', '=', value), x('email', '=', value)])).where(sql<boolean>`id IS DISTINCT FROM ${mine}::uuid`).executeTakeFirst()) throw taken(column === 'email' ? 'email' : path);
}

export async function expertView(tx: Tx, actor: Actor, id: string) {
  const e = await tx.selectFrom('experts as e').leftJoin('staff_accounts as a', 'a.id', 'e.account_id').selectAll('e').select(['a.login', 'a.status as accountStatus']).where('e.id', '=', id).executeTakeFirst(); if (!e) throw new Problem('not_found');
  const issue = e.account_id ? await tx.selectFrom('password_issues as p').innerJoin('staff_accounts as b', 'b.id', 'p.issued_by').select(['p.how', 'p.issued_at', 'b.id', 'b.name']).where('p.account_id', '=', e.account_id).orderBy('p.issued_at', 'desc').orderBy('p.id', 'desc').limit(1).executeTakeFirst() : null;
  const invite = e.account_id ? null : await tx.selectFrom('staff_tokens').select(sql<boolean>`expires_at > now()`.as('live')).where('expert_id', '=', id).where('used_at', 'is', null).where('revoked_at', 'is', null).orderBy('id', 'desc').limit(1).executeTakeFirst();
  const {rows: [n]} = await sql<{n: number}>`SELECT count(*)::int n FROM assignments s JOIN review_rounds r ON r.id = s.round_id JOIN cases c ON c.id = r.case_id WHERE s.expert_id = ${id}::uuid AND s.state IN ('pending', 'accepted') AND ${casesIn({actor, scope: 'unit'})} AND ${notOwnCase(actor)}`.execute(tx);
  /* Liên hệ và tài khoản chỉ cho người quản lý chuyên gia và chính chuyên gia đó. */
  const full = !!widest(actor, 'expert.manage') || actor.expertId === id, account = e.account_id ? e.accountStatus === 'suspended' ? 'suspended' as const : 'linked' as const : invite ? invite.live ? 'invited' as const : 'expired' as const : 'none' as const;
  return {id: e.id, name: e.name, title: e.title, org: e.org, field: e.field, sectors: e.sectors as 'urban'[], email: full ? e.email : null, phone: full ? e.phone : null, status: e.status as 'active', pausedBy: e.paused_by as 'self' | null, pauseReason: e.pause_reason, openAssignments: n!.n,
    account: full ? account : null, actions: expertActions(actor, {status: e.status, account, email: e.email}), login: full ? e.login : null, password: full && issue ? {how: issue.how as How, by: {id: issue.id, name: issue.name}, at: issue.issued_at.toISOString()} : null, version: e.version};
}
type OnExpert = {tx: Tx; actor: Actor | null; params: {id: string}; body: {version: number}};
/* Khóa dòng chuyên gia trước, tài khoản sau. */
async function openExpert({tx, params, body}: OnExpert) {
  const e = await tx.selectFrom('experts').selectAll().where('id', '=', params.id).forUpdate().executeTakeFirst(); if (!e) throw new Problem('not_found'); sameVersion(body.version, e.version);
  const account = e.account_id ? await tx.selectFrom('staff_accounts').select(['id', 'login', 'email', 'status']).where('id', '=', e.account_id).forUpdate().executeTakeFirstOrThrow() : null; return {expert: e, account};
}
const touch = (tx: Tx, id: string, set: {account_id?: string} = {}) => tx.updateTable('experts').set({...set, version: sql`version + 1`}).where('id', '=', id).execute();
const status = (from: string, to: string, action: string) => async (c: OnExpert & {requestId: string}) => {
  const {expert, account} = await openExpert(c); if (account?.status !== from) throw new Problem('state_conflict');
  await c.tx.updateTable('staff_accounts').set({status: to, version: sql`version + 1`}).where('id', '=', account.id).execute(); /* Khóa thì phiên còn đó nhưng vô dụng, chỉ để báo lý do; mở lại thì không phiên cũ nào được sống lại. */ if (to === 'active') await c.tx.deleteFrom('staff_sessions').where('account_id', '=', account.id).execute();
  await touch(c.tx, expert.id); await audit(c.tx, c, {action, subject: ['expert', expert.id], from, to}); return expertView(c.tx, c.actor!, expert.id);
};

const byName = (db: Db | Tx, name: string) => db.selectFrom('staff_accounts').select(['id', 'login', 'email', 'password_hash', 'status']).where(x => x.or([x('login', '=', name), x('email', '=', name)])).where('status', 'in', ['active', 'suspended']);
const names = (...all: (string | null)[]) => [...new Set(all)].filter(x => x !== null).map(x => limit('login', x));
const fresh = async () => { const password = newPassword(); return {password, hash: await hashPassword(password)}; };
export const accountsStaff = (s: Pick<Services, 'staffMfa'>): Handlers<typeof STAFF, Tx> => ({
  login: staged(STAFF.login, async ({db, body, ip}) => {
    const name = loginName(body.login)?.value ?? null, limits = [limit('login', name ?? body.login.trim().toLowerCase()), limit('ip', ip)]; let a: {password_hash: string | null} | undefined;
    const ok = await checkPassword(body.password, async () => { await checkLimits(db, limits); a = name ? await byName(db, name).executeTakeFirst() : undefined; return a?.password_hash ?? null; }); return {name, limits, a, ok};
  }, async ({tx, setCookie}, {name, limits, a, ok}) => {
    if (!ok) return failed(tx, limits, new Problem('unauthenticated'));
    /* Trong lúc băm, cán bộ có thể vừa cấp lại hoặc khóa: đọc lại, có khóa dòng, rồi mới mở phiên. */
    const now = await byName(tx, name!).forShare().executeTakeFirst(); if (now?.password_hash !== a!.password_hash) throw new Problem('unauthenticated'); if (now?.status !== 'active') throw new Problem('account_suspended');
    await clearLimits(tx, names(name, now.login, now.email)); const {token, maxAge} = await openSession(tx, 'staff', now.id); setCookie(setToken('staff', token, maxAge)); return staffMe(tx, now.id, s.staffMfa === 'off');
  }),
  changePassword: staged(STAFF.changePassword, async ({db, actor, body}) => {
    const id = actor!.accountId, limits = [limit('current', id)]; let old: string | null = null;
    const ok = await checkPassword(body.current, async () => { await checkLimits(db, limits); old = (await db.selectFrom('staff_accounts').select('password_hash').where('id', '=', id).executeTakeFirstOrThrow()).password_hash; return old; }); return {id, limits, old, ok, hash: ok ? await hashPassword(body.next) : ''};
  }, async ({tx, actor, requestId}, {id, limits, old, ok, hash}) => {
    if (!ok) return failed(tx, limits, fails('body/current', 'wrong'));
    const now = await tx.selectFrom('staff_accounts').select('password_hash').where('id', '=', id).forUpdate().executeTakeFirstOrThrow(); if (now.password_hash !== old) throw new Problem('unauthenticated');
    await setPassword(tx, {actor, requestId}, id, hash, 'self', 'me.password_change', ['staff', id], []); await clearLimits(tx, limits); return null;
  }),
  createExpertAccount: staged(STAFF.createExpertAccount, fresh, async (c, {password, hash}) => {
    const {tx, actor} = c, l = readLogin(c.body.login), {expert: e, account} = await openExpert(c); if (account) throw taken('account');
    const email = l.kind === 'email' ? l.value : e.email; await free(tx, 'login', l.value, null, 'body/login'); if (email) await free(tx, 'email', email, null, 'email');
    const a = await tx.insertInto('staff_accounts').values({kind: 'expert', login: l.value, email, name: e.name, status: 'active'}).returning('id').executeTakeFirstOrThrow().catch(clash);
    await tx.insertInto('staff_roles').values({account_id: a.id, kind: 'expert', role: 'expert'}).execute(); await touch(tx, e.id, {account_id: a.id});
    await tx.updateTable('staff_tokens').set({revoked_at: sql`now()`}).where('expert_id', '=', e.id).where('used_at', 'is', null).where('revoked_at', 'is', null).execute();
    await setPassword(tx, c, a.id, hash, 'issued', 'expert.account_create', ['expert', e.id], ['login']); await clearLimits(tx, names(l.value, email)); return {id: e.id, login: l.value, password, expert: await expertView(tx, actor!, e.id)};
  }),
  reissueExpertPassword: staged(STAFF.reissueExpertPassword, fresh, async (c, {password, hash}) => {
    const {tx, actor} = c, l = c.body.login === null ? null : readLogin(c.body.login), {expert: e, account} = await openExpert(c); if (!account?.login) throw new Problem('state_conflict');
    if (l && l.value !== account.login) { await free(tx, 'login', l.value, account.id, 'body/login'); await tx.updateTable('staff_accounts').set({login: l.value, ...(l.kind === 'email' && {email: l.value})}).where('id', '=', account.id).execute().catch(clash); }
    const login = l?.value ?? account.login; await touch(tx, e.id); await setPassword(tx, c, account.id, hash, 'reissued', 'expert.password_reissue', ['expert', e.id], login !== account.login ? ['login'] : []);
    /* Người đó có thể đã gõ sai bằng tên cũ hoặc bằng email. */ await clearLimits(tx, names(login, account.login, account.email)); return {id: e.id, login, password, expert: await expertView(tx, actor!, e.id)};
  }),
  suspendExpertAccount: status('active', 'suspended', 'expert.account_suspend'), restoreExpertAccount: status('suspended', 'active', 'expert.account_restore'),
});
/* Gửi lại lệnh cấp: không có mật khẩu để trả, chỉ báo đã tạo. */
const issued = async ({tx, actor}: {tx: Tx; actor: Actor | null}, id: string) => { const expert = await expertView(tx, actor!, id); if (!expert.login) throw new Problem('not_found'); return {id, login: expert.login, password: null, expert}; };
const again = ({tx, actor}: {tx: Tx; actor: Actor | null}, id: string) => expertView(tx, actor!, id);
export const accountsReplays: Replays<typeof STAFF, Tx> = {createExpertAccount: issued, reissueExpertPassword: issued, suspendExpertAccount: again, restoreExpertAccount: again};
