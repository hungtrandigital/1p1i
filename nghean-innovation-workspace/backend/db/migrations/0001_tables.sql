-- Bảng của backend mới. Chạy bằng iw_owner. Quyền của hai tài khoản ứng dụng không cấp ở đây mà ở db/grants.ts.
-- Bản đã chạy thì không sửa; cần đổi thì thêm tệp mới.
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- Người và đơn vị
CREATE TABLE org_units (
  id uuid PRIMARY KEY DEFAULT uuidv7(), name text NOT NULL, kind text NOT NULL CHECK (kind IN ('centre', 'agency', 'enterprise', 'school')),
  sees_all boolean NOT NULL DEFAULT false, active boolean NOT NULL DEFAULT true, version int NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE portal_accounts (
  id uuid PRIMARY KEY DEFAULT uuidv7(), email text UNIQUE CHECK (email = lower(email)), name text, org text, phone text CHECK (phone ~ '^(0[1-9][0-9]{8,9}|\+(?!84)[1-9][0-9]{7,14})$'), password_hash text, email_verified_at timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'erasing', 'erased')), version int NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (CASE WHEN status = 'erased' THEN num_nonnulls(email, name, org, phone, password_hash) = 0 ELSE email IS NOT NULL AND name IS NOT NULL END));

-- login: email, số điện thoại hoặc tên ngắn, đã chuẩn hóa ở core/identity.ts. Cán bộ luôn đăng nhập bằng email; chuyên gia không cần email.
-- Hai cột duy nhất và login có @ thì phải bằng email, nên một địa chỉ không bao giờ thuộc hai tài khoản. Chuyên gia bị gỡ tài khoản thì nhả login.
CREATE TABLE staff_accounts (
  id uuid PRIMARY KEY DEFAULT uuidv7(), kind text NOT NULL CHECK (kind IN ('officer', 'tech', 'expert')), login text UNIQUE CHECK (login = lower(login) AND login ~ '^(0[1-9][0-9]{8,9}|\+(?!84)[1-9][0-9]{7,14}|[a-z][a-z0-9._-]{2,29}|[^[:space:]@]+@[^[:space:]@]+)$'), email text UNIQUE CHECK (email = lower(email)), name text NOT NULL,
  org_unit_id uuid REFERENCES org_units, password_hash text, status text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'suspended')),
  version int NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, kind), CHECK ((kind = 'officer') = (org_unit_id IS NOT NULL)),
  CHECK (CASE WHEN kind = 'expert' THEN login IS NOT NULL OR status = 'suspended' ELSE login IS NOT DISTINCT FROM email AND email IS NOT NULL END),
  CHECK (login IS NULL OR position('@' IN login) = 0 OR login IS NOT DISTINCT FROM email));
CREATE INDEX ON staff_accounts (org_unit_id);

-- Vai trò phải thuộc loại tài khoản; loại cố định vì ứng dụng không có quyền sửa cột kind.
CREATE TABLE staff_roles (
  account_id uuid NOT NULL, kind text NOT NULL, role text NOT NULL, PRIMARY KEY (account_id, role), FOREIGN KEY (account_id, kind) REFERENCES staff_accounts (id, kind),
  CHECK ((kind, role) IN (('officer', 'coordinator'), ('officer', 'authority'), ('tech', 'tech_admin'), ('expert', 'expert'))));

CREATE TABLE staff_totp (account_id uuid PRIMARY KEY REFERENCES staff_accounts, secret_enc bytea NOT NULL, confirmed_at timestamptz, last_step bigint NOT NULL DEFAULT 0);

CREATE TABLE experts (
  id uuid PRIMARY KEY DEFAULT uuidv7(), account_id uuid UNIQUE REFERENCES staff_accounts, name text NOT NULL, title text NOT NULL DEFAULT '', org text NOT NULL DEFAULT '', field text NOT NULL DEFAULT '', sectors text[] NOT NULL,
  email text CHECK (email = lower(email)), phone text CHECK (phone ~ '^(0[1-9][0-9]{8,9}|\+(?!84)[1-9][0-9]{7,14})$'), status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')), paused_by text CHECK (paused_by IN ('self', 'staff')), pause_reason text,
  version int NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(), CHECK ((status = 'paused') = (paused_by IS NOT NULL)));

