# Backend mới

Thiết kế: [DESIGN.md](DESIGN.md). Đã có: khung HTTP, hợp đồng từng route và OpenAPI, bảng quyền, máy trạng thái, migration, quyền cơ sở dữ liệu, phiên, giao dịch chống gửi lặp, nhật ký, hàng đợi, hai tiến trình, API giả cho cả hai bên. Bên cán bộ chạy thật: đăng nhập, `GET /me`, `GET /catalog`, đổi mật khẩu, đăng xuất, và cấp, cấp lại, khóa, mở tài khoản chuyên gia. Bên cổng: `GET /me`, `GET /catalog`, đăng xuất. Route khác trả 501. Chưa có bước hai lớp: cán bộ chỉ dùng tiếp được khi `STAFF_MFA=off`, ở môi trường thử. Hàng đợi, thư và kho tệp đã nối vào module; chưa có nội dung thư, SMTP, quét tệp. Staging vẫn dùng `../server/`.

## Chạy trên máy phát triển

Cần Node 24.12 trở lên và Docker. Node chạy thẳng TypeScript, không có bước build.

```bash
npm ci --ignore-scripts
npm run setup                # tạo .env: mật khẩu ngẫu nhiên, tên Docker, cổng và dải mạng riêng của thư mục này
docker compose up -d --wait  # PostgreSQL 18, chỉ nghe trên máy này, cổng DB_PORT trong .env
npm run migrate              # bảng, hàng đợi, quyền; chạy lại được
npm run check && npm test
npm run staff-account -- --email toi@example.test --name "Tên tôi" --roles coordinator,authority --unit "Trung tâm thử" --create-centre   # chạy trước dữ liệu mẫu
npm run sample -- load       # dữ liệu mẫu; mật khẩu ngẫu nhiên ở var/sample-accounts.txt
npm run portal               # địa chỉ ở PORTAL_URL trong .env
npm run staff                # địa chỉ ở STAFF_URL trong .env
```

Cổng của hai tiến trình lấy từ `PORTAL_URL` và `STAFF_URL`; `npm run setup` chọn sẵn một cặp cổng trống riêng cho mỗi worktree khi tạo `.env`. Muốn đổi thì sửa số cổng trong hai địa chỉ đó. `.env` cũ vẫn là 8201 và 8202. Test tự chọn cổng trống nên chạy song song được.

Mỗi worktree có cơ sở dữ liệu riêng, nên `docker compose down -v` ở đây không đụng worktree khác. `.env` tạo trước ngày 2026-12-22 chưa có tên riêng, `MAIL_MODE` và `STAFF_MFA`: chạy lại `npm run setup` để thêm, lệnh không đổi dòng đã có.

Mỗi tệp test tự tạo một cơ sở dữ liệu trống, chạy migration thật rồi xóa. File test đặt tên `*.spec.ts`, không phải `*.test.ts`: `deploy/deploy.sh` chạy `node --test` ở thư mục cha, nơi không cài thư viện của backend, nên `*.test.ts` sẽ làm hỏng lần deploy.

## Dữ liệu mẫu

`npm run sample -- load` nạp đơn vị, chuyên gia, bài toán và hồ sơ hư cấu ở đủ các bước, trong một giao dịch. `npm run sample -- clear` xóa chúng cùng mọi thứ người dùng thử đã làm trên đó. Bản ghi thật còn trỏ tới dữ liệu mẫu (ví dụ cán bộ thật nằm trong đơn vị mẫu) thì lệnh xóa báo tên bảng và không xóa gì. Người trong dữ liệu mẫu đã xử lý hồ sơ, bài toán, chuyên gia hay đơn vị thật thì lệnh cũng dừng và nêu các bản ghi đó, vì xóa sẽ làm mất nhật ký của chúng. Mã `SK-`, `BT-` đã cấp không lùi lại.

Cả hai lệnh từ chối chạy trừ khi `APP_ENV=dev` **và** `STAFF_URL` là localhost hoặc có tên bắt đầu bằng `dev-`. Không đặt `APP_ENV` ở staging và bản chính thức.

## Viết tiếp ở đâu

