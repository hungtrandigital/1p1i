# Thiết kế backend mới (gói 1)

Trạng thái: đã duyệt; migration và khung đã viết theo bản này, đang chờ review mã và SQL. Bản chính của các bảng là dữ liệu: quyền theo vai trò ở [contracts/permissions.ts](contracts/permissions.ts), máy trạng thái ở [contracts/states.ts](contracts/states.ts), quyền bảng ở [db/grants.ts](db/grants.ts). In ra bằng `npm run print-design`.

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
- Hai chỗ cổng cần chạm phần thẩm định đi qua đối tượng hẹp do `iw_owner` sở hữu: ba view chỉ có lời nhắn, yêu cầu bổ sung (của hồ sơ, của bài toán) và kết quả; hàm dừng vòng khi tác giả rút hồ sơ.
- Migration chạy bằng `iw_owner`, chủ của mọi bảng. Mật khẩu của tài khoản này không có trong môi trường của hai tiến trình. Hai tài khoản ứng dụng không có quyền DDL và không sở hữu gì.
- Route khai trong `contracts/` kèm `app`; mỗi tiến trình chỉ đăng ký route của mình. Route của bên kia trả 404 như đường dẫn không có thật.
- Bản chạy thử đặt ở môi trường riêng: cổng `https://dev-1p1i.prismate.online`, quản trị `https://dev-admin-1p1i.prismate.online`, sau tunnel, mỗi tiến trình một cổng trên 127.0.0.1. Địa chỉ lấy từ `PORTAL_URL`, `STAFF_URL`; `TRUST_PROXY` là số proxy đứng trước. Cơ sở dữ liệu bắt đầu trống, không chuyển dữ liệu hay phiên từ staging.
- Thư mục: `core` (khung), `db` (kết nối, migration), `contracts` (schema, route, quyền, trạng thái), `modules/<mảng>` (nghiệp vụ). Một mảng chỉ được gọi `core`, `db`, `contracts`, không gọi mảng khác qua đường tắt. `modules/staff.ts` và `modules/portal.ts` là danh sách mảng của từng tiến trình; hai mảng cùng nhận một route thì tiến trình không khởi động.
- Tệp gửi lên được ghi vào kho xong rồi mới mở giao dịch, nên đường truyền chậm không giữ kết nối cơ sở dữ liệu. Lệnh bị từ chối thì tệp bị bỏ ngay; tệp mồ côi vì tiến trình dừng giữa chừng được dọn sau hai ngày.

## 2. Dữ liệu

Quy ước: khóa `uuid` v7; giờ `timestamptz`; **S** sửa được, có `version` tăng mỗi lần ghi; **T** chỉ thêm: tài khoản ứng dụng không có UPDATE, DELETE; **C** là chữ tự do, chỉ thêm, chỉ mất qua đường xóa ở mục 3.

**Người và đơn vị**

| Bảng | Loại | Cột chính |
|---|---|---|
| `org_units` | S | `name`, `kind`, `sees_all` (trung tâm ĐMST là `true`), `active` |
| `portal_accounts` | S | `email` (duy nhất, chữ thường), `name`, `org`, `phone` (không bắt buộc), `password_hash`, `email_verified_at`, `status` |
| `staff_accounts` | S | `kind` (`officer`, `tech`, `expert`; cố định), `login` (duy nhất: email, số điện thoại hoặc tên ngắn), `email` (chuyên gia có thể trống), `name`, `org_unit_id` (bắt buộc với cán bộ), `password_hash`, `status` |
| `staff_roles` | S | `account_id`, `role`; chỉ nhận vai trò thuộc `kind` |
| `staff_totp` | S | khóa đã mã hóa bằng khóa ngoài cơ sở dữ liệu. Mất thiết bị thì quản trị kỹ thuật đặt lại |
| `portal_sessions`, `staff_sessions` | S | `token_hash`, `expires_at`, `last_seen_at`; bên cán bộ thêm `mfa_at` |
| `password_issues` | T | mỗi lần đặt mật khẩu bên làm việc: `how` (`issued`, `reissued`, `invite`, `reset`, `self`), `issued_by`, `issued_at` |
| `staff_login_limits` | S | số lần đăng nhập sai theo tên đăng nhập và theo địa chỉ; chỉ lưu mã băm |
| `portal_tokens`, `staff_tokens` | S | mã dùng một lần, chỉ lưu băm. Mã được tạo trong việc nền lúc gửi email; hàng đợi chỉ chứa loại thư và ID. Mời cán bộ, chuyên gia: lệnh mời ghi trước một dòng `staff_tokens` với mã không ai biết để trạng thái đổi thành đã mời ngay; việc nền chỉ gửi, kèm một mã mới, khi dòng đó chưa bị thu hồi. Hạn dùng: xác minh email 24 giờ, đặt lại mật khẩu 1 giờ, lời mời 7 ngày. Một người có thể có nhiều mã cùng loại còn hạn (gửi lại): nhận mã nào thì đánh dấu đã dùng mọi mã cùng loại của người đó; đổi email thì hủy mọi mã của email cũ. Thư không nêu mã hồ sơ hay nội dung |
| `experts` | S | `name`, `title`, `org`, `field`, `sectors`, `email`, `phone`, `status`, `paused_by`, `account_id` |
| `staff_portal_links` | S | tài khoản làm việc (hoặc chuyên gia chưa có tài khoản) và `portal_account_id` của cùng một người, `source` (`email`, `phone`, `declared`, `staff`) |

