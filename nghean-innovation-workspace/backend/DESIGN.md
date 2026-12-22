# Thiết kế backend mới (gói 1)

Trạng thái: chờ review. Bảng quyền là [contracts/permissions.ts](contracts/permissions.ts), máy trạng thái là [contracts/states.ts](contracts/states.ts); hai file đó là bản chính, in ra bảng bằng `node scripts/print-design.ts`.

## 1. Khung

Một mã nguồn, hai tiến trình, một PostgreSQL.

| | `APP=portal` | `APP=staff` |
|---|---|---|
| Người dùng | khách, tác giả | cán bộ, chuyên gia |
| Tài khoản, phiên | `portal_accounts`, `portal_sessions` | `staff_accounts`, `staff_sessions` |
| Cookie | `__Host-iw_portal`, SameSite=Lax, 30 ngày | `__Host-iw_staff`, SameSite=Strict, 12 giờ, nghỉ 2 giờ thì hết |
| Tài khoản cơ sở dữ liệu | `iw_portal` | `iw_staff` |
| Việc nền (email, quét tệp, xóa nội dung) | chỉ xếp việc | xếp và chạy việc |

- Hai tiến trình dùng hai tài khoản cơ sở dữ liệu khác nhau. `iw_portal` không có quyền đọc phiếu, biên bản, ghi chú nội bộ, tài khoản cán bộ, nên lỗi ở cổng không lộ được các phần này.
- Hai chỗ cổng cần chạm phần thẩm định đi qua đối tượng hẹp do `iw_owner` sở hữu: view chỉ có lời nhắn gửi tác giả và yêu cầu bổ sung; hàm dừng vòng khi tác giả rút hồ sơ.
- Migration chạy bằng `iw_owner`, chủ của mọi bảng. Hai tài khoản ứng dụng không có quyền DDL và không sở hữu bảng nào.
- Route khai trong `contracts/` kèm `app`; mỗi tiến trình chỉ đăng ký route của mình. Route của bên kia trả 404 như đường dẫn không có thật.
- Thư mục: `core` (khung), `db` (kết nối, migration), `contracts` (schema, route, quyền, trạng thái), `modules/<mảng>` (nghiệp vụ). Một mảng chỉ được gọi `core`, `db`, `contracts`, không gọi mảng khác qua đường tắt.

## 2. Dữ liệu

Quy ước: khóa `uuid` v7; giờ `timestamptz`; **S** sửa được, có `version` tăng mỗi lần ghi; **T** chỉ thêm: tài khoản ứng dụng không có UPDATE, DELETE; **C** là chữ tự do, chỉ thêm, chỉ mất qua đường xóa ở mục 3.

**Người và đơn vị**

| Bảng | Loại | Cột chính |
|---|---|---|
| `org_units` | S | `name`, `kind`, `sees_all` (trung tâm ĐMST là `true`), `active` |
| `portal_accounts` | S | `email` (duy nhất, chữ thường), `name`, `org`, `password_hash`, `email_verified_at`, `status` |
| `staff_accounts` | S | `email`, `name`, `role`, `org_unit_id` (bắt buộc với cán bộ, trống với chuyên gia), `password_hash`, `status` |
| `staff_totp`, `staff_recovery_codes` | S | khóa đã mã hóa bằng khóa ngoài cơ sở dữ liệu; mã dự phòng chỉ lưu băm |
| `portal_sessions`, `staff_sessions` | S | `token_hash`, `expires_at`, `last_seen_at`; bên cán bộ thêm `mfa_at` |
| `portal_tokens`, `staff_invites` | S | mã dùng một lần, chỉ lưu băm: xác minh email, đặt lại mật khẩu, mời thành viên, mời cán bộ, mời chuyên gia |
| `experts` | S | `name`, `title`, `org`, `field`, `sectors`, `email`, `status`, `paused_by`, `account_id` |
| `expert_portal_links` | S | `expert_id`, `portal_account_id`, `source` (`email`, `declared`, `staff`) |

