/* Ghi chú, bản ghi liên quan, theo dõi, tệp và nhật ký của hồ sơ. */
import {Type} from 'typebox';
import * as C from '../catalog.ts';
import * as M from '../models.ts';
import {Id, obj, pageOf, paging, routes, Time, Uuid} from '../route.ts';
import {onCase} from './cases.ts';
import {Binary, Ref, V, cmd, get, line, make, orNull, words} from './common.ts';

export const Note = obj({id: Uuid, text: orNull(Type.String()), by: Ref, at: Time});
export const RecordView = obj({id: Uuid, type: Type.Enum(['recognition', ...M.keys(C.RECORD_TYPES)]), ref: Type.String(), date: Type.String({format: 'date'}), note: orNull(Type.String()), replacesId: orNull(Uuid), by: Ref, at: Time});
export const FollowView = obj({id: Uuid, type: M.oneOf(C.FOLLOW_TYPES), note: orNull(Type.String()), by: Ref, at: Time});
export const RecordInput = {ref: line(100), date: Type.String({format: 'date'}), note: Type.String({maxLength: 5000}), replacesId: orNull(Uuid)};
export const AuditLine = obj({id: Uuid, at: Time, actor: obj({kind: Type.Enum(['portal', 'staff', 'system']), id: orNull(Uuid), name: orNull(Type.String())}), action: Type.String(), subject: obj({kind: Type.String(), id: orNull(Uuid), code: orNull(Type.String())}), from: orNull(Type.String()), to: orNull(Type.String()), fields: Type.Array(Type.String(), {description: 'Ô đã đổi; same_person: một người vừa lập biên bản vừa quyết định'}), requestId: orNull(Uuid)});

export const RECORDS = routes({
  listNotes: {...get, path: '/cases/{id}/notes', summary: 'Ghi chú nội bộ', access: 'note.read', params: Id, query: obj(paging), response: pageOf(Note)},
  addNote: {...cmd, path: '/cases/{id}/notes', summary: 'Thêm ghi chú', access: 'note.add', body: obj({text: Type.String({minLength: 1, maxLength: 5000})}), response: Note, status: 201},
  listRecords: {...get, path: '/cases/{id}/records', summary: 'Bản ghi liên quan', access: 'case.read', params: Id, query: obj(paging), response: pageOf(RecordView)},
  addRecord: {...onCase, path: '/cases/{id}/records', summary: 'Lưu ghi danh, văn bằng, hỗ trợ', access: 'record.add', body: obj({...V, type: M.oneOf(C.RECORD_TYPES), ...RecordInput})},
  addRecognition: {...onCase, path: '/cases/{id}/recognition', summary: 'Ghi quyết định công nhận', access: 'record.add_recognition', body: obj({...V, ...RecordInput})},
  listFollowups: {...get, path: '/cases/{id}/followups', summary: 'Theo dõi sau đánh giá', access: 'case.read', params: Id, query: obj(paging), response: pageOf(FollowView)},
  startFollowup: {...onCase, path: '/cases/{id}/start-followup', summary: 'Chuyển theo dõi', access: 'follow.start', body: obj({...V, plan: words})},
  addFollowup: {...onCase, path: '/cases/{id}/followups', summary: 'Cập nhật theo dõi', access: 'follow.add', body: obj({...V, type: M.oneOf(C.FOLLOW_TYPES), note: words})},
  uploadCaseFile: {...make, path: '/cases/{id}/files', summary: 'Tải lên bản quét phiếu giấy; tối đa 20 MB. Tệp này không nằm trong files của hồ sơ; đính kèm vào phân công rồi thì xem ở /reviews/{id}/paper', access: 'assignment.attach_paper', upload: true, params: Id, query: M.FileName, response: M.FileInfo},
  downloadFile: {...get, path: '/files/{id}/content', summary: 'Tải tệp của hồ sơ. Bản quét phiếu giấy cần quyền xem phiếu, nên người có thẩm quyền chỉ tải được khi vòng đã có biên bản', access: 'case.read', download: true, params: Id, response: Binary},
  listCaseAudit: {...get, path: '/cases/{id}/audit', summary: 'Nhật ký của hồ sơ', access: 'audit.read_case', params: Id, query: obj(paging), response: pageOf(AuditLine)},
  listProblemAudit: {...get, path: '/problems/{id}/audit', summary: 'Nhật ký của bài toán', access: 'audit.read_case', params: Id, query: obj(paging), response: pageOf(AuditLine)},
});
