/* Mọi cột chữ, JSON, nhị phân thuộc loại nào, để không cột nào nằm ngoài đường xóa nội dung mà không ai biết. Test đối chiếu với catalog.
   code: mã hệ thống, không có chữ người dùng. staff: dữ liệu bên làm việc. public: quy tắc hay danh mục công khai. secret: băm hoặc khóa đã mã hóa.
   erase: của tác giả hoặc viết về hồ sơ của tác giả; erase_account xóa. */
export const COLUMNS: Record<'code' | 'staff' | 'public' | 'secret' | 'erase', Record<string, string>> = {
  code: {
    org_units: 'kind', portal_accounts: 'status', staff_accounts: 'kind status', staff_roles: 'kind role', experts: 'status paused_by', staff_portal_links: 'source', password_issues: 'how',
    audit_log: 'actor_kind action subject_kind from_state to_state fields', problems: 'code source kind status', problem_revisions: 'sector area audience', problem_texts: 'kind',
    cases: 'code source status closing_kind', files: 'storage_key mime sha256 scan_state', case_members: 'role state', portal_tokens: 'kind', staff_tokens: 'kind', case_version_members: 'role', case_version_files: 'sha256', case_texts: 'kind',
    case_records: 'type ref', case_followups: 'type', review_rounds: 'state', assignments: 'state', reviews: 'channel recommend paper_sha256', review_scores: 'criterion', minutes: 'recommend', decisions: 'outcome ref',
    portal_notifications: 'event', staff_notifications: 'event', portal_idempotency: 'key route', staff_idempotency: 'key route', code_counters: 'prefix',
  },
  staff: {org_units: 'name', staff_accounts: 'login email name', staff_identities: 'value', support_contact: 'name phone email', experts: 'name title org field sectors email phone pause_reason'},
  public: {rule_sets: 'criteria sla'},
  secret: {staff_accounts: 'password_hash', staff_totp: 'secret_enc', staff_sessions: 'token_hash', staff_tokens: 'token_hash', staff_login_limits: 'key', portal_idempotency: 'input_hash', staff_idempotency: 'input_hash'},
  erase: {
    portal_accounts: 'email name org phone password_hash', portal_sessions: 'token_hash', portal_tokens: 'token_hash', problem_content: 'content', problem_contacts: 'org contact email', problem_texts: 'body',
    case_drafts: 'content', case_members: 'email name org phone', case_version_content: 'content', case_version_members: 'name org email', case_classes: 'sector area beneficiary solution maturity purpose', case_texts: 'body', files: 'name', review_drafts: 'sheet',
  },
};
/* Bảng của pg-boss: nội dung việc chỉ có ID (core/queue.ts), các cột còn lại là cấu hình và thống kê. Phiên bản mới thêm bảng thì test báo để xem lại. */
export const PGBOSS_TABLES = ['bam', 'instance', 'job', 'job_common', 'job_dependency', 'queue', 'queue_stats', 'schedule', 'subscription', 'version', 'warning'];
