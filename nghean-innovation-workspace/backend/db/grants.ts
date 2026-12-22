/* Ma trận quyền bảng cho hai tài khoản ứng dụng. Migration cấp đúng theo đây, test đối chiếu với catalog của PostgreSQL.
   r đọc, i thêm, u sửa (mọi cột hoặc danh sách cột), d xóa. Bảng không có ở đây thì không bên nào chạm được.
   loai: S sửa được, T chỉ thêm, C chữ tự do (chỉ thêm, chỉ mất qua hàm xóa). T và C không bao giờ có u hay d. */
export type Grant = {r?: true; i?: true; u?: true | readonly string[]; d?: true};
export type TableRule = {kind: 'S' | 'T' | 'C'; portal: Grant | null; staff: Grant | null};
const R = {r: true} as const, I = {i: true} as const, RI = {r: true, i: true} as const, RIU = {r: true, i: true, u: true} as const, RIUD = {r: true, i: true, u: true, d: true} as const;
const only = (g: Grant, ...u: string[]): Grant => ({...g, u});

export const TABLES: Record<string, TableRule> = {
  /* Người và đơn vị */
  org_units: {kind: 'S', portal: R, staff: RIU},
  portal_accounts: {kind: 'S', portal: RIU, staff: R},
  portal_sessions: {kind: 'S', portal: RIUD, staff: {d: true}},
  portal_tokens: {kind: 'S', portal: only(R, 'used_at'), staff: {i: true, d: true}},
  staff_accounts: {kind: 'S', portal: null, staff: only(RI, 'name', 'email', 'org_unit_id', 'password_hash', 'status', 'version')},
  staff_roles: {kind: 'S', portal: null, staff: {r: true, i: true, d: true}},
  staff_totp: {kind: 'S', portal: null, staff: RIUD},
  staff_sessions: {kind: 'S', portal: null, staff: RIUD},
  staff_tokens: {kind: 'S', portal: null, staff: only({r: true, i: true, d: true}, 'used_at', 'revoked_at')},
  staff_portal_links: {kind: 'S', portal: null, staff: {r: true, i: true, d: true}},
  experts: {kind: 'S', portal: null, staff: RIU},

  /* Bài toán */
  problems: {kind: 'S', portal: only(RI, 'status', 'status_at', 'version'), staff: RIU},
  problem_revisions: {kind: 'T', portal: RI, staff: RI},
  problem_content: {kind: 'C', portal: RI, staff: RI},
  problem_contacts: {kind: 'C', portal: RI, staff: RI},
  problem_texts: {kind: 'C', portal: I, staff: RI},

  /* Hồ sơ */
  cases: {kind: 'S', portal: only(RI, 'code', 'problem_id', 'status', 'status_at', 'due_at', 'received_at', 'current_version_id', 'closing_kind', 'version'), staff: only(RI, 'problem_id', 'org_unit_id', 'status', 'status_at', 'due_at', 'first_response_at', 'handler_id', 'urgent', 'current_version_id', 'current_round_id', 'closing_kind', 'version')},
  case_drafts: {kind: 'S', portal: RIUD, staff: null},
  case_members: {kind: 'S', portal: RIU, staff: RI},
  case_versions: {kind: 'T', portal: RI, staff: RI},
  case_version_content: {kind: 'C', portal: RI, staff: RI},
  case_version_members: {kind: 'C', portal: RI, staff: RI},
  case_version_files: {kind: 'T', portal: RI, staff: RI},
  case_classes: {kind: 'S', portal: null, staff: RIU},
  case_texts: {kind: 'C', portal: I, staff: RI},
  supplement_requests: {kind: 'T', portal: R, staff: RI},
  case_records: {kind: 'T', portal: R, staff: RI},
  case_followups: {kind: 'T', portal: R, staff: RI},

  /* Thẩm định: cổng không đọc được gì, trừ kết quả */
  rule_sets: {kind: 'T', portal: R, staff: RI},
  review_rounds: {kind: 'S', portal: null, staff: only(RI, 'state', 'closed_at', 'version')},
  assignments: {kind: 'S', portal: null, staff: only(RI, 'state', 'accepted_at', 'ended_at', 'ended_by', 'version')},
  review_drafts: {kind: 'S', portal: null, staff: RIUD},
  reviews: {kind: 'T', portal: null, staff: RI},
  review_scores: {kind: 'T', portal: null, staff: RI},
  review_exclusions: {kind: 'T', portal: null, staff: RI},
  minutes: {kind: 'T', portal: null, staff: RI},
  minutes_returns: {kind: 'T', portal: null, staff: RI},
  decisions: {kind: 'T', portal: null, staff: RI},

  /* Chung */
  files: {kind: 'S', portal: only(RI, 'deleted_at'), staff: only(RI, 'scan_state', 'scanned_at', 'deleted_at')},
  portal_notifications: {kind: 'S', portal: only(R, 'read_at'), staff: {i: true, d: true}},
  staff_notifications: {kind: 'S', portal: I, staff: only({r: true, i: true, d: true}, 'read_at')},
  audit_log: {kind: 'T', portal: I, staff: RI},
  portal_idempotency: {kind: 'S', portal: RI, staff: {d: true}},
  staff_idempotency: {kind: 'S', portal: null, staff: {r: true, i: true, d: true}},
  erasure_requests: {kind: 'T', portal: R, staff: R},
  erasure_log: {kind: 'T', portal: null, staff: R},
  code_counters: {kind: 'S', portal: null, staff: null},
};
/* View và hàm do iw_owner sở hữu: chỗ duy nhất một bên chạm phần mình không có quyền trên bảng. */
export const VIEWS: Record<string, {portal?: true; staff?: true; what: string}> = {
  author_texts: {portal: true, what: 'chỉ lời nhắn gửi tác giả và nội dung yêu cầu bổ sung'},
  author_results: {portal: true, what: 'chỉ hồ sơ, kết quả và số văn bản của quyết định mới nhất'},
};
export const FUNCTIONS: Record<string, {portal?: true; staff?: true; what: string}> = {
  'next_code(text)': {portal: true, staff: true, what: 'cấp mã SK-, BT- theo năm'},
  'discard_draft_case(uuid)': {portal: true, what: 'xóa hồ sơ chưa từng gửi; có phiên bản thì từ chối'},
  'stop_round(uuid)': {portal: true, what: 'tác giả rút hồ sơ: vòng thành void, phân công thành withdrawn; có biên bản thì từ chối'},
  'request_erasure(uuid)': {portal: true, what: 'ghi yêu cầu xóa tài khoản, khóa tài khoản và mọi hồ sơ, bài toán liên quan'},
  'erase_account(uuid)': {staff: true, what: 'thi hành một yêu cầu xóa có thật, chưa chạy'},
};
