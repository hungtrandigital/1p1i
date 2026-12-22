-- Trigger, hàm và view. Hàm của chủ bảng luôn cố định search_path; quyền gọi cấp ở db/grants.ts.
-- Lỗi có mã IW001 là vi phạm quy tắc dữ liệu: ứng dụng đã phải chặn từ trước, tới đây là lỗi lập trình.

-- Các chốt đọc bảng khác để quyết định thì phải thấy dữ liệu mới nhất. REPEATABLE READ thấy bản chụp cũ, nên bị từ chối.
CREATE FUNCTION need_read_committed() RETURNS void LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'Chỉ chạy được trong giao dịch READ COMMITTED' USING ERRCODE = 'IW001'; END IF; END $$;

-- Mã giao dịch và giờ bắt đầu giao dịch do máy chủ ghi, người gọi không tự khai được. Cần cả hai: khôi phục sang cụm mới thì mã giao dịch đếm lại từ thấp và sẽ gặp lại số cũ.
CREATE FUNCTION stamp_tx() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN NEW.created_tx := pg_current_xact_id(); NEW.created_tx_at := transaction_timestamp(); RETURN NEW; END $$;
CREATE TRIGGER stamp BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION stamp_tx();
CREATE TRIGGER stamp BEFORE INSERT ON problem_revisions FOR EACH ROW EXECUTE FUNCTION stamp_tx();
CREATE TRIGGER stamp BEFORE INSERT ON case_versions FOR EACH ROW EXECUTE FUNCTION stamp_tx();
CREATE TRIGGER stamp BEFORE INSERT ON reviews FOR EACH ROW EXECUTE FUNCTION stamp_tx();

-- Dòng con chỉ vào được trong giao dịch đã tạo bản cha. Tham số: bảng cha, cột trỏ tới cha. SECURITY DEFINER vì cổng không đọc được nhật ký.
CREATE FUNCTION same_tx() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE ok boolean;
BEGIN
  EXECUTE format('SELECT created_tx = pg_current_xact_id() AND created_tx_at = transaction_timestamp() FROM public.%I WHERE id = $1', TG_ARGV[0]) INTO ok USING (to_jsonb(NEW) ->> TG_ARGV[1])::uuid;
  IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION '% không nhận thêm dòng vào % đã ghi xong', TG_TABLE_NAME, TG_ARGV[0] USING ERRCODE = 'IW001'; END IF;
  RETURN NEW;
END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['problem_content', 'problem_contacts'] LOOP EXECUTE format('CREATE TRIGGER same_tx BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION same_tx(''problem_revisions'', ''revision_id'')', t); END LOOP;
  FOREACH t IN ARRAY ARRAY['case_version_content', 'case_version_members', 'case_version_files'] LOOP EXECUTE format('CREATE TRIGGER same_tx BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION same_tx(''case_versions'', ''version_id'')', t); END LOOP;
  FOREACH t IN ARRAY ARRAY['case_texts', 'problem_texts', 'supplement_requests', 'case_records', 'case_followups', 'reviews', 'review_exclusions', 'minutes', 'minutes_returns', 'decisions', 'password_issues'] LOOP EXECUTE format('CREATE TRIGGER same_tx BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION same_tx(''audit_log'', ''audit_id'')', t); END LOOP;
END $$;
CREATE TRIGGER same_tx BEFORE INSERT ON review_scores FOR EACH ROW EXECUTE FUNCTION same_tx('reviews', 'review_id');