Mỗi tài khoản làm việc có **đúng một** `role`: điều phối viên, người có thẩm quyền, chuyên gia, hoặc quản trị kỹ thuật. Một cột nên cán bộ và chuyên gia tự loại trừ nhau, không cần thêm luật. Không đổi được giữa chuyên gia và cán bộ; phải lập tài khoản khác.

**Bài toán**

| Bảng | Loại | Cột chính |
|---|---|---|
| `problems` | S | `code`, `org_unit_id`, `source`, `kind`, `proposer_id`, `status`, `status_at`, `published_revision_id`, `test_case_id` |
| `problem_revisions` | T | `problem_id`, `n`, các ô công khai của đề bài, `audience` (`public`, `signed_in`) |
| `problem_contacts` | S | người đầu mối; không bao giờ ra cổng |
| `problem_texts` | C | yêu cầu bổ sung, lý do trả lại, phản hồi của chủ bài toán, lý do kết thúc |

Cổng chỉ đọc `published_revision_id`, nên bản đang sửa không lộ ra.

**Hồ sơ**

| Bảng | Loại | Cột chính |
|---|---|---|
| `cases` | S | `code` (cấp khi gửi lần đầu), `source`, `problem_id`, `org_unit_id`, `status`, `status_at`, `due_at`, `handler_id`, `urgent`, `current_version_id`, `current_round_id`, `closing_kind`, `content_erased_at` |
| `case_drafts` | S | bản đang soạn: `content`; có `version` riêng |
| `case_members` | S | `portal_account_id`, `email`, `name`, `role` (`lead`, `member`), `state` |
| `case_versions` | T | `case_id`, `n`, `submitted_at`, `submitted_by`, `rule_set_id` |
| `case_version_content`, `case_version_members` | C | nội dung và danh sách tác giả của đúng phiên bản đó |
| `case_version_files` | T | tệp thuộc phiên bản nào |
| `case_classes`, `case_similar` | S | phân loại sáu chiều; đánh giá tương đồng theo phiên bản |
| `supplement_requests` | T | `n`, `requested_by`, `requested_at`; chữ nằm ở `case_texts` |
| `case_records`, `case_followups` | T | loại, số văn bản, ngày; ghi sai thì thêm dòng mới có `replaces_id` |

**Thẩm định**

| Bảng | Loại | Cột chính |
|---|---|---|
| `rule_sets` | T | `n`, `criteria` (mã, tên, mô tả, trọng số), `sla`, `min_reviews`, `published_by` |
| `review_rounds` | S | `case_id`, `n`, `case_version_id`, `rule_set_id`, `state`. Ứng dụng chỉ sửa được `state`, `closed_at`, `version` |
| `assignments` | S | `round_id`, `expert_id`, `state`, `assigned_by`, `accepted_at`, `ended_by`. Không sửa được vòng và chuyên gia |
| `review_drafts` | S | `sheet`; xóa khi nộp, rút hoặc thu hồi; không có route nào cho cán bộ đọc |
| `reviews` | T | `assignment_id` (duy nhất), `channel` (`account`, `paper`), `recommend`, `total`, `paper_file_id`, `submitted_at` |
| `review_scores` | T | `review_id`, `criterion`, `score` 0–5 |
| `minutes` | T | `round_id`, `seq`, `recommend`, `average`, `spread`, `review_count`, `created_by` |
| `minutes_returns` | T | `minutes_id` (duy nhất), `returned_by` |
| `decisions` | T | `round_id` (duy nhất), `minutes_id`, `outcome`, `ref`, `decided_by` |
| `case_texts` | C | mọi chữ tự do quanh hồ sơ: `case_id`, `kind`, `ref_id`, `body`. Gồm căn cứ từng tiêu chí, nhận xét, biên bản, lý do quyết định, lời nhắn cho tác giả, ghi chú nội bộ, lý do gia hạn, kết thúc, mở lại |

**Chung**: `files` (S: `scan_state`, `sha256`, `storage_key`, tên gốc), `notifications` (S, chỉ mã sự kiện), `audit_log` (T), `idempotency_keys` (S, giữ 24 giờ), `erasure_requests` và `erasure_log` (T), `code_counters`, schema `pgboss`.