CREATE TABLE portal_sessions (id uuid PRIMARY KEY DEFAULT uuidv7(), token_hash bytea NOT NULL UNIQUE, account_id uuid NOT NULL REFERENCES portal_accounts, created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL);
CREATE INDEX ON portal_sessions (account_id); CREATE INDEX ON portal_sessions (expires_at);
CREATE TABLE staff_sessions (id uuid PRIMARY KEY DEFAULT uuidv7(), token_hash bytea NOT NULL UNIQUE, account_id uuid NOT NULL REFERENCES staff_accounts, created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, mfa_at timestamptz);
CREATE INDEX ON staff_sessions (account_id); CREATE INDEX ON staff_sessions (expires_at);
-- Đếm lần đăng nhập sai theo tên đăng nhập và theo địa chỉ. Khóa là mã băm: người dùng có khi gõ nhầm mật khẩu vào ô tên.
CREATE TABLE staff_login_limits (key bytea PRIMARY KEY, fails int NOT NULL, reset_at timestamptz NOT NULL);
CREATE INDEX ON staff_login_limits (reset_at);

-- Mọi email, số điện thoại, tên đăng nhập mà một người bên làm việc từng dùng. Trigger tự ghi, không ai sửa hay xóa: đổi email không gỡ được dấu trùng với tác giả.
CREATE TABLE staff_identities (
  id uuid PRIMARY KEY DEFAULT uuidv7(), staff_account_id uuid REFERENCES staff_accounts, expert_id uuid REFERENCES experts, value text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(staff_account_id, expert_id) = 1), UNIQUE (staff_account_id, value), UNIQUE (expert_id, value));
CREATE INDEX ON staff_identities (value);

-- Nơi chuyên gia liên hệ khi cần giúp: một dòng duy nhất, sửa là có hiệu lực ngay. Giá trị đầu là mẫu, người có thẩm quyền ở trung tâm sửa lại.
CREATE TABLE support_contact (one boolean PRIMARY KEY DEFAULT true CHECK (one), name text CHECK (length(name) BETWEEN 1 AND 160), phone text CHECK (phone ~ '^(0[1-9][0-9]{8,9}|\+(?!84)[1-9][0-9]{7,14})$'), email text CHECK (email = lower(email)), version int NOT NULL DEFAULT 1);
INSERT INTO support_contact (name, phone, email) VALUES ('Tổ hỗ trợ chuyên gia (mẫu)', '02380000000', 'hotro@example.test');

-- Cùng một người ở hai bên. Giữ lại cả sau khi tác giả xóa tài khoản. Phía tác giả là tài khoản cổng, hoặc một dòng thành viên khi người đó không có tài khoản.
CREATE TABLE staff_portal_links (
  id uuid PRIMARY KEY DEFAULT uuidv7(), staff_account_id uuid REFERENCES staff_accounts, expert_id uuid REFERENCES experts, portal_account_id uuid REFERENCES portal_accounts, member_id uuid,
  source text NOT NULL CHECK (source IN ('email', 'phone', 'declared', 'staff')), created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(staff_account_id, expert_id) = 1), CHECK (num_nonnulls(portal_account_id, member_id) = 1),
  UNIQUE (staff_account_id, portal_account_id), UNIQUE (expert_id, portal_account_id), UNIQUE (staff_account_id, member_id), UNIQUE (expert_id, member_id));
CREATE INDEX ON staff_portal_links (portal_account_id); CREATE INDEX ON staff_portal_links (member_id);

-- Nhật ký. Không có chữ tự do; không có khóa ngoại tới bản ghi vì nhật ký sống lâu hơn bản nháp.
CREATE TABLE audit_log (
  id uuid PRIMARY KEY DEFAULT uuidv7(), at timestamptz NOT NULL DEFAULT now(), created_tx xid8 NOT NULL DEFAULT pg_current_xact_id(), created_tx_at timestamptz NOT NULL DEFAULT now(),
  actor_kind text NOT NULL CHECK (actor_kind IN ('portal', 'staff', 'system')), portal_account_id uuid REFERENCES portal_accounts, staff_account_id uuid REFERENCES staff_accounts,
  action text NOT NULL CHECK (action ~ '^[a-z_]+(\.[a-z_]+)+$'), case_id uuid, problem_id uuid, subject_kind text NOT NULL CHECK (subject_kind ~ '^[a-z_]+$'), subject_id uuid,
  from_state text, to_state text, fields text[] NOT NULL DEFAULT '{}', request_id uuid,
  UNIQUE (id, case_id), UNIQUE (id, problem_id),
  CHECK (CASE actor_kind WHEN 'portal' THEN staff_account_id IS NULL WHEN 'staff' THEN portal_account_id IS NULL AND staff_account_id IS NOT NULL ELSE num_nonnulls(portal_account_id, staff_account_id) = 0 END));