-- Mỗi tiến trình chỉ ghi được phần của mình, xét theo tài khoản cơ sở dữ liệu: cổng không ghi được dòng mang tên cán bộ hay chữ của cán bộ, và ngược lại. Giờ do máy chủ đặt.
-- Hai hàm này cố ý không SECURITY DEFINER để biết ai đang gọi. Chủ bảng (dữ liệu mẫu) không bị ràng buộc.
CREATE FUNCTION audit_actor() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF current_user NOT IN ('iw_portal', 'iw_staff') THEN RETURN NEW; END IF;
  NEW.at := now(); IF current_user = 'iw_portal' AND NEW.staff_account_id IS NULL THEN NEW.actor_kind := 'portal'; END IF;
  IF (current_user = 'iw_portal') <> (NEW.actor_kind = 'portal') THEN RAISE EXCEPTION 'Không ghi được nhật ký thay bên kia' USING ERRCODE = 'IW001'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER audit_actor BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION audit_actor();
CREATE FUNCTION text_side() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF current_user IN ('iw_portal', 'iw_staff') AND (current_user = 'iw_portal') <> (NEW.kind = 'withdraw') THEN RAISE EXCEPTION 'Loại chữ % không thuộc bên này', NEW.kind USING ERRCODE = 'IW001'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER text_side BEFORE INSERT ON case_texts FOR EACH ROW EXECUTE FUNCTION text_side();
-- Mã hồ sơ đã cấp thì không đổi.
CREATE FUNCTION keep_code() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN RAISE EXCEPTION 'Mã hồ sơ đã cấp thì không đổi' USING ERRCODE = 'IW001'; END $$;
CREATE TRIGGER keep_code BEFORE UPDATE OF code ON cases FOR EACH ROW WHEN (OLD.code IS NOT NULL AND NEW.code IS DISTINCT FROM OLD.code) EXECUTE FUNCTION keep_code();

-- Đang xóa hoặc đã xóa nội dung thì không nhận thêm chữ. Khóa dòng cha để không chen vào giữa lúc hàm xóa đang chạy.
CREATE FUNCTION not_erased() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE v jsonb := to_jsonb(NEW); c uuid := v ->> 'case_id'; p uuid := v ->> 'problem_id'; gone boolean;
BEGIN
  IF v ? 'version_id' THEN SELECT case_id INTO c FROM case_versions WHERE id = (v ->> 'version_id')::uuid; END IF;
  IF v ? 'revision_id' THEN SELECT problem_id INTO p FROM problem_revisions WHERE id = (v ->> 'revision_id')::uuid; END IF;
  IF v ? 'assignment_id' THEN SELECT r.case_id INTO c FROM assignments a JOIN review_rounds r ON r.id = a.round_id WHERE a.id = (v ->> 'assignment_id')::uuid; END IF;
  IF c IS NOT NULL THEN SELECT erasing OR content_erased_at IS NOT NULL INTO gone FROM cases WHERE id = c FOR SHARE; ELSE SELECT erasing INTO gone FROM problems WHERE id = p FOR SHARE; END IF;
  IF gone IS DISTINCT FROM false THEN RAISE EXCEPTION '% không nhận thêm nội dung: đang xóa hoặc đã xóa', TG_TABLE_NAME USING ERRCODE = 'IW001'; END IF;
  RETURN NEW;
END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['case_texts', 'case_version_content', 'case_version_members', 'case_draft_files', 'case_members', 'files', 'problem_texts', 'problem_content', 'problem_contacts'] LOOP EXECUTE format('CREATE TRIGGER not_erased BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION not_erased()', t); END LOOP;
  FOREACH t IN ARRAY ARRAY['case_drafts', 'case_classes', 'review_drafts'] LOOP EXECUTE format('CREATE TRIGGER not_erased BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION not_erased()', t); END LOOP;
END $$;
-- Sửa thành viên: gỡ người và bỏ trống thông tin thì được, ghi thông tin mới hay đổi người thì không.
CREATE TRIGGER not_erased_update BEFORE UPDATE ON case_members FOR EACH ROW WHEN ((NEW.email IS NOT NULL AND NEW.email IS DISTINCT FROM OLD.email) OR (NEW.name IS NOT NULL AND NEW.name IS DISTINCT FROM OLD.name) OR (NEW.org IS NOT NULL AND NEW.org IS DISTINCT FROM OLD.org)
  OR (NEW.phone IS NOT NULL AND NEW.phone IS DISTINCT FROM OLD.phone) OR NEW.role IS DISTINCT FROM OLD.role OR NEW.portal_account_id IS DISTINCT FROM OLD.portal_account_id) EXECUTE FUNCTION not_erased();

