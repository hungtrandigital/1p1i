import {Type} from 'typebox';
import * as C from './catalog.ts';
import * as M from './models.ts';
import {ROLES, STAFF_KINDS} from './permissions.ts';
import {Done, Empty, Id, obj, pageOf, paging, routes, Time, Uuid, Version} from './route.ts';
import * as S from './states.ts';
const {orNull, line, words, Ref, Count} = M, V = {version: Version}, opt = Type.Optional, Reason = obj({...V, reason: words});
const Binary = Type.Unsafe<string>({type: 'string', format: 'binary'}), Token = Type.String({minLength: 20, maxLength: 200});
const Actions = Type.Array(Type.String(), {description: 'Mã lệnh người gọi làm được lúc này'});
const StaffRole = Type.Enum(M.keys(ROLES).filter(r => r !== 'visitor' && r !== 'author') as ('coordinator' | 'authority' | 'expert' | 'tech_admin')[]);

/* Tài khoản */
const PasswordIssue = obj({how: Type.Enum(['issued', 'reissued', 'invite', 'reset', 'self'], {description: 'issued, reissued: cán bộ cấp nên từng biết mật khẩu; còn lại: người dùng tự đặt'}), by: Ref, at: Time});
export const StaffMe = obj({id: Uuid, login: Type.String(), email: orNull(M.Email), name: Type.String(), kind: M.oneOf(STAFF_KINDS), roles: Type.Array(StaffRole), unit: orNull(obj({...Ref.properties, seesAll: Type.Boolean()})), expertId: orNull(Uuid),
  mfa: Type.Enum(['ok', 'confirm', 'enroll'], {description: 'confirm: cần nhập mã; enroll: chưa cài hai lớp. Khác ok thì các API khác trả mfa_required'}), permissions: Type.Array(Type.String())});
export const StaffAccount = obj({id: Uuid, login: orNull(Type.String({description: 'null khi tài khoản chuyên gia đã bị gỡ'})), email: orNull(M.Email), name: Type.String(), kind: M.oneOf(STAFF_KINDS), roles: Type.Array(StaffRole), unit: orNull(Ref), status: Type.Enum(['invited', 'active', 'suspended']), mfaEnrolled: Type.Boolean(), lastSeenAt: orNull(Time), version: Version});
export const OrgUnit = obj({id: Uuid, name: Type.String(), kind: Type.Enum(['centre', 'agency', 'enterprise', 'school']), seesAll: Type.Boolean(), active: Type.Boolean(), version: Version});

/* Bài toán */
const ProblemCard = obj({id: Uuid, code: Type.String(), kind: M.oneOf(C.PROBLEM_KINDS), source: Type.Enum(['portal', 'direct']), title: orNull(Type.String()), org: orNull(Type.String()), sector: M.Sector, area: M.Area, unit: Ref, status: M.ProblemState, statusAt: Time, caseCount: Count, version: Version});
export const ProblemDetail = obj({...ProblemCard.properties, content: orNull(M.ProblemContent), contact: orNull(Type.String()), audience: M.oneOf(C.AUDIENCES), closesAt: orNull(Time), publishedAt: orNull(Time), message: orNull(Type.String({description: 'Yêu cầu bổ sung hoặc lý do gần nhất'})), missing: Type.Array(Type.String()),
  responses: Type.Array(obj({text: orNull(Type.String()), by: Ref, at: Time})), testCase: orNull(obj({id: Uuid, code: Type.String()})), actions: Actions});
const ProblemInput = {org: line(), contact: Type.String({maxLength: 300}), sector: M.Sector, area: M.Area, audience: M.oneOf(C.AUDIENCES), closesAt: orNull(Time), content: M.ProblemContent};

/* Hồ sơ */
const RoundState = M.oneOf(S.ROUND_STATES), Decision = obj({outcome: M.Outcome, ref: orNull(Type.String()), reason: orNull(Type.String()), authorNote: orNull(Type.String()), by: Ref, at: Time, corrected: Type.Boolean(), samePerson: Type.Boolean({description: 'Người quyết định cũng là người lập biên bản này'})});
const CaseRound = obj({id: Uuid, n: Type.Integer({minimum: 1}), state: RoundState, version: Version});
export const CaseCard = obj({id: Uuid, code: Type.String(), title: orNull(Type.String()), status: M.CaseState, statusAt: Time, dueAt: orNull(Time), overdue: Type.Boolean(), receivedAt: Time, source: Type.Enum(['portal', 'direct']), urgent: Type.Boolean(),
  unit: Ref, handler: orNull(Ref), author: obj({name: orNull(Type.String()), org: orNull(Type.String())}), problem: orNull(obj({id: Uuid, code: Type.String(), title: orNull(Type.String())})), sector: orNull(M.Sector), round: Type.Union([CaseRound, Type.Null()], {description: 'Vòng đang tính: đang chấm, đã có biên bản hoặc đã quyết định. null khi chưa có vòng, vòng bị dừng, hoặc hồ sơ đã mở lại'}), erased: Type.Boolean(), version: Version});