CREATE INDEX ON audit_log (case_id, at) WHERE case_id IS NOT NULL; CREATE INDEX ON audit_log (problem_id, at) WHERE problem_id IS NOT NULL; CREATE INDEX ON audit_log (at, id);

-- Mỗi lần đặt mật khẩu của tài khoản làm việc: ai đặt, lúc nào. issued, reissued: cán bộ cấp nên từng biết mật khẩu.
CREATE TABLE password_issues (
  id uuid PRIMARY KEY DEFAULT uuidv7(), account_id uuid NOT NULL REFERENCES staff_accounts, how text NOT NULL CHECK (how IN ('issued', 'reissued', 'invite', 'reset', 'self')), issued_by uuid NOT NULL REFERENCES staff_accounts,
  issued_at timestamptz NOT NULL DEFAULT now(), audit_id uuid NOT NULL UNIQUE REFERENCES audit_log, CHECK ((how IN ('issued', 'reissued')) = (issued_by <> account_id)));
CREATE INDEX ON password_issues (account_id, issued_at);

-- Bài toán
CREATE TABLE problems (
  id uuid PRIMARY KEY DEFAULT uuidv7(), code text NOT NULL UNIQUE, org_unit_id uuid NOT NULL REFERENCES org_units, source text NOT NULL CHECK (source IN ('portal', 'direct')), kind text NOT NULL CHECK (kind IN ('government', 'enterprise', 'inspiration')),
  proposer_id uuid REFERENCES portal_accounts, status text NOT NULL CHECK (status IN ('proposed', 'needinfo', 'standardizing', 'pending', 'published', 'testing', 'closed')), status_at timestamptz NOT NULL DEFAULT now(),
  published_revision_id uuid, published_at timestamptz, test_case_id uuid, erasing boolean NOT NULL DEFAULT false, version int NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status NOT IN ('published', 'testing') OR published_revision_id IS NOT NULL), CHECK ((source = 'portal') = (proposer_id IS NOT NULL)));
CREATE INDEX ON problems (org_unit_id); CREATE INDEX ON problems (proposer_id); CREATE INDEX ON problems (status_at, id);
CREATE TABLE problem_revisions (
  id uuid PRIMARY KEY DEFAULT uuidv7(), problem_id uuid NOT NULL REFERENCES problems, n int NOT NULL CHECK (n > 0), sector text NOT NULL, area text NOT NULL, audience text NOT NULL CHECK (audience IN ('public', 'signed_in')), closes_at timestamptz,
  created_by_staff uuid REFERENCES staff_accounts, created_at timestamptz NOT NULL DEFAULT now(), created_tx xid8 NOT NULL DEFAULT pg_current_xact_id(), created_tx_at timestamptz NOT NULL DEFAULT now(), UNIQUE (problem_id, n), UNIQUE (id, problem_id));
