import {sql} from 'kysely';
import type {Db, Tx} from '../db/client.ts';
import type {Actor} from './actor.ts';
import type {App, Config} from './config.ts';
import {hashToken, newToken, readToken} from './cookies.ts';
import {Problem} from './errors.ts';
/* Phiên của hai bên nằm ở hai bảng khác nhau; tiến trình này không tra bảng của bên kia. */
export const SESSION = {portal: {seconds: 30 * 86400, idleSeconds: null}, staff: {seconds: 12 * 3600, idleSeconds: 2 * 3600}} as const;
export async function openSession(tx: Tx, app: App, accountId: string): Promise<{token: string; maxAge: number}> {
  const token = newToken(), maxAge = SESSION[app].seconds;
  await tx.insertInto(app === 'portal' ? 'portal_sessions' : 'staff_sessions').values({token_hash: hashToken(token), account_id: accountId, expires_at: new Date(Date.now() + maxAge * 1000)}).execute(); return {token, maxAge};
}
export const closeSession = (tx: Tx, app: App, id: string) => tx.deleteFrom(app === 'portal' ? 'portal_sessions' : 'staff_sessions').where('id', '=', id).execute();

export const authenticator = (db: Db, app: App, mfa: Config['staffMfa'] = 'required') => async (cookie: string | undefined): Promise<Actor | null> => {
  const token = readToken(app, cookie); if (!token) return null;
  return app === 'portal' ? portal(db, hashToken(token)) : staff(db, hashToken(token), mfa);
};
const stale = sql<boolean>`s.last_seen_at < now() - interval '1 minute'`;
async function portal(db: Db, hash: Buffer): Promise<Actor | null> {
  const s = await db.selectFrom('portal_sessions as s').innerJoin('portal_accounts as a', 'a.id', 's.account_id').where('s.token_hash', '=', hash).where('s.expires_at', '>', sql<Date>`now()`).where('a.status', '=', 'active').select(['s.id', 'a.id as account', stale.as('stale')]).executeTakeFirst();
  if (!s) return null; if (s.stale) await db.updateTable('portal_sessions').set({last_seen_at: sql`now()`}).where('id', '=', s.id).execute();
  return {app: 'portal', accountId: s.account, sessionId: s.id, roles: ['author'], verified: true};
}
async function staff(db: Db, hash: Buffer, mfa: Config['staffMfa']): Promise<Actor | null> {
  const s = await db.selectFrom('staff_sessions as s').innerJoin('staff_accounts as a', 'a.id', 's.account_id').leftJoin('org_units as u', 'u.id', 'a.org_unit_id').leftJoin('experts as e', 'e.account_id', 'a.id').leftJoin('staff_totp as t', join => join.onRef('t.account_id', '=', 'a.id').on('t.confirmed_at', 'is not', null))
    .where('s.token_hash', '=', hash).where('s.expires_at', '>', sql<Date>`now()`).where('s.last_seen_at', '>', sql<Date>`now() - make_interval(secs => ${SESSION.staff.idleSeconds})`)
    .select(['s.id', 'a.id as account', 'a.kind', 'a.status', 's.mfa_at', 't.account_id as totp', 'u.id as unit', 'u.sees_all', 'e.id as expert', stale.as('stale'), sql<string[]>`ARRAY(SELECT role FROM staff_roles WHERE account_id = a.id ORDER BY role)`.as('roles')]).executeTakeFirst();
  if (!s) return null; /* Khóa tài khoản không xóa phiên: người đang giữ phiên được biết lý do. Mở lại thì phiên cũ mới bị xóa. */
  if (s.status !== 'active') throw new Problem(s.status === 'suspended' ? 'account_suspended' : 'unauthenticated');
  if (s.stale) await db.updateTable('staff_sessions').set({last_seen_at: sql`now()`}).where('id', '=', s.id).execute();
  /* Cán bộ và quản trị kỹ thuật luôn phải qua hai lớp; chuyên gia chỉ khi đã bật. */
  return {app: 'staff', accountId: s.account, sessionId: s.id, roles: s.roles as Actor['roles'], ...(s.unit && {unit: {id: s.unit, seesAll: !!s.sees_all}}), ...(s.expert && {expertId: s.expert}), verified: mfa === 'off' || !!s.mfa_at || (s.kind === 'expert' && !s.totp)};
}