export const CaseDetail = obj({...CaseCard.properties, contactEmail: orNull(M.Email), contactPhone: orNull(Type.String()), members: Type.Array(obj({name: Type.String(), role: Type.Enum(['lead', 'member'])})), current: Type.Integer({minimum: 1}), versions: Type.Array(M.VersionInfo), content: orNull(M.CaseContent), files: Type.Array(M.FileInfo, {description: 'Tệp của phiên bản hiện tại. Bản quét phiếu giấy không nằm ở đây'}), classes: orNull(M.Classes), missing: Type.Array(Type.String()),
  supplement: orNull(obj({message: orNull(Type.String()), at: Time})), supplementCount: Count, decision: orNull(Decision),
  closing: orNull(obj({kind: Type.Enum(['done', 'withdrawn', 'author_left']), reason: orNull(Type.String()), at: Time})), actions: Actions});
const Note = obj({id: Uuid, text: orNull(Type.String()), by: Ref, at: Time});
const RecordView = obj({id: Uuid, type: Type.Enum(['recognition', ...M.keys(C.RECORD_TYPES)]), ref: Type.String(), date: Type.String({format: 'date'}), note: orNull(Type.String()), replacesId: orNull(Uuid), by: Ref, at: Time});
const FollowView = obj({id: Uuid, type: M.oneOf(C.FOLLOW_TYPES), note: orNull(Type.String()), by: Ref, at: Time});
const RecordInput = {ref: line(100), date: Type.String({format: 'date'}), note: Type.String({maxLength: 5000}), replacesId: orNull(Uuid)};
const AuditLine = obj({id: Uuid, at: Time, actor: obj({kind: Type.Enum(['portal', 'staff', 'system']), id: orNull(Uuid), name: orNull(Type.String())}), action: Type.String(), subject: obj({kind: Type.String(), id: orNull(Uuid), code: orNull(Type.String())}), from: orNull(Type.String()), to: orNull(Type.String()), fields: Type.Array(Type.String(), {description: 'Ô đã đổi; same_person: một người vừa lập biên bản vừa quyết định'}), requestId: orNull(Uuid)});

/* Thẩm định */
export const Criterion = obj({id: Type.String({pattern: '^[a-z_]{2,30}$'}), name: line(100), description: Type.String({maxLength: 500}), weight: Type.Integer({minimum: 0, maximum: 100})});
export const Assignment = obj({id: Uuid, expert: Ref, state: M.oneOf(S.ASSIGNMENT_STATES), channel: orNull(Type.Enum(['account', 'paper'])), excluded: Type.Boolean(), assignedAt: Time, endedAt: orNull(Time)});
export const Minutes = obj({id: Uuid, summary: orNull(Type.String()), recommend: M.Outcome, average: orNull(Type.Number()), spread: orNull(Type.Number()), reviewCount: Count, paperCount: Count, by: Ref, at: Time, returned: orNull(obj({reason: orNull(Type.String()), by: Ref, at: Time}))});
export const Round = obj({id: Uuid, caseId: Uuid, n: Type.Integer({minimum: 1}), state: RoundState, caseVersion: Type.Integer({minimum: 1}), criteria: Type.Array(Criterion), minReviews: Count, separateMinutesDecision: Type.Boolean({description: 'Theo bộ quy tắc của vòng này: người lập biên bản không được quyết định'}), dueAt: orNull(Time), openedAt: Time, closedAt: orNull(Time), assignments: Type.Array(Assignment), decision: orNull(Decision), version: Version, actions: Actions});
const Score = obj({criterion: Type.String(), score: Type.Integer({minimum: 0, maximum: 5}), reason: orNull(Type.String())});
export const Review = obj({id: Uuid, assignmentId: Uuid, expert: Ref, channel: Type.Enum(['account', 'paper']), recommend: orNull(M.Outcome), total: orNull(Type.Number({description: '0 đến 100; phiếu giấy là null'})), scores: Type.Array(Score), comment: orNull(Type.String()), hasPaper: Type.Boolean(), submittedAt: Time, /* Phiên đã nộp phiếu bắt đầu lúc nào, và lần đặt mật khẩu gần nhất trước đó. Phiếu giấy là null. */ signedIn: orNull(obj({at: Time, password: orNull(PasswordIssue)})), excluded: orNull(obj({reason: orNull(Type.String()), by: Ref, at: Time}))});