ALTER TABLE problems ADD FOREIGN KEY (published_revision_id, id) REFERENCES problem_revisions (id, problem_id);
CREATE TABLE problem_content (revision_id uuid PRIMARY KEY REFERENCES problem_revisions, content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'));
CREATE TABLE problem_contacts (revision_id uuid PRIMARY KEY REFERENCES problem_revisions, org text NOT NULL, contact text NOT NULL, email text);
CREATE TABLE problem_texts (
  audit_id uuid NOT NULL, kind text NOT NULL CHECK (kind IN ('ask', 'return', 'response', 'close')), problem_id uuid NOT NULL REFERENCES problems, body text NOT NULL,
  PRIMARY KEY (audit_id, kind), FOREIGN KEY (audit_id, problem_id) REFERENCES audit_log (id, problem_id));
CREATE INDEX ON problem_texts (problem_id);

-- Quy tắc
CREATE TABLE rule_sets (
  id uuid PRIMARY KEY DEFAULT uuidv7(), n int NOT NULL UNIQUE CHECK (n > 0), criteria jsonb NOT NULL CHECK (jsonb_typeof(criteria) = 'array'), sla jsonb NOT NULL CHECK (jsonb_typeof(sla) = 'object'), min_reviews int NOT NULL CHECK (min_reviews BETWEEN 1 AND 10),
  separate_minutes_decision boolean NOT NULL DEFAULT false,
  published_by uuid REFERENCES staff_accounts, published_at timestamptz NOT NULL DEFAULT now());

-- Hồ sơ. Khóa ngoại tới bản hiện tại được hoãn tới cuối giao dịch vì hồ sơ và phiên bản đầu tạo cùng lúc.
CREATE TABLE cases (
  id uuid PRIMARY KEY DEFAULT uuidv7(), code text UNIQUE CHECK (code ~ '^SK-[0-9]{4}-[0-9]{4,}$'), source text NOT NULL CHECK (source IN ('portal', 'direct')), problem_id uuid REFERENCES problems, org_unit_id uuid NOT NULL REFERENCES org_units,
  status text NOT NULL CHECK (status IN ('draft', 'received', 'review', 'supplement', 'eligible', 'evaluating', 'decided', 'followup', 'closed')), status_at timestamptz NOT NULL DEFAULT now(), due_at timestamptz, received_at timestamptz, first_response_at timestamptz,
  handler_id uuid REFERENCES staff_accounts, urgent boolean NOT NULL DEFAULT false, current_version_id uuid, current_round_id uuid,
  closing_kind text CHECK (closing_kind IN ('done', 'withdrawn', 'author_left')), erasing boolean NOT NULL DEFAULT false, content_erased_at timestamptz, version int NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (CASE WHEN status = 'draft' THEN num_nonnulls(code, received_at, current_version_id) = 0 ELSE num_nulls(code, received_at, current_version_id) = 0 END),
  CHECK ((status = 'closed') = (closing_kind IS NOT NULL)), CHECK (source = 'portal' OR status <> 'draft'));
CREATE INDEX ON cases (org_unit_id); CREATE INDEX ON cases (problem_id); CREATE INDEX ON cases (handler_id); CREATE INDEX ON cases (status_at, id); CREATE INDEX ON cases (received_at, id); CREATE INDEX ON cases (due_at, id);
ALTER TABLE problems ADD FOREIGN KEY (test_case_id) REFERENCES cases;

CREATE TABLE files (
  id uuid PRIMARY KEY DEFAULT uuidv7(), storage_key text NOT NULL UNIQUE, name text, mime text NOT NULL, size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 20971520), sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  case_id uuid REFERENCES cases, uploaded_by_portal uuid REFERENCES portal_accounts, uploaded_by_staff uuid REFERENCES staff_accounts, scan_state text NOT NULL DEFAULT 'pending' CHECK (scan_state IN ('pending', 'clean', 'infected', 'failed')), scanned_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz, removed_at timestamptz,
  UNIQUE (id, sha256, size_bytes), CHECK (num_nonnulls(uploaded_by_portal, uploaded_by_staff) = 1), CHECK (removed_at IS NULL OR deleted_at IS NOT NULL));
CREATE INDEX ON files (case_id); CREATE INDEX ON files (deleted_at) WHERE deleted_at IS NOT NULL AND removed_at IS NULL;

