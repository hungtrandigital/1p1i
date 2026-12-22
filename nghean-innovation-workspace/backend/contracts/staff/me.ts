/* Đăng nhập, tài khoản của tôi, thông báo, danh mục. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {STAFF_KINDS} from '../permissions.ts';
import {Empty, obj, pageOf, paging, routes, Uuid, Version} from '../route.ts';
import {Ref, StaffRole, Token, V, get, line, opt, orNull} from './common.ts';

export const StaffMe = obj({id: Uuid, login: Type.String(), email: orNull(M.Email), name: Type.String(), kind: M.oneOf(STAFF_KINDS), roles: Type.Array(StaffRole), unit: orNull(obj({...Ref.properties, seesAll: Type.Boolean()})), expertId: orNull(Uuid),
  mfa: Type.Enum(['ok', 'confirm', 'enroll'], {description: 'confirm: cần nhập mã; enroll: chưa cài hai lớp. Khác ok thì các API khác trả mfa_required'}), permissions: Type.Array(Type.String())});

export const Support = obj({name: orNull(Type.String()), phone: orNull(M.Phone), email: orNull(M.Email), version: Version});

export const ME = routes({
  login: {method: 'POST', path: '/auth/login', summary: 'Đăng nhập. Đúng mật khẩu nhưng tài khoản bị khóa thì account_suspended', access: 'public', body: obj({login: M.LoginName, password: Type.String({maxLength: 200})}), response: StaffMe, status: 200},
  getSupport: {...get, path: '/support', summary: 'Nơi chuyên gia liên hệ khi quên mật khẩu hoặc bị khóa; gọi được trước khi đăng nhập', access: 'public', response: Support},
  updateSupport: {method: 'PUT', path: '/support', summary: 'Sửa nơi liên hệ; có hiệu lực ngay, có ghi nhật ký. Để null là ẩn', access: 'support.manage', body: obj({...V, name: orNull(line(160)), phone: orNull(M.Phone), email: orNull(M.Email)}), response: Support, status: 200},
  startMfa: {method: 'POST', path: '/auth/mfa/enroll', summary: 'Lấy khóa để cài ứng dụng xác thực', access: 'pre_mfa', response: obj({secret: Type.String(), uri: Type.String()}), status: 200},
  confirmMfa: {method: 'POST', path: '/auth/mfa', summary: 'Xác nhận mã sáu số; lần đầu thì bật hai lớp', access: 'pre_mfa', body: obj({code: Type.String({pattern: '^\\d{6}$'})}), response: StaffMe, status: 200},
  logout: {method: 'POST', path: '/auth/logout', summary: 'Đăng xuất', access: 'pre_mfa', response: Empty, status: 204},
  acceptInvite: {method: 'POST', path: '/auth/invites/accept', summary: 'Nhận lời mời, đặt mật khẩu, khai tài khoản cổng', access: 'public', body: obj({token: Token, password: M.Password, portalEmail: orNull(M.Email)}), response: Empty, status: 204},
  forgotPassword: {method: 'POST', path: '/auth/password/forgot', summary: 'Xin đặt lại mật khẩu; luôn trả 202. Chuyên gia không có email thì nhờ cán bộ cấp lại', access: 'public', body: obj({email: M.Email}), response: Empty, status: 202},
  resetPassword: {method: 'POST', path: '/auth/password/reset', summary: 'Đặt lại mật khẩu', access: 'public', body: obj({token: Token, password: M.Password}), response: Empty, status: 204},
  getMe: {...get, path: '/me', summary: 'Tài khoản của tôi', access: 'pre_mfa', response: StaffMe},
  changePassword: {method: 'POST', path: '/me/password', summary: 'Đổi mật khẩu, đăng xuất nơi khác', access: 'me.update', body: obj({current: Type.String({maxLength: 200}), next: M.Password}), response: Empty, status: 204},
  listNotifications: {...get, path: '/notifications', summary: 'Thông báo', access: 'me.notifications', query: obj({...paging, unread: opt(Type.Boolean())}), response: pageOf(M.Notification)},
  readNotifications: {method: 'POST', path: '/notifications/read', summary: 'Đánh dấu đã đọc', access: 'me.notifications', body: obj({ids: Type.Array(Uuid, {minItems: 1, maxItems: 100})}), response: Empty, status: 204},
  getCatalog: {...get, path: '/catalog', summary: 'Danh mục', access: 'rules.read', response: M.CatalogView},
});
