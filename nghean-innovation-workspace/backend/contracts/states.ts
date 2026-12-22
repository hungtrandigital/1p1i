/* Máy trạng thái viết thành dữ liệu. Máy chủ, API giả, giao diện và test cùng đọc file này.
   Mã lệnh trùng mã quyền trong permissions.ts. Điều kiện không nằm ở trạng thái thì ghi trong `needs`. */
export const PROBLEM_STATES = {
  proposed: 'Mới đề xuất', needinfo: 'Chờ đơn vị bổ sung', standardizing: 'Đang chuẩn hóa', pending: 'Chờ duyệt công bố',
  published: 'Đã công bố', testing: 'Đang thử nghiệm', closed: 'Kết thúc',
} as const;
export const CASE_STATES = {
  draft: 'Bản nháp', received: 'Đã tiếp nhận', review: 'Đang rà soát', supplement: 'Cần bổ sung', eligible: 'Đủ điều kiện đánh giá',
  evaluating: 'Đang thẩm định', decided: 'Có kết quả', followup: 'Theo dõi sau đánh giá', closed: 'Kết thúc',
} as const;
/* Lệnh trên một chuyên gia, theo tên route: không phải máy trạng thái, xem expertActions ở core/allowed.ts. */
export const EXPERT_ACTIONS = ['updateExpert', 'pauseExpert', 'resumeExpert', 'createExpertAccount', 'reissueExpertPassword', 'suspendExpertAccount', 'restoreExpertAccount', 'inviteExpert', 'revokeExpertInvite', 'unlinkExpert'] as const;
export const ROUND_STATES = {open: 'Đang chấm', minuted: 'Đã có biên bản', decided: 'Đã quyết định', void: 'Dừng giữa chừng'} as const;
export const ASSIGNMENT_STATES = {
  pending: 'Chờ xác nhận', accepted: 'Đang chấm', submitted: 'Đã nộp phiếu', recused: 'Khai báo xung đột', withdrawn: 'Đã thu hồi',
} as const;

export const MEMBER_STATES = {invited: 'Đã mời', active: 'Đã tham gia', removed: 'Đã gỡ'} as const;
export type MemberState = keyof typeof MEMBER_STATES;

export type ProblemState = keyof typeof PROBLEM_STATES;
export type CaseState = keyof typeof CASE_STATES;
export type RoundState = keyof typeof ROUND_STATES;
export type AssignmentState = keyof typeof ASSIGNMENT_STATES;

/* to: null là giữ nguyên trạng thái. `effects` là thay đổi ở bản ghi khác, chạy trong cùng giao dịch. */
export type Transition<S extends string> = {from: readonly S[]; to: S | null; needs?: string; effects?: string};
const table = <S extends string>() => <K extends string>(rows: Record<K, Transition<S>>) => rows;

export const PROBLEM_TRANSITIONS = table<ProblemState>()({
  'proposal.answer': {from: ['needinfo'], to: 'proposed'},
  'problem.edit': {from: ['proposed', 'needinfo', 'standardizing'], to: 'standardizing', effects: 'thêm một bản sửa đề bài'},
  'problem.ask_proposer': {from: ['proposed', 'standardizing'], to: 'needinfo', needs: 'nội dung yêu cầu'},
  'problem.submit_publication': {from: ['standardizing'], to: 'pending', needs: 'đủ ô bắt buộc'},
  'problem.publish': {from: ['pending'], to: 'published', effects: 'ghi bản sửa được công bố; cổng chỉ đọc bản này'},
  'problem.return_publication': {from: ['pending'], to: 'standardizing', needs: 'lý do'},
  'problem.record_response': {from: ['published', 'testing'], to: null, needs: 'nội dung phản hồi'},
  'problem.start_test': {from: ['published'], to: 'testing', needs: 'một hồ sơ của bài toán này đã được chấp thuận'},
  'problem.close': {from: ['proposed', 'needinfo', 'standardizing', 'published', 'testing'], to: 'closed', needs: 'lý do'},
  'problem.reopen': {from: ['closed'], to: 'standardizing'},
});