Một người một tài khoản làm việc, có thể nhiều vai trò. `kind` cố định nên cán bộ, chuyên gia và quản trị kỹ thuật tự loại trừ nhau. Điều phối viên và người có thẩm quyền giao chung một tài khoản được, kể cả trên cùng một hồ sơ; mỗi bước vẫn đòi đúng vai trò của bước đó. Quản trị kỹ thuật không sửa được tài khoản của chính mình. Loại nào nhận vai trò nào là dữ liệu (`STAFF_KINDS`).

**Tài khoản chuyên gia do cán bộ tạo.** Chuyên gia không phải đăng ký, không cần email, không phải làm hai lớp hay đổi mật khẩu lần đầu. Cán bộ trung tâm có `expert.manage` đặt tên đăng nhập; máy chủ sinh mật khẩu và trả đúng một lần.

- Tên đăng nhập là email, số điện thoại hoặc tên ngắn, chuẩn hóa ở `core/identity.ts` trước khi lưu và khi đăng nhập (`+84 912…` và `0912…` là một). Tên ngắn bắt đầu bằng chữ nên không lẫn với số.
- Mật khẩu là ba nhóm bốn ký tự, không có `0 1 i l o`, cũng không có nguyên âm, `d`, `w`, `z` để bộ gõ Telex, VNI không biến thành chữ có dấu. Khoảng 55 bit. Gõ thiếu dấu gạch, thừa dấu cách hay viết hoa vẫn nhận.
- Chỉ lưu mã băm scrypt. Mật khẩu không vào log, nhật ký, việc nền hay bản ghi chống gửi lặp; gửi lại cùng `Idempotency-Key` nhận `password: null`.
- Quên mật khẩu thì cán bộ cấp lại; mật khẩu cũ và mọi phiên hết hiệu lực trong cùng giao dịch. Khóa, mở, tạo, cấp lại đều có nhật ký. Khóa thì mọi phiên hết dùng được ngay và nhận `account_suspended`; mở lại thì các phiên cũ bị xóa, phải đăng nhập lại.
- Nơi liên hệ hỗ trợ (tên, số điện thoại, email) đọc ở `GET /support`, không cần đăng nhập vì lúc quên mật khẩu mới cần. Người có thẩm quyền ở trung tâm sửa ở `PUT /support`, có hiệu lực ngay, có nhật ký. Giá trị đầu là mẫu hư cấu.
- Cán bộ từng biết mật khẩu, nên mỗi phiếu nộp qua tài khoản giữ ID phiên, giờ bắt đầu phiên và lần đặt mật khẩu gần nhất do ai làm. Trigger tự ghi, và chỉ nhận phiên của chính người nộp.
- Sau 10 lần sai cho một tên, hoặc 60 lần từ một địa chỉ, trong 15 phút thì trả `too_many`. Cấp lại mật khẩu thì mở giới hạn của tên đó. Các lần thử gửi cùng lúc có thể vượt mức này vài lần.
- Lời mời qua email vẫn còn, là cách phụ. Cán bộ và quản trị kỹ thuật bắt buộc có email và hai lớp. `STAFF_MFA=off` bỏ bước hai lớp cho người dùng thử, và chỉ khởi động được khi `APP_ENV=dev` cùng địa chỉ `dev-` hoặc localhost.
- Email, số điện thoại, tên đăng nhập và tình trạng tài khoản của chuyên gia chỉ hiện cho người có `expert.manage`. Chuyên gia xem phần của mình qua kiểu riêng (`MyAvailability`, `MyReview`), không có tên cán bộ cấp mật khẩu, phiên đăng nhập, lý do tạm ngừng cán bộ ghi, hay việc phiếu bị loại. Quy tắc họ đọc không có tên người ban hành. Thông báo của họ chỉ có hai sự kiện về phân công của chính họ (`EXPERT_EVENTS`): được giao và bị thu hồi. Người khác phân công bằng tên, chuyên môn, đơn vị, tình trạng tham gia.
- Băm mật khẩu chạy ngoài giao dịch, tối đa ba lượt cùng lúc. Lượt đang xếp hàng đọc lại số lần sai trước khi băm, nên một loạt đăng nhập ẩn danh tự dừng.
- Cán bộ đầu tiên tạo bằng `scripts/staff-account.ts` trên máy chủ, nhật ký ghi là hệ thống. Mỗi loại một người: đã có cán bộ đang hoạt động thì không tạo thêm cán bộ, đã có quản trị kỹ thuật thì không tạo thêm quản trị kỹ thuật. Tính riêng vì chỉ quản trị kỹ thuật mời được cán bộ; tính chung thì tạo cán bộ trước sẽ không còn cách nào có quản trị kỹ thuật. Tài khoản mẫu cũng tính, nên chạy trước khi nạp dữ liệu mẫu. Người sau được mời từ trang quản trị.
- Thử sai trong 15 phút: 10 lần mỗi tài khoản, dù gõ email, số điện thoại hay tên; tên không có thật cũng 10 lần, để không lộ tên nào có thật. 60 lần mỗi địa chỉ, IPv6 tính theo /64 (`core/address.ts`). **Đã quyết ngày 2026-12-22, không đề xuất lại:** giữ mức 10 lần theo tài khoản, khóa 15 phút, trả 429 cho mọi địa chỉ. Chấp nhận hai hệ quả: ai biết hai tên đăng nhập thì dò được chúng có cùng một tài khoản hay không (sai đủ ở tên này thì tên kia cũng nhận 429); và người lạ có thể làm một tài khoản không đăng nhập được trong 15 phút, cán bộ cấp lại mật khẩu cho chuyên gia thì mở ngay.

