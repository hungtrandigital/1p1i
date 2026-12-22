# InnovationWorks — Nghệ An

Website POC cho Xưởng Đổi mới sáng tạo Nghệ An.

## Phiên bản

Xuất từ phiên bản website đã triển khai ngày 22/12/2026.
Commit nguồn: `4f8956452eb0ed06def3add732821117025f0db8`.

## Cấu trúc

- `dist/index.html` — HTML chính của ứng dụng.
- `dist/app.js` — dữ liệu mẫu, điều hướng, luồng sáng kiến, tương tác, lưu trạng thái.
- `dist/data-province.js` — 28 đề bài mẫu của khối địa phương.
- `dist/data-heritage.js` — lịch sử và sáng kiến có thật của xứ Nghệ ở trang Bảng vàng, mỗi mục kèm nguồn.
- `dist/data-business.js` — 50 đề bài khối doanh nghiệp (5 bài tóm tắt từ chương trình công khai của Nestlé, 45 bài mẫu).
- `dist/data.js` — ghép danh mục, bộ icon và logo; dùng chung cho cổng và trang quản trị.
- `dist/i18n.js`, `dist/i18n-en.js` — chọn ngôn ngữ và bản tiếng Anh của giao diện.
- `dist/account.js` — đăng ký, đăng nhập, đồng bộ dữ liệu theo tài khoản.
- `server/` — máy chủ Node 24 không cần cài thư viện: phục vụ `dist/` và API tài khoản, dữ liệu trong SQLite.
- `deploy/compose.yaml` — cấu hình Docker mẫu.
- `dist/admin.html`, `admin.js`, `admin.css` — trang quản trị cho ban tổ chức.
- `dist/staff-login.*` — trang đăng nhập của địa chỉ quản trị riêng, chỉ có khi đặt `STAFF_URL`.
- `dist/admin-core.js` — quy tắc nghiệp vụ của trang quản trị: vai trò, trạng thái, tiêu chí, dữ liệu mẫu.
- `tests/` — kiểm thử quy tắc nghiệp vụ.
- `dist/style.css` — CSS cơ sở.
- `dist/website.css` — bố cục website và các khu vực chức năng.
- `dist/campaign.css` — nhận diện chiến dịch và các tinh chỉnh giao diện.
- `dist/assets/` — ảnh minh họa và ảnh địa phương.
- `.openai/hosting.json` — cấu hình triển khai của ChatGPT Sites, giữ lại để đối chiếu bản gốc; không cần thiết khi triển khai độc lập.

## Chạy local

Cần Node 24, không cần cài npm hoặc build.

```bash
node server/server.js
```

Mở http://localhost:8137/. Dữ liệu nằm ở `data/innovationworks.db`. Đặt `ADMIN_OPEN=1` nếu muốn mở trang quản trị trên máy mà không cần cấp quyền.

Đặt cả `DEMO_EMAIL` và `DEMO_PASSWORD` để hiện khung "Tài khoản xem thử" ở form đăng nhập trang quản trị. Ai mở trang cũng đọc được mật khẩu này, nên chỉ dùng một tài khoản riêng, không dùng tài khoản của người thật. Khi bật, tài khoản đó không đọc được hồ sơ người khác, không lưu dữ liệu, không sửa thông tin, đổi hay đặt lại mật khẩu hoặc xóa được qua web; API mới mặc định bị chặn (`DEMO_API` trong `server/server.js`); `cli.js reset` vẫn dùng được.

### Địa chỉ quản trị riêng

Đặt `STAFF_URL` cạnh `SITE_URL` (dạng `https://ten-mien`, không có `/` cuối) thì trang của cán bộ và chuyên gia chuyển sang địa chỉ đó, vẫn cùng một máy chủ và cơ sở dữ liệu. Bỏ trống thì mọi thứ chạy chung một địa chỉ. Khai sai thì máy chủ không khởi động.