/* Chuyên gia */
export const Expert = obj({id: Uuid, name: Type.String(), title: Type.String(), org: Type.String(), field: Type.String(), sectors: Type.Array(M.Sector), email: orNull(M.Email), phone: orNull(Type.String()), status: Type.Enum(['active', 'paused']), pausedBy: orNull(Type.Enum(['self', 'staff'])), pauseReason: orNull(Type.String()), openAssignments: Type.Integer({minimum: 0, description: 'Chỉ tính hồ sơ người gọi xem được'}),
  account: Type.Enum(['none', 'invited', 'expired', 'linked', 'suspended']), login: orNull(Type.String()), password: orNull(PasswordIssue), actions: Type.Array(Type.Enum([...S.EXPERT_ACTIONS]), {description: 'Tên lệnh (operationId) người gọi làm được lúc này'}), version: Version});
const ExpertInput = {name: line(160), title: Type.String({maxLength: 160}), org: Type.String({maxLength: 160}), field: Type.String({maxLength: 160}), sectors: Type.Array(M.Sector, {minItems: 1, uniqueItems: true}), email: orNull(M.Email), phone: orNull(M.Phone)};
const Credentials = obj({id: Uuid, login: Type.String(), password: Type.Union([Type.String(), Type.Null()], {description: 'Chỉ có trong phản hồi đầu tiên. null: lệnh này đã chạy ở lần gửi trước, mật khẩu không hiện lại; cần thì cấp lại'}), expert: Expert});
const DraftScore = obj({criterion: Type.String(), score: orNull(Type.Integer({minimum: 0, maximum: 5})), reason: Type.String({maxLength: 5000})});
const Sheet = {scores: Type.Array(DraftScore, {maxItems: 20}), recommend: orNull(M.Outcome), comment: Type.String({maxLength: 5000})};
const MyCard = obj({id: Uuid, own: Type.Boolean({description: 'Hồ sơ của chính người gọi hoặc của nhóm họ: các ô khác để trống, chỉ khai xung đột được'}), code: orNull(Type.String()), title: orNull(Type.String()), state: M.oneOf(S.ASSIGNMENT_STATES), live: Type.Boolean({description: 'Vòng còn mở; hết thì chỉ xem phiếu của mình'}), assignedAt: Time, dueAt: orNull(Time), overdue: Type.Boolean(), version: Version});
export const MyAssignment = obj({...MyCard.properties, criteria: Type.Array(Criterion), caseVersion: Type.Integer({minimum: 1}), author: orNull(obj({name: orNull(Type.String()), org: orNull(Type.String())})), content: orNull(M.CaseContent), files: Type.Array(M.FileInfo), problem: orNull(obj({code: Type.String(), content: M.ProblemContent})),
  draft: orNull(obj({...Sheet, savedAt: Time})), review: orNull(Review), actions: Actions});
export const Rules = obj({id: Uuid, n: Type.Integer({minimum: 1}), criteria: Type.Array(Criterion), minReviews: Type.Integer({minimum: 1, maximum: 10}), sla: obj({received: Count, review: Count, supplement: Count, eligible: Count, evaluating: Count}), separateMinutesDecision: Type.Boolean({description: 'Bật thì người lập biên bản không quyết định được trong cùng vòng. Mặc định tắt'}), publishedAt: Time, by: orNull(Ref)});

