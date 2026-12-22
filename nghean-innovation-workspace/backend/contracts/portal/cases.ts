/* Hồ sơ của tôi: soạn, gửi, rút. */
import {Type} from 'typebox';
import * as C from '../catalog.ts';
import * as M from '../models.ts';
import {Empty, Id, obj, pageOf, paging, routes, Time, Uuid, Version} from '../route.ts';
import {orNull, V, words} from './common.ts';

const Member = obj({id: Uuid, name: Type.String(), email: M.Email, role: Type.Enum(['lead', 'member']), state: Type.Enum(['invited', 'active'], {description: 'Người đã gỡ không còn trong danh sách'}), leadOffered: Type.Boolean()});
const CaseCard = obj({id: Uuid, code: orNull(Type.String()), title: Type.String(), status: M.CaseState, statusAt: Time, dueAt: orNull(Time), problem: orNull(obj({id: Uuid, code: Type.String(), title: Type.String()})), role: Type.Enum(['lead', 'member']), version: Version});
/* Tác giả không thấy điểm, phiếu, tên hay số chuyên gia, biên bản, căn cứ nội bộ. */
export const OwnCase = obj({
  ...CaseCard.properties, members: Type.Array(Member), versions: Type.Array(M.VersionInfo),
  draft: orNull(obj({content: M.CaseContent, files: Type.Array(M.FileInfo), version: Version, savedAt: Time})),
  supplement: orNull(obj({message: Type.String(), at: Time})),
  result: orNull(obj({outcome: M.Outcome, note: orNull(Type.String()), ref: orNull(Type.String()), at: Time})),
  records: Type.Array(obj({type: Type.Enum(['recognition', ...M.keys(C.RECORD_TYPES)]), at: Time})),
  followups: Type.Array(obj({type: M.oneOf(C.FOLLOW_TYPES), at: Time})),
  actions: Type.Array(Type.String(), {description: 'Mã lệnh người gọi làm được lúc này'}),
});

export const CASES = routes({
  listCases: {method: 'GET', path: '/cases', summary: 'Hồ sơ của tôi', access: 'case.read_own', query: obj({...paging, status: Type.Optional(M.CaseState)}), response: pageOf(CaseCard), status: 200},
  createCase: {method: 'POST', path: '/cases', summary: 'Tạo hồ sơ nháp', access: 'case.create', key: true, body: obj({problemId: orNull(Uuid), title: Type.String({maxLength: 300})}), response: OwnCase, status: 201},
  getCase: {method: 'GET', path: '/cases/{id}', summary: 'Một hồ sơ', access: 'case.read_own', params: Id, response: OwnCase, status: 200},
  discardCase: {method: 'DELETE', path: '/cases/{id}', summary: 'Xóa hồ sơ chưa gửi', access: 'case.discard_draft', key: true, minimal: true, params: Id, query: obj(V), response: Empty, status: 204},
  saveDraft: {method: 'PUT', path: '/cases/{id}/draft', summary: 'Lưu bản đang soạn; version là của bản soạn', access: 'case.edit_draft', params: Id, body: obj({...V, content: M.CaseContent}), response: OwnCase, status: 200},
  submitCase: {method: 'POST', path: '/cases/{id}/submit', summary: 'Gửi hồ sơ hoặc gửi bổ sung', access: 'case.submit', key: true, params: Id, body: obj({...V, draftVersion: Version, fileIds: Type.Array(Uuid, {maxItems: 100, uniqueItems: true, description: 'Các tệp đang hiện trong bản soạn. Thành viên khác vừa thêm hay bỏ tệp thì version_conflict'})}), response: OwnCase, status: 200},
  withdrawCase: {method: 'POST', path: '/cases/{id}/withdraw', summary: 'Rút hồ sơ', access: 'case.withdraw', key: true, params: Id, body: obj({...V, reason: words}), response: OwnCase, status: 200},
  getCaseVersion: {method: 'GET', path: '/cases/{id}/versions/{n}', summary: 'Một bản đã gửi', access: 'case.read_own', params: obj({id: Uuid, n: Type.Integer({minimum: 1})}), response: obj({...M.VersionInfo.properties, content: M.CaseContent, files: Type.Array(M.FileInfo)}), status: 200},
});