- Máy chủ chọn trang theo `Host`, nên proxy phải giữ nguyên `Host` của cả hai tên. Tên lạ nhận 421, riêng `/healthz` trả lời ở mọi tên.
- Mỗi địa chỉ có phiên và cookie riêng. Phiên quản trị dài 12 giờ, nằm ở bảng `staff_sessions`.
- Đăng xuất xóa sạch mọi tab quản trị, kể cả phần chữ đang chờ sao lại sau khi bị gỡ quyền. Đây là lựa chọn có chủ ý: chữ chấm có thể chứa nội dung hồ sơ, không để lại trên máy dùng chung.
- Đường API mới phải được thêm vào `PORTAL_API` hoặc `STAFF_API` trong `server/server.js`, nếu không thì trả 404 khi đã tách.
- Thử trên máy: `SITE_URL=http://portal.localhost:8137 STAFF_URL=http://staff.localhost:8137`.

### Đổi tên miền của cổng

Đặt `OLD_SITE_URL` là địa chỉ cổng cũ (cùng dạng với `SITE_URL`) để link đã gửi vẫn dùng được. Ở địa chỉ cũ, máy chủ chuyển hướng 302 sang địa chỉ mới và giữ đường dẫn, query: trang thường sang `SITE_URL`, `admin*` sang `STAFF_URL` nếu có. Phần sau dấu # do trình duyệt tự giữ. API và mọi yêu cầu gửi dữ liệu ở địa chỉ cũ nhận 410 `moved`. Bỏ trống thì không có gì thay đổi; sai dạng hoặc trùng hai địa chỉ kia thì máy chủ không khởi động.

Đổi tên miền thì mọi người đăng nhập lại. Bản nháp của khách, phần chưa đồng bộ và dữ liệu quản trị cũ nằm trong trình duyệt ở lại tên miền cũ, không tự chuyển sang.

## Đưa vào repo / deploy

Cách làm việc theo nhánh và lệnh deploy staging: [deploy/README.md](deploy/README.md).

Dùng `deploy/compose.yaml`, đặt cạnh `dist/`, `server/` và một thư mục `data/` mà người dùng 1000 ghi được. Sao lưu thư mục `data/` thường xuyên.
Nếu chỉ phục vụ `dist/` bằng web server tĩnh, trang vẫn xem và soạn nháp được nhưng không đăng ký, đăng nhập hay gửi hồ sơ được.
Nếu không triển khai qua ChatGPT Sites, có thể bỏ thư mục `.openai/`.

## Trang quản trị (POC)

Mở http://localhost:8137/admin.html và đổi vai trò ở góc trên bên phải. Quy trình theo mục 3–7 của
`shared/context/De_an_Portal_DMST_Nghe_An_v0.1.docx`.

| Vai trò | Việc chính |
|---|---|
| Điều phối viên | Nhập hồ sơ và bài toán, giao phụ trách, rà soát, gia hạn, phân công, lập biên bản, theo dõi, rà soát gợi ý của trợ lý |
| Chuyên gia | Màn hình riêng: Việc của tôi, Phiếu đã gửi, Thông tin của tôi. Khai báo xung đột lợi ích, chấm 5 tiêu chí có căn cứ, tự tạm ngừng tham gia; chỉ mở được hồ sơ được giao |
| Người có thẩm quyền | Quyết định kết quả, công nhận, duyệt công bố bài toán |
| Quản trị kỹ thuật | Bật/tắt gợi ý, xem nhật ký; không xem hồ sơ |