| Cần | Chỗ |
|---|---|
| Thêm nghiệp vụ | `modules/<mảng>/`, rồi thêm một dòng vào [modules/staff.ts](modules/staff.ts) hoặc [modules/portal.ts](modules/portal.ts). Hàm xử lý nhận `tx` đã mở giao dịch; `GET` là giao dịch chỉ đọc |
| Route có `Idempotency-Key` | thêm hàm đọc lại bản ghi vào `replays` của module; thiếu thì tiến trình không khởi động |
| Mở hồ sơ, bài toán, vòng, phân công | `openCase`, `openProblem`, `openRound`, `openAssignment` trong [core/scope.ts](core/scope.ts). Không tự truy vấn theo ID: các hàm này kiểm phạm vi, hồ sơ của mình, cờ xóa và khóa dòng đúng thứ tự |
| Xếp việc nền, gửi thư, đọc tệp | viết module thành hàm nhận `Services` ([core/services.ts](core/services.ts)): `send(tx, tên việc, {id})`, `mail(tx, loại thư, id)`, `files.open(khóa)`. Xếp trong `tx` của lệnh nên lệnh bị hủy thì việc cũng không có |
| Xử lý việc nền | hàm trong [modules/jobs.ts](modules/jobs.ts), tên việc ở [core/queue.ts](core/queue.ts). Nhận `(việc, id)`, `id` giữ nguyên khi thử lại; trả số liệu để ghi log. Ném lỗi là thử lại; hàng đợi chỉ lưu tên và mã lỗi |
| Loại thư mới | thêm vào `MAILS` ở [core/mail.ts](core/mail.ts). Địa chỉ và mã dùng một lần đọc hoặc sinh trong việc nền, không nằm trong hàng đợi. Nơi gửi thư là một `Mailer` có một hàm `send(thư, id)` |
| Tải tệp của hồ sơ | `openFile` trong [core/scope.ts](core/scope.ts): bản quét phiếu giấy theo quyền xem phiếu. Danh sách `files` của hồ sơ phải bỏ bản quét (`isScan`) |
| Nhận tệp | hàm xử lý nhận `body` là `{key, size, sha256}`, tệp đã nằm trong kho; chỉ cần thêm dòng vào `files` |
| Băm mật khẩu, việc chậm khác | bọc bằng `staged(ROUTE, chuẩn bị, xử lý)` ở [core/run.ts](core/run.ts): bước chuẩn bị chạy trước khi mở giao dịch, bước xử lý phải đọc lại những gì đã dựa vào. Đăng nhập của cổng cũng viết theo `login` ở [modules/accounts/staff.ts](modules/accounts/staff.ts): đọc giới hạn thử sai trong hàm đưa cho `checkPassword`, đếm theo tài khoản khi đã tìm thấy và theo `addressKey(ip)` |
| Lệnh có căn cứ là bản ghi con | `sameBasis` ở [core/allowed.ts](core/allowed.ts), ngay sau `sameVersion` |
| Thông báo cho chuyên gia | chỉ dùng sự kiện trong `EXPERT_EVENTS` ở [contracts/staff/notifications.ts](contracts/staff/notifications.ts), chỉ về phân công của chính người đó |
| Tài khoản | [modules/accounts/](modules/accounts/). Mọi lần đặt mật khẩu đi qua `setPassword`. Nhận lời mời, quên mật khẩu, gỡ tài khoản, hai lớp chưa viết |
| Nộp phiếu | ghi `session_id` của phiên đang dùng vào `reviews`; trigger lo phần còn lại |
| Quyết định | cùng người lập biên bản thì `audit` phải có `fields: ['same_person']`; bộ quy tắc của vòng bật `separate_minutes_decision` thì trả `rule_failed` |
| Lỗi mà vẫn phải ghi | đặt `problem.keep = true`, như đếm lần đăng nhập sai |
| Danh sách | `casesIn`, `problemsIn` kèm `notOwnCase`, `notOwnProblem` |
| Đổi trạng thái | `step` trong [core/allowed.ts](core/allowed.ts), rồi `audit` trong [core/audit.ts](core/audit.ts). Chữ tự do luôn đi qua tham số `texts` của `audit` |
| Đổi bảng | thêm `db/migrations/00NN_ten.sql`, không sửa tệp đã chạy. Mỗi gói một dải số (tài khoản 0010, hồ sơ 0020, thẩm định 0030, tệp và email 0040, vận hành 0050), số thấp tới sau vẫn chạy; khai quyền ở [db/grants.ts](db/grants.ts), cột chữ ở [db/columns.ts](db/columns.ts); `npm run migrate && npm run db-types` |
| Đổi hợp đồng bên cán bộ | tệp của module trong [contracts/staff/](contracts/staff/), API giả ở tệp cùng tên trong [mock/staff/](mock/staff/); rồi `npm run openapi` và commit cả tệp sinh ra |
| Đổi hợp đồng bên cổng | tệp của module trong [contracts/portal/](contracts/portal/), API giả ở tệp cùng tên trong [mock/portal/](mock/portal/), rồi như trên |
| Xung đột ở `*.openapi.json` khi gộp nhánh | đừng sửa tay: gộp xong các tệp `.ts` thì chạy `npm run openapi`, tệp được ghi lại toàn bộ |