Quyền ghi bị chặn ở cơ sở dữ liệu, không chỉ ở mã: bảng **T** và **C** chỉ được cấp `SELECT, INSERT`; bảng **S** không được cấp `DELETE`, trừ bản nháp, phiên, mã dùng một lần và khóa chống gửi lặp. Hồ sơ chưa gửi xóa được vì khóa ngoại từ `case_versions` chặn mọi hồ sơ đã gửi.

`audit_log` không chứa chữ tự do: chỉ lệnh, mã, trạng thái trước và sau, tên ô đã đổi, mã yêu cầu, người làm. Lý do nằm ở `case_texts`, trỏ về dòng nhật ký. Nhờ vậy xóa nội dung không phải sửa nhật ký, và quản trị kỹ thuật xem được nhật ký mà không thấy nội dung.

## 3. Hai quyết định còn có thể đổi

**Cán bộ xem hồ sơ nào** nằm ở `core/scope.ts`. Mọi truy vấn hồ sơ của cán bộ đi qua một hàm nhận `org_units.sees_all` và đơn vị. Đổi quy tắc là sửa hàm đó và bảng test của nó.

**Xóa nội dung khi tác giả xóa tài khoản**:

1. Cổng ghi `erasure_requests`, khóa tài khoản, kết thúc mọi phiên. Chỉ `iw_portal` thêm được yêu cầu.
2. Việc nền ở tiến trình cán bộ đọc quy tắc trong `core/erasure.ts` rồi gọi hàm `erase_case_content(request_id, case_id)`. Hàm thuộc `iw_owner`, chỉ `iw_staff` gọi được, và tự kiểm yêu cầu có thật, chưa chạy, đúng người đứng tên. Không bên nào tự mình xóa được.
3. Hàm xóa dòng của các bảng **C**, liên hệ, phân loại, tên tệp; giữ mã, mốc giờ, điểm, khuyến nghị, kết quả, số văn bản. Tệp trong kho được xóa ở việc nền kế tiếp, có thử lại.
4. Hồ sơ chưa có kết quả đi cùng đường, rồi chuyển `closed` với `closing_kind = author_left`. Hồ sơ chưa từng gửi thì xóa hẳn.

Một test đọc danh mục của PostgreSQL và báo lỗi khi bảng có `case_id` xuất hiện cột chữ mới chưa được xếp vào loại giữ hay xóa. Bản sao lưu vẫn còn nội dung cho tới khi hết hạn giữ; thời hạn này thuộc phần vận hành.

## 4. Chuyên gia không chấm hồ sơ của mình

Kiểm khi phân công, khi xác nhận và khi nộp phiếu, trong cùng giao dịch với khóa hồ sơ. Bị chặn nếu chuyên gia khớp với bất kỳ ai **từng** là người đứng tên hoặc thành viên của hồ sơ, theo một trong hai cách: trùng email (hồ sơ chuyên gia, tài khoản chuyên gia so với tài khoản cổng và email thành viên), hoặc có dòng trong `expert_portal_links`.

Máy chủ không thể tự biết hai tài khoản khác email là một người. Vì vậy lúc nhận lời mời, chuyên gia phải khai tài khoản cổng của mình (nếu có); điều phối viên cũng thêm được liên kết; và mỗi lần nhận phân công vẫn phải cam kết không xung đột. Trùng họ tên và đơn vị chỉ là cảnh báo.

## 5. Hợp đồng API

Gốc `/api/v1`, JSON, UTF-8. OpenAPI sinh từ `contracts/`, một bản cho mỗi tiến trình, lưu trong repo; test báo lỗi khi bản lưu khác bản sinh ra.

