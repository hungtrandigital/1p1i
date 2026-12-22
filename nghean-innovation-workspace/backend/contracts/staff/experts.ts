/* Chuyên gia và tài khoản của họ. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {Id, obj, pageOf, paging, routes, Uuid, Version} from '../route.ts';
import * as S from '../states.ts';
import {PasswordIssue, Reason, V, cmd, get, line, make, opt, orNull} from './common.ts';

/* email, phone, account, login, password chỉ hiện cho người có `expert.manage` và chính chuyên gia đó; người khác nhận null. */
export const Expert = obj({id: Uuid, name: Type.String(), title: Type.String(), org: Type.String(), field: Type.String(), sectors: Type.Array(M.Sector), email: orNull(M.Email), phone: orNull(Type.String()), status: Type.Enum(['active', 'paused']), pausedBy: orNull(Type.Enum(['self', 'staff'])), pauseReason: orNull(Type.String()), openAssignments: Type.Integer({minimum: 0, description: 'Chỉ tính hồ sơ người gọi xem được'}),
  account: orNull(Type.Enum(['none', 'invited', 'expired', 'linked', 'suspended'])), login: orNull(Type.String()), password: orNull(PasswordIssue), actions: Type.Array(Type.Enum([...S.EXPERT_ACTIONS]), {description: 'Tên lệnh (operationId) người gọi làm được lúc này'}), version: Version});
export const ExpertInput = {name: line(160), title: Type.String({maxLength: 160}), org: Type.String({maxLength: 160}), field: Type.String({maxLength: 160}), sectors: Type.Array(M.Sector, {minItems: 1, uniqueItems: true}), email: orNull(M.Email), phone: orNull(M.Phone)};
export const Credentials = obj({id: Uuid, login: Type.String(), password: Type.Union([Type.String(), Type.Null()], {description: 'Chỉ có trong phản hồi đầu tiên. null: lệnh này đã chạy ở lần gửi trước, mật khẩu không hiện lại; cần thì cấp lại'}), expert: Expert});
export const onExpert = {...cmd, response: Expert} as const;

export const EXPERTS = routes({
  listExperts: {...get, path: '/experts', summary: 'Chuyên gia. Không có quyền expert.manage thì email, phone, account, login, password là null', access: 'expert.read', query: obj({...paging, q: opt(Type.String({maxLength: 100})), sector: opt(M.Sector), status: opt(Type.Enum(['active', 'paused'])), forCase: opt(Type.String({format: 'uuid', description: 'Chỉ người phân công được cho hồ sơ này; đúng lĩnh vực và ít việc xếp trước'}))}), response: pageOf(Expert)},
  createExpert: {...make, path: '/experts', summary: 'Thêm chuyên gia', access: 'expert.manage', body: obj({...ExpertInput, allowDuplicate: Type.Boolean({description: 'Đã xác nhận là người khác dù trùng tên và đơn vị'})}), response: Expert},
  getExpert: {...get, path: '/experts/{id}', summary: 'Một chuyên gia', access: 'expert.read', params: Id, response: Expert},
  updateExpert: {...onExpert, method: 'PUT', path: '/experts/{id}', summary: 'Sửa chuyên gia', access: 'expert.manage', body: obj({...V, ...ExpertInput})},
  pauseExpert: {...onExpert, path: '/experts/{id}/pause', summary: 'Tạm ngừng', access: 'expert.manage', body: Reason},
  resumeExpert: {...onExpert, path: '/experts/{id}/resume', summary: 'Mở lại', access: 'expert.manage', body: obj(V)},
  createExpertAccount: {...cmd, path: '/experts/{id}/account', summary: 'Tạo tài khoản, trả mật khẩu một lần; tên đã có người dùng thì duplicate', access: 'expert.manage', body: obj({...V, login: M.LoginName}), response: Credentials},
  reissueExpertPassword: {...cmd, path: '/experts/{id}/account/password', summary: 'Cấp lại mật khẩu; mật khẩu cũ và mọi phiên hết hiệu lực. login null là giữ tên cũ', access: 'expert.manage', body: obj({...V, login: orNull(M.LoginName)}), response: Credentials},
  suspendExpertAccount: {...onExpert, path: '/experts/{id}/account/suspend', summary: 'Khóa tài khoản, kết thúc phiên', access: 'expert.manage', body: obj(V)},
  restoreExpertAccount: {...onExpert, path: '/experts/{id}/account/restore', summary: 'Mở khóa tài khoản', access: 'expert.manage', body: obj(V)},
  inviteExpert: {...onExpert, path: '/experts/{id}/invite', summary: 'Cách phụ, cho người tự làm được: gửi lời mời qua email; lời mời cũ hết hiệu lực', access: 'expert.invite', body: obj(V)},
  revokeExpertInvite: {...onExpert, path: '/experts/{id}/revoke-invite', summary: 'Thu hồi lời mời', access: 'expert.invite', body: obj(V)},
  unlinkExpert: {...onExpert, path: '/experts/{id}/unlink', summary: 'Gỡ tài khoản, kết thúc phiên', access: 'expert.invite', body: Reason},
});