- Chạy bằng `server/server.js`: dữ liệu quản trị nằm trong một kho dùng chung trên máy chủ (`/api/admin-state`). Hồ sơ gửi từ mọi máy tự vào kho khi cán bộ mở trang và mỗi phút; tác giả xem trạng thái, yêu cầu bổ sung ở tài khoản của mình trên máy bất kỳ. Kho bắt đầu không có hồ sơ và chuyên gia mẫu.
- Hai cán bộ sửa cùng lúc: thao tác trên mục vừa bị người khác đổi được chặn để xem lại, không ghi đè. Nhật ký ghi tài khoản đã thao tác.
- Kho chỉ giữ tham chiếu tới nội dung hồ sơ gửi từ cổng (`slim` trong `admin-core.js`); nội dung từng phiên bản đọc từ bảng `submissions` của máy chủ qua `/api/submissions?after=`. Bài toán được chép vào kho khi cán bộ bắt đầu xử lý. Hạn mức từng tài khoản đặt ở `server/submissions.js`.
- Tài khoản chuyên gia (`/api/me` trả `user.expert`): trang quản trị chỉ hiện phần của chuyên gia đó, đọc `/api/expert/state` và ghi qua `/api/expert/action`, không đọc hay ghi kho chung. Quyền do máy chủ kiểm; hợp đồng ở `server/EXPERT-API.md`.
- Trang quản trị hỏi lại `/api/me` mỗi phút, khi quay lại tab và khi mở lại bằng nút Back. Đã đăng xuất, đổi tài khoản hoặc mất quyền thì trang xóa hết dữ liệu; phần chưa lưu chỉ trả lại cho đúng tài khoản đã gõ. Khi tab nằm nền, trang được che và chỉ mở lại sau khi hỏi xong; không hỏi được thì hiện nút Thử lại.
- Tài khoản xem thử (`/api/me` trả `user.demo: true`): trang dùng dữ liệu mẫu trong trình duyệt, ở ngăn lưu riêng, và không gọi API cán bộ nào.
- Chỉ phục vụ tĩnh, và chỉ trên máy phát triển (`localhost` hoặc mở file; tên miền thật sẽ báo lỗi): dữ liệu nằm trong trình duyệt, kèm hồ sơ minh họa; hồ sơ gửi từ cổng chỉ tới nếu mở **cùng trình duyệt**.
- Chạy bằng `server/server.js`: chỉ tài khoản được cấp quyền (`cli.js staff`) mở được trang, trừ khi đặt `ADMIN_OPEN=1`. Chỉ phục vụ tĩnh `dist/` (nginx, `python -m http.server`): không có đăng nhập, ai có đường dẫn cũng mở được.
- Cả hai cách, vai trò trong trang vẫn là mô phỏng: ai đã mở được trang đều chọn được mọi vai trò và thấy mọi hồ sơ. Chỉ cấp quyền cho người của ban tổ chức, chưa cấp cho chuyên gia bên ngoài.
- Các trang: Tổng quan (thẻ KPI, biểu đồ, xuất CSV, in; đã gộp Báo cáo, đường dẫn `#reports` cũ chuyển về đây), Hồ sơ, Thẩm định, Chuyên gia, Kết quả ứng dụng, Bài toán, Trợ lý AI, Nhật ký, Cấu hình.
- Màu theo nghĩa: xanh dương tiếp nhận, tím đang xử lý, vàng cần chú ý, đỏ quá hạn, xanh lá có kết quả; luôn kèm nhãn chữ.
- Trợ lý AI là mô phỏng bằng quy tắc: tóm tắt, phát hiện thiếu sót kèm câu hỏi, gợi ý phân loại, tìm hồ sơ gần giống. Cán bộ xác nhận hoặc bác bỏ từng gợi ý; chưa gọi mô hình AI nào. Muốn thay bằng mô hình thật, bắt đầu từ `draftSummary` và `aiFindings` trong `admin-core.js`, và cần thêm máy chủ giữ khóa API.
- Tên cán bộ (`STAFF`), mười chuyên gia ban đầu (`SAMPLE_EXPERTS`), tác giả và đơn vị minh họa (`SAMPLE_*`) đều là hư cấu. `renameSamples` đổi tên mẫu cũ trong trình duyệt đã mở trang, không đụng hồ sơ người dùng nhập.
- Trang Chuyên gia: điều phối viên thêm, sửa, tạm ngừng và mở lại; người có thẩm quyền chỉ xem. Không có nút xóa, để giữ phiếu và nhật ký. Danh sách nằm trong `db.experts` cùng kho với hồ sơ (hiện là trình duyệt đang dùng); tình trạng suy ra từ số phiếu đang giữ.
- Màn hình chuyên gia: hồ sơ và phiếu chấm nằm cạnh nhau, có điểm tạm tính và bước xem lại trước khi gửi. Rời trang khi phiếu có thay đổi thì tự lưu nháp; đóng tab thì trình duyệt hỏi lại. Không hiện tên hay phiếu của người cùng chấm.
- Tạm ngừng tham gia: chuyên gia tự đặt thì tự mở lại được; điều phối viên đặt thì chỉ điều phối viên mở lại.
- Trang Thẩm định: nút "Tạo lượt thẩm định" chọn hồ sơ đủ điều kiện và chuyên gia, dùng cùng lệnh `assign` với trang hồ sơ.
- Trọng số, thời hạn và mẫu kết quả là giá trị thử nghiệm, chưa phải quy chế của tỉnh.