**Đọc và ghi**
- Lệnh nghiệp vụ là `POST /<bản ghi>/{id}/<lệnh>`, trả bản ghi mới. Sửa bản đang soạn là `PUT`.
- Bản ghi sửa được trả `version`. Lệnh trên bản ghi đã có phải gửi `version`; lệch thì 409 `version_conflict` kèm `currentVersion`. Lệnh thẩm định dùng `version` của vòng, nên ghi chú hay đổi người phụ trách không làm hỏng việc lập biên bản.
- Mọi lệnh tạo và chuyển trạng thái phải có `Idempotency-Key` (8–100 ký tự). Gửi lại cùng khóa, cùng nội dung thì nhận lại đúng phản hồi cũ; khác nội dung thì 422 `idempotency_mismatch`. Khóa gắn với tài khoản, ghi cùng giao dịch với lệnh. Đăng ký, đăng nhập và lưu nháp không dùng khóa.
- Danh sách: `?limit=` (mặc định 25, tối đa 100) và `?cursor=`, trả `{items, nextCursor}`. Con trỏ không đọc được, gắn với bộ lọc; đổi bộ lọc mà giữ con trỏ thì 400 `cursor_invalid`. Số đếm có đường riêng.
- Yêu cầu khác `GET` phải có `Origin` đúng địa chỉ của tiến trình. `Host` lạ nhận 421, trừ `/healthz`.

**Lỗi**: `{code, message, requestId, fields?, currentVersion?}`. `requestId` có trong header `X-Request-Id` và log. Giao diện rẽ nhánh theo `code`, không theo `message`.

| HTTP | `code` |
|---|---|
| 400 | `invalid_request` (kèm `fields`), `cursor_invalid`, `idempotency_required`, `token_invalid` |
| 401 | `unauthenticated` |
| 403 | `forbidden` (vai trò không có quyền), `mfa_required`, `origin_refused`, `own_case` |
| 404 | `not_found` (không có thật và ngoài phạm vi trả như nhau) |
| 409 | `version_conflict`, `state_conflict` (sai bước), `duplicate`, `idempotency_in_progress` |
| 413, 415 | `too_large`, `unsupported_type` |
| 422 | `rule_failed` (kèm `fields`: thiếu ô, chưa đủ phiếu…), `idempotency_mismatch` |
| 421, 429, 500, 501, 503 | `wrong_host`, `too_many`, `internal`, `not_implemented`, `unavailable` |

Thứ tự kiểm: host, Origin, phiên, hai lớp, vai trò, dữ liệu vào, phạm vi, version, trạng thái, điều kiện.

**Cổng**

| Nhóm | Đường dẫn |
|---|---|
| Công khai | `GET /problems`, `/problems/{id}`, `/catalog` |
| Tài khoản | `POST /auth/register`, `/auth/verify-email`, `/auth/login`, `/auth/logout`, `/auth/password/forgot`, `/auth/password/reset`; `GET, PUT /me`; `POST /me/password`, `/me/erase` |
| Thông báo | `GET /notifications`; `POST /notifications/read` |
| Đề xuất bài toán | `GET, POST /proposals`; `GET /proposals/{id}`; `POST /proposals/{id}/answer` |
| Hồ sơ | `GET, POST /cases`; `GET, DELETE /cases/{id}`; `PUT /cases/{id}/draft`; `POST /cases/{id}/submit`, `/withdraw`; `GET /cases/{id}/versions/{n}` |
| Nhóm | `POST /cases/{id}/members`; `DELETE /cases/{id}/members/{memberId}`; `POST /member-invites/accept` |
| Tệp | `POST /cases/{id}/files`; `DELETE /cases/{id}/files/{fileId}`; `GET /files/{id}/content` |

Tác giả thấy: trạng thái, hạn, yêu cầu bổ sung, kết quả, lời nhắn của người quyết định, loại bản ghi liên quan. Không thấy: tên hay số chuyên gia, điểm, phiếu, biên bản, căn cứ quyết định, ghi chú nội bộ.

**Cán bộ**

