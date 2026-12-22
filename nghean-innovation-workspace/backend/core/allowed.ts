import {PERMISSIONS, widest, type Action, type Who} from '../contracts/permissions.ts';
import {EXPERT_ACTIONS, type Transition} from '../contracts/states.ts';
import {Problem} from './errors.ts';
type Table = Record<string, Transition<string>>;
/* Lệnh mà vai trò và trạng thái cho phép, để giao diện biết nút nào hiện. Điều kiện chi tiết vẫn do lệnh kiểm. */
export const allowed = (app: 'portal' | 'staff', who: Who, table: Table, state: string): string[] =>
  Object.entries(table).filter(([a, t]) => t.from.includes(state) && PERMISSIONS[a as Action].app === app && widest(who, a as Action) !== null).map(([a]) => a);
/* Lệnh trên một chuyên gia, theo tên route. Tài khoản đã gỡ thì tính là chưa có. */
export type ExpertAccount = 'none' | 'invited' | 'expired' | 'linked' | 'suspended';
type ExpertAction = typeof EXPERT_ACTIONS[number];
export function expertActions(who: Who, e: {status: string; account: ExpertAccount; email: string | null}): ExpertAction[] {
  const has = e.account === 'linked' || e.account === 'suspended', out: ExpertAction[] = [];
  if (widest(who, 'expert.manage')) out.push('updateExpert', e.status === 'paused' ? 'resumeExpert' : 'pauseExpert', ...(has ? ['reissueExpertPassword', e.account === 'suspended' ? 'restoreExpertAccount' : 'suspendExpertAccount'] as const : ['createExpertAccount'] as const));
  if (widest(who, 'expert.invite')) out.push(...(has ? ['unlinkExpert'] as const : e.email ? ['inviteExpert'] as const : []), ...(e.account === 'invited' ? ['revokeExpertInvite'] as const : []));
  return out;
}
/* Kiểm bước hiện tại và trả trạng thái mới; bảng để null thì giữ nguyên. */
export function step<S extends string>(table: Record<string, Transition<S>>, action: string, state: S): S {
  const t = table[action]; if (!t) throw new Error('Không có lệnh ' + action);
  if (!t.from.includes(state)) throw new Problem('state_conflict');
  return t.to ?? state;
}
export function sameVersion(sent: number, current: number) { if (sent !== current) throw new Problem('version_conflict', {currentVersion: current}); }
