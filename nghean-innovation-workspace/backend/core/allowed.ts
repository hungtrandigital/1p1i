import {PERMISSIONS, widest, type Action, type Role} from '../contracts/permissions.ts';
import type {Transition} from '../contracts/states.ts';
import {Problem} from './errors.ts';
type Table = Record<string, Transition<string>>;
/* Lệnh mà vai trò và trạng thái cho phép, để giao diện biết nút nào hiện. Điều kiện chi tiết vẫn do lệnh kiểm. */
export const allowed = (app: 'portal' | 'staff', roles: readonly Role[], table: Table, state: string): string[] =>
  Object.entries(table).filter(([a, t]) => t.from.includes(state) && PERMISSIONS[a as Action].app === app && widest(roles, a as Action) !== null).map(([a]) => a);
/* Kiểm bước hiện tại và trả trạng thái mới; bảng để null thì giữ nguyên. */
export function step<S extends string>(table: Record<string, Transition<S>>, action: string, state: S): S {
  const t = table[action]; if (!t) throw new Error('Không có lệnh ' + action);
  if (!t.from.includes(state)) throw new Problem('state_conflict');
  return t.to ?? state;
}
export function sameVersion(sent: number, current: number) { if (sent !== current) throw new Problem('version_conflict', {currentVersion: current}); }