const LIVE = ['received', 'review', 'supplement', 'eligible', 'evaluating', 'decided', 'followup'] as const;
export const CASE_TRANSITIONS = table<CaseState>()({
  'case.discard_draft': {from: ['draft'], to: null, effects: 'xóa hẳn hồ sơ chưa từng gửi, bản soạn, thành viên và tệp'},
  'member.manage': {from: ['draft', 'received', 'supplement'], to: null, needs: 'không gỡ người đứng tên'},
  'member.offer_lead': {from: ['draft', ...LIVE, 'closed'], to: null, needs: 'thành viên đã nhận lời mời; nội dung chưa bị xóa'},
  'member.accept_lead': {from: ['draft', ...LIVE, 'closed'], to: null, needs: 'đang được mời đứng tên; nội dung chưa bị xóa', effects: 'người đứng tên cũ thành thành viên'},
  'case.edit_draft': {from: ['draft', 'received', 'supplement'], to: null, effects: 'chỉ sửa bản đang soạn, không đụng bản đã gửi'},
  /* Nơi đến tùy trạng thái, xem SUBMIT_TO. */
  'case.submit': {from: ['draft', 'received', 'supplement'], to: null, needs: 'đủ ô bắt buộc, tệp đã quét sạch; lần đầu thì bài toán phải đang nhận hồ sơ và còn hạn', effects: 'khóa thành phiên bản n+1; lần đầu thì cấp mã'},
  'case.withdraw': {from: ['received', 'review', 'supplement', 'eligible', 'evaluating'], to: 'closed', needs: 'vòng hiện tại chưa có biên bản', effects: 'vòng thành void, phân công chưa nộp thành withdrawn'},
  'case.add_direct_version': {from: ['supplement'], to: 'review', needs: 'hồ sơ nộp trực tiếp, nội dung có thay đổi'},
  'case.start_review': {from: ['received'], to: 'review'},
  'case.classify': {from: ['review'], to: null, needs: 'đủ sáu chiều'},
  'case.set_handler': {from: LIVE, to: null, needs: 'cán bộ đang hoạt động, xem được hồ sơ'},
  'case.extend_due': {from: ['received', 'review', 'supplement', 'eligible', 'evaluating'], to: null, needs: '1 đến 30 ngày, lý do'},
  'case.transfer_unit': {from: ['received', 'review', 'supplement', 'eligible'], to: null, needs: 'lý do'},
  'case.request_supplement': {from: ['review', 'evaluating'], to: 'supplement', needs: 'nội dung yêu cầu; vòng hiện tại chưa có biên bản', effects: 'đang thẩm định thì vòng thành void, phân công chưa nộp thành withdrawn'},
  'case.mark_eligible': {from: ['review'], to: 'eligible', needs: 'đủ ô bắt buộc, đã phân loại'},
  'assignment.create': {from: ['eligible', 'evaluating'], to: 'evaluating', needs: 'chưa có biên bản; đủ số chuyên gia tối thiểu; không ai là tác giả, thành viên hay từng khai xung đột', effects: 'lần đầu mở vòng mới, khóa phiên bản hồ sơ và bộ quy tắc'},
  'decision.create': {from: ['evaluating'], to: 'decided', needs: 'biên bản đang có hiệu lực; một người lập biên bản rồi quyết định được, trừ khi bộ quy tắc của vòng bật separateMinutesDecision', effects: 'vòng thành decided'},
  'decision.correct': {from: ['decided', 'followup'], to: null, needs: 'lý do; không đổi được kết quả, muốn đổi thì mở lại hồ sơ', effects: 'thêm một dòng quyết định trỏ về dòng cũ'},
  'record.add': {from: ['decided', 'followup'], to: null},
  'record.add_recognition': {from: ['decided', 'followup'], to: null, needs: 'kết quả chấp thuận, chưa có quyết định công nhận'},
  'follow.start': {from: ['decided'], to: 'followup', needs: 'kết quả khác "Không chấp thuận"'},
  'follow.add': {from: ['followup'], to: null},
  'case.close': {from: LIVE, to: 'closed', needs: 'lý do; hồ sơ đã xóa nội dung thì không có lý do', effects: 'vòng chưa quyết định thành void, phân công chưa nộp thành withdrawn; chuyên gia chỉ còn xem phiếu của mình'},
  'case.reopen': {from: ['decided', 'closed'], to: 'review', needs: 'lý do; chưa có quyết định công nhận; nội dung chưa bị xóa', effects: 'vòng cũ giữ nguyên; bài toán đang thử nghiệm bằng hồ sơ này trở về published'},
});
/* Sau khi tác giả xóa tài khoản: hồ sơ còn mã, điểm, kết quả nhưng không nhận thêm chữ. Chỉ còn lệnh này. */
export const ERASED_CASE_ACTIONS: readonly string[] = ['case.close'];
export const SUBMIT_TO: Partial<Record<CaseState, CaseState>> = {draft: 'received', received: 'received', supplement: 'review'};

