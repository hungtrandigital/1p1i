/* Việc của chuyên gia. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {Done, Id, obj, pageOf, paging, routes, Time, Uuid, Version} from '../route.ts';
import * as S from '../states.ts';
import {Actions, Criterion, Reason, V, cmd, get, opt, orNull, words} from './common.ts';
import {Expert} from './experts.ts';
import {Review} from './rounds.ts';

export const DraftScore = obj({criterion: Type.String(), score: orNull(Type.Integer({minimum: 0, maximum: 5})), reason: Type.String({maxLength: 5000})});
export const Sheet = {scores: Type.Array(DraftScore, {maxItems: 20}), recommend: orNull(M.Outcome), comment: Type.String({maxLength: 5000})};
export const MyCard = obj({id: Uuid, own: Type.Boolean({description: 'Hồ sơ của chính người gọi hoặc của nhóm họ: các ô khác để trống, chỉ khai xung đột được'}), code: orNull(Type.String()), title: orNull(Type.String()), state: M.oneOf(S.ASSIGNMENT_STATES), live: Type.Boolean({description: 'Vòng còn mở; hết thì chỉ xem phiếu của mình'}), assignedAt: Time, dueAt: orNull(Time), overdue: Type.Boolean(), version: Version});
export const MyAssignment = obj({...MyCard.properties, criteria: Type.Array(Criterion), caseVersion: Type.Integer({minimum: 1}), rulesId: Type.String({format: 'uuid', description: 'Bộ quy tắc có các tiêu chí này'}), author: orNull(obj({name: orNull(Type.String()), org: orNull(Type.String())})), content: orNull(M.CaseContent), files: Type.Array(M.FileInfo), problem: orNull(obj({code: Type.String(), content: M.ProblemContent})),
  draft: orNull(obj({...Sheet, savedAt: Time})), review: orNull(Review), actions: Actions});

export const MY = routes({
  listMyAssignments: {...get, path: '/my/assignments', summary: 'Việc của tôi', access: 'assignment.read_own', query: obj({...paging, live: opt(Type.Boolean())}), response: pageOf(MyCard)},
  getMyAssignment: {...get, path: '/my/assignments/{id}', summary: 'Hồ sơ được giao và phiếu của tôi', access: 'assignment.read_own', params: Id, response: MyAssignment},
  acceptAssignment: {...cmd, path: '/my/assignments/{id}/accept', summary: 'Cam kết không xung đột và nhận chấm', access: 'assignment.accept', body: obj({...V, noConflict: Type.Literal(true)}), response: MyAssignment},
  recuseAssignment: {...cmd, path: '/my/assignments/{id}/recuse', summary: 'Khai báo xung đột', access: 'assignment.recuse', minimal: true, body: Reason, response: Done},
  saveMyDraft: {method: 'PUT', path: '/my/assignments/{id}/draft', summary: 'Lưu nháp phiếu', access: 'review.draft', params: Id, body: obj({...V, ...Sheet}), response: MyAssignment, status: 200},
  submitMyReview: {...cmd, path: '/my/assignments/{id}/submit', summary: 'Nộp phiếu; không sửa được nữa', access: 'review.submit', body: obj({...V, caseVersion: Type.Integer({minimum: 1, description: 'Phiên bản hồ sơ đã đọc'}), rulesId: Type.String({format: 'uuid', description: 'Bộ tiêu chí đã chấm. Hai ô này khác vòng đang chấm thì version_conflict'}), scores: Type.Array(obj({criterion: Type.String(), score: Type.Integer({minimum: 0, maximum: 5}), reason: words}), {minItems: 1, maxItems: 20}), recommend: M.Outcome, comment: Type.String({maxLength: 5000})}), response: MyAssignment},
  getMyAvailability: {...get, path: '/my/availability', summary: 'Tình trạng tham gia của tôi', access: 'expert.availability', response: Expert},
  setMyAvailability: {method: 'POST', key: true, path: '/my/availability', summary: 'Tự tạm ngừng hoặc tham gia lại', access: 'expert.availability', body: obj({...V, status: Type.Enum(['active', 'paused']), reason: Type.String({maxLength: 500})}), response: Expert, status: 200},
});