**Bài toán**

| Bảng | Loại | Cột chính |
|---|---|---|
| `problems` | S | `code`, `org_unit_id`, `source`, `kind`, `proposer_id`, `status`, `status_at`, `published_revision_id`, `test_case_id` |
| `problem_revisions` | T | `problem_id`, `n`, `audience` (`public`, `signed_in`), `closes_at` |
| `problem_content` | C | các ô công khai của một bản sửa |
| `problem_contacts` | C | tên đơn vị, người đầu mối, email của một bản sửa; cổng chỉ hiện tên đơn vị |
| `problem_texts` | C | yêu cầu bổ sung, lý do trả lại, phản hồi của chủ bài toán, lý do kết thúc |

Cổng chỉ đọc `published_revision_id`, nên bản đang sửa không lộ ra. Bài `signed_in` thì khách nhận 404. Bài toán không còn nhận hồ sơ hoặc quá `closes_at` thì hồ sơ gửi lần đầu bị từ chối; hồ sơ đã có mã chạy tiếp.

**Hồ sơ**

| Bảng | Loại | Cột chính |
|---|---|---|
| `cases` | S | `code` (cấp khi gửi lần đầu), `source`, `problem_id`, `org_unit_id`, `status`, `status_at`, `due_at`, `handler_id`, `urgent`, `current_version_id`, `current_round_id`, `closing_kind`, `erasing`, `content_erased_at` |
| `case_drafts` | S | bản đang soạn: `content`; có `version` riêng |
| `case_draft_files` | S | tệp của bản đang soạn. Bỏ tệp khi soạn là bỏ dòng ở đây, không đụng tệp đã nộp |
| `case_members` | S | `portal_account_id`, `email`, `name`, `role` (`lead`, `member`), `state` (`invited`, `active`, `removed`). Người bị gỡ vẫn còn dòng để kiểm xung đột |
| `case_versions` | T | `case_id`, `n`, `submitted_at`, `submitted_by`, `rule_set_id` |
| `case_version_content`, `case_version_members` | C | nội dung và danh sách tác giả của đúng phiên bản đó |
| `case_version_files` | T | tệp của phiên bản, kèm `sha256` và `size` chép lại lúc gửi |
| `case_classes` | S | phân loại sáu chiều |
| `supplement_requests` | T | `n`, `requested_by`, `requested_at`; chữ nằm ở `case_texts` |
| `case_records`, `case_followups` | T | loại, số văn bản, ngày; ghi sai thì thêm dòng mới có `replaces_id` |

**Thẩm định**

| Bảng | Loại | Cột chính |
|---|---|---|
| `rule_sets` | T | `n`, `criteria` (mã, tên, mô tả, trọng số), `sla`, `min_reviews`, `separate_minutes_decision` (mặc định tắt), `published_by` |
| `review_rounds` | S | `case_id`, `n`, `case_version_id`, `rule_set_id`, `state`. Ứng dụng chỉ sửa được `state`, `closed_at`, `version` |
| `assignments` | S | `round_id`, `expert_id`, `state`, `assigned_by`, `accepted_at`, `ended_by`. Không sửa được vòng và chuyên gia |
| `review_drafts` | S | `sheet`; xóa khi nộp, rút hoặc thu hồi; không có route nào cho cán bộ đọc |
| `reviews` | T | `assignment_id` (duy nhất), `channel` (`account`, `paper`), `recommend`, `total`, `paper_file_id`, `submitted_at`, `session_id`, `session_started_at`, `password_issue_id` |
| `review_scores` | T | `review_id`, `criterion`, `score` 0–5 |
| `review_exclusions` | T | `review_id` (duy nhất), `excluded_by`: loại phiếu đã nộp khi phát hiện xung đột sau đó. Phiếu giữ nguyên nhưng không tính |
| `minutes` | T | `round_id`, `seq`, `recommend`, `average` (trống khi chỉ có phiếu giấy), `spread`, `review_count`, `paper_count`, `created_by` |
| `minutes_returns` | T | `minutes_id` (duy nhất), `returned_by` |
| `decisions` | T | `round_id`, `seq`, `corrects_id`, `minutes_id`, `outcome`, `ref`, `decided_by`. Đính chính là dòng mới cùng `outcome`; đổi kết quả thì mở lại hồ sơ |
| `case_texts` | C | mọi chữ tự do quanh hồ sơ: `audit_id`, `case_id`, `kind`, `body`. Gồm căn cứ từng tiêu chí, nhận xét, biên bản, lý do quyết định, lời nhắn cho tác giả, ghi chú nội bộ, lý do gia hạn, kết thúc, mở lại |