-- Tệp. Mới thêm thì luôn chưa quét.
CREATE FUNCTION file_new() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN NEW.scan_state := 'pending'; NEW.scanned_at := NULL; NEW.deleted_at := NULL; NEW.removed_at := NULL; RETURN NEW; END $$;
CREATE TRIGGER file_new BEFORE INSERT ON files FOR EACH ROW EXECUTE FUNCTION file_new();
-- Chỉ trỏ được tới tệp còn sống, cùng hồ sơ; bản nộp và phiếu còn đòi tệp đã quét sạch. Khóa dòng tệp nên không đua với việc dọn.
CREATE FUNCTION file_ref() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE v jsonb := to_jsonb(NEW); f files; c uuid;
BEGIN
  IF TG_TABLE_NAME = 'reviews' AND v ->> 'paper_file_id' IS NULL THEN RETURN NEW; END IF;
  c := CASE TG_TABLE_NAME WHEN 'case_draft_files' THEN (v ->> 'case_id')::uuid WHEN 'case_version_files' THEN (SELECT case_id FROM case_versions WHERE id = (v ->> 'version_id')::uuid)
    ELSE (SELECT r.case_id FROM assignments a JOIN review_rounds r ON r.id = a.round_id WHERE a.id = (v ->> 'assignment_id')::uuid) END;
  SELECT * INTO f FROM files WHERE id = (v ->> CASE TG_TABLE_NAME WHEN 'reviews' THEN 'paper_file_id' ELSE 'file_id' END)::uuid FOR SHARE;
  IF f.id IS NULL OR f.deleted_at IS NOT NULL OR f.case_id IS DISTINCT FROM c OR (TG_TABLE_NAME <> 'case_draft_files' AND f.scan_state <> 'clean') THEN RAISE EXCEPTION 'Tệp không dùng được cho %', TG_TABLE_NAME USING ERRCODE = 'IW001'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER file_ref BEFORE INSERT ON case_draft_files FOR EACH ROW EXECUTE FUNCTION file_ref();
CREATE TRIGGER file_ref BEFORE INSERT ON case_version_files FOR EACH ROW EXECUTE FUNCTION file_ref();
CREATE TRIGGER file_ref BEFORE INSERT ON reviews FOR EACH ROW EXECUTE FUNCTION file_ref();
-- Đánh dấu xóa thì tên tệp mất ngay. Tệp còn được trỏ tới thì không đánh dấu xóa được, trừ hàm xóa nội dung (chạy bằng chủ bảng). Hàm này cố ý không SECURITY DEFINER để biết ai đang gọi.
CREATE FUNCTION file_drop() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL THEN NEW.name := NULL; END IF;
  IF current_user = (SELECT tableowner FROM pg_tables WHERE schemaname = 'public' AND tablename = 'files') THEN RETURN NEW; END IF;
  PERFORM need_read_committed();
  IF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN RAISE EXCEPTION 'Tệp đã đánh dấu xóa thì không đổi lại' USING ERRCODE = 'IW001'; END IF;
  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL AND (EXISTS (SELECT 1 FROM case_version_files WHERE file_id = OLD.id) OR EXISTS (SELECT 1 FROM reviews WHERE paper_file_id = OLD.id) OR EXISTS (SELECT 1 FROM case_draft_files WHERE file_id = OLD.id)) THEN RAISE EXCEPTION 'Tệp đang được dùng' USING ERRCODE = 'IW001'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER file_drop BEFORE UPDATE OF deleted_at ON files FOR EACH ROW EXECUTE FUNCTION file_drop();

