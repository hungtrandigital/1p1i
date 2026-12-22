/* Bảng quyền. Máy chủ và test cùng đọc file này; không ghi quyền ở nơi khác.
   Vai trò quyết định được gọi lệnh nào (sai thì 403). Phạm vi quyết định trên bản ghi nào (ngoài phạm vi thì 404).
   Cách hiểu từng phạm vi nằm ở một chỗ: core/scope.ts. Trạng thái cho phép nằm ở states.ts. */
export const ROLES = {
  visitor: 'Khách', author: 'Tác giả', coordinator: 'Điều phối viên', authority: 'Người có thẩm quyền', expert: 'Chuyên gia', tech_admin: 'Quản trị kỹ thuật',
} as const;
export type Role = keyof typeof ROLES;

export const SCOPES = {
  any: 'mọi bản ghi',
  published_to_me: 'bài đã công bố; bài chỉ dành cho người đã đăng nhập thì khách không thấy',
  self: 'chính tài khoản của mình',
  team: 'hồ sơ mà mình là thành viên',
  lead: 'hồ sơ mà mình là người đứng tên',
  proposer: 'bài toán mình đề xuất',
  unit: 'theo đơn vị: cán bộ trung tâm thấy tất cả, đơn vị khác chỉ thấy phần của mình',
  unit_after_minutes: 'như "unit", nhưng chỉ khi vòng đang có biên bản hoặc đã quyết định',
  centre: 'chỉ cán bộ của trung tâm ĐMST',
  assigned: 'phân công của mình: vòng còn mở thì xem đúng phiên bản được giao, kể cả sau khi đã nộp (chỉ đọc, không thấy phiếu người khác); vòng đã kết thúc thì chỉ xem phiếu của mình và tên hồ sơ; hồ sơ của chính mình chỉ hiện một dòng rút gọn để khai xung đột',
} as const;
export type Scope = keyof typeof SCOPES;

/* Loại tài khoản làm việc cố định từ lúc tạo; vai trò được giao trong phạm vi của loại. Một người một tài khoản. */
export const STAFF_KINDS = {officer: ['coordinator', 'authority'], tech: ['tech_admin'], expert: ['expert']} as const satisfies Record<string, readonly Role[]>;
export type StaffKind = keyof typeof STAFF_KINDS;

/* own: người gọi là tác giả, thành viên hoặc người đề xuất của chính bản ghi đó.
   refuse (mặc định bên cán bộ): từ chối cả đọc lẫn ghi, trả own_case. ok: vẫn cho. */
type Row = {app: 'portal' | 'staff'; label: string; allow: Partial<Record<Role, Scope>>; own: 'refuse' | 'ok'};
const rows = <K extends string>(x: Record<K, Row>) => x;
const portal = (label: string, allow: Row['allow']): Row => ({app: 'portal', label, allow, own: 'ok'});
const staff = (label: string, allow: Row['allow'], own: Row['own'] = 'refuse'): Row => ({app: 'staff', label, allow, own});
const COORD = {coordinator: 'unit'} as const, AUTH = {authority: 'unit'} as const, BOTH = {...COORD, ...AUTH} as const;