export const MEMBER_TRANSITIONS = table<MemberState>()({
  'member.accept_invite': {from: ['invited'], to: 'active', needs: 'liên kết trong thư mời còn hạn; nội dung hồ sơ chưa bị xóa; tài khoản chưa có trong nhóm', effects: 'gắn tài khoản cổng vào thành viên'},
  'member.accept_lead': {from: ['active'], to: null},
  'member.offer_lead': {from: ['active'], to: null},
  'member.manage': {from: ['invited', 'active'], to: 'removed', needs: 'không phải người đứng tên', effects: 'dòng thành viên giữ lại để còn kiểm xung đột'},
});
export const ROUND_TRANSITIONS = table<RoundState>()({
  'minutes.create': {from: ['open'], to: 'minuted', needs: 'đủ số phiếu tối thiểu (kể cả phiếu giấy, không kể phiếu bị loại), mọi phân công còn hiệu lực đã nộp; vòng bật separateMinutesDecision thì còn phải có người khác quyết định được'},
  'review.exclude': {from: ['open'], to: null, needs: 'lý do', effects: 'phiếu giữ nguyên, thêm dòng loại; không phân công lại người này cho hồ sơ'},
  'minutes.return': {from: ['minuted'], to: 'open', needs: 'lý do', effects: 'biên bản cũ giữ nguyên, ghi thêm lần trả lại'},
  'decision.create': {from: ['minuted'], to: 'decided', needs: 'lý do'},
});
export const ASSIGNMENT_TRANSITIONS = table<AssignmentState>()({
  'assignment.accept': {from: ['pending'], to: 'accepted', needs: 'cam kết không xung đột; máy chủ kiểm lại tác giả và thành viên'},
  'assignment.recuse': {from: ['pending', 'accepted'], to: 'recused', needs: 'lý do', effects: 'xóa nháp; không phân công lại người này cho hồ sơ'},
  'review.draft': {from: ['accepted'], to: null},
  'review.submit': {from: ['accepted'], to: 'submitted', needs: 'đủ tiêu chí, căn cứ, khuyến nghị; máy chủ kiểm lại tác giả và thành viên', effects: 'xóa nháp'},
  'assignment.attach_paper': {from: ['pending', 'accepted'], to: 'submitted', needs: 'tệp quét đã sạch, có chữ ký và cam kết không xung đột', effects: 'kênh "paper", không có điểm trong hệ thống'},
  'assignment.withdraw': {from: ['pending', 'accepted'], to: 'withdrawn', needs: 'lý do', effects: 'xóa nháp'},
});
