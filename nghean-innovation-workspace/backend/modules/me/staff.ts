import {catalogView} from '../../contracts/models.ts';
import {PERMISSIONS, widest, type Action} from '../../contracts/permissions.ts';
import type {STAFF} from '../../contracts/staff.ts';
import {clearToken} from '../../core/cookies.ts';
import type {Handlers} from '../../core/server.ts';
import {closeSession} from '../../core/session.ts';
import type {Tx} from '../../db/client.ts';
/* Phần tối thiểu để tiến trình cán bộ chạy thật từ đầu tới cuối. Đăng nhập, hai lớp, lời mời thuộc gói tài khoản. */
export const meStaff: Handlers<typeof STAFF, Tx> = {
  getCatalog: async () => catalogView(),
  getMe: async ({tx, actor}) => {
    const a = await tx.selectFrom('staff_accounts as a').leftJoin('org_units as u', 'u.id', 'a.org_unit_id').leftJoin('staff_totp as t', 't.account_id', 'a.id').select(['a.id', 'a.email', 'a.name', 'a.kind', 'u.id as unit', 'u.name as unitName', 'u.sees_all', 't.confirmed_at']).where('a.id', '=', actor!.accountId).executeTakeFirstOrThrow();
    return {id: a.id, login: a.email, email: a.email, name: a.name, kind: a.kind as 'officer', roles: actor!.roles as 'expert'[], unit: a.unit ? {id: a.unit, name: a.unitName!, seesAll: !!a.sees_all} : null, expertId: actor!.expertId ?? null,
      mfa: actor!.verified ? 'ok' : a.confirmed_at ? 'confirm' : 'enroll', permissions: (Object.keys(PERMISSIONS) as Action[]).filter(x => widest(actor!.roles, x))};
  },
  logout: async ({tx, actor, setCookie}) => { await closeSession(tx, 'staff', actor!.sessionId); setCookie(clearToken('staff')); return null; },
};