const Sort = Type.Enum(['due', '-due', 'received', '-received', 'changed', '-changed'], {default: '-changed', description: 'Dấu trừ là giảm dần; hồ sơ không có hạn luôn ở cuối'});
const CaseFilter = {status: opt(Type.Array(M.CaseState, {maxItems: 9})), sector: opt(M.Sector), unitId: opt(Uuid), handlerId: opt(Uuid), problemId: opt(Uuid), source: opt(Type.Enum(['portal', 'direct'])), urgent: opt(Type.Boolean()), overdue: opt(Type.Boolean()), unassigned: opt(Type.Boolean({description: 'true: chưa giao cán bộ phụ trách'})), roundState: opt(Type.Enum(['none', 'open', 'minuted', 'decided'], {description: 'Theo `round` của hồ sơ; none là không có vòng'})), receivedFrom: opt(Type.String({format: 'date'})), receivedTo: opt(Type.String({format: 'date'})), q: opt(Type.String({maxLength: 100, description: 'Tìm trong mã, tên, tác giả'}))};
const cmd = {method: 'POST', key: true, params: Id, status: 200} as const, onCase = {...cmd, response: CaseDetail} as const, onProblem = {...cmd, response: ProblemDetail} as const, onRound = {...cmd, response: Round} as const, onExpert = {...cmd, response: Expert} as const, onAccount = {...cmd, response: StaffAccount} as const;
const get = {method: 'GET', status: 200} as const, make = {method: 'POST', key: true, status: 201} as const;