OpenAPI ghi các mã lỗi có thể nhận theo từng route, suy ở `errorsOf` ([contracts/errors.ts](contracts/errors.ts)); test API giả báo khi một lỗi thật không có trong danh sách.

**Ô một dòng ở giao diện.** Máy chủ từ chối ký tự vô hình trong tên và các ô một dòng. Trang phải bỏ chúng **lúc gửi**, không bỏ trong lúc gõ: có bộ gõ tiếng Việt chèn tạm một ký tự vô hình rồi tự xóa, bỏ sớm có thể làm mất chữ thật. Ở ô nhiều dòng chỉ cần bỏ ký tự ép chiều chữ (U+202A–202E, U+2066–2069). Máy chủ tự đưa chữ về dạng NFC, nên chữ đọc lại có thể khác từng byte với chữ đã gửi.

Test báo lỗi khi tệp sinh ra cũ, bảng chưa khai quyền hoặc cột chưa xếp loại.

## Deploy (cho DevOps)

Không có bước build. Môi trường dev: cổng `https://dev-1p1i.prismate.online` ở `127.0.0.1:18172`, quản trị `https://dev-admin-1p1i.prismate.online` ở `127.0.0.1:18173`. Đã thử ảnh `node:24-alpine`, người dùng `node`, hệ tệp chỉ đọc, bỏ mọi capability.

1. **Một lần, khi cơ sở dữ liệu còn trống**: chạy [db/bootstrap.sh](db/bootstrap.sh) bằng tài khoản quản trị PostgreSQL 18, với `POSTGRES_USER`, `POSTGRES_DB`, `OWNER_PASSWORD`, `PORTAL_PASSWORD`, `STAFF_PASSWORD`. Tạo ba tài khoản `iw_owner`, `iw_portal`, `iw_staff`. Ảnh `postgres` tự chạy khi đặt tệp trong `/docker-entrypoint-initdb.d/`. Tên ba tài khoản cố định trong `db/grants.ts`.
2. **Cài**: `npm ci --omit=dev --ignore-scripts`.
3. **Migration**, mỗi lần deploy, trước khi đổi tiến trình: `node db/migrate.ts` với `OWNER_DATABASE_URL`. Có khóa nên hai lần chạy cùng lúc không hỏng. Mã thoát khác 0 thì dừng deploy. Không có lệnh lùi: sao lưu trước, hỏng thì khôi phục.
4. **Chạy hai tiến trình**: `node main.ts` với biến ở bảng dưới. `SIGTERM` dừng êm trong tối đa 25 giây.
5. **Dữ liệu mẫu**, chỉ ở dev: `node scripts/sample.ts load` với `APP_ENV=dev`, `STAFF_URL`, `OWNER_DATABASE_URL`, `FILES_DIR`, và `SAMPLE_ACCOUNTS_FILE` là tệp nhận mật khẩu, chỉ người vận hành đọc được. Mật khẩu không in ra màn hình; giao tệp cho người dùng rồi xóa.
6. **Cán bộ đầu tiên**: `node scripts/staff-account.ts --email … --name "…" --roles coordinator,authority --unit "…"` với `STAFF_DATABASE_URL`. Đơn vị chưa có thì thêm `--create-centre`: tạo trung tâm mới, nơi được xem mọi hồ sơ. Quản trị kỹ thuật đầu tiên: chạy thêm một lần với email khác, `--roles tech_admin`, bỏ `--unit`. Mỗi loại chỉ tạo được một người: đã có cán bộ (hoặc quản trị kỹ thuật) đang hoạt động thì lệnh từ chối, người sau được mời trong trang quản trị. Tài khoản mẫu cũng tính, nên **ở dev chạy bước này trước bước 5**. Lệnh sinh mật khẩu, ghi vào `STAFF_ACCOUNT_FILE` (mặc định `var/staff-account.txt`, quyền 0600), không nhận qua tham số và không in ra. Giao xong xóa tệp; tệp cũ còn đó thì lệnh từ chối chạy. Nếu có dữ liệu mẫu, đừng đặt người thật vào đơn vị mẫu, vì sẽ không xóa được dữ liệu mẫu.
7. **Kiểm**: `GET /healthz` trả 200 khi nối được cơ sở dữ liệu, không cần đúng `Host`.