Kiểm thử toàn bộ (chạy trong thư mục này): `node --test`

## Tài khoản

Khách xem bài toán và soạn nháp được; gửi hồ sơ cần đăng nhập. Ý tưởng nháp trên máy được đưa vào tài khoản khi đăng nhập.
Mật khẩu băm bằng scrypt, phiên giữ bằng cookie HttpOnly trong 30 ngày. Máy chủ không gửi email, nên email chưa được xác minh và việc đặt lại mật khẩu do người vận hành làm:

```bash
node server/cli.js users                    # danh sách tài khoản
node server/cli.js staff ten@donvi.vn       # cho vào trang quản trị (thêm "off" để gỡ)
node server/cli.js resets                   # ai đang chờ đặt lại mật khẩu
node server/cli.js reset ten@donvi.vn       # tạo liên kết dùng một lần, hết hạn sau 24 giờ
```

Trong Docker: `docker compose exec web node server/cli.js users`.

Đồng bộ: hai thiết bị sửa hai ô khác nhau của cùng ý tưởng thì giữ cả hai. Nếu cả hai cùng sửa một ô thì giữ lần sửa có mốc thời gian mới hơn của ô đó.

Việc còn lại của phần đồng bộ: mở hai tab, một tab sửa lúc mất mạng rồi đóng, tab kia lưu tiếp thì phần sửa của tab đã đóng có thể mất; khôi phục bản sao lưu cũ của máy chủ có thể làm thiết bị đang mở ghi đè bản mới hơn; kết quả AI của hai bước tạo trên hai thiết bị ghi đè nhau; ý tưởng đang mở có thể đổi khi tải trang; mất dòng dữ liệu trên máy chủ thì phải tải lại trang mới lưu tiếp được; dấu trang của khách không được đưa vào tài khoản đã có dữ liệu.

Nối với trang quản trị:

