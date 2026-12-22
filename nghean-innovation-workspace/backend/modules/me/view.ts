import {PERMISSIONS, widest, type Action, type Role} from '../../contracts/permissions.ts';
import type {Tx} from '../../db/client.ts';
/* Thông tin trả cho người vừa đăng nhập và cho GET /me. verified: phiên này đã qua hai lớp chưa, hay không cần. */
export async function staffMe(tx: Tx, id: string, verified: boolean) {
  const a = await tx.selectFrom('staff_accounts as a').leftJoin('org_units as u', 'u.id', 'a.org_unit_id').leftJoin('staff_totp as t', 't.account_id', 'a.id').leftJoin('experts as e', 'e.account_id', 'a.id').select(['a.id', 'a.login', 'a.email', 'a.name', 'a.kind', 'u.id as unit', 'u.name as unitName', 'u.sees_all', 't.confirmed_at', 'e.id as expert']).where('a.id', '=', id).executeTakeFirstOrThrow();
  const roles = (await tx.selectFrom('staff_roles').select('role').where('account_id', '=', id).orderBy('role').execute()).map(r => r.role as Exclude<Role, 'visitor' | 'author'>), ok = verified || (a.kind === 'expert' && !a.confirmed_at);
  return {id: a.id, login: a.login!, email: a.email, name: a.name, kind: a.kind as 'officer', roles, unit: a.unit ? {id: a.unit, name: a.unitName!, seesAll: !!a.sees_all} : null, expertId: a.expert,
    mfa: ok ? 'ok' as const : a.confirmed_at ? 'confirm' as const : 'enroll' as const, permissions: (Object.keys(PERMISSIONS) as Action[]).filter(x => widest(roles, x))};
}