**Chung**: `files` (S), `portal_notifications`, `staff_notifications` (S, chỉ mã sự kiện và ID), `audit_log` (T), `portal_idempotency`, `staff_idempotency` (S, giữ 24 giờ, chỉ lưu ID bản ghi kết quả), `erasure_requests`, `erasure_log` (T), `code_counters`, schema `pgboss` (việc nền chỉ chứa ID).

### Chỉ thêm nghĩa là gì

Quyền ghi bị chặn ở cơ sở dữ liệu, theo ma trận [db/grants.ts](db/grants.ts); test đối chiếu từng ô với catalog. Ngoài việc không có UPDATE và DELETE:

- **Không thêm được vào bản đã nộp.** Bảng cha (`case_versions`, `problem_revisions`, `reviews`, `audit_log`) ghi mã và giờ bắt đầu của giao dịch đã tạo ra nó, do trigger đặt. Dòng con (nội dung, thành viên, tệp, điểm, chữ, biên bản, quyết định) chỉ được nhận khi cả hai khớp. Chỉ so mã thì không đủ: khôi phục sang cụm PostgreSQL mới, mã giao dịch đếm lại từ thấp và sẽ trùng số cũ.
- **Mỗi bên chỉ ghi nhật ký của mình.** Trigger xét tài khoản cơ sở dữ liệu đang nối: cổng không ghi được dòng mang tên cán bộ, cũng không ghi được loại chữ của cán bộ, và ngược lại. Giờ của dòng nhật ký do máy chủ đặt.
- **Chữ gắn với bản ghi qua nhật ký.** Phiếu, biên bản, quyết định giữ `audit_id`; chữ của chúng là các dòng `case_texts` cùng `audit_id`. Không ai thêm được chữ vào một dòng nhật ký cũ.
- **Không tráo và không mất tệp đã nộp.** Cổng không sửa được `files`; cán bộ chỉ sửa được cột quét và cột xóa. Trigger từ chối đánh dấu xóa khi tệp đang được bản soạn, bản nộp hoặc phiếu giấy trỏ tới, trừ hàm xóa nội dung; và chỉ cho trỏ tới tệp còn sống, cùng hồ sơ, đã quét sạch (bản soạn được trỏ tới tệp chưa quét); `sha256`, `size`, `storage_key` cố định từ lúc thêm. Phiên bản chép lại `sha256` và khóa ngoại buộc hai nơi bằng nhau. Lúc tải về, nội dung lệch mã băm thì báo lỗi.
- **Giao dịch phải là `READ COMMITTED`.** Các chốt đọc bảng khác để quyết định (dọn tệp, quyết định, nộp phiếu, xóa tài khoản) từ chối `REPEATABLE READ`, vì mức đó nhìn dữ liệu cũ.
- **Khóa ngoại** đều là `NO ACTION`, không có `CASCADE` hay `SET NULL`. Xóa hồ sơ chưa gửi đi qua hàm `discard_draft_case`, nên không bên nào có DELETE trên `cases`.
- **Hàm của chủ bảng** có `search_path` cố định, bị thu quyền gọi của `PUBLIC` rồi cấp riêng từng bên.
- **Ràng buộc sống**: một vòng `open` hoặc `minuted` cho mỗi hồ sơ; một phân công chưa thu hồi, chưa khai xung đột cho mỗi chuyên gia trong mỗi vòng.

Thứ tự khóa luôn là hồ sơ, rồi vòng, rồi phân công. Mọi lệnh chạm hồ sơ khóa dòng `cases` trước.

`audit_log` không chứa chữ tự do: chỉ lệnh, mã, trạng thái trước và sau, tên ô đã đổi, mã yêu cầu, ID người làm. Nhờ vậy xóa nội dung không phải sửa nhật ký, và quản trị kỹ thuật xem được nhật ký mà không thấy nội dung.

## 3. Hai quyết định còn có thể đổi