- `GET /api/submissions` (ban tổ chức): bản mới nhất của hồ sơ đã gửi và bài toán được đề xuất, tác giả lấy từ tài khoản. Bảng `submissions` nhận khi tác giả lưu dữ liệu: máy chủ tự đánh số phiên bản, ghi `receivedAt` và không sửa bản đã nhận. Mỗi tài khoản tối đa 50 hồ sơ, 50 bài toán, 20 phiên bản mỗi hồ sơ, tổng cộng 250 KB (`LIMIT` trong `server/submissions.js`); mục vượt hạn mức không được nhận và cổng báo cho tác giả. Hồ sơ gửi trước khi có bảng này, hoặc trong lúc máy chủ lùi về bản cũ, được nhận khi khởi động và không có `receivedAt`. Mỗi lần lưu tối đa 1.000 ý tưởng và 1.000 bài toán; `/api/state` và `/api/my-results` tối đa 240 lần mỗi phút cho một tài khoản. Hồ sơ và bài toán của tài khoản xem thử không vào bảng này.
- `GET /api/submissions?after=<seq>`: mọi phiên bản nhận sau số thứ tự đó, dạng `{seq, submissions: [{userId, author, ideas: [{id, versions: [{n, seq, receivedAt, claimedAt, data}]}], customChallenges: [{id, seq, receivedAt, claimedAt, data}]}]}`. Dùng `after=0` để lấy tất cả, rồi gửi lại `seq` nhận được. Tài khoản đã xóa không còn trong kết quả, nên trang giữ dữ liệu trong bộ nhớ phải tự bỏ khi kho đánh dấu tác giả đã xóa.
- `GET /api/admin-state`, `PUT /api/admin-state` với `{user, rev, state}` (ban tổ chức): kho xử lý dùng chung, tối đa 8 MB; các đường dẫn khác giữ 1 MB. Sai `rev` trả 409 `state_conflict`, khác tài khoản đang đăng nhập trả 409 `account_changed`; kho trống trả `{rev: 0, state: null}`. Quyền được kiểm ở mọi yêu cầu, kể cả khi đặt `ADMIN_OPEN=1`; tài khoản xem thử luôn bị từ chối (403 `demo_locked`).
- Nhật ký trong kho chỉ được thêm: máy chủ giữ nguyên dòng cũ, ghi giờ (`at`) và tài khoản (`account`, `by`) cho dòng mới. Mã hồ sơ, bài toán phải riêng, không đổi chủ và không trùng mã đã có trong nhật ký; sai thì trả 400 `state`.
- `GET /api/my-results` (tác giả): mã, trạng thái, yêu cầu bổ sung, kết quả của hồ sơ và bài toán của chính mình, và `refused` là các mục chưa nhận được. Không có lý do, ghi chú, liên hệ, phiếu, tên chuyên gia, nhật ký.
- Khi tác giả xóa tài khoản, hồ sơ chưa có kết quả bị bỏ; hồ sơ đã có kết quả chỉ giữ mã, mốc xử lý, điểm chấm, số văn bản và kết quả; hồ sơ đang mở lại thì được kết thúc. Bài toán đã công bố giữ phần công khai, bỏ đơn vị, liên hệ và phản hồi. Cán bộ xóa tài khoản thì nhật ký bỏ tên. Bản sao lưu cũ vẫn còn dữ liệu cho tới khi bị xóa. Quy tắc nằm ở `settle` và `forget` trong `server/admin-state.js`.
- Tài khoản chuyên gia: cán bộ mời theo từng hồ sơ chuyên gia, liên kết dùng một lần trong 7 ngày. Chuyên gia chỉ đọc hồ sơ được giao và chỉ ghi phiếu của mình; cán bộ không sửa được phiếu đó. Đường dẫn, mã lỗi và quyền: `server/EXPERT-API.md`.
- Nội dung hồ sơ nằm ở bảng `submissions`; kho của ban tổ chức có thể chỉ giữ tham chiếu.

**Phải làm trước khi dùng thật:**

- Phân quyền giữa các vai trò cán bộ ở máy chủ: mọi tài khoản có quyền quản trị vẫn sửa được hồ sơ và ghi thay chuyên gia chưa có tài khoản. Máy chủ chỉ bảo vệ nhật ký và phiếu của chuyên gia đã liên kết.
- Tài khoản chuyên gia, các điểm còn lại sau vòng rà soát:
  - Lời mời sống lại nếu người tạo bị thu quyền cán bộ rồi được cấp lại trong 7 ngày.
  - Hồ sơ của chuyên gia đang liên kết bị thiếu trong kho thì mọi lần lưu của cán bộ báo 400.
  - Cán bộ vẫn sửa được nội dung hồ sơ nhập trực tiếp sau khi đã chấm.
  - Người liên kết sau với cùng hồ sơ chuyên gia thấy phiếu của người liên kết trước.
  - Máy chủ chưa kiểm dạng của mã chuyên gia.
  - 30 mã mời sai từ một mạng chặn cả lời mời hợp lệ của mạng đó trong 15 phút.
  - Chuyên gia đã nộp phiếu rồi tự khai xung đột ở phân công sau: nếu cán bộ gửi yêu cầu tự tạo để thêm một phân công `withdrawn` cùng vòng thì hồ sơ lại hiện với họ. Gợi ý chưa thử: `lastOf` trả về lần tự khai khi nó mới hơn phiếu đã nộp.
- Xác minh email khi đăng ký: hiện một địa chỉ IP tạo được 200 tài khoản mỗi giờ, và hạn mức hồ sơ tính theo từng tài khoản.
- Phân trang `GET /api/submissions?after=`: hiện trả hết phần còn lại trong một lần.
- Cán bộ đặt lại mật khẩu xong thì về trang chủ cổng, chưa có lối sang trang quản trị ngay đó.
- Cookie phiên của cổng (`iw_session`) chưa có tiền tố `__Host-` như cookie ở địa chỉ quản trị.
- Dòng phiên quản trị quá hạn không dùng được nữa nhưng chỉ được dọn ở lần đăng nhập quản trị kế tiếp.
- Thời hạn giữ bản sao lưu: bản sao lưu cũ còn nội dung của tài khoản đã xóa cho tới khi bị xóa.

