/* Vòng thẩm định, phiếu, biên bản, quyết định. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {Id, obj, routes, Time, Uuid, Version} from '../route.ts';
import * as S from '../states.ts';
import {Actions, Count, Criterion, Decision, PasswordIssue, Reason, Ref, RoundState, Score, V, cmd, get, orNull, words} from './common.ts';

export const Assignment = obj({id: Uuid, expert: Ref, state: M.oneOf(S.ASSIGNMENT_STATES), channel: orNull(Type.Enum(['account', 'paper'])), excluded: Type.Boolean(), assignedAt: Time, endedAt: orNull(Time)});
export const Minutes = obj({id: Uuid, summary: orNull(Type.String()), recommend: M.Outcome, average: orNull(Type.Number()), spread: orNull(Type.Number()), reviewCount: Count, paperCount: Count, by: Ref, at: Time, returned: orNull(obj({reason: orNull(Type.String()), by: Ref, at: Time}))});
export const Round = obj({id: Uuid, caseId: Uuid, n: Type.Integer({minimum: 1}), state: RoundState, caseVersion: Type.Integer({minimum: 1}), criteria: Type.Array(Criterion), minReviews: Count, separateMinutesDecision: Type.Boolean({description: 'Theo bộ quy tắc của vòng này: người lập biên bản không được quyết định'}), dueAt: orNull(Time), openedAt: Time, closedAt: orNull(Time), assignments: Type.Array(Assignment), decision: orNull(Decision), version: Version, actions: Actions});
export const Review = obj({id: Uuid, assignmentId: Uuid, expert: Ref, channel: Type.Enum(['account', 'paper']), recommend: orNull(M.Outcome), total: orNull(Type.Number({description: '0 đến 100; phiếu giấy là null'})), scores: Type.Array(Score), comment: orNull(Type.String()), hasPaper: Type.Boolean(), submittedAt: Time, /* Phiên đã nộp phiếu bắt đầu lúc nào, và lần đặt mật khẩu gần nhất trước đó. Phiếu giấy là null. */ signedIn: orNull(obj({at: Time, password: orNull(PasswordIssue)})), excluded: orNull(obj({reason: orNull(Type.String()), by: Ref, at: Time}))});
const MinutesId = Type.String({format: 'uuid', description: 'Biên bản đang hiện trên trang (dòng đầu của listMinutes). Không phải biên bản hiện hành của vòng thì version_conflict'});
export const onRound = {...cmd, response: Round} as const;

export const ROUNDS = routes({
  listRounds: {...get, path: '/cases/{id}/rounds', summary: 'Các vòng thẩm định, mới nhất trước', access: 'assignment.read', params: Id, response: obj({items: Type.Array(Round)})},
  assignExperts: {...cmd, path: '/cases/{id}/assignments', summary: 'Phân công; lần đầu thì mở vòng mới', access: 'assignment.create', body: obj({...V, roundVersion: orNull(Version), expertIds: Type.Array(Uuid, {minItems: 1, maxItems: 10, uniqueItems: true})}), response: Round},
  withdrawAssignment: {...onRound, path: '/assignments/{id}/withdraw', summary: 'Thu hồi phân công; version là của vòng', access: 'assignment.withdraw', body: Reason},
  attachPaper: {...onRound, path: '/assignments/{id}/paper-review', summary: 'Đính kèm phiếu giấy; version là của vòng', access: 'assignment.attach_paper', body: obj({...V, fileId: Uuid, recommend: orNull(M.Outcome), conflictStatementSigned: Type.Literal(true)})},
  listReviews: {...get, path: '/rounds/{id}/reviews', summary: 'Phiếu của một vòng', access: 'review.read', params: Id, response: obj({items: Type.Array(Review), average: orNull(Type.Number()), spread: orNull(Type.Number())})},
  excludeReview: {...onRound, path: '/reviews/{id}/exclude', summary: 'Loại phiếu vì xung đột; version là của vòng', access: 'review.exclude', body: Reason},
  listMinutes: {...get, path: '/rounds/{id}/minutes', summary: 'Các biên bản của vòng, mới nhất trước', access: 'minutes.read', params: Id, response: obj({items: Type.Array(Minutes)})},
  createMinutes: {...onRound, path: '/rounds/{id}/minutes', summary: 'Lập biên bản. Chỉ khi vòng bật separateMinutesDecision: không còn ai khác quyết định được thì rule_failed, actor, no_decider_left', access: 'minutes.create', body: obj({...V, reviewIds: Type.Array(Uuid, {maxItems: 100, uniqueItems: true, description: 'Mọi phiếu chưa bị loại đang hiện trên trang (listReviews, excluded là null). Khác tập phiếu máy chủ tính thì version_conflict'}), summary: words, recommend: M.Outcome})},
  returnMinutes: {...onRound, path: '/rounds/{id}/return-minutes', summary: 'Trả lại biên bản', access: 'minutes.return', body: obj({...Reason.properties, minutesId: MinutesId})},
  decideCase: {...onRound, path: '/rounds/{id}/decision', summary: 'Quyết định kết quả', access: 'decision.create', body: obj({...V, minutesId: MinutesId, outcome: M.Outcome, ref: Type.String({maxLength: 100}), reason: words, authorNote: Type.String({maxLength: 5000})})},
  correctDecision: {...onRound, path: '/rounds/{id}/correct-decision', summary: 'Đính chính, không đổi kết quả', access: 'decision.correct', body: obj({...V, ref: Type.String({maxLength: 100}), reason: words, authorNote: Type.String({maxLength: 5000})})},
});