**Cán bộ xem hồ sơ nào** nằm ở `core/scope.ts`. Mọi truy vấn hồ sơ của cán bộ đi qua một hàm nhận `org_units.sees_all` và đơn vị. Đổi quy tắc là sửa hàm đó và bảng test của nó.

**Xóa nội dung khi tác giả xóa tài khoản**:

1. Cổng gọi `request_erasure`: ghi yêu cầu, khóa tài khoản, kết thúc phiên, đặt `erasing` cho hồ sơ mình đứng tên (kể cả hồ sơ cán bộ nhập hộ có đúng email đã xác minh của mình) và bài toán mình đề xuất. Từ lúc này lệnh trên các bản ghi đó bị từ chối, và trigger không nhận thêm chữ. Hồ sơ mà người đó chỉ là thành viên không bị khóa. Bên cán bộ không gọi được hàm này.
2. Việc nền ở tiến trình cán bộ gọi `erase_account(request_id)`. Hàm chỉ nhận yêu cầu có thật và chưa chạy. Như vậy không bên nào tự mình xóa được.
3. Hàm ghi trước mọi cặp trùng email, số điện thoại với cán bộ, chuyên gia vào `staff_portal_links`: của người này, và của mọi thành viên khác trong các hồ sơ sắp xóa trắng, kể cả người không có tài khoản. Rồi xóa trong một giao dịch theo bảng dưới, bỏ cờ `erasing` và ghi `erasure_log`. Tệp trong kho được xóa ở việc nền kế tiếp, có thử lại.

| Phần | Xử lý |
|---|---|
| Hồ sơ mình đứng tên | xóa mọi dòng bảng C của mọi phiên bản và vòng, bản soạn, nháp phiếu, phân loại, thành viên, tên tệp; giữ mã, mốc giờ, điểm, khuyến nghị, kết quả, số văn bản |
| Đã có kết quả | giữ trạng thái; lệnh duy nhất còn dùng được là `case.close`, gửi `reason: null` vì hồ sơ không nhận thêm chữ (`ERASED_CASE_ACTIONS`) |
| Chưa có kết quả | thành `closed` với `author_left`, vòng thành `void`, phân công thành `withdrawn` |
| Mở lại, vòng trước đã có quyết định | vòng đã quyết định giữ điểm và kết quả; vòng đang mở thành `void`; hồ sơ thành `closed`; nội dung của mọi vòng đều xóa |
| Chưa từng gửi | xóa hẳn |
| Hồ sơ mình chỉ là thành viên, hoặc được mời mà chưa nhận | xóa tên, đơn vị, email, số của mình ở mọi phiên bản; nội dung hồ sơ giữ nguyên |
| Hồ sơ cán bộ nhập hộ, email trùng email đã xác minh của mình | như hồ sơ tự gửi. Email chưa xác minh thì không đụng tới, vì ai cũng tự khai được |
| Bài toán đã công bố | giữ bản công khai; xóa đơn vị, liên hệ, các bản sửa khác và mọi chữ trao đổi; sau đó vẫn nhận phản hồi và đóng với lý do như thường |
| Bài toán chưa công bố | xóa nội dung, thành `closed` |
| Tài khoản | xóa tên, email, số điện thoại, đơn vị, mật khẩu, phiên, mã, thông báo, khóa chống gửi lặp; giữ ID để khóa ngoại và liên kết xung đột còn đúng |

Mọi cột chữ, JSON và nhị phân ở mọi schema, kể cả `pgboss`, phải được xếp vào một loại trong `db/columns.ts`: mã hệ thống, dữ liệu cán bộ, công khai, hoặc xóa kèm tên đường xóa. Test đọc catalog và báo lỗi khi có cột chưa xếp; một test khác tạo tác giả với chuỗi đánh dấu ở mọi ô, xóa, rồi tìm chuỗi đó trong toàn bộ cơ sở dữ liệu.

Đổi email thì trạng thái đã xác minh mất, phải xác minh lại. Tài khoản cổng chưa xác minh email vẫn đăng nhập và soạn được, nhưng gửi hồ sơ, đề xuất bài toán, mời người và nhận lời mời thì nhận `rule_failed` với `account/email`, `unverified`. So xung đột dựa vào email, nên email phải là của người đó thật.

Người đứng tên có thể mời một thành viên nhận đứng tên trước khi xóa tài khoản; người đó đồng ý thì hồ sơ chuyển sang họ. Không chuyển thì màn hình cảnh báo nội dung sẽ mất với cả nhóm rồi mới cho xóa.

Bản sao lưu vẫn còn nội dung cho tới khi hết hạn giữ; thời hạn này thuộc phần vận hành.

## 4. Không ai xử lý hồ sơ của mình