-- Một người được vừa lập biên bản vừa quyết định, trừ khi bộ quy tắc của vòng bật separate_minutes_decision. Cùng một người thì dòng nhật ký của quyết định phải ghi same_person.
CREATE FUNCTION decision_person() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE same boolean; noted boolean;
BEGIN
  -- Khóa vòng: biên bản đang được thêm ở giao dịch khác phải xong trước thì mới đếm.
  PERFORM need_read_committed(); PERFORM 1 FROM review_rounds WHERE id = NEW.round_id FOR UPDATE;
  IF (SELECT s.separate_minutes_decision FROM review_rounds r JOIN rule_sets s ON s.id = r.rule_set_id WHERE r.id = NEW.round_id) AND EXISTS (SELECT 1 FROM minutes WHERE round_id = NEW.round_id AND created_by = NEW.decided_by) THEN
    RAISE EXCEPTION 'Vòng này đòi người quyết định khác người lập biên bản' USING ERRCODE = 'IW001'; END IF;
  SELECT created_by = NEW.decided_by INTO same FROM minutes WHERE id = NEW.minutes_id; SELECT 'same_person' = ANY (fields) INTO noted FROM audit_log WHERE id = NEW.audit_id;
  IF same IS DISTINCT FROM noted THEN RAISE EXCEPTION 'Nhật ký chưa ghi đúng việc một người làm cả hai bước' USING ERRCODE = 'IW001'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER decision_person BEFORE INSERT ON decisions FOR EACH ROW EXECUTE FUNCTION decision_person();

-- Phiếu nộp qua tài khoản giữ dấu phiên và lần đặt mật khẩu gần nhất. Trigger tự ghi, ứng dụng chỉ đưa session_id; phiên phải là của người nộp.
CREATE FUNCTION review_origin() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM need_read_committed(); NEW.session_started_at := NULL; NEW.password_issue_id := NULL;
  IF NEW.channel = 'account' THEN
    SELECT created_at INTO NEW.session_started_at FROM staff_sessions WHERE id = NEW.session_id AND account_id = NEW.submitted_by;
    IF NOT FOUND THEN RAISE EXCEPTION 'Phiếu phải nộp từ phiên của chính người nộp' USING ERRCODE = 'IW001'; END IF;
    SELECT id INTO NEW.password_issue_id FROM password_issues WHERE account_id = NEW.submitted_by ORDER BY issued_at DESC, id DESC LIMIT 1;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER review_origin BEFORE INSERT ON reviews FOR EACH ROW EXECUTE FUNCTION review_origin();

-- Ai bên làm việc từng dùng một trong các email, số điện thoại này thì ghi là cùng người với tài khoản cổng a, hoặc với dòng thành viên m.
CREATE FUNCTION link_person(a uuid, m uuid, keys text[]) RETURNS void LANGUAGE sql SET search_path = pg_catalog, public, pg_temp AS $$
  INSERT INTO staff_portal_links (staff_account_id, expert_id, portal_account_id, member_id, source)
    SELECT staff_account_id, expert_id, a, m, CASE WHEN bool_or(position('@' IN value) > 0) THEN 'email' ELSE 'phone' END FROM staff_identities WHERE value = ANY (keys) GROUP BY 1, 2 ON CONFLICT DO NOTHING $$;
-- Mọi email, số điện thoại từng gắn với một dòng thành viên.
CREATE FUNCTION member_keys(m uuid) RETURNS text[] LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT array_agg(DISTINCT lower(e)) FROM (SELECT unnest(ARRAY[c.email, c.phone, p.email, p.phone]) e FROM case_members c LEFT JOIN portal_accounts p ON p.id = c.portal_account_id WHERE c.id = m UNION SELECT email FROM case_version_members WHERE member_id = m) x WHERE e IS NOT NULL $$;