| Biến | Cổng | Cán bộ | Ghi chú |
|---|---|---|---|
| `APP` | `portal` | `staff` | |
| `PORTAL_URL` / `STAFF_URL` | có | có | địa chỉ công khai, `https`, không có `/` cuối; `Host` và `Origin` phải đúng địa chỉ này |
| `PORTAL_DATABASE_URL` / `STAFF_DATABASE_URL` | có | có | mỗi tiến trình chỉ nhận chuỗi kết nối của mình |
| `HOST`, `PORT` | có | có | mặc định `127.0.0.1`, 8201 và 8202; trong container đặt `HOST=0.0.0.0` |
| `TRUST_PROXY` | có | có | số địa chỉ cuối trong `X-Forwarded-For` do proxy của mình ghi, 0 đến 5, mặc định 0. Xem ngay dưới bảng |
| `FILES_DIR` | có | có | **cùng một** thư mục bền cho cả hai, ghi được: cổng ghi tệp, cán bộ xóa tệp |
| `APP_ENV` | dev | dev | chỉ đặt `dev` ở môi trường thử; staging và bản chính thức để trống |
| `STAFF_MFA` | | tùy | mặc định `required`. `off` bỏ bước hai lớp, **chỉ dev** |
| `MAIL_MODE`, `OUTBOX_DIR` | | tùy | mặc định `none`: thư nằm chờ trong hàng đợi. `outbox`: ghi thư ra thư mục, **chỉ dev**; mặc định `var/outbox`. Cần thêm `PORTAL_URL` cho tiến trình cán bộ, cũng phải là địa chỉ thử, để liên kết trong thư của tác giả trỏ đúng cổng |
| `LOG_LEVEL` | tùy | tùy | mặc định `info`; log là JSON, một dòng mỗi yêu cầu |

**`TRUST_PROXY` đếm phần tử, không đếm số lớp.** Mọi địa chỉ đứng trước số phần tử đó là do khách tự ghi được nên bị bỏ qua. Đi qua Cloudflare, cloudflared, nginx rồi tiến trình:

| nginx gửi vào tiến trình | `TRUST_PROXY` |
|---|---|
| chỉ một địa chỉ thật, ghi đè phần khách gửi (nên dùng) | 1 |
| nối thêm địa chỉ của cloudflared vào sau (`$proxy_add_x_forwarded_for`) | 2 |

Đặt cao hơn thực tế thì khách giả được địa chỉ và né giới hạn thử sai. Đặt thấp hơn thì mọi người mang chung địa chỉ của proxy và khóa lẫn nhau. Tiến trình chỉ được nhận kết nối từ proxy: ai gọi thẳng vào cổng của nó cũng giả được. Địa chỉ kèm cổng thì phần cổng bị bỏ; giá trị không phải IP thì đăng nhập trả 500 và log ghi `ADDRESS_INVALID`: xem lại proxy.

`OWNER_DATABASE_URL` chỉ đưa cho lệnh migration và dữ liệu mẫu, không đưa cho hai tiến trình.

**Hai thứ chỉ có ở dev.** `STAFF_MFA=off` và `MAIL_MODE=outbox` chỉ chạy khi `APP_ENV=dev` **và** địa chỉ của tiến trình là localhost hoặc bắt đầu bằng `dev-`. Thiếu một điều thì tiến trình dừng ngay lúc khởi động và báo tên biến.

**Xem email trên dev.** Dev chưa có SMTP. Với `MAIL_MODE=outbox`, tiến trình cán bộ ghi mỗi thư thành một tệp `.txt` trong `OUTBOX_DIR`, kể cả thư của cổng. Thư có mã đăng nhập dùng một lần nên thư mục có quyền 0700, tệp 0600, tự xóa sau 7 ngày; không có đường web nào tới đó. Đặt thư mục trên ổ bền, riêng với `FILES_DIR`. Xem thư mới nhất: `ls -t "$OUTBOX_DIR" | head`, rồi `cat` tệp đó bằng tài khoản chạy tiến trình. Nội dung thư ở [modules/letters.ts](modules/letters.ts), địa chỉ trang mà thư dẫn tới ở [contracts/links.ts](contracts/links.ts). Tới gói 1 mới có lệnh thật xếp thư, nên trước đó hộp thư vẫn trống.

