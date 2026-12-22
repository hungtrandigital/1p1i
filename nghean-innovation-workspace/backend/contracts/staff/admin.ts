/* Tài khoản cán bộ, đơn vị, nhật ký hệ thống. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {STAFF_KINDS} from '../permissions.ts';
import {obj, pageOf, paging, routes, Time, Uuid, Version} from '../route.ts';
import {Ref, StaffRole, V, cmd, get, line, make, opt, orNull} from './common.ts';
import {AuditLine} from './records.ts';

export const StaffAccount = obj({id: Uuid, login: orNull(Type.String({description: 'null khi tài khoản chuyên gia đã bị gỡ'})), email: orNull(M.Email), name: Type.String(), kind: M.oneOf(STAFF_KINDS), roles: Type.Array(StaffRole), unit: orNull(Ref), status: Type.Enum(['invited', 'active', 'suspended']), mfaEnrolled: Type.Boolean(), lastSeenAt: orNull(Time), version: Version});
export const OrgUnit = obj({id: Uuid, name: Type.String(), kind: Type.Enum(['centre', 'agency', 'enterprise', 'school']), seesAll: Type.Boolean(), active: Type.Boolean(), version: Version});
export const onAccount = {...cmd, response: StaffAccount} as const;

export const ADMIN = routes({
  listStaff: {...get, path: '/staff-accounts', summary: 'Tài khoản cán bộ', access: 'staff.read', query: obj({...paging, q: opt(Type.String({maxLength: 100})), role: opt(StaffRole), status: opt(StaffAccount.properties.status)}), response: pageOf(StaffAccount)},
  inviteStaff: {...make, path: '/staff-accounts', summary: 'Mời cán bộ', access: 'staff.manage', body: obj({email: M.Email, name: line(), kind: Type.Enum(['officer', 'tech']), roles: Type.Array(StaffRole, {minItems: 1, uniqueItems: true}), unitId: orNull(Uuid)}), response: StaffAccount},
  setStaffRoles: {...onAccount, path: '/staff-accounts/{id}/roles', summary: 'Đổi vai trò trong cùng loại tài khoản', access: 'staff.manage', body: obj({...V, roles: Type.Array(StaffRole, {minItems: 1, uniqueItems: true}), unitId: orNull(Uuid)})},
  suspendStaff: {...onAccount, path: '/staff-accounts/{id}/suspend', summary: 'Khóa, kết thúc phiên', access: 'staff.manage', body: obj(V)},
  restoreStaff: {...onAccount, path: '/staff-accounts/{id}/restore', summary: 'Mở khóa', access: 'staff.manage', body: obj(V)},
  resetStaffMfa: {...onAccount, path: '/staff-accounts/{id}/reset-mfa', summary: 'Đặt lại hai lớp', access: 'staff.manage', body: obj(V)},
  listOrgUnits: {...get, path: '/org-units', summary: 'Đơn vị', access: 'unit.manage', query: obj(paging), response: pageOf(OrgUnit)},
  createOrgUnit: {...make, path: '/org-units', summary: 'Thêm đơn vị', access: 'unit.manage', body: obj({name: line(), kind: OrgUnit.properties.kind}), response: OrgUnit},
  updateOrgUnit: {...cmd, method: 'PUT', path: '/org-units/{id}', summary: 'Sửa đơn vị', access: 'unit.manage', body: obj({...V, name: line(), active: Type.Boolean()}), response: OrgUnit},
  listAudit: {...get, path: '/audit', summary: 'Nhật ký hệ thống', access: 'audit.read_system', query: obj({...paging, action: opt(Type.String({maxLength: 60})), actorId: opt(Uuid), code: opt(Type.String({maxLength: 30})), from: opt(Type.String({format: 'date'})), to: opt(Type.String({format: 'date'}))}), response: pageOf(AuditLine)},
});