-- Bên làm việc: mỗi email, số, tên đăng nhập mới đều vào lịch sử. Chuyên gia bị gỡ tài khoản thì nhận lại lịch sử và dấu của tài khoản đó.
CREATE FUNCTION keep_identity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE v jsonb := to_jsonb(NEW); s uuid; e uuid; old_account uuid;
BEGIN
  IF TG_TABLE_NAME = 'experts' THEN e := NEW.id; ELSE s := NEW.id; END IF;
  INSERT INTO staff_identities (staff_account_id, expert_id, value) SELECT DISTINCT s, e, x FROM unnest(ARRAY[v ->> 'email', v ->> 'login', v ->> 'phone']) x WHERE x IS NOT NULL ON CONFLICT DO NOTHING;
  IF TG_OP = 'UPDATE' AND e IS NOT NULL THEN
    old_account := (to_jsonb(OLD) ->> 'account_id')::uuid;
    IF old_account IS NOT NULL AND old_account IS DISTINCT FROM (v ->> 'account_id')::uuid THEN
      INSERT INTO staff_identities (expert_id, value) SELECT e, value FROM staff_identities WHERE staff_account_id = old_account ON CONFLICT DO NOTHING;
      INSERT INTO staff_portal_links (expert_id, portal_account_id, member_id, source) SELECT e, portal_account_id, member_id, source FROM staff_portal_links WHERE staff_account_id = old_account ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER keep_identity AFTER INSERT OR UPDATE OF email, login ON staff_accounts FOR EACH ROW EXECUTE FUNCTION keep_identity();
CREATE TRIGGER keep_identity AFTER INSERT OR UPDATE OF email, phone, account_id ON experts FOR EACH ROW EXECUTE FUNCTION keep_identity();

-- Bên tác giả: ghi dấu trùng trước khi email hay số cũ mất. Đổi email thì phải xác minh lại, vì email đã xác minh quyết định hồ sơ nào là của người đó.
CREATE FUNCTION keep_author_link() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_TABLE_NAME = 'case_members' THEN PERFORM link_person(NULL, OLD.id, ARRAY[lower(OLD.email), OLD.phone]); RETURN NEW; END IF;
  PERFORM link_person(OLD.id, NULL, ARRAY[OLD.email, OLD.phone]);
  IF NEW.email IS DISTINCT FROM OLD.email AND NEW.email_verified_at IS NOT DISTINCT FROM OLD.email_verified_at THEN NEW.email_verified_at := NULL; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER keep_author_link BEFORE UPDATE OF email, phone ON portal_accounts FOR EACH ROW WHEN ((OLD.email, OLD.phone) IS DISTINCT FROM (NEW.email, NEW.phone)) EXECUTE FUNCTION keep_author_link();
CREATE TRIGGER keep_author_link BEFORE UPDATE OF email, phone ON case_members FOR EACH ROW WHEN ((OLD.email, OLD.phone) IS DISTINCT FROM (NEW.email, NEW.phone)) EXECUTE FUNCTION keep_author_link();