CREATE TABLE case_drafts (case_id uuid PRIMARY KEY REFERENCES cases, content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'), version int NOT NULL DEFAULT 1, saved_at timestamptz NOT NULL DEFAULT now(), saved_by uuid NOT NULL REFERENCES portal_accounts);
CREATE TABLE case_draft_files (case_id uuid NOT NULL REFERENCES cases, file_id uuid NOT NULL REFERENCES files, added_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (case_id, file_id));
CREATE INDEX ON case_draft_files (file_id);
CREATE TABLE case_members (
  id uuid PRIMARY KEY DEFAULT uuidv7(), case_id uuid NOT NULL REFERENCES cases, portal_account_id uuid REFERENCES portal_accounts, email text CHECK (email = lower(email)), name text, org text, phone text CHECK (phone ~ '^(0[1-9][0-9]{8,9}|\+(?!84)[1-9][0-9]{7,14})$'),
  role text NOT NULL CHECK (role IN ('lead', 'member')), state text NOT NULL CHECK (state IN ('invited', 'active', 'removed')), lead_offered_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (id, case_id), CHECK (role = 'member' OR state = 'active'));
CREATE UNIQUE INDEX case_members_one_lead ON case_members (case_id) WHERE role = 'lead';
CREATE UNIQUE INDEX case_members_one_seat ON case_members (case_id, portal_account_id) WHERE state <> 'removed';
ALTER TABLE staff_portal_links ADD FOREIGN KEY (member_id) REFERENCES case_members;
CREATE INDEX ON case_members (portal_account_id); CREATE INDEX ON case_members (email);

CREATE TABLE portal_tokens (
  id uuid PRIMARY KEY DEFAULT uuidv7(), kind text NOT NULL CHECK (kind IN ('verify_email', 'reset_password', 'member_invite')), account_id uuid REFERENCES portal_accounts, member_id uuid REFERENCES case_members, token_hash bytea NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, used_at timestamptz, CHECK (CASE WHEN kind = 'member_invite' THEN member_id IS NOT NULL AND account_id IS NULL ELSE account_id IS NOT NULL AND member_id IS NULL END));
CREATE INDEX ON portal_tokens (account_id); CREATE INDEX ON portal_tokens (member_id); CREATE INDEX ON portal_tokens (expires_at);
CREATE TABLE staff_tokens (
  id uuid PRIMARY KEY DEFAULT uuidv7(), kind text NOT NULL CHECK (kind IN ('invite_staff', 'invite_expert', 'reset_password')), account_id uuid REFERENCES staff_accounts, expert_id uuid REFERENCES experts, token_hash bytea NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, used_at timestamptz, revoked_at timestamptz, CHECK (CASE WHEN kind = 'invite_expert' THEN expert_id IS NOT NULL AND account_id IS NULL ELSE account_id IS NOT NULL AND expert_id IS NULL END));
CREATE INDEX ON staff_tokens (account_id); CREATE INDEX ON staff_tokens (expert_id); CREATE INDEX ON staff_tokens (expires_at);

CREATE TABLE case_versions (
  id uuid PRIMARY KEY DEFAULT uuidv7(), case_id uuid NOT NULL REFERENCES cases, n int NOT NULL CHECK (n > 0), submitted_at timestamptz NOT NULL DEFAULT now(), submitted_by_portal uuid REFERENCES portal_accounts, submitted_by_staff uuid REFERENCES staff_accounts,
  rule_set_id uuid NOT NULL REFERENCES rule_sets, created_tx xid8 NOT NULL DEFAULT pg_current_xact_id(), created_tx_at timestamptz NOT NULL DEFAULT now(), UNIQUE (case_id, n), UNIQUE (id, case_id), CHECK (num_nonnulls(submitted_by_portal, submitted_by_staff) = 1));
ALTER TABLE cases ADD FOREIGN KEY (current_version_id, id) REFERENCES case_versions (id, case_id) DEFERRABLE INITIALLY DEFERRED;
CREATE TABLE case_version_content (version_id uuid PRIMARY KEY REFERENCES case_versions, content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'));
CREATE TABLE case_version_members (version_id uuid NOT NULL REFERENCES case_versions, member_id uuid NOT NULL REFERENCES case_members, role text NOT NULL CHECK (role IN ('lead', 'member')), name text, org text, email text, PRIMARY KEY (version_id, member_id));
CREATE INDEX ON case_version_members (member_id);
CREATE TABLE case_version_files (version_id uuid NOT NULL REFERENCES case_versions, file_id uuid NOT NULL, sha256 text NOT NULL, size_bytes bigint NOT NULL, PRIMARY KEY (version_id, file_id), FOREIGN KEY (file_id, sha256, size_bytes) REFERENCES files (id, sha256, size_bytes));
CREATE INDEX ON case_version_files (file_id);
CREATE TABLE case_classes (case_id uuid PRIMARY KEY REFERENCES cases, sector text NOT NULL, area text NOT NULL, beneficiary text NOT NULL, solution text NOT NULL, maturity text NOT NULL, purpose text NOT NULL, updated_by uuid NOT NULL REFERENCES staff_accounts, updated_at timestamptz NOT NULL DEFAULT now());

-- Mọi chữ tự do quanh hồ sơ, gắn với đúng một dòng nhật ký. Căn cứ của từng tiêu chí có kind là score:<mã tiêu chí>.
CREATE TABLE case_texts (
  audit_id uuid NOT NULL, kind text NOT NULL CHECK (kind ~ '^(score:[a-z_]{2,30}|comment|exclusion|minutes|minutes_return|decision|author_note|supplement|note|record|followup|recuse|assignment_withdraw|extend|transfer|close|withdraw|reopen)$'),
  case_id uuid NOT NULL REFERENCES cases, body text NOT NULL, PRIMARY KEY (audit_id, kind), FOREIGN KEY (audit_id, case_id) REFERENCES audit_log (id, case_id));
CREATE INDEX ON case_texts (case_id);
CREATE TABLE supplement_requests (id uuid PRIMARY KEY DEFAULT uuidv7(), case_id uuid NOT NULL REFERENCES cases, n int NOT NULL CHECK (n > 0), requested_by uuid NOT NULL REFERENCES staff_accounts, requested_at timestamptz NOT NULL DEFAULT now(), audit_id uuid NOT NULL UNIQUE, UNIQUE (case_id, n), FOREIGN KEY (audit_id, case_id) REFERENCES audit_log (id, case_id));
CREATE TABLE case_records (
  id uuid PRIMARY KEY DEFAULT uuidv7(), case_id uuid NOT NULL REFERENCES cases, type text NOT NULL CHECK (type IN ('recognition', 'onep', 'ip', 'support')), ref text NOT NULL, date date NOT NULL, replaces_id uuid UNIQUE,
  created_by uuid NOT NULL REFERENCES staff_accounts, created_at timestamptz NOT NULL DEFAULT now(), audit_id uuid NOT NULL UNIQUE, UNIQUE (id, case_id, type), FOREIGN KEY (replaces_id, case_id, type) REFERENCES case_records (id, case_id, type), FOREIGN KEY (audit_id, case_id) REFERENCES audit_log (id, case_id));
CREATE UNIQUE INDEX case_records_one_recognition ON case_records (case_id) WHERE type = 'recognition' AND replaces_id IS NULL;
CREATE INDEX ON case_records (case_id);
CREATE TABLE case_followups (id uuid PRIMARY KEY DEFAULT uuidv7(), case_id uuid NOT NULL REFERENCES cases, type text NOT NULL CHECK (type IN ('note', 'prototype', 'verified', 'adopted', 'transferred')), created_by uuid NOT NULL REFERENCES staff_accounts, created_at timestamptz NOT NULL DEFAULT now(), audit_id uuid NOT NULL UNIQUE, FOREIGN KEY (audit_id, case_id) REFERENCES audit_log (id, case_id));
CREATE INDEX ON case_followups (case_id);

-- Thẩm định
CREATE TABLE review_rounds (
  id uuid PRIMARY KEY DEFAULT uuidv7(), case_id uuid NOT NULL REFERENCES cases, n int NOT NULL CHECK (n > 0), case_version_id uuid NOT NULL, rule_set_id uuid NOT NULL REFERENCES rule_sets, state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'minuted', 'decided', 'void')),
  opened_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz, version int NOT NULL DEFAULT 1, UNIQUE (case_id, n), UNIQUE (id, case_id), FOREIGN KEY (case_version_id, case_id) REFERENCES case_versions (id, case_id), CHECK ((state IN ('decided', 'void')) = (closed_at IS NOT NULL)));
