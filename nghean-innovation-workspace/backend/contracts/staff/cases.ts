/* Hồ sơ. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {Done, Id, obj, pageOf, paging, routes, Time, Uuid, Version} from '../route.ts';
import {Actions, Count, Decision, Reason, Ref, RoundState, V, cmd, get, line, make, opt, orNull, words} from './common.ts';

export const CaseRound = obj({id: Uuid, n: Type.Integer({minimum: 1}), state: RoundState, ready: Type.Boolean({description: 'Vòng đang chấm và mọi phiếu đã đủ để lập biên bản. Không kèm số phiếu hay điểm'}), version: Version});
export const CaseCard = obj({id: Uuid, code: Type.String(), title: orNull(Type.String()), status: M.CaseState, statusAt: Time, dueAt: orNull(Time), overdue: Type.Boolean(), receivedAt: Time, source: Type.Enum(['portal', 'direct']), urgent: Type.Boolean(),
  unit: Ref, handler: orNull(Ref), author: obj({name: orNull(Type.String()), org: orNull(Type.String())}), problem: orNull(obj({id: Uuid, code: Type.String(), title: orNull(Type.String())})), sector: orNull(M.Sector), round: Type.Union([CaseRound, Type.Null()], {description: 'Vòng đang tính: đang chấm, đã có biên bản hoặc đã quyết định. null khi chưa có vòng, vòng bị dừng, hoặc hồ sơ đã mở lại'}), erased: Type.Boolean(), version: Version});
export const CaseDetail = obj({...CaseCard.properties, contactEmail: orNull(M.Email), contactPhone: orNull(Type.String()), members: Type.Array(obj({name: Type.String(), role: Type.Enum(['lead', 'member'])})), current: Type.Integer({minimum: 1}), versions: Type.Array(M.VersionInfo), content: orNull(M.CaseContent), files: Type.Array(M.FileInfo, {description: 'Tệp của phiên bản hiện tại. Bản quét phiếu giấy không nằm ở đây'}), classes: orNull(M.Classes), missing: Type.Array(Type.String()),
  supplement: orNull(obj({message: orNull(Type.String()), at: Time})), supplementCount: Count, decision: orNull(Decision),
  closing: orNull(obj({kind: Type.Enum(['done', 'withdrawn', 'author_left']), reason: orNull(Type.String()), at: Time})), actions: Actions});
export const Sort = Type.Enum(['due', '-due', 'received', '-received', 'changed', '-changed'], {default: '-changed', description: 'Dấu trừ là giảm dần; hồ sơ không có hạn luôn ở cuối'});
export const CaseFilter = {status: opt(Type.Array(M.CaseState, {maxItems: 9})), sector: opt(M.Sector), unitId: opt(Uuid), handlerId: opt(Uuid), problemId: opt(Uuid), source: opt(Type.Enum(['portal', 'direct'])), urgent: opt(Type.Boolean()), overdue: opt(Type.Boolean()), unassigned: opt(Type.Boolean({description: 'true: chưa giao cán bộ phụ trách'})), roundState: opt(Type.Enum(['none', 'open', 'ready', 'minuted', 'decided'], {description: 'Theo `round` của hồ sơ. none: không có vòng; open: đang chấm, gồm cả ready; ready: đủ phiếu, chờ lập biên bản; minuted: chờ quyết định'})), mine: opt(Type.Boolean({description: 'true: chỉ hồ sơ đang chờ chính người gọi làm bước tiếp theo, tính theo quyền của họ. Điều phối viên: hồ sơ mình phụ trách hoặc chưa ai phụ trách, đang tiếp nhận, rà soát, đủ điều kiện, đủ phiếu, thiếu chuyên gia, hoặc vừa có kết quả. Người có thẩm quyền: vòng đã có biên bản mà mình được quyết định'})), receivedFrom: opt(Type.String({format: 'date'})), receivedTo: opt(Type.String({format: 'date'})), q: opt(Type.String({maxLength: 100, description: 'Tìm trong mã, tên, tác giả'}))};
export const onCase = {...cmd, response: CaseDetail} as const;

export const CASES = routes({
  listCases: {...get, path: '/cases', summary: 'Hồ sơ', access: 'case.read', query: obj({...paging, ...CaseFilter, sort: opt(Sort)}), response: pageOf(CaseCard)},
  countCases: {...get, path: '/cases/counts', summary: 'Số hồ sơ theo trạng thái, cùng bộ lọc', access: 'case.read', query: obj(CaseFilter), response: obj({total: Count, overdue: Count, byStatus: Type.Array(obj({status: M.CaseState, count: Count, overdue: Count}))})},
  createCase: {...make, path: '/cases', summary: 'Nhập hồ sơ nộp trực tiếp', access: 'case.create_direct', body: obj({problemId: orNull(Uuid), author: obj({name: line(), org: Type.String({maxLength: 200}), email: orNull(M.Email), phone: orNull(M.Phone)}), content: M.CaseContent}), response: CaseDetail},
  getCase: {...get, path: '/cases/{id}', summary: 'Một hồ sơ', access: 'case.read', params: Id, response: CaseDetail},
  getCaseVersion: {...get, path: '/cases/{id}/versions/{n}', summary: 'Một phiên bản', access: 'case.read', params: obj({id: Uuid, n: Type.Integer({minimum: 1})}), response: obj({...M.VersionInfo.properties, content: orNull(M.CaseContent), files: Type.Array(M.FileInfo)})},
  addCaseVersion: {...onCase, path: '/cases/{id}/versions', summary: 'Nhập bản bổ sung của hồ sơ trực tiếp', access: 'case.add_direct_version', body: obj({...V, content: M.CaseContent})},
  startReview: {...onCase, path: '/cases/{id}/start-review', summary: 'Bắt đầu rà soát', access: 'case.start_review', body: obj(V)},
  classifyCase: {...onCase, path: '/cases/{id}/classify', summary: 'Phân loại', access: 'case.classify', body: obj({...V, classes: M.Classes})},
  setHandler: {...onCase, path: '/cases/{id}/set-handler', summary: 'Giao cán bộ phụ trách', access: 'case.set_handler', body: obj({...V, handlerId: orNull(Uuid), urgent: Type.Boolean()})},
  extendDue: {...onCase, path: '/cases/{id}/extend-due', summary: 'Gia hạn', access: 'case.extend_due', body: obj({...V, days: Type.Integer({minimum: 1, maximum: 30}), reason: words})},
  transferUnit: {...onCase, path: '/cases/{id}/transfer-unit', summary: 'Chuyển đơn vị quản lý; người chuyển có thể không còn xem được nên chỉ trả ID', access: 'case.transfer_unit', minimal: true, response: Done, body: obj({...V, unitId: Uuid, reason: words})},
  requestSupplement: {...onCase, path: '/cases/{id}/request-supplement', summary: 'Yêu cầu bổ sung', access: 'case.request_supplement', body: obj({...V, message: words})},
  markEligible: {...onCase, path: '/cases/{id}/mark-eligible', summary: 'Xác nhận đủ điều kiện', access: 'case.mark_eligible', body: obj(V)},
  closeCase: {...onCase, path: '/cases/{id}/close', summary: 'Kết thúc hồ sơ; reason chỉ là null khi nội dung đã bị xóa', access: 'case.close', body: obj({...V, reason: orNull(words)})},
  reopenCase: {...onCase, path: '/cases/{id}/reopen', summary: 'Mở lại hồ sơ', access: 'case.reopen', body: Reason},
  listHandlers: {...get, path: '/handlers', summary: 'Cán bộ có thể giao phụ trách', access: 'case.set_handler', response: obj({items: Type.Array(Ref)})},
  listUnits: {...get, path: '/units', summary: 'Đơn vị, để lọc và chuyển hồ sơ', access: 'case.read', response: obj({items: Type.Array(Ref)})},
});