-- Mã SK-2026-0001, BT-2026-001. Giữ khóa tới hết giao dịch nên dãy số không thủng.
CREATE FUNCTION next_code(p text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE y int := extract(year FROM now() AT TIME ZONE 'Asia/Ho_Chi_Minh'); v int; w int := CASE p WHEN 'SK' THEN 4 WHEN 'BT' THEN 3 END;
BEGIN
  IF w IS NULL THEN RAISE EXCEPTION 'Tiền tố lạ' USING ERRCODE = 'IW001'; END IF;
  INSERT INTO code_counters AS k VALUES (p, y, 1) ON CONFLICT (prefix, year) DO UPDATE SET value = k.value + 1 RETURNING value INTO v;
  RETURN p || '-' || y || '-' || lpad(v::text, greatest(w, length(v::text)), '0');
END $$;

-- Gỡ tệp của một hồ sơ: bỏ tên, đánh dấu xóa; việc nền xóa trong kho. Chỉ hàm của chủ bảng gọi.
CREATE FUNCTION drop_case_files(c uuid) RETURNS int LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE n int; BEGIN
  DELETE FROM case_draft_files WHERE case_id = c; UPDATE files SET name = NULL, deleted_at = coalesce(deleted_at, now()) WHERE case_id = c; GET DIAGNOSTICS n = ROW_COUNT; RETURN n; END $$;
CREATE FUNCTION discard_draft_case(c uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM need_read_committed(); PERFORM 1 FROM cases WHERE id = c AND status = 'draft' FOR UPDATE; IF NOT FOUND OR EXISTS (SELECT 1 FROM case_versions WHERE case_id = c) THEN RETURN false; END IF;
  PERFORM drop_case_files(c); UPDATE files SET case_id = NULL WHERE case_id = c;
  DELETE FROM portal_tokens WHERE member_id IN (SELECT id FROM case_members WHERE case_id = c); DELETE FROM staff_portal_links WHERE member_id IN (SELECT id FROM case_members WHERE case_id = c); DELETE FROM portal_notifications WHERE case_id = c;
  DELETE FROM case_drafts WHERE case_id = c; DELETE FROM case_members WHERE case_id = c; DELETE FROM cases WHERE id = c; RETURN true;
END $$;

-- Dừng vòng đang chạy. Có biên bản rồi thì trả false, trừ khi force.
CREATE FUNCTION void_round(c uuid, force boolean) RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE r review_rounds;
BEGIN
  SELECT * INTO r FROM review_rounds WHERE case_id = c AND state IN ('open', 'minuted') FOR UPDATE;
  IF r.id IS NULL THEN RETURN true; END IF; IF r.state = 'minuted' AND NOT force THEN RETURN false; END IF;
  DELETE FROM review_drafts WHERE assignment_id IN (SELECT id FROM assignments WHERE round_id = r.id);
  UPDATE assignments SET state = 'withdrawn', ended_at = now(), version = version + 1 WHERE round_id = r.id AND state IN ('pending', 'accepted');
  UPDATE review_rounds SET state = 'void', closed_at = now(), version = version + 1 WHERE id = r.id; RETURN true;
END $$;
CREATE FUNCTION stop_round(c uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN PERFORM need_read_committed(); PERFORM 1 FROM cases WHERE id = c FOR UPDATE; RETURN void_round(c, false); END $$;

-- Các dòng thành viên là người giữ tài khoản a: đã gắn tài khoản, hoặc chưa gắn mà đúng email a đã xác minh (lời mời chưa nhận, hồ sơ cán bộ nhập hộ). Email chưa xác minh thì không tính: ai cũng tự khai được.
CREATE FUNCTION account_members(a uuid) RETURNS SETOF case_members LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT m.* FROM case_members m, portal_accounts p WHERE p.id = a AND (m.portal_account_id = a OR (m.portal_account_id IS NULL AND p.email_verified_at IS NOT NULL AND (m.email = p.email OR EXISTS (SELECT 1 FROM case_version_members v WHERE v.member_id = m.id AND lower(v.email) = p.email)))) $$;

-- Xóa tài khoản, bước 1: cổng gọi. Chỉ khóa hồ sơ mình đứng tên (kể cả hồ sơ cán bộ nhập hộ với email đã xác minh của mình) và bài toán mình đề xuất; hồ sơ mình chỉ là thành viên vẫn chạy.
CREATE FUNCTION request_erasure(a uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE r uuid;
BEGIN
  PERFORM need_read_committed(); UPDATE portal_accounts SET status = 'erasing', version = version + 1 WHERE id = a AND status IN ('active', 'suspended');
  IF NOT FOUND THEN SELECT id INTO r FROM erasure_requests WHERE portal_account_id = a; RETURN r; END IF;
  PERFORM 1 FROM cases WHERE id IN (SELECT case_id FROM account_members(a) WHERE role = 'lead') ORDER BY id FOR UPDATE;
  UPDATE cases SET erasing = true, version = version + 1 WHERE content_erased_at IS NULL AND id IN (SELECT case_id FROM account_members(a) WHERE role = 'lead');
  UPDATE problems SET erasing = true, version = version + 1 WHERE proposer_id = a;
  DELETE FROM portal_sessions WHERE account_id = a; DELETE FROM portal_tokens WHERE account_id = a;
  INSERT INTO erasure_requests (portal_account_id) VALUES (a) RETURNING id INTO r; RETURN r;
END $$;

-- Bước 2: việc nền bên cán bộ gọi. Chỉ chạy với yêu cầu có thật; chạy lại thì không làm gì.
CREATE FUNCTION erase_account(req uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE a uuid; mail text; mine uuid[]; own uuid[]; m uuid; c cases; p problems; n_cases int := 0; n_problems int := 0; n_files int := 0; k int;
BEGIN
  PERFORM need_read_committed(); SELECT portal_account_id INTO a FROM erasure_requests WHERE id = req FOR UPDATE;
  IF a IS NULL OR EXISTS (SELECT 1 FROM erasure_log WHERE request_id = req) THEN RETURN false; END IF;
  SELECT CASE WHEN email_verified_at IS NOT NULL THEN email END INTO mail FROM portal_accounts WHERE id = a FOR UPDATE;
  PERFORM 1 FROM cases WHERE id IN (SELECT case_id FROM account_members(a) UNION SELECT case_id FROM case_members WHERE email = mail) ORDER BY id FOR UPDATE;
  SELECT coalesce(array_agg(id), '{}'), coalesce(array_agg(case_id) FILTER (WHERE role = 'lead'), '{}') INTO mine, own FROM account_members(a);

  -- Giữ dấu cùng một người trước khi email và số điện thoại mất: cho người này, và cho mọi thành viên khác của các hồ sơ sắp xóa trắng. Nhờ vậy không ai trong số họ chấm hay xử lý được hồ sơ cũ của mình.
  PERFORM link_person(a, NULL, ARRAY[email, phone]) FROM portal_accounts WHERE id = a; FOREACH m IN ARRAY mine LOOP PERFORM link_person(a, NULL, member_keys(m)); END LOOP;
  FOR m IN SELECT id FROM case_members WHERE case_id = ANY (own) OR id = ANY (mine) OR email = mail LOOP PERFORM link_person(NULL, m, member_keys(m)); END LOOP;

  FOR c IN SELECT * FROM cases WHERE id = ANY (own) ORDER BY id LOOP
    n_cases := n_cases + 1;
    IF c.status = 'draft' THEN SELECT n_files + count(*) INTO n_files FROM files WHERE case_id = c.id; PERFORM discard_draft_case(c.id); CONTINUE; END IF;
    PERFORM void_round(c.id, true); k := drop_case_files(c.id); n_files := n_files + k;
    DELETE FROM review_drafts WHERE assignment_id IN (SELECT s.id FROM assignments s JOIN review_rounds r ON r.id = s.round_id WHERE r.case_id = c.id);
    DELETE FROM case_texts WHERE case_id = c.id; DELETE FROM case_classes WHERE case_id = c.id; DELETE FROM case_drafts WHERE case_id = c.id;
    DELETE FROM case_version_content WHERE version_id IN (SELECT id FROM case_versions WHERE case_id = c.id); DELETE FROM case_version_members WHERE version_id IN (SELECT id FROM case_versions WHERE case_id = c.id);
    DELETE FROM portal_tokens WHERE member_id IN (SELECT id FROM case_members WHERE case_id = c.id);
    UPDATE case_members SET email = NULL, name = NULL, org = NULL, phone = NULL, lead_offered_at = NULL WHERE case_id = c.id;
    UPDATE cases SET erasing = false, content_erased_at = now(), version = version + 1, due_at = NULL WHERE id = c.id;
    IF c.status NOT IN ('decided', 'followup', 'closed') THEN UPDATE cases SET status = 'closed', status_at = now(), closing_kind = 'author_left' WHERE id = c.id; END IF;
  END LOOP;

  -- Hồ sơ của người khác đứng tên: chỉ xóa thông tin của người này.
  UPDATE case_version_members SET name = NULL, org = NULL, email = NULL WHERE member_id = ANY (mine);
  DELETE FROM portal_tokens WHERE member_id = ANY (mine);
  UPDATE cases SET version = version + 1 WHERE id IN (SELECT case_id FROM case_members WHERE id = ANY (mine) AND role = 'member' AND state <> 'removed');
  UPDATE case_members SET name = NULL, org = NULL, email = NULL, phone = NULL, lead_offered_at = NULL, state = 'removed' WHERE id = ANY (mine) AND role = 'member';
  -- Email này ở dòng của người khác (lời mời gửi tới đây nhưng tài khoản khác nhận), hoặc ở phần liên hệ của bài toán do cán bộ nhập.
  UPDATE case_version_members SET email = NULL WHERE lower(email) = mail; UPDATE case_members SET email = NULL WHERE email = mail;
  UPDATE problem_contacts SET contact = '', email = NULL WHERE lower(email) = mail;

  FOR p IN SELECT * FROM problems WHERE proposer_id = a ORDER BY id FOR UPDATE LOOP
    n_problems := n_problems + 1;
    DELETE FROM problem_texts WHERE problem_id = p.id; DELETE FROM problem_contacts WHERE revision_id IN (SELECT id FROM problem_revisions WHERE problem_id = p.id);
    DELETE FROM problem_content WHERE revision_id IN (SELECT id FROM problem_revisions WHERE problem_id = p.id) AND revision_id IS DISTINCT FROM p.published_revision_id;
    -- Nhả cờ: bài đã công bố còn phải nhận phản hồi, đóng được với lý do.
    UPDATE problems SET erasing = false, version = version + 1 WHERE id = p.id;
    IF p.status NOT IN ('published', 'testing', 'closed') THEN UPDATE problems SET status = 'closed', status_at = now() WHERE id = p.id; END IF;
  END LOOP;

  DELETE FROM portal_sessions WHERE account_id = a; DELETE FROM portal_tokens WHERE account_id = a; DELETE FROM portal_notifications WHERE account_id = a; DELETE FROM portal_idempotency WHERE account_id = a;
  UPDATE portal_accounts SET email = NULL, name = NULL, org = NULL, phone = NULL, password_hash = NULL, email_verified_at = NULL, status = 'erased', version = version + 1 WHERE id = a;
  INSERT INTO erasure_log (request_id, cases, problems, files) VALUES (req, n_cases, n_problems, n_files); RETURN true;
END $$;

-- View của cổng: chạy bằng quyền chủ bảng nhưng chỉ trả đúng các dòng và cột tác giả được thấy.
CREATE VIEW author_texts WITH (security_barrier) AS SELECT t.case_id, t.kind, t.body, l.at FROM case_texts t JOIN audit_log l ON l.id = t.audit_id WHERE t.kind IN ('supplement', 'author_note');
CREATE VIEW proposer_texts WITH (security_barrier) AS SELECT t.problem_id, t.kind, t.body, l.at FROM problem_texts t JOIN audit_log l ON l.id = t.audit_id WHERE t.kind = 'ask';
CREATE VIEW author_results WITH (security_barrier) AS
  SELECT DISTINCT ON (c.id) c.id AS case_id, d.outcome, d.ref, d.decided_at, t.body AS note FROM cases c JOIN decisions d ON d.round_id = c.current_round_id LEFT JOIN case_texts t ON t.audit_id = d.audit_id AND t.kind = 'author_note' ORDER BY c.id, d.seq DESC;
