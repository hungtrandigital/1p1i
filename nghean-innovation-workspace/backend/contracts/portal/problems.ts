/* Bài toán đã công bố và bài toán tôi đề xuất. */
import {Type} from 'typebox';
import * as C from '../catalog.ts';
import * as M from '../models.ts';
import {Id, obj, pageOf, paging, routes, Time, Uuid, Version} from '../route.ts';
import {line, orNull, V} from './common.ts';

const ProblemCard = obj({id: Uuid, code: Type.String(), kind: M.oneOf(C.PROBLEM_KINDS), title: Type.String(), org: orNull(Type.String()), sector: M.Sector, area: M.Area, status: Type.Enum(['published', 'testing']), publishedAt: Time, closesAt: orNull(Time)});
const ProblemPage = obj({...ProblemCard.properties, content: M.ProblemContent, open: Type.Boolean({description: 'Còn nhận hồ sơ'})});
const Proposal = obj({id: Uuid, code: Type.String(), status: M.ProblemState, statusAt: Time, title: Type.String(), content: M.ProblemContent, request: orNull(Type.String({description: 'Nội dung ban tổ chức yêu cầu bổ sung'})), version: Version});
const ProposalInput = obj({org: line(), contact: line(), sector: M.Sector, area: M.Area, content: M.ProblemContent});

export const PROBLEMS = routes({
  listProblems: {method: 'GET', path: '/problems', summary: 'Bài toán đã công bố', access: 'problem.browse', query: obj({...paging, q: Type.Optional(Type.String({maxLength: 100})), kind: Type.Optional(M.oneOf(C.PROBLEM_KINDS)), sector: Type.Optional(M.Sector), area: Type.Optional(M.Area), open: Type.Optional(Type.Boolean())}), response: pageOf(ProblemCard), status: 200},
  getProblem: {method: 'GET', path: '/problems/{id}', summary: 'Một bài toán', access: 'problem.browse', params: Id, response: ProblemPage, status: 200},
  listProposals: {method: 'GET', path: '/proposals', summary: 'Bài toán tôi đề xuất', access: 'proposal.read', query: obj(paging), response: pageOf(Proposal), status: 200},
  createProposal: {method: 'POST', path: '/proposals', summary: 'Đề xuất bài toán', access: 'proposal.create', key: true, body: ProposalInput, response: Proposal, status: 201},
  getProposal: {method: 'GET', path: '/proposals/{id}', summary: 'Một đề xuất', access: 'proposal.read', params: Id, response: Proposal, status: 200},
  answerProposal: {method: 'POST', path: '/proposals/{id}/answer', summary: 'Gửi bổ sung', access: 'proposal.answer', key: true, params: Id, body: obj({...V, ...ProposalInput.properties}), response: Proposal, status: 200},
});