export const PERMISSIONS = rows({
  /* Cổng */
  'problem.browse': portal('Xem bài toán đã công bố', {visitor: 'published_to_me', author: 'published_to_me'}),
  'account.read': portal('Xem tài khoản của mình', {author: 'self'}),
  'account.update': portal('Sửa thông tin, đổi mật khẩu', {author: 'self'}),
  'account.erase': portal('Xóa tài khoản', {author: 'self'}),
  'notification.read': portal('Xem thông báo', {author: 'self'}),
  'proposal.create': portal('Đề xuất bài toán', {author: 'self'}),
  'proposal.read': portal('Xem bài toán mình đề xuất', {author: 'proposer'}),
  'proposal.answer': portal('Bổ sung bài toán theo yêu cầu', {author: 'proposer'}),
  'case.create': portal('Tạo hồ sơ', {author: 'self'}),
  'case.read_own': portal('Xem hồ sơ, tiến độ và kết quả', {author: 'team'}),
  'case.edit_draft': portal('Sửa bản đang soạn, thêm và bỏ tệp', {author: 'team'}),
  'case.discard_draft': portal('Xóa hồ sơ chưa gửi', {author: 'lead'}),
  'case.submit': portal('Gửi hồ sơ, gửi bổ sung', {author: 'lead'}),
  'case.withdraw': portal('Rút hồ sơ', {author: 'lead'}),
  'member.manage': portal('Mời và gỡ thành viên', {author: 'lead'}),
  'member.accept_invite': portal('Nhận lời mời vào nhóm', {author: 'self'}),
  'member.offer_lead': portal('Mời thành viên nhận đứng tên', {author: 'lead'}),
  'member.accept_lead': portal('Nhận đứng tên', {author: 'team'}),

  /* Bài toán */
  'problem.read': staff('Xem bài toán', BOTH),
  'problem.create': staff('Nhập bài toán', COORD),
  'problem.edit': staff('Chuẩn hóa đề bài', COORD),
  'problem.ask_proposer': staff('Yêu cầu đơn vị bổ sung', COORD),
  'problem.submit_publication': staff('Trình duyệt công bố', COORD),
  'problem.publish': staff('Duyệt công bố', AUTH),
  'problem.return_publication': staff('Trả lại đề bài', AUTH),
  'problem.record_response': staff('Ghi phản hồi của chủ bài toán', COORD),
  'problem.start_test': staff('Chuyển sang thử nghiệm', COORD),
  'problem.close': staff('Kết thúc bài toán', COORD),
  'problem.reopen': staff('Mở lại bài toán', COORD),

  /* Hồ sơ */
  'case.read': staff('Xem hồ sơ và tệp đính kèm', BOTH),
  'case.create_direct': staff('Nhập hồ sơ nộp trực tiếp', COORD),
  'case.add_direct_version': staff('Nhập bản bổ sung của hồ sơ trực tiếp', COORD),
  'case.start_review': staff('Bắt đầu rà soát', COORD),
  'case.classify': staff('Phân loại', COORD),
  'case.set_handler': staff('Giao cán bộ phụ trách', COORD),
  'case.extend_due': staff('Gia hạn bước hiện tại', COORD),
  'case.transfer_unit': staff('Chuyển đơn vị quản lý', COORD),
  'case.request_supplement': staff('Yêu cầu bổ sung', COORD),
  'case.mark_eligible': staff('Xác nhận đủ điều kiện', COORD),
  'case.close': staff('Kết thúc hồ sơ', COORD),
  'case.reopen': staff('Mở lại hồ sơ', COORD),
  'note.read': staff('Xem ghi chú nội bộ', BOTH),
  'note.add': staff('Thêm ghi chú nội bộ', BOTH),
  'record.add': staff('Lưu ghi danh, văn bằng, hỗ trợ', BOTH),
  'record.add_recognition': staff('Ghi quyết định công nhận', AUTH),
  'follow.start': staff('Chuyển theo dõi', COORD),
  'follow.add': staff('Cập nhật theo dõi', COORD),

  /* Thẩm định */
  'assignment.read': staff('Xem danh sách phân công', BOTH),
  'assignment.create': staff('Phân công chuyên gia', COORD),
  'assignment.withdraw': staff('Thu hồi phân công', COORD),
  'assignment.attach_paper': staff('Đính kèm phiếu giấy', COORD),
  'review.read': staff('Xem phiếu, điểm và bản giấy', {coordinator: 'unit', authority: 'unit_after_minutes'}),
  'review.exclude': staff('Loại phiếu đã nộp vì phát hiện xung đột', COORD),
  'minutes.read': staff('Xem biên bản', BOTH),
  'minutes.create': staff('Lập biên bản', COORD),
  'minutes.return': staff('Trả lại biên bản', AUTH),
  'decision.create': staff('Quyết định kết quả', AUTH),
  'decision.correct': staff('Đính chính số văn bản, căn cứ, lời nhắn', AUTH),

  /* Chuyên gia */
  'assignment.read_own': staff('Xem hồ sơ được giao', {expert: 'assigned'}),
  'assignment.accept': staff('Xác nhận không xung đột', {expert: 'assigned'}),
  'assignment.recuse': staff('Khai báo xung đột', {expert: 'assigned'}, 'ok'),
  'review.draft': staff('Lưu nháp phiếu', {expert: 'assigned'}),
  'review.submit': staff('Nộp phiếu', {expert: 'assigned'}),
  'expert.availability': staff('Tự tạm ngừng, tham gia lại', {expert: 'self'}),

  /* Danh sách chuyên gia và quy tắc */
  'expert.read': staff('Xem danh sách chuyên gia', {coordinator: 'any', authority: 'any'}),
  'expert.manage': staff('Thêm, sửa, tạm ngừng chuyên gia; cấp, khóa tài khoản và mật khẩu của họ', {coordinator: 'centre'}),
  'expert.invite': staff('Mời, thu hồi lời mời, gỡ tài khoản chuyên gia', {coordinator: 'centre'}),
  'rules.read': staff('Xem trọng số, thời hạn, danh mục', {coordinator: 'any', authority: 'any', expert: 'any', tech_admin: 'any'}),
  'rules.publish': staff('Ban hành trọng số và thời hạn mới', {authority: 'centre'}),
  'support.manage': staff('Sửa nơi liên hệ hỗ trợ chuyên gia', {authority: 'centre'}),
  'report.read': staff('Xem số liệu, xuất báo cáo', BOTH),

  /* Hệ thống */
  'me.notifications': staff('Xem thông báo', {coordinator: 'self', authority: 'self', expert: 'self', tech_admin: 'self'}),
  'me.update': staff('Đổi mật khẩu, đăng nhập hai lớp', {coordinator: 'self', authority: 'self', expert: 'self', tech_admin: 'self'}),
  'staff.read': staff('Xem tài khoản cán bộ', {tech_admin: 'any'}),
  'staff.manage': staff('Mời, khóa, đổi vai trò, đặt lại hai lớp; trừ tài khoản của chính mình', {tech_admin: 'any'}),
  'unit.manage': staff('Quản lý đơn vị', {tech_admin: 'any'}),
  'audit.read_case': staff('Xem nhật ký của hồ sơ, bài toán', BOTH),
  'audit.read_system': staff('Xem nhật ký hệ thống', {tech_admin: 'any'}),
});
export type Action = keyof typeof PERMISSIONS;
export const scopeOf = (role: Role, action: Action): Scope | null => (PERMISSIONS[action].allow as Row['allow'])[role] ?? null;
/* Một tài khoản nhiều vai trò: lấy phạm vi rộng nhất. Các phạm vi khác không bao giờ gặp nhau trong cùng một lệnh.
   Quyền `centre` bị bỏ ngay ở đây khi người đó không thuộc trung tâm: máy chủ, GET /me, danh sách lệnh và API giả đều hỏi hàm này. */
export type Who = {roles: readonly Role[]; unit?: {seesAll: boolean} | null};
const WIDTH: Scope[] = ['unit_after_minutes', 'unit', 'centre', 'any'];
export const widest = (who: Who, action: Action): Scope | null => who.roles.map(r => scopeOf(r, action)).filter(x => x !== null && (x !== 'centre' || !!who.unit?.seesAll)).sort((a, b) => WIDTH.indexOf(b!) - WIDTH.indexOf(a!))[0] ?? null;
export const permissionsOf = (who: Who): Action[] => (Object.keys(PERMISSIONS) as Action[]).filter(a => widest(who, a));