**Sao lưu và khôi phục.** Sao lưu cả cơ sở dữ liệu (`pg_dump -Fc`) và `FILES_DIR`, tệp sau cơ sở dữ liệu. Khôi phục bằng `pg_restore --create` để giữ quyền ở mức cơ sở dữ liệu. Tự tạo cơ sở dữ liệu rồi mới khôi phục vào thì `PUBLIC` có lại quyền `TEMP` và `CONNECT`; khi đó phải chạy lại:

```sql
REVOKE ALL ON DATABASE innovationworks FROM PUBLIC;
GRANT CONNECT ON DATABASE innovationworks TO iw_portal, iw_staff;
```

Khôi phục về bản cũ thì khoan bật tiến trình cán bộ khi chưa kiểm xong: việc dọn hằng ngày xóa các tệp trong kho mà cơ sở dữ liệu không biết.

## API giả cho giao diện cán bộ và chuyên gia

```bash
npm run mock   # http://127.0.0.1:8290, không cần Docker hay .env
```

- Chạy trên đúng khung và hợp đồng của máy chủ thật: quyền, phạm vi đơn vị, bước, `version`, `Idempotency-Key`, phân trang. Dữ liệu hư cấu, nằm trong bộ nhớ, tắt là mất.
- Đăng nhập bằng mật khẩu bất kỳ (gõ `sai` để thử báo lỗi), mã hai lớp là sáu số bất kỳ. Tài khoản `@example.test`: `dieuphoi`, `thamquyen`, `haivaitro` (điều phối và thẩm quyền), `donvikhac` (chỉ thấy đơn vị mình), `kythuat`, `chuacai2lop`, `chuyengia1`, `chuyengia4`. Hai chuyên gia không dùng email: `0912000002` và tên ngắn `chuyengia3`.
- `chuyengia1` có đủ phiếu mới giao, đang soạn, đã nộp, vòng đã xong. `chuyengia7` bị khóa tài khoản; chuyên gia thứ 5 đang được mời, thứ 6 chưa có tài khoản.
- Tình huống dựng sẵn: `chuyengia4` được giao một hồ sơ của chính nhóm mình; hồ sơ `SK-2026-0004` là của nhóm `haivaitro` nên người đó nhận `own_case`; lần ghi đầu tiên lên `SK-2026-0003` luôn nhận `version_conflict`, như có người vừa sửa trước.
- Giao diện gọi `/api` cùng địa chỉ với mình: để máy chủ dev của giao diện chuyển tiếp `/api` sang cổng 8290 và **giữ nguyên Host**. Mặc định giao diện ở `http://localhost:5173`; khác thì đặt `STAFF_URL`. Cổng của API giả đặt bằng `PORT`.
- Lệnh ghi cần `Origin` đúng (trình duyệt tự gửi), `X-Account` là `id` từ `GET /me`, và `Idempotency-Key` với các lệnh hợp đồng có đánh dấu.
- Cookie có `Secure`: dùng Chrome, Edge hoặc Firefox với `localhost`; Safari không nhận.
- Chưa giả lập: email, quét tệp, nội dung tệp thật, thời hạn phiên.

## API giả cho cổng tác giả

```bash
npm run mock -- portal   # http://127.0.0.1:8291, giao diện mặc định ở http://localhost:5174
```

Cách nối, `Origin`, `X-Account`, `Idempotency-Key` và cookie giống mục trên; đổi địa chỉ bằng `PORTAL_URL`. Có đủ mọi route của cổng. Dữ liệu tách khỏi API giả bên cán bộ: hồ sơ gửi ở đây không hiện ở bên kia.

- Mật khẩu bất kỳ; gõ `sai` để thử báo lỗi sai mật khẩu. Tài khoản `@example.test`: `tacgia1` đứng tên hồ sơ ở mọi bước, `tacgia2` là thành viên, `tacgia3` chưa có hồ sơ và đang được mời vào một nhóm, `chuaxacminh` chưa xác minh email.
- Mã thay cho liên kết trong thư: xác minh email `xac-minh-email-mau-0001` (cho tài khoản chưa xác minh mới nhất), đặt lại mật khẩu `dat-lai-mat-khau-mau-0001`, vào nhóm `loi-moi-vao-nhom-mau-0001`.
- Tình huống dựng sẵn: bản nháp "Bản đồ điểm ngập" báo `version_conflict` ở lần lưu đầu; `tacgia1` đang được mời đứng tên "Tủ sách dùng chung"; `BT-2026-001` đang nhận hồ sơ, `BT-2026-002` đã quá hạn, `BT-2026-003` chỉ hiện khi đã đăng nhập.
- Tệp vừa thêm ở trạng thái `pending` ba giây rồi thành `clean`; tên có chữ `virus` thì thành `infected`.
