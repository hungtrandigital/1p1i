/* Bài toán. */
import {Type} from 'typebox';
import * as C from '../catalog.ts';
import * as M from '../models.ts';
import {Id, obj, pageOf, paging, routes, Time, Uuid, Version} from '../route.ts';
import {Actions, Count, Reason, Ref, V, cmd, get, line, make, opt, orNull, words} from './common.ts';

export const ProblemCard = obj({id: Uuid, code: Type.String(), kind: M.oneOf(C.PROBLEM_KINDS), source: Type.Enum(['portal', 'direct']), title: orNull(Type.String()), org: orNull(Type.String()), sector: M.Sector, area: M.Area, unit: Ref, status: M.ProblemState, statusAt: Time, caseCount: Count, version: Version});
export const ProblemDetail = obj({...ProblemCard.properties, content: orNull(M.ProblemContent), contact: orNull(Type.String()), audience: M.oneOf(C.AUDIENCES), closesAt: orNull(Time), publishedAt: orNull(Time), message: orNull(Type.String({description: 'Yêu cầu bổ sung hoặc lý do gần nhất'})), missing: Type.Array(Type.String()),
  responses: Type.Array(obj({text: orNull(Type.String()), by: Ref, at: Time})), testCase: orNull(obj({id: Uuid, code: Type.String()})), actions: Actions});
export const ProblemInput = {org: line(), contact: Type.String({maxLength: 300}), sector: M.Sector, area: M.Area, audience: M.oneOf(C.AUDIENCES), closesAt: orNull(Time), content: M.ProblemContent};
export const onProblem = {...cmd, response: ProblemDetail} as const;

export const PROBLEMS = routes({
  listProblems: {...get, path: '/problems', summary: 'Bài toán', access: 'problem.read', query: obj({...paging, status: opt(Type.Array(M.ProblemState, {maxItems: 7})), kind: opt(M.oneOf(C.PROBLEM_KINDS)), sector: opt(M.Sector), unitId: opt(Uuid), q: opt(Type.String({maxLength: 100})), sort: opt(Type.Enum(['changed', '-changed'], {default: '-changed'}))}), response: pageOf(ProblemCard)},
  createProblem: {...make, path: '/problems', summary: 'Nhập bài toán', access: 'problem.create', body: obj({kind: M.oneOf(C.PROBLEM_KINDS), ...ProblemInput}), response: ProblemDetail},
  getProblem: {...get, path: '/problems/{id}', summary: 'Một bài toán', access: 'problem.read', params: Id, response: ProblemDetail},
  editProblem: {...onProblem, method: 'PUT', path: '/problems/{id}', summary: 'Chuẩn hóa đề bài', access: 'problem.edit', body: obj({...V, ...ProblemInput})},
  askProposer: {...onProblem, path: '/problems/{id}/ask-proposer', summary: 'Yêu cầu đơn vị bổ sung', access: 'problem.ask_proposer', body: obj({...V, message: words})},
  submitPublication: {...onProblem, path: '/problems/{id}/submit-publication', summary: 'Trình duyệt công bố', access: 'problem.submit_publication', body: obj(V)},
  publishProblem: {...onProblem, path: '/problems/{id}/publish', summary: 'Duyệt công bố', access: 'problem.publish', body: obj(V)},
  returnPublication: {...onProblem, path: '/problems/{id}/return-publication', summary: 'Trả lại đề bài', access: 'problem.return_publication', body: Reason},
  recordResponse: {...onProblem, path: '/problems/{id}/responses', summary: 'Ghi phản hồi của chủ bài toán', access: 'problem.record_response', body: obj({...V, text: words})},
  startTest: {...onProblem, path: '/problems/{id}/start-test', summary: 'Chuyển sang thử nghiệm', access: 'problem.start_test', body: obj({...V, caseId: Uuid})},
  closeProblem: {...onProblem, path: '/problems/{id}/close', summary: 'Kết thúc bài toán', access: 'problem.close', body: Reason},
  reopenProblem: {...onProblem, path: '/problems/{id}/reopen', summary: 'Mở lại bài toán', access: 'problem.reopen', body: obj(V)},
});