| Nhóm | Đường dẫn |
|---|---|
| Tài khoản | `POST /auth/login`, `/auth/mfa`, `/auth/mfa/enroll`, `/auth/logout`, `/auth/invites/accept`, `/auth/password/forgot`, `/auth/password/reset`; `GET /me`; `POST /me/password` |
| Bài toán | `GET, POST /problems`; `GET, PUT /problems/{id}`; `POST /problems/{id}/ask-proposer`, `/submit-publication`, `/publish`, `/return-publication`, `/responses`, `/start-test`, `/close`, `/reopen` |
| Hồ sơ | `GET, POST /cases`; `GET /cases/counts`, `/cases/{id}`, `/cases/{id}/versions/{n}`, `/cases/{id}/similar`; `POST /cases/{id}/versions`, `/start-review`, `/classify`, `/similar`, `/set-handler`, `/extend-due`, `/transfer-unit`, `/request-supplement`, `/mark-eligible`, `/close`, `/reopen` |
| Quanh hồ sơ | `GET, POST /cases/{id}/notes`, `/records`, `/followups`; `POST /cases/{id}/recognition`, `/start-followup`, `/files`; `GET /cases/{id}/audit` |
| Thẩm định | `GET /cases/{id}/rounds`; `POST /cases/{id}/assignments`; `POST /assignments/{id}/withdraw`, `/paper-review`; `GET /rounds/{id}/reviews`; `GET, POST /rounds/{id}/minutes`; `POST /rounds/{id}/return-minutes`, `/decision` |
| Chuyên gia, quy tắc | `GET, POST /experts`; `GET, PUT /experts/{id}`; `POST /experts/{id}/pause`, `/resume`, `/invite`, `/revoke-invite`, `/unlink`; `GET /rules`, `/catalog`; `POST /rules` |
| Hệ thống | `GET, POST /staff-accounts`; `POST /staff-accounts/{id}/role`, `/suspend`, `/restore`, `/reset-mfa`; `GET, POST /org-units`; `PUT /org-units/{id}`; `GET /audit`, `/reports/summary` |

**Chuyên gia** (cùng tiến trình cán bộ, nhóm route riêng): `GET /my/assignments`, `/my/assignments/{id}`; `PUT /my/assignments/{id}/draft`; `POST /my/assignments/{id}/accept`, `/recuse`, `/submit`; `POST /my/availability`. Dữ liệu trả về là đúng phiên bản được giao, không có email tác giả, phiếu hay số lượng người cùng chấm, ghi chú, biên bản.

## 6. Khác với staging

| Staging | Bản mới |
|---|---|
| Hồ sơ đủ điều kiện vẫn nhận bản mới của tác giả rồi quay lại rà soát | Chỉ nhận khi `received` hoặc `supplement`; cần sửa thì điều phối viên yêu cầu bổ sung |
| Bản gửi lại khi chưa ai xem sẽ thay bản cũ | Giữ mọi phiên bản |
| Điều phối viên ghi tác giả rút hồ sơ | Tác giả tự rút, tới trước khi có biên bản |
| Yêu cầu bổ sung được cả khi đã có biên bản | Người có thẩm quyền phải trả biên bản trước |
| Hạn tính lại theo cấu hình hiện tại | Hạn chốt khi vào bước, theo bộ quy tắc lúc đó |
| Hồ sơ chưa có kết quả biến mất khi tác giả xóa tài khoản | Giữ mã và mốc giờ, xóa nội dung, để dãy mã không thủng |
| Điểm AI, XP, gợi ý AI | Không có trong gói này |

## 7. Cần người điều phối trả lời

1. **Phiếu giấy**: tôi đề xuất phiếu giấy tính vào số phiếu tối thiểu nhưng không vào điểm trung bình, vì hệ thống không nhập điểm thay chuyên gia. Biên bản ghi rõ có mấy phiếu giấy. Đồng ý không?
2. **Mỗi tài khoản cán bộ một vai trò**: người vừa điều phối vừa có thẩm quyền cần hai tài khoản. Trung tâm nhỏ có chấp nhận không?
3. **Người đứng tên xóa tài khoản khi nhóm còn người khác**: tôi đề xuất phải chuyển người đứng tên trước; không chuyển thì nội dung bị xóa, và màn hình nói rõ điều đó.
4. **Ban hành trọng số và thời hạn**: đang giao điều phối viên như staging. Có cần người có thẩm quyền duyệt không?
5. **Kết quả tới tác giả ngay khi quyết định**, kèm lời nhắn riêng tách khỏi căn cứ nội bộ. Có cần thêm bước công bố kết quả không?

Tôi làm tiếp theo các đề xuất trên nếu không có ý kiến khác; riêng điều 2, nếu cần nhiều vai trò trên một tài khoản thì nên biết trước khi viết migration.
