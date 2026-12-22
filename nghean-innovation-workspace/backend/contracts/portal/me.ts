/* Đăng ký, đăng nhập, tài khoản của tôi, danh mục. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {Empty, obj, routes, Uuid, Version} from '../route.ts';
import {Accepted, line, orNull, Token, V} from './common.ts';

export const PortalAccount = obj({id: Uuid, email: M.Email, name: Type.String(), org: Type.String(), phone: orNull(Type.String()), emailVerified: Type.Boolean(), version: Version});

export const ME = routes({
  register: {method: 'POST', path: '/auth/register', summary: 'Đăng ký; luôn trả 202', access: 'public', body: obj({email: M.Email, password: M.Password, name: line(), org: Type.String({maxLength: 200}), phone: orNull(M.Phone)}), response: Accepted, status: 202},
  verifyEmail: {method: 'POST', path: '/auth/verify-email', summary: 'Xác minh email', access: 'public', body: obj({token: Token}), response: Empty, status: 204},
  login: {method: 'POST', path: '/auth/login', summary: 'Đăng nhập', access: 'public', body: obj({email: M.Email, password: Type.String({maxLength: 200})}), response: PortalAccount, status: 200},
  logout: {method: 'POST', path: '/auth/logout', summary: 'Đăng xuất', access: 'account.read', response: Empty, status: 204},
  forgotPassword: {method: 'POST', path: '/auth/password/forgot', summary: 'Xin đặt lại mật khẩu; luôn trả 202', access: 'public', body: obj({email: M.Email}), response: Accepted, status: 202},
  resetPassword: {method: 'POST', path: '/auth/password/reset', summary: 'Đặt lại mật khẩu', access: 'public', body: obj({token: Token, password: M.Password}), response: Empty, status: 204},
  getMe: {method: 'GET', path: '/me', summary: 'Tài khoản của tôi', access: 'account.read', response: PortalAccount, status: 200},
  updateMe: {method: 'PUT', path: '/me', summary: 'Sửa thông tin', access: 'account.update', body: obj({...V, name: line(), org: Type.String({maxLength: 200}), phone: orNull(M.Phone)}), response: PortalAccount, status: 200},
  changePassword: {method: 'POST', path: '/me/password', summary: 'Đổi mật khẩu, đăng xuất nơi khác', access: 'account.update', body: obj({current: Type.String({maxLength: 200}), next: M.Password}), response: Empty, status: 204},
  eraseMe: {method: 'POST', path: '/me/erase', summary: 'Xóa tài khoản và nội dung', access: 'account.erase', key: true, minimal: true, body: obj({password: Type.String({maxLength: 200})}), response: Accepted, status: 202},
  getCatalog: {method: 'GET', path: '/catalog', summary: 'Danh mục', access: 'public', response: M.CatalogView, status: 200},
});
