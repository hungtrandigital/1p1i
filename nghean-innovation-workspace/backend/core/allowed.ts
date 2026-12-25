import {PERMISSIONS, widest, type Action, type Who} from '../contracts/permissions.ts';
import {EXPERT_ACTIONS, type CaseState, type RoundState, type Transition} from '../contracts/states.ts';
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
/* Hồ sơ có đang chờ chính người này không: bộ lọc `mine`. ready: đủ phiếu; short: số chuyên gia còn lại dưới mức tối thiểu; barred: vòng bật tách người và họ đã lập biên bản. */
export type Pending = {status: CaseState; handlerId: string | null; round: {state: RoundState; ready: boolean; short: boolean; barred: boolean} | null};
export function waitsForMe(who: Who & {accountId: string}, c: Pending): boolean {
  const r = c.status === 'evaluating' ? c.round : null;
  if (r?.state === 'minuted') return !r.barred && widest(who, 'decision.create') !== null;
  if (!widest(who, 'case.classify') || (c.handlerId && c.handlerId !== who.accountId)) return false;
  return ['received', 'review', 'eligible', 'decided'].includes(c.status) || (r?.state === 'open' && (r.ready || r.short));
}
/* Căn cứ của lệnh nằm ở bản ghi con mà trang có thể tải riêng (biên bản, tập phiếu, tệp): người gọi gửi đúng cái họ đang xem. So sau sameVersion, trong khóa dòng cha. */
export function sameBasis(path: string, sent: string | readonly string[], current: string | readonly string[], version: number) {
  const a = new Set([sent].flat()), b = new Set([current].flat()); if (a.size !== b.size || [...b].some(x => !a.has(x))) throw new Problem('version_conflict', {currentVersion: version, fields: [{path: 'body/' + path, code: 'stale'}]});
}
export function sameVersion(sent: number, current: number) { if (sent !== current) throw new Problem('version_conflict', {currentVersion: current}); }