### Điểm AI

Máy chủ giữ sổ điểm (`server/credits.js`); trình duyệt không gửi số dư lên được. Mỗi lần cộng là một lô riêng:

- Tài khoản mới: 1.000 điểm, không hết hạn. Điểm nạp (mô phỏng) cũng không hết hạn.
- Lần ghé đầu tiên trong ngày theo giờ Việt Nam khi đang đăng nhập: thêm 1.000 điểm, hết hạn đúng 7 ngày sau lúc nhận.
- Lô sắp hết hạn được dùng trước. Gửi lại cùng một yêu cầu sau khi mất mạng không bị tính hai lần.
- Khách dùng thử 1.000 điểm lưu trên máy; số này không chuyển vào tài khoản.

API, đều là POST kèm `user`: `/api/credits/visit`, `/api/credits/spend` (`step`, `ref`), `/api/credits/topup` (`amount`, `ref`).

Khi khởi động bản đầu tiên có sổ điểm, máy chủ tạo hai bảng `credit_lots`, `credit_log` và chuyển số dư cũ một lần. Số dư cũ do trình duyệt tự ghi nên chỉ chuyển tối đa 100.000 điểm; nhật ký máy chủ ghi số tài khoản bị đưa về trần. Cách deploy, sao lưu và quay lại: [deploy/README.md](deploy/README.md). Bản cũ bỏ qua hai bảng này và dùng lại số dư cũ; nâng cấp lại thì sổ điểm đã có được giữ nguyên, điểm dùng trong lúc lùi bản không bị trừ. Tab mở từ trước lúc nâng cấp vẫn tính theo cách cũ trên máy đó cho đến khi tải lại; sổ điểm không bị ảnh hưởng.

Trước khi gắn AI thật hoặc thanh toán thật, cần làm hai việc: gắn mỗi lần trừ với một kết quả do máy chủ tạo ra (hiện trình duyệt tự tạo kết quả mô phỏng), và tách điểm nạp thử khỏi điểm trả tiền.

## Ngôn ngữ

Tiếng Việt là bản gốc và mặc định. Trong mã viết `T('Câu tiếng Việt')` rồi thêm bản dịch vào `i18n-en.js`; kiểm thử sẽ báo câu còn thiếu.
Liên kết `?lang=en` mở thẳng bản tiếng Anh. Nội dung các bài toán và trang quản trị chỉ có tiếng Việt.

## Ảnh

Ảnh ở mục "Nơi ý tưởng bắt đầu" lấy từ Wikimedia Commons; tác giả và giấy phép ghi trong `placePhotos` (`app.js`) và hiện dưới từng ảnh.

## Thay đề bài mẫu

Mỗi bài là một dòng trong `data-province.js` hoặc `data-business.js`, các cột ngăn bằng dấu `|`, thứ tự cột ghi ở đầu file.
Trong một cột, các ý ngăn bằng `;`. Tên icon lấy từ `ICONS` trong `data.js`. Đơn vị đang ghi theo loại hình, chưa phải tổ chức có thật.
Không cần tăng số `?v=`: script deploy tự ghi.

## Phạm vi hiện tại

- Bài toán, phát triển ý tưởng, nghiên cứu, lập kế hoạch, hiện thực hóa, Bảng vàng, kho tri thức.
- XP, cấp độ và điểm AI là mô phỏng, lưu cùng dữ liệu của người dùng.
- Các bài toán và nội dung minh họa không phải bộ dữ liệu chính thức đầy đủ của tỉnh.
- AI, thanh toán, thẩm định và tích hợp X Apps chưa được kết nối backend thực tế.
- Không đóng gói lịch sử Git, credential, database hoặc dữ liệu người dùng đang lưu trong trình duyệt.
- Hero sử dụng ảnh minh họa do AI tạo; ảnh Vinh được giữ từ bản website hiện có. Rà soát quyền sử dụng ảnh thực trước khi phát hành rộng rãi.