Áp dụng cho cả cán bộ và chuyên gia. Hàm `core/own.ts` coi người gọi là người trong hồ sơ nếu khớp với bất kỳ ai **từng** đứng tên hoặc là thành viên, theo một trong các cách: trùng email, trùng số điện thoại nếu cả hai bên có (tài khoản làm việc kể cả tên đăng nhập, hồ sơ chuyên gia so với tài khoản cổng và danh sách thành viên), hoặc có dòng trong `staff_portal_links`.

- Mọi lệnh đọc và ghi trên một hồ sơ, vòng, phân công đi qua cùng một hàm mở hồ sơ; hàm này trả `own_case` khi khớp. Bảng quyền đánh dấu ngoại lệ duy nhất: chuyên gia khai xung đột. Danh sách bỏ qua các hồ sơ đó. Bài toán cũng vậy với người đề xuất.
- Đính kèm phiếu giấy kiểm cả cán bộ đang thao tác lẫn chuyên gia ký phiếu.
- Phân công, xác nhận và nộp phiếu đều kiểm lại, trong giao dịch đang khóa hồ sơ.

Máy chủ không tự biết hai tài khoản khác email và số điện thoại là một người. Người nhận lời mời khai tài khoản cổng của mình (nếu có); chuyên gia được cán bộ cấp tài khoản không qua bước đó, nên cam kết không xung đột ở mỗi phân công là bắt buộc với mọi chuyên gia. Phát hiện sau khi đã nộp thì điều phối viên loại phiếu đó.

Dấu cùng một người không mất khi email hay số điện thoại mất. Bên làm việc: mọi email, số, tên đăng nhập từng dùng nằm trong `staff_identities`, trigger tự ghi, không ai sửa hay xóa được. Bên tác giả: trước khi một email hay số bị đổi hoặc xóa, cặp trùng được ghi vào `staff_portal_links`, trỏ tới tài khoản cổng hoặc thẳng tới dòng thành viên khi người đó không có tài khoản. Còn một chỗ hở: chuyên gia được thêm **sau khi** tác giả đã xóa tài khoản hoặc đã đổi email thì không còn email cũ để so, chỉ còn lời khai của họ.

Chuyên gia được giao đúng hồ sơ của mình thấy một dòng rút gọn (`own: true`, không mã, không tên), đủ để khai xung đột.

**Lập biên bản và quyết định** là hai bước, hai bản ghi, mỗi bản ghi rõ người làm. Một người làm được cả hai; khi đó dòng nhật ký của quyết định có `same_person`, và cơ sở dữ liệu từ chối quyết định thiếu dấu này. Quy chế đòi hai người thì ban hành bộ quy tắc mới có `separate_minutes_decision`; chỉ khi đó, lệnh lập biên bản mới bị từ chối vì không còn ai khác quyết định được (`rule_failed`, `actor`, `no_decider_left`, hàm `deciders` ở `core/own.ts`). Mỗi vòng theo bộ quy tắc của chính nó, nên vòng đang chạy không đổi luật giữa chừng.

## 5. Hợp đồng API

Gốc `/api/v1`, JSON, UTF-8. OpenAPI sinh từ `contracts/`, một bản cho mỗi tiến trình, lưu trong repo; test báo lỗi khi bản lưu khác bản sinh ra.

**Đọc và ghi**
- Lệnh nghiệp vụ là `POST /<bản ghi>/{id}/<lệnh>`, trả bản ghi mới. Sửa bản đang soạn là `PUT`.
- Bản ghi sửa được trả `version`. Lệnh trên bản ghi đã có phải gửi `version`; lệch thì 409 `version_conflict` kèm `currentVersion`. Lệnh thẩm định dùng `version` của vòng, nên ghi chú hay đổi người phụ trách không làm hỏng việc lập biên bản.
- `version` chỉ chứng minh người gọi có bản cha mới nhất. Lệnh dựa vào bản ghi con mà trang tải riêng thì phải gửi thêm chính cái họ đang xem; khác thì `version_conflict` với `fields: [{path, code: 'stale'}]`: quyết định và trả lại biên bản gửi `minutesId`, lập biên bản gửi `reviewIds`, nộp phiếu gửi `caseVersion` và `rulesId`, tác giả gửi hồ sơ gửi `fileIds`. Dùng `sameBasis` ở `core/allowed.ts`, so trong khóa dòng cha. Các lệnh khác có căn cứ nằm ngay trong bản ghi mang `version` nên không cần.
- Mọi lệnh tạo và chuyển trạng thái phải có `Idempotency-Key` (8–100 ký tự). Gửi lại cùng khóa, cùng nội dung thì nhận lại bản ghi đó mà không chạy lệnh lần hai; khác nội dung thì 422 `idempotency_mismatch`. Khóa gắn với tài khoản, ghi cùng giao dịch với lệnh và chỉ lưu ID bản ghi kết quả. Máy chủ tra khóa trước khi so `version`, nên gửi lại sau khi đã thành công không bị 409; phạm vi được kiểm lại rồi mới trả bản ghi ở trạng thái hiện tại. Ba lệnh làm người gọi mất quyền xem (khai xung đột, chuyển đơn vị, xóa bản nháp) chỉ trả ID hoặc rỗng, gửi lại cũng nhận đúng như vậy thay vì 404 (`minimal` trong hợp đồng). Hai yêu cầu cùng khóa gửi cùng lúc thì yêu cầu sau chờ tối đa 2 giây rồi nhận `idempotency_in_progress`. Đăng ký, đăng nhập và lưu nháp không dùng khóa.
- Danh sách: `?limit=` (mặc định 25, tối đa 100) và `?cursor=`, trả `{items, nextCursor}`. Con trỏ không đọc được, gắn với bộ lọc; đổi bộ lọc mà giữ con trỏ thì 400 `cursor_invalid`. Số đếm có đường riêng.
- Trang gửi ID tài khoản đang hiện trong `X-Account`: bắt buộc với yêu cầu ghi khi đã đăng nhập, kiểm ở mọi yêu cầu có gửi. Lệch với phiên thì 409 `account_changed`.
- Yêu cầu khác `GET` phải có `Origin` đúng địa chỉ của tiến trình; thiếu cũng bị từ chối. `Host` lạ nhận 421, trừ `/healthz`.