export const STAFF = routes({
  login: {method: 'POST', path: '/auth/login', summary: 'Đăng nhập. Đúng mật khẩu nhưng tài khoản bị khóa thì account_suspended', access: 'public', body: obj({login: M.LoginName, password: Type.String({maxLength: 200})}), response: StaffMe, status: 200},
  getSupport: {...get, path: '/support', summary: 'Nơi liên hệ khi quên mật khẩu hoặc bị khóa; gọi được trước khi đăng nhập. Chưa cấu hình thì null', access: 'public', response: obj({phone: orNull(Type.String()), email: orNull(M.Email)})},
  startMfa: {method: 'POST', path: '/auth/mfa/enroll', summary: 'Lấy khóa để cài ứng dụng xác thực', access: 'pre_mfa', response: obj({secret: Type.String(), uri: Type.String()}), status: 200},
  confirmMfa: {method: 'POST', path: '/auth/mfa', summary: 'Xác nhận mã sáu số; lần đầu thì bật hai lớp', access: 'pre_mfa', body: obj({code: Type.String({pattern: '^\\d{6}$'})}), response: StaffMe, status: 200},
  logout: {method: 'POST', path: '/auth/logout', summary: 'Đăng xuất', access: 'pre_mfa', response: Empty, status: 204},
  acceptInvite: {method: 'POST', path: '/auth/invites/accept', summary: 'Nhận lời mời, đặt mật khẩu, khai tài khoản cổng', access: 'public', body: obj({token: Token, password: M.Password, portalEmail: orNull(M.Email)}), response: Empty, status: 204},
  forgotPassword: {method: 'POST', path: '/auth/password/forgot', summary: 'Xin đặt lại mật khẩu; luôn trả 202. Chuyên gia không có email thì nhờ cán bộ cấp lại', access: 'public', body: obj({email: M.Email}), response: Empty, status: 202},
  resetPassword: {method: 'POST', path: '/auth/password/reset', summary: 'Đặt lại mật khẩu', access: 'public', body: obj({token: Token, password: M.Password}), response: Empty, status: 204},
  getMe: {...get, path: '/me', summary: 'Tài khoản của tôi', access: 'pre_mfa', response: StaffMe},
  changePassword: {method: 'POST', path: '/me/password', summary: 'Đổi mật khẩu, đăng xuất nơi khác', access: 'me.update', body: obj({current: Type.String({maxLength: 200}), next: M.Password}), response: Empty, status: 204},
  listNotifications: {...get, path: '/notifications', summary: 'Thông báo', access: 'me.notifications', query: obj({...paging, unread: opt(Type.Boolean())}), response: pageOf(M.Notification)},
  readNotifications: {method: 'POST', path: '/notifications/read', summary: 'Đánh dấu đã đọc', access: 'me.notifications', body: obj({ids: Type.Array(Uuid, {minItems: 1, maxItems: 100})}), response: Empty, status: 204},
  getCatalog: {...get, path: '/catalog', summary: 'Danh mục', access: 'rules.read', response: M.CatalogView},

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

  listRounds: {...get, path: '/cases/{id}/rounds', summary: 'Các vòng thẩm định, mới nhất trước', access: 'assignment.read', params: Id, response: obj({items: Type.Array(Round)})},
  assignExperts: {...cmd, path: '/cases/{id}/assignments', summary: 'Phân công; lần đầu thì mở vòng mới', access: 'assignment.create', body: obj({...V, roundVersion: orNull(Version), expertIds: Type.Array(Uuid, {minItems: 1, maxItems: 10, uniqueItems: true})}), response: Round},
  withdrawAssignment: {...onRound, path: '/assignments/{id}/withdraw', summary: 'Thu hồi phân công; version là của vòng', access: 'assignment.withdraw', body: Reason},
  attachPaper: {...onRound, path: '/assignments/{id}/paper-review', summary: 'Đính kèm phiếu giấy; version là của vòng', access: 'assignment.attach_paper', body: obj({...V, fileId: Uuid, recommend: orNull(M.Outcome), conflictStatementSigned: Type.Literal(true)})},
  listReviews: {...get, path: '/rounds/{id}/reviews', summary: 'Phiếu của một vòng', access: 'review.read', params: Id, response: obj({items: Type.Array(Review), average: orNull(Type.Number()), spread: orNull(Type.Number())})},
  downloadPaper: {...get, path: '/reviews/{id}/paper', summary: 'Tải bản quét phiếu giấy', access: 'review.read', download: true, params: Id, response: Binary},
  excludeReview: {...onRound, path: '/reviews/{id}/exclude', summary: 'Loại phiếu vì xung đột; version là của vòng', access: 'review.exclude', body: Reason},
  listMinutes: {...get, path: '/rounds/{id}/minutes', summary: 'Các biên bản của vòng, mới nhất trước', access: 'minutes.read', params: Id, response: obj({items: Type.Array(Minutes)})},
  createMinutes: {...onRound, path: '/rounds/{id}/minutes', summary: 'Lập biên bản. Chỉ khi vòng bật separateMinutesDecision: không còn ai khác quyết định được thì rule_failed, actor, no_decider_left', access: 'minutes.create', body: obj({...V, summary: words, recommend: M.Outcome})},
  returnMinutes: {...onRound, path: '/rounds/{id}/return-minutes', summary: 'Trả lại biên bản', access: 'minutes.return', body: Reason},
  decideCase: {...onRound, path: '/rounds/{id}/decision', summary: 'Quyết định kết quả', access: 'decision.create', body: obj({...V, outcome: M.Outcome, ref: Type.String({maxLength: 100}), reason: words, authorNote: Type.String({maxLength: 5000})})},
  correctDecision: {...onRound, path: '/rounds/{id}/correct-decision', summary: 'Đính chính, không đổi kết quả', access: 'decision.correct', body: obj({...V, ref: Type.String({maxLength: 100}), reason: words, authorNote: Type.String({maxLength: 5000})})},

  listMyAssignments: {...get, path: '/my/assignments', summary: 'Việc của tôi', access: 'assignment.read_own', query: obj({...paging, live: opt(Type.Boolean())}), response: pageOf(MyCard)},
  getMyAssignment: {...get, path: '/my/assignments/{id}', summary: 'Hồ sơ được giao và phiếu của tôi', access: 'assignment.read_own', params: Id, response: MyAssignment},
  acceptAssignment: {...cmd, path: '/my/assignments/{id}/accept', summary: 'Cam kết không xung đột và nhận chấm', access: 'assignment.accept', body: obj({...V, noConflict: Type.Literal(true)}), response: MyAssignment},
  recuseAssignment: {...cmd, path: '/my/assignments/{id}/recuse', summary: 'Khai báo xung đột', access: 'assignment.recuse', minimal: true, body: Reason, response: Done},
  saveMyDraft: {method: 'PUT', path: '/my/assignments/{id}/draft', summary: 'Lưu nháp phiếu', access: 'review.draft', params: Id, body: obj({...V, ...Sheet}), response: MyAssignment, status: 200},
  submitMyReview: {...cmd, path: '/my/assignments/{id}/submit', summary: 'Nộp phiếu; không sửa được nữa', access: 'review.submit', body: obj({...V, scores: Type.Array(obj({criterion: Type.String(), score: Type.Integer({minimum: 0, maximum: 5}), reason: words}), {minItems: 1, maxItems: 20}), recommend: M.Outcome, comment: Type.String({maxLength: 5000})}), response: MyAssignment},
  downloadMyFile: {...get, path: '/my/files/{id}/content', summary: 'Tải tệp của hồ sơ được giao', access: 'assignment.read_own', download: true, params: Id, response: Binary},
  getMyAvailability: {...get, path: '/my/availability', summary: 'Tình trạng tham gia của tôi', access: 'expert.availability', response: Expert},
  setMyAvailability: {method: 'POST', key: true, path: '/my/availability', summary: 'Tự tạm ngừng hoặc tham gia lại', access: 'expert.availability', body: obj({...V, status: Type.Enum(['active', 'paused']), reason: Type.String({maxLength: 500})}), response: Expert, status: 200},

  listExperts: {...get, path: '/experts', summary: 'Chuyên gia', access: 'expert.read', query: obj({...paging, q: opt(Type.String({maxLength: 100})), sector: opt(M.Sector), status: opt(Type.Enum(['active', 'paused'])), forCase: opt(Type.String({format: 'uuid', description: 'Chỉ người phân công được cho hồ sơ này; đúng lĩnh vực và ít việc xếp trước'}))}), response: pageOf(Expert)},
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

  getRules: {...get, path: '/rules', summary: 'Bộ quy tắc đang dùng', access: 'rules.read', response: Rules},
  listRules: {...get, path: '/rules/history', summary: 'Các bộ quy tắc đã ban hành', access: 'rules.read', query: obj(paging), response: pageOf(Rules)},
  publishRules: {...make, path: '/rules', summary: 'Ban hành bộ mới; tổng trọng số phải bằng 100', access: 'rules.publish', body: obj({basedOn: Type.Integer({minimum: 1, description: 'Số của bộ đang xem; đã có bộ mới hơn thì 409'}), criteria: Type.Array(Criterion, {minItems: 1, maxItems: 20}), minReviews: Type.Integer({minimum: 1, maximum: 10}), separateMinutesDecision: Type.Boolean(), sla: Rules.properties.sla}), response: Rules},
  getSummary: {...get, path: '/reports/summary', summary: 'Chỉ số điều hành theo kỳ', access: 'report.read', query: obj({from: opt(Type.String({format: 'date'})), to: opt(Type.String({format: 'date'})), unitId: opt(Uuid)}), response: obj({from: orNull(Type.String()), to: orNull(Type.String()), indicators: Type.Array(obj({id: Type.String(), group: Type.String(), label: Type.String(), value: orNull(Type.Number()), base: orNull(Type.Number()), unit: Type.String()}))})},

  listStaff: {...get, path: '/staff-accounts', summary: 'Tài khoản cán bộ', access: 'staff.read', query: obj({...paging, q: opt(Type.String({maxLength: 100})), role: opt(StaffRole), status: opt(StaffAccount.properties.status)}), response: pageOf(StaffAccount)},
  inviteStaff: {...make, path: '/staff-accounts', summary: 'Mời cán bộ', access: 'staff.manage', body: obj({email: M.Email, name: line(), kind: Type.Enum(['officer', 'tech']), roles: Type.Array(StaffRole, {minItems: 1, uniqueItems: true}), unitId: orNull(Uuid)}), response: StaffAccount},
  setStaffRoles: {...onAccount, path: '/staff-accounts/{id}/roles', summary: 'Đổi vai trò trong cùng loại tài khoản', access: 'staff.manage', body: obj({...V, roles: Type.Array(StaffRole, {minItems: 1, uniqueItems: true}), unitId: orNull(Uuid)})},
  suspendStaff: {...onAccount, path: '/staff-accounts/{id}/suspend', summary: 'Khóa, kết thúc phiên', access: 'staff.manage', body: obj(V)},
  restoreStaff: {...onAccount, path: '/staff-accounts/{id}/restore', summary: 'Mở khóa', access: 'staff.manage', body: obj(V)},
  resetStaffMfa: {...onAccount, path: '/staff-accounts/{id}/reset-mfa', summary: 'Đặt lại hai lớp', access: 'staff.manage', body: obj(V)},
  listOrgUnits: {...get, path: '/org-units', summary: 'Đơn vị', access: 'unit.manage', query: obj(paging), response: pageOf(OrgUnit)},
  createOrgUnit: {...make, path: '/org-units', summary: 'Thêm đơn vị', access: 'unit.manage', body: obj({name: line(), kind: OrgUnit.properties.kind}), response: OrgUnit},
  updateOrgUnit: {...cmd, method: 'PUT', path: '/org-units/{id}', summary: 'Sửa đơn vị', access: 'unit.manage', body: obj({...V, name: line(), active: Type.Boolean()}), response: OrgUnit},
  listAudit: {...get, path: '/audit', summary: 'Nhật ký hệ thống', access: 'audit.read_system', query: obj({...paging, action: opt(Type.String({maxLength: 60})), actorId: opt(Uuid), code: opt(Type.String({maxLength: 30})), from: opt(Type.String({format: 'date'})), to: opt(Type.String({format: 'date'}))}), response: pageOf(AuditLine)},
});
