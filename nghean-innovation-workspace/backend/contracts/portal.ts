import {Type} from 'typebox';
import * as C from './catalog.ts';
import * as M from './models.ts';
import {Empty, Id, obj, pageOf, paging, routes, Time, Uuid, Version} from './route.ts';
const {orNull, line, words} = M, V = {version: Version}, Accepted = Empty;

export const PortalAccount = obj({id: Uuid, email: M.Email, name: Type.String(), org: Type.String(), phone: orNull(Type.String()), emailVerified: Type.Boolean(), version: Version});
const ProblemCard = obj({id: Uuid, code: Type.String(), kind: M.oneOf(C.PROBLEM_KINDS), title: Type.String(), org: orNull(Type.String()), sector: M.Sector, area: M.Area, status: Type.Enum(['published', 'testing']), publishedAt: Time, closesAt: orNull(Time)});
const ProblemPage = obj({...ProblemCard.properties, content: M.ProblemContent, open: Type.Boolean({description: 'Còn nhận hồ sơ'})});
const Proposal = obj({id: Uuid, code: Type.String(), status: M.ProblemState, statusAt: Time, title: Type.String(), content: M.ProblemContent, request: orNull(Type.String({description: 'Nội dung ban tổ chức yêu cầu bổ sung'})), version: Version});
const ProposalInput = obj({org: line(), contact: line(), sector: M.Sector, area: M.Area, content: M.ProblemContent});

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
const Token = Type.String({minLength: 20, maxLength: 200});

export const PORTAL = routes({
  listProblems: {method: 'GET', path: '/problems', summary: 'Bài toán đã công bố', access: 'problem.browse', query: obj({...paging, q: Type.Optional(Type.String({maxLength: 100})), kind: Type.Optional(M.oneOf(C.PROBLEM_KINDS)), sector: Type.Optional(M.Sector), area: Type.Optional(M.Area), open: Type.Optional(Type.Boolean())}), response: pageOf(ProblemCard), status: 200},
  getProblem: {method: 'GET', path: '/problems/{id}', summary: 'Một bài toán', access: 'problem.browse', params: Id, response: ProblemPage, status: 200},
  getCatalog: {method: 'GET', path: '/catalog', summary: 'Danh mục', access: 'public', response: M.CatalogView, status: 200},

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

  listNotifications: {method: 'GET', path: '/notifications', summary: 'Thông báo', access: 'notification.read', query: obj({...paging, unread: Type.Optional(Type.Boolean())}), response: pageOf(M.Notification), status: 200},
  readNotifications: {method: 'POST', path: '/notifications/read', summary: 'Đánh dấu đã đọc', access: 'notification.read', body: obj({ids: Type.Array(Uuid, {minItems: 1, maxItems: 100})}), response: Empty, status: 204},

  listProposals: {method: 'GET', path: '/proposals', summary: 'Bài toán tôi đề xuất', access: 'proposal.read', query: obj(paging), response: pageOf(Proposal), status: 200},
  createProposal: {method: 'POST', path: '/proposals', summary: 'Đề xuất bài toán', access: 'proposal.create', key: true, body: ProposalInput, response: Proposal, status: 201},
  getProposal: {method: 'GET', path: '/proposals/{id}', summary: 'Một đề xuất', access: 'proposal.read', params: Id, response: Proposal, status: 200},
  answerProposal: {method: 'POST', path: '/proposals/{id}/answer', summary: 'Gửi bổ sung', access: 'proposal.answer', key: true, params: Id, body: obj({...V, ...ProposalInput.properties}), response: Proposal, status: 200},

  listCases: {method: 'GET', path: '/cases', summary: 'Hồ sơ của tôi', access: 'case.read_own', query: obj({...paging, status: Type.Optional(M.CaseState)}), response: pageOf(CaseCard), status: 200},
  createCase: {method: 'POST', path: '/cases', summary: 'Tạo hồ sơ nháp', access: 'case.create', key: true, body: obj({problemId: orNull(Uuid), title: Type.String({maxLength: 300})}), response: OwnCase, status: 201},
  getCase: {method: 'GET', path: '/cases/{id}', summary: 'Một hồ sơ', access: 'case.read_own', params: Id, response: OwnCase, status: 200},
  discardCase: {method: 'DELETE', path: '/cases/{id}', summary: 'Xóa hồ sơ chưa gửi', access: 'case.discard_draft', key: true, minimal: true, params: Id, query: obj(V), response: Empty, status: 204},
  saveDraft: {method: 'PUT', path: '/cases/{id}/draft', summary: 'Lưu bản đang soạn; version là của bản soạn', access: 'case.edit_draft', params: Id, body: obj({...V, content: M.CaseContent}), response: OwnCase, status: 200},
  submitCase: {method: 'POST', path: '/cases/{id}/submit', summary: 'Gửi hồ sơ hoặc gửi bổ sung', access: 'case.submit', key: true, params: Id, body: obj({...V, draftVersion: Version}), response: OwnCase, status: 200},
  withdrawCase: {method: 'POST', path: '/cases/{id}/withdraw', summary: 'Rút hồ sơ', access: 'case.withdraw', key: true, params: Id, body: obj({...V, reason: words}), response: OwnCase, status: 200},
  getCaseVersion: {method: 'GET', path: '/cases/{id}/versions/{n}', summary: 'Một bản đã gửi', access: 'case.read_own', params: obj({id: Uuid, n: Type.Integer({minimum: 1})}), response: obj({...M.VersionInfo.properties, content: M.CaseContent, files: Type.Array(M.FileInfo)}), status: 200},

  inviteMember: {method: 'POST', path: '/cases/{id}/members', summary: 'Mời thành viên qua email', access: 'member.manage', key: true, params: Id, body: obj({...V, name: line(), email: M.Email}), response: OwnCase, status: 200},
  removeMember: {method: 'DELETE', path: '/cases/{id}/members/{memberId}', summary: 'Gỡ thành viên', access: 'member.manage', params: obj({id: Uuid, memberId: Uuid}), query: obj(V), response: OwnCase, status: 200},
  offerLead: {method: 'POST', path: '/cases/{id}/offer-lead', summary: 'Mời nhận đứng tên', access: 'member.offer_lead', key: true, params: Id, body: obj({...V, memberId: Uuid}), response: OwnCase, status: 200},
  acceptLead: {method: 'POST', path: '/cases/{id}/accept-lead', summary: 'Nhận đứng tên', access: 'member.accept_lead', key: true, params: Id, body: obj(V), response: OwnCase, status: 200},
  acceptMemberInvite: {method: 'POST', path: '/member-invites/accept', summary: 'Nhận lời mời vào nhóm', access: 'member.accept_invite', key: true, body: obj({token: Token}), response: OwnCase, status: 200},

  uploadFile: {method: 'POST', path: '/cases/{id}/files', summary: 'Thêm tệp vào bản đang soạn; tối đa 20 MB', access: 'case.edit_draft', key: true, upload: true, params: Id, query: M.FileName, response: M.FileInfo, status: 201},
  removeFile: {method: 'DELETE', path: '/cases/{id}/files/{fileId}', summary: 'Bỏ tệp khỏi bản đang soạn', access: 'case.edit_draft', params: obj({id: Uuid, fileId: Uuid}), response: Empty, status: 204},
  downloadFile: {method: 'GET', path: '/files/{id}/content', summary: 'Tải tệp đã quét sạch', access: 'case.read_own', download: true, params: Id, response: Type.Unsafe<string>({type: 'string', format: 'binary'}), status: 200},
});