**Lỗi**: `{code, message, requestId, fields?, currentVersion?}`. `requestId` có trong header `X-Request-Id` và log. Giao diện rẽ nhánh theo `code`, không theo `message`.

| HTTP | `code` |
|---|---|
| 400 | `invalid_request` (kèm `fields`), `cursor_invalid`, `idempotency_required`, `token_invalid` |
| 401 | `unauthenticated`; `account_suspended`: tài khoản bị khóa, chỉ trả cho người còn giữ phiên hoặc vừa nhập đúng mật khẩu |
| 403 | `forbidden` (vai trò không có quyền), `mfa_required`, `origin_refused`, `own_case` |
| 404 | `not_found` (không có thật và ngoài phạm vi trả như nhau) |
| 409 | `account_changed`, `version_conflict`, `state_conflict` (sai bước), `duplicate`, `idempotency_in_progress` |
| 413, 415 | `too_large`, `unsupported_type` |
| 422 | `rule_failed` (kèm `fields`: thiếu ô, chưa đủ phiếu…), `idempotency_mismatch` |
| 421, 429, 500, 501, 503 | `wrong_host`, `too_many`, `internal`, `not_implemented`, `unavailable` |

Thứ tự kiểm: host, Origin, phiên, đúng tài khoản, hai lớp, vai trò, dữ liệu vào, khóa chống gửi lặp, phạm vi, hồ sơ của mình, version, trạng thái, điều kiện.

Quyền chỉ dành cho trung tâm (`centre`: quản lý chuyên gia, ban hành quy tắc) bị từ chối ngay ở bước vai trò với cán bộ đơn vị khác, và không có trong `permissions` của `GET /me`. Bộ lọc `mine` (việc của tôi) cũng vậy: điều phối viên thấy hồ sơ mình phụ trách hoặc chưa ai phụ trách đang chờ bước của họ; người có thẩm quyền chỉ thấy vòng đã có biên bản mà mình được quyết định (`waitsForMe` ở `core/allowed.ts`). `round.ready` cho biết đủ phiếu, không kèm số phiếu hay điểm. Danh sách `actions` do máy chủ tính cho đúng người gọi; giao diện chỉ hiện nút theo danh sách này.

Bản quét phiếu giấy theo quyền xem phiếu, không theo quyền xem hồ sơ: không có trong `files` của hồ sơ, và người có thẩm quyền chỉ tải được khi vòng đã có biên bản.

Không lộ phần ngoài phạm vi: số đếm và tải công việc của chuyên gia chỉ tính hồ sơ người gọi xem được; `duplicate` không nhắc tới bản ghi ngoài phạm vi. Đăng ký và quên mật khẩu luôn trả 202 như nhau, email đã có tài khoản thì nhận thư nhắc đăng nhập.

**Cổng**

| Nhóm | Đường dẫn |
|---|---|
| Công khai | `GET /problems`, `/problems/{id}`, `/catalog` |
| Tài khoản | `POST /auth/register`, `/auth/verify-email`, `/auth/login`, `/auth/logout`, `/auth/password/forgot`, `/auth/password/reset`; `GET, PUT /me`; `POST /me/password`, `/me/erase` |
| Thông báo | `GET /notifications`; `POST /notifications/read` |
| Đề xuất bài toán | `GET, POST /proposals`; `GET /proposals/{id}`; `POST /proposals/{id}/answer` |
| Hồ sơ | `GET, POST /cases`; `GET, DELETE /cases/{id}`; `PUT /cases/{id}/draft`; `POST /cases/{id}/submit`, `/withdraw`; `GET /cases/{id}/versions/{n}` |
| Nhóm | `POST /cases/{id}/members`; `DELETE /cases/{id}/members/{memberId}`; `POST /cases/{id}/offer-lead`, `/accept-lead`, `/member-invites/accept` |
| Tệp | `POST /cases/{id}/files`; `DELETE /cases/{id}/files/{fileId}`; `GET /files/{id}/content` |

