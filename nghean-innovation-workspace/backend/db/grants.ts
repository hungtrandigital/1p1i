/* Ma trận quyền bảng cho hai tài khoản ứng dụng. Migration cấp đúng theo đây, test đối chiếu với catalog của PostgreSQL.
   r đọc, i thêm, u sửa (mọi cột hoặc danh sách cột), d xóa. Bảng không có ở đây thì không bên nào chạm được.
   Đọc cũng giới hạn theo cột được: việc dọn dẹp chỉ cần cột ngày, không cần cột băm.
   loai: S sửa được, T chỉ thêm, C chữ tự do (chỉ thêm, chỉ mất qua hàm xóa). T và C không bao giờ có u hay d. */
export type Grant = {r?: true | readonly string[]; i?: true; u?: true | readonly string[]; d?: true};
export type TableRule = {kind: 'S' | 'T' | 'C'; portal: Grant | null; staff: Grant | null};
const R = {r: true} as const, I = {i: true} as const, RI = {r: true, i: true} as const, RIU = {r: true, i: true, u: true} as const, RIUD = {r: true, i: true, u: true, d: true} as const;
const only = (g: Grant, ...u: string[]): Grant => ({...g, u});

export const TABLES: Record<string, TableRule> = {
  /* Người và đơn vị */
  org_units: {kind: 'S', portal: R, staff: RIU},
  portal_accounts: {kind: 'S', portal: only(RI, 'email', 'name', 'org', 'phone', 'password_hash', 'email_verified_at', 'version'), staff: {r: ['id', 'email', 'name', 'org', 'phone', 'email_verified_at', 'status', 'version', 'created_at']}},
  portal_sessions: {kind: 'S', portal: RIUD, staff: {r: ['expires_at'], d: true}},
  portal_tokens: {kind: 'S', portal: only(R, 'used_at'), staff: {r: ['expires_at'], i: true, d: true}},
  staff_accounts: {kind: 'S', portal: null, staff: only(RI, 'name', 'login', 'email', 'org_unit_id', 'password_hash', 'status', 'version')},
  staff_roles: {kind: 'S', portal: null, staff: {r: true, i: true, d: true}},
  staff_totp: {kind: 'S', portal: null, staff: RIUD},
  staff_sessions: {kind: 'S', portal: null, staff: RIUD},
  staff_login_limits: {kind: 'S', portal: null, staff: RIUD},
  password_issues: {kind: 'T', portal: null, staff: RI},
  staff_tokens: {kind: 'S', portal: null, staff: only({r: true, i: true, d: true}, 'used_at', 'revoked_at')},
  support_contact: {kind: 'S', portal: null, staff: only(R, 'name', 'phone', 'email', 'version')},
  staff_identities: {kind: 'T', portal: null, staff: R},
  staff_portal_links: {kind: 'S', portal: null, staff: {r: true, i: true, d: true}},
  experts: {kind: 'S', portal: null, staff: RIU},

  /* Bài toán */
  problems: {kind: 'S', portal: only(RI, 'status', 'status_at', 'version'), staff: only(RI, 'org_unit_id', 'status', 'status_at', 'published_revision_id', 'published_at', 'test_case_id', 'version')},
  problem_revisions: {kind: 'T', portal: RI, staff: RI},
  problem_content: {kind: 'C', portal: RI, staff: RI},
  problem_contacts: {kind: 'C', portal: RI, staff: RI},
  problem_texts: {kind: 'C', portal: null, staff: RI},

  /* Hồ sơ */
  cases: {kind: 'S', portal: only(RI, 'code', 'problem_id', 'status', 'status_at', 'due_at', 'received_at', 'current_version_id', 'closing_kind', 'version'), staff: only(RI, 'problem_id', 'org_unit_id', 'status', 'status_at', 'due_at', 'first_response_at', 'handler_id', 'urgent', 'current_version_id', 'current_round_id', 'closing_kind', 'version')},
  case_drafts: {kind: 'S', portal: RIUD, staff: null},
  /* Bỏ tệp khi soạn là bỏ dòng ở đây; tệp chỉ bị dọn khi không còn nơi nào trỏ tới. */
  case_draft_files: {kind: 'S', portal: {r: true, i: true, d: true}, staff: R},
  case_members: {kind: 'S', portal: only(RI, 'portal_account_id', 'email', 'name', 'org', 'phone', 'role', 'state', 'lead_offered_at'), staff: RI},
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
  files: {kind: 'S', portal: RI, staff: only(RI, 'scan_state', 'scanned_at', 'deleted_at', 'removed_at')},
  portal_notifications: {kind: 'S', portal: only(R, 'read_at'), staff: {r: ['id', 'account_id', 'created_at'], i: true, d: true}},
  staff_notifications: {kind: 'S', portal: I, staff: only({r: true, i: true, d: true}, 'read_at')},
  audit_log: {kind: 'T', portal: I, staff: RI},
  portal_idempotency: {kind: 'S', portal: RI, staff: {r: ['created_at'], d: true}},
  staff_idempotency: {kind: 'S', portal: null, staff: {r: true, i: true, d: true}},
  erasure_requests: {kind: 'T', portal: R, staff: R},
  erasure_log: {kind: 'T', portal: null, staff: R},
  code_counters: {kind: 'S', portal: null, staff: null},
};
/* View và hàm do iw_owner sở hữu: chỗ duy nhất một bên chạm phần mình không có quyền trên bảng. */
export const VIEWS: Record<string, {portal?: true; staff?: true; what: string}> = {
  author_texts: {portal: true, what: 'chỉ lời nhắn gửi tác giả và nội dung yêu cầu bổ sung'},
  proposer_texts: {portal: true, what: 'chỉ yêu cầu bổ sung gửi đơn vị đề xuất bài toán'},
  author_results: {portal: true, what: 'chỉ hồ sơ, kết quả và số văn bản của quyết định mới nhất'},
};
export const FUNCTIONS: Record<string, {portal?: true; staff?: true; what: string}> = {
  'need_read_committed()': {portal: true, staff: true, what: 'từ chối giao dịch không phải READ COMMITTED; trigger của tệp gọi bằng quyền người gọi'},
  'next_code(text)': {portal: true, staff: true, what: 'cấp mã SK-, BT- theo năm'},
  'discard_draft_case(uuid)': {portal: true, what: 'xóa hồ sơ chưa từng gửi; có phiên bản thì từ chối'},
  'stop_round(uuid)': {portal: true, what: 'tác giả rút hồ sơ: vòng thành void, phân công thành withdrawn; đã có biên bản thì trả false và không đổi gì'},
  'request_erasure(uuid)': {portal: true, what: 'ghi yêu cầu xóa tài khoản, khóa tài khoản, hồ sơ mình đứng tên và bài toán mình đề xuất'},
  'erase_account(uuid)': {staff: true, what: 'thi hành một yêu cầu xóa có thật, chưa chạy'},
};
/* Hàng đợi pg-boss. Cổng chỉ gửi việc; cán bộ gửi, nhận và dọn. Danh sách tìm bằng cách chạy thật, xem tests/queue.spec.ts. */
export const PGBOSS: Record<string, {portal: Grant | null; staff: Grant | null}> = {
  version: {portal: R, staff: only(R, 'flow_on', 'monitor_backoff_on')},
  /* Chỉ cột thống kê và mốc dọn dẹp; cấu hình hàng đợi chỉ migration đổi được. */
  queue: {portal: R, staff: only(R, 'deferred_count', 'blocked_count', 'queued_count', 'ready_count', 'active_count', 'failed_count', 'total_count', 'retained_count', 'retained_on', 'created_delta', 'completed_delta', 'failed_delta', 'delta_on', 'delta_seconds', 'wait_bins', 'run_bins', 'ready_oldest_seconds', 'ready_history', 'singletons_active', 'monitor_claim_on', 'monitor_on', 'maintain_on')},
  job: {portal: {r: ['id'], i: true}, staff: RIUD},
  job_common: {portal: {r: ['id'], i: true}, staff: RIUD},
  job_dependency: {portal: null, staff: {r: true, d: true}},
  /* Không dùng nhưng pg-boss vẫn dọn mỗi lượt. */
  instance: {portal: null, staff: {r: true, u: true, d: true}},
};
export const PGBOSS_FUNCTIONS: Record<string, {portal?: true; staff?: true}> = {'job_now()': {portal: true, staff: true}};
