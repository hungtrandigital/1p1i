/* Thành viên và người đứng tên hồ sơ. */
import * as M from '../models.ts';
import {Id, obj, routes, Uuid} from '../route.ts';
import {OwnCase} from './cases.ts';
import {line, Token, V} from './common.ts';

export const MEMBERS = routes({
  inviteMember: {method: 'POST', path: '/cases/{id}/members', summary: 'Mời thành viên qua email', access: 'member.manage', key: true, params: Id, body: obj({...V, name: line(), email: M.Email}), response: OwnCase, status: 200},
  removeMember: {method: 'DELETE', path: '/cases/{id}/members/{memberId}', summary: 'Gỡ thành viên', access: 'member.manage', params: obj({id: Uuid, memberId: Uuid}), query: obj(V), response: OwnCase, status: 200},
  offerLead: {method: 'POST', path: '/cases/{id}/offer-lead', summary: 'Mời nhận đứng tên', access: 'member.offer_lead', key: true, params: Id, body: obj({...V, memberId: Uuid}), response: OwnCase, status: 200},
  acceptLead: {method: 'POST', path: '/cases/{id}/accept-lead', summary: 'Nhận đứng tên', access: 'member.accept_lead', key: true, params: Id, body: obj(V), response: OwnCase, status: 200},
  acceptMemberInvite: {method: 'POST', path: '/member-invites/accept', summary: 'Nhận lời mời vào nhóm', access: 'member.accept_invite', key: true, body: obj({token: Token}), response: OwnCase, status: 200},
});