Tác giả thấy: trạng thái, hạn, yêu cầu bổ sung, kết quả, lời nhắn của người quyết định, loại bản ghi liên quan. Không thấy: tên hay số chuyên gia, điểm, phiếu, biên bản, căn cứ quyết định, ghi chú nội bộ.

**Cán bộ**

| Nhóm | Đường dẫn |
|---|---|
| Tài khoản | `POST /auth/login`, `/auth/mfa`, `/auth/mfa/enroll`, `/auth/logout`, `/auth/invites/accept`, `/auth/password/forgot`, `/auth/password/reset`; `GET /me`, `/support`; `POST /me/password` |
| Bài toán | `GET, POST /problems`; `GET, PUT /problems/{id}`; `POST /problems/{id}/ask-proposer`, `/submit-publication`, `/publish`, `/return-publication`, `/responses`, `/start-test`, `/close`, `/reopen` |
| Hồ sơ | `GET, POST /cases`; `GET /cases/counts`, `/cases/{id}`, `/cases/{id}/versions/{n}`; `POST /cases/{id}/versions`, `/start-review`, `/classify`, `/set-handler`, `/extend-due`, `/transfer-unit`, `/request-supplement`, `/mark-eligible`, `/close`, `/reopen` |
| Quanh hồ sơ | `GET, POST /cases/{id}/notes`, `/records`, `/followups`; `POST /cases/{id}/recognition`, `/start-followup`, `/files`; `GET /cases/{id}/audit` |
| Thẩm định | `GET /cases/{id}/rounds`; `POST /cases/{id}/assignments`; `POST /assignments/{id}/withdraw`, `/paper-review`; `GET /rounds/{id}/reviews`; `GET, POST /rounds/{id}/minutes`; `POST /rounds/{id}/return-minutes`, `/decision`, `/correct-decision`; `POST /reviews/{id}/exclude` |
| Chuyên gia, quy tắc | `GET, POST /experts`; `GET, PUT /experts/{id}`; `POST /experts/{id}/pause`, `/resume`, `/account`, `/account/password`, `/account/suspend`, `/account/restore`, `/invite`, `/revoke-invite`, `/unlink`; `GET /rules`, `/catalog`; `POST /rules` |
| Tệp, thông báo | `GET /files/{id}/content`, `/reviews/{id}/paper`; `GET /notifications`; `POST /notifications/read` |
| Hệ thống | `GET, POST /staff-accounts`; `POST /staff-accounts/{id}/roles`, `/suspend`, `/restore`, `/reset-mfa`; `GET, POST /org-units`; `PUT /org-units/{id}`; `GET /audit`, `/reports/summary` |

**Chuyên gia** (cùng tiến trình cán bộ, nhóm route riêng): `GET /my/assignments`, `/my/assignments/{id}`; `PUT /my/assignments/{id}/draft`; `POST /my/assignments/{id}/accept`, `/recuse`, `/submit`; `POST /my/availability`; `GET /my/files/{id}/content`. Thông báo dùng chung route với cán bộ. Đã nộp mà vòng còn mở thì vẫn xem được phiếu của mình và bản hồ sơ được giao, chỉ đọc. Dữ liệu trả về là đúng phiên bản được giao, không có email tác giả, phiếu hay số lượng người cùng chấm, ghi chú, biên bản.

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
| Điều phối viên đổi trọng số và thời hạn | Người có thẩm quyền của trung tâm ban hành |

## 7. Đã chốt sau review

1. Phiếu giấy tính vào số phiếu tối thiểu, không vào điểm trung bình; điểm trung bình được phép trống.
2. Một người một tài khoản làm việc, nhiều vai trò; được vừa lập biên bản vừa quyết định, trừ khi bộ quy tắc bật tách người.
3. Chuyển người đứng tên khi thành viên đồng ý; không chuyển thì cảnh báo rồi xóa.
4. Người có thẩm quyền của trung tâm ban hành trọng số và thời hạn, một bước.
5. Tác giả thấy kết quả ngay khi có quyết định.

Điều 2, 3, 4 còn có thể chỉnh. Chúng nằm trong `STAFF_KINDS`, `PERMISSIONS` và bảng trạng thái.

## 8. Để sau

- Chưa làm: mã khôi phục đăng nhập hai lớp, đánh giá tương đồng, gợi ý AI, điểm AI.
- Không chặn đường: nhiều chương trình (thêm `program_id` cho bài toán và hồ sơ), danh mục cấu hình được (mã lưu dạng chữ, danh sách hiện ở `contracts/catalog.ts`), tiêu chí theo loại hồ sơ (`rule_sets` đã giữ trọn bộ tiêu chí), nhật ký truy cập (thêm bảng cạnh `audit_log`).