CREATE UNIQUE INDEX review_rounds_one_live ON review_rounds (case_id) WHERE state IN ('open', 'minuted');
ALTER TABLE cases ADD FOREIGN KEY (current_round_id, id) REFERENCES review_rounds (id, case_id);
CREATE TABLE assignments (
  id uuid PRIMARY KEY DEFAULT uuidv7(), round_id uuid NOT NULL REFERENCES review_rounds, expert_id uuid NOT NULL REFERENCES experts, state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'accepted', 'submitted', 'recused', 'withdrawn')),
  assigned_by uuid NOT NULL REFERENCES staff_accounts, assigned_at timestamptz NOT NULL DEFAULT now(), accepted_at timestamptz, ended_at timestamptz, ended_by uuid REFERENCES staff_accounts, version int NOT NULL DEFAULT 1, CHECK ((state IN ('pending', 'accepted')) = (ended_at IS NULL)));
CREATE UNIQUE INDEX assignments_one_live ON assignments (round_id, expert_id) WHERE state NOT IN ('recused', 'withdrawn');
CREATE INDEX ON assignments (expert_id);
CREATE TABLE review_drafts (assignment_id uuid PRIMARY KEY REFERENCES assignments, sheet jsonb NOT NULL CHECK (jsonb_typeof(sheet) = 'object'), saved_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE reviews (
  id uuid PRIMARY KEY DEFAULT uuidv7(), assignment_id uuid NOT NULL UNIQUE REFERENCES assignments, channel text NOT NULL CHECK (channel IN ('account', 'paper')), recommend text CHECK (recommend IN ('approved', 'improve', 'rejected')), total numeric(5, 2) CHECK (total BETWEEN 0 AND 100),
  paper_file_id uuid, paper_sha256 text, paper_size bigint, submitted_by uuid NOT NULL REFERENCES staff_accounts, submitted_at timestamptz NOT NULL DEFAULT now(),
  session_id uuid, session_started_at timestamptz, password_issue_id uuid REFERENCES password_issues, -- phiên đã nộp và lần đặt mật khẩu gần nhất; trigger review_origin ghi
  audit_id uuid NOT NULL UNIQUE REFERENCES audit_log, created_tx xid8 NOT NULL DEFAULT pg_current_xact_id(), created_tx_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (paper_file_id, paper_sha256, paper_size) REFERENCES files (id, sha256, size_bytes),
  CHECK (CASE channel WHEN 'paper' THEN num_nulls(paper_file_id, paper_sha256, paper_size) = 0 AND total IS NULL ELSE num_nonnulls(paper_file_id, paper_sha256, paper_size) = 0 AND total IS NOT NULL AND recommend IS NOT NULL END),
  CHECK (num_nonnulls(session_id, session_started_at) = CASE channel WHEN 'account' THEN 2 ELSE 0 END));
CREATE INDEX ON reviews (paper_file_id);
CREATE TABLE review_scores (review_id uuid NOT NULL REFERENCES reviews, criterion text NOT NULL CHECK (criterion ~ '^[a-z_]{2,30}$'), score int NOT NULL CHECK (score BETWEEN 0 AND 5), PRIMARY KEY (review_id, criterion));
CREATE TABLE review_exclusions (id uuid PRIMARY KEY DEFAULT uuidv7(), review_id uuid NOT NULL UNIQUE REFERENCES reviews, excluded_by uuid NOT NULL REFERENCES staff_accounts, excluded_at timestamptz NOT NULL DEFAULT now(), audit_id uuid NOT NULL UNIQUE REFERENCES audit_log);
CREATE TABLE minutes (
  id uuid PRIMARY KEY DEFAULT uuidv7(), round_id uuid NOT NULL REFERENCES review_rounds, seq int NOT NULL CHECK (seq > 0), recommend text NOT NULL CHECK (recommend IN ('approved', 'improve', 'rejected')), average numeric(5, 2), spread numeric(5, 2), review_count int NOT NULL CHECK (review_count > 0), paper_count int NOT NULL CHECK (paper_count BETWEEN 0 AND review_count),
  created_by uuid NOT NULL REFERENCES staff_accounts, created_at timestamptz NOT NULL DEFAULT now(), audit_id uuid NOT NULL UNIQUE REFERENCES audit_log, UNIQUE (round_id, seq), UNIQUE (id, round_id), CHECK ((paper_count = review_count) = (average IS NULL)), CHECK ((average IS NULL) = (spread IS NULL)));
CREATE TABLE minutes_returns (id uuid PRIMARY KEY DEFAULT uuidv7(), minutes_id uuid NOT NULL UNIQUE REFERENCES minutes, returned_by uuid NOT NULL REFERENCES staff_accounts, returned_at timestamptz NOT NULL DEFAULT now(), audit_id uuid NOT NULL UNIQUE REFERENCES audit_log);
-- Đính chính trỏ về dòng trước, cùng vòng và cùng kết quả: khóa ngoại buộc như vậy.
CREATE TABLE decisions (
  id uuid PRIMARY KEY DEFAULT uuidv7(), round_id uuid NOT NULL REFERENCES review_rounds, seq int NOT NULL CHECK (seq > 0), corrects_id uuid UNIQUE, minutes_id uuid NOT NULL, outcome text NOT NULL CHECK (outcome IN ('approved', 'improve', 'rejected')), ref text NOT NULL DEFAULT '',
  decided_by uuid NOT NULL REFERENCES staff_accounts, decided_at timestamptz NOT NULL DEFAULT now(), audit_id uuid NOT NULL UNIQUE REFERENCES audit_log, UNIQUE (round_id, seq), UNIQUE (id, round_id, outcome), CHECK ((seq = 1) = (corrects_id IS NULL)),
  FOREIGN KEY (minutes_id, round_id) REFERENCES minutes (id, round_id), FOREIGN KEY (corrects_id, round_id, outcome) REFERENCES decisions (id, round_id, outcome));

-- Chung
CREATE TABLE portal_notifications (id uuid PRIMARY KEY DEFAULT uuidv7(), account_id uuid NOT NULL REFERENCES portal_accounts, event text NOT NULL CHECK (event ~ '^[a-z_]+(\.[a-z_]+)+$'), case_id uuid, problem_id uuid, created_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz);
CREATE INDEX ON portal_notifications (account_id, created_at, id); CREATE INDEX ON portal_notifications (created_at);
CREATE TABLE staff_notifications (id uuid PRIMARY KEY DEFAULT uuidv7(), account_id uuid NOT NULL REFERENCES staff_accounts, event text NOT NULL CHECK (event ~ '^[a-z_]+(\.[a-z_]+)+$'), case_id uuid, problem_id uuid, created_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz);
CREATE INDEX ON staff_notifications (account_id, created_at, id); CREATE INDEX ON staff_notifications (created_at);
CREATE TABLE portal_idempotency (account_id uuid NOT NULL REFERENCES portal_accounts, key text NOT NULL, route text NOT NULL, input_hash bytea NOT NULL, result_id uuid, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (account_id, key));
CREATE INDEX ON portal_idempotency (created_at);
CREATE TABLE staff_idempotency (account_id uuid NOT NULL REFERENCES staff_accounts, key text NOT NULL, route text NOT NULL, input_hash bytea NOT NULL, result_id uuid, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (account_id, key));
CREATE INDEX ON staff_idempotency (created_at);
CREATE TABLE erasure_requests (id uuid PRIMARY KEY DEFAULT uuidv7(), portal_account_id uuid NOT NULL UNIQUE REFERENCES portal_accounts, requested_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE erasure_log (request_id uuid PRIMARY KEY REFERENCES erasure_requests, finished_at timestamptz NOT NULL DEFAULT now(), cases int NOT NULL, problems int NOT NULL, files int NOT NULL);
CREATE TABLE code_counters (prefix text NOT NULL, year int NOT NULL, value int NOT NULL, PRIMARY KEY (prefix, year));

INSERT INTO rule_sets (n, min_reviews, sla, criteria) VALUES (1, 2, '{"received": 2, "review": 5, "supplement": 10, "eligible": 3, "evaluating": 10}', '[
  {"id": "fit", "name": "Mức độ đáp ứng", "description": "Bám sát nhu cầu, người sử dụng, kết quả kỳ vọng.", "weight": 25},
  {"id": "novelty", "name": "Điểm cải tiến", "description": "Khác biệt so với cách làm hiện tại hoặc phương án đã biết.", "weight": 20},
  {"id": "feasible", "name": "Tính khả thi", "description": "Nguồn lực, dữ liệu, kỹ thuật, điều kiện thực hiện.", "weight": 25},
  {"id": "impact", "name": "Hiệu quả kỳ vọng", "description": "Lợi ích, cách đo, bằng chứng hoặc giả định kiểm chứng được.", "weight": 20},
  {"id": "scale", "name": "Khả năng áp dụng", "description": "Đơn vị tiếp nhận, người dùng, duy trì và nhân rộng.", "weight": 10}]');
