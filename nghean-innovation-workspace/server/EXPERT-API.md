# API tài khoản chuyên gia

Trạng thái: đã chốt với Operators và phiên Admin.

Mọi đường dẫn nằm sau `/api`. Yêu cầu khác `GET` cần `Origin` đúng, `Content-Type: application/json` và `user` là mã tài khoản đang hiện trên trang; lệch với cookie thì trả 409 `account_changed`. Lỗi có dạng `{"error": "mã"}`, một số lỗi kèm `field`.

## Ai được gọi gì

| Người gọi | API cán bộ | API chuyên gia | Nhận lời mời |
|---|---|---|---|
| Chưa đăng nhập | 401 | 401 | chỉ kiểm tra mã |
| Người dùng thường | 403 `staff_only` | 403 `expert_only` | được |
| Chuyên gia đã liên kết | 403 `staff_only` | được | 409 `already_expert` |
| Cán bộ | được | 403 `expert_only` | 403 `staff_account` |
| Tài khoản xem thử | 403 `demo_locked` | 403 `demo_locked` | 403 `demo_locked` |

Quyền được đọc lại từ cơ sở dữ liệu ở từng yêu cầu, nên gỡ liên kết có hiệu lực ngay với phiên đang mở. Chuyên gia được cấp quyền cán bộ thì mất liên kết.

`GET /me` và các API trả `user` có thêm `expert: "ex3"` khi tài khoản đang liên kết. Không có ô này thì không phải chuyên gia.

## Dành cho cán bộ

### `GET /expert-accounts`
```json
{"accounts": [{"expert": "ex3", "account": {"name": "…", "email": "…"}, "emailDiffers": true, "linkedAt": "ISO", "unlinkedAt": null, "invite": null},
              {"expert": "ex5", "account": null, "emailDiffers": false, "linkedAt": null, "unlinkedAt": "ISO", "invite": {"state": "pending", "createdAt": "ISO", "expiresAt": "ISO", "by": "tên cán bộ"}}]}
```
Gồm mọi chuyên gia từng được mời. `invite` là lời mời gần nhất, `state` là `pending`, `expired` hoặc `revoked`; đã nhận thì `invite` là `null`. Lời mời của người không còn là cán bộ hiện là `revoked`. `unlinkedAt` là lúc liên kết gần nhất mất đi, do cán bộ gỡ, do được cấp quyền cán bộ hoặc do xóa tài khoản; liên kết lại thì về `null`. Không bao giờ trả lại mã mời.

Liên kết mời có thể bị chuyển tiếp, nên trang cán bộ hiện tên và email tài khoản đã nhận ngay cạnh hồ sơ chuyên gia. `emailDiffers: true` khi hồ sơ có email và khác email tài khoản (không phân biệt hoa thường); trang cảnh báo rõ, không chặn. Hồ sơ chưa ghi email thì là `false`.

### `POST /expert-invites` `{user, expert}`
Trả `{token, expiresAt}`. Mã chỉ hiện ở lần này. Tạo lại thì lời mời cũ của chuyên gia đó hết hiệu lực.
Trang tự ghép liên kết: `<origin>/index.html#expert-invite/<token>`.
Lỗi: 404 `expert` (không có hồ sơ chuyên gia), 409 `expert_linked`.

### `POST /expert-invites/revoke` `{user, expert}`
Trả `{ok: true}`, kể cả khi không còn lời mời nào.

### `POST /expert-accounts/unlink` `{user, expert}`
Trả `{ok: true}`. Phiếu đã nộp giữ nguyên. Phân công chưa nộp vẫn ở trong kho để điều phối viên thu hồi. Bản nháp riêng của chuyên gia bị xóa.

Tạo, thu hồi, nhận lời mời và gỡ liên kết đều ghi một dòng nhật ký vào kho chung, nên `rev` tăng. Dòng nhật ký có `actor` là `coord` cho việc tạo, thu hồi lời mời và gỡ liên kết; là mã chuyên gia cho việc nhận lời mời và mọi thao tác của họ. `ref` là mã chuyên gia hoặc mã hồ sơ. Trang cán bộ thấy `rev` đổi thì đọc lại `GET /expert-accounts`.

### `PUT /admin-state`: thêm điều kiện
- Cán bộ không ghi thay được chuyên gia **đang có tài khoản**: không thêm, sửa hoặc bỏ phân công ở trạng thái `accepted`, `submitted`, `recused`, và không sửa phiếu. Vẫn được phân công mới (`pending`), thu hồi (`withdrawn`) phân công `pending` hoặc `accepted`, và chuyển phân công vào `rounds` khi lưu vòng.
- Phân công do API chuyên gia ghi có `via: "account"`. Các phân công này được khóa như trên cả khi đã gỡ liên kết. Trang phải giữ nguyên ô `via`. Hồ sơ đã có phân công như vậy ở trạng thái đã nhận, đã nộp hoặc đã khai báo xung đột thì không đổi được `userId`.
- Phiếu `submitted` **không có** `via` là do cán bộ nhập thay; máy chủ không cho cán bộ tự thêm hay gỡ `via`. Trang cán bộ cần ghi rõ "nhập thay" ở các phiếu này. Chuyên gia không thấy chúng là phiếu của mình.
- Không bỏ được hồ sơ chuyên gia đang có tài khoản khỏi `experts`, và mã chuyên gia không được trùng.

Vi phạm phần phân công và phiếu: 403 `expert_sheet`. Vi phạm mục cuối cùng: 400 `state`.

## Nhận lời mời (tôi làm trang này trên cổng)

Trang hiện tên và email tài khoản đang đăng nhập trước nút xác nhận, có nút đổi tài khoản. Mã mời được giữ trong `sessionStorage` của tab qua các bước đăng nhập, đăng ký, đổi tài khoản, và bị gỡ khỏi thanh địa chỉ ngay khi mở.

### `POST /expert-invites/check` `{token}`
Không cần đăng nhập và không cần `user`. Chưa đăng nhập: `{expiresAt}`. Đã đăng nhập bằng tài khoản nhận được: thêm `{expert: {name, org}}`.

### `POST /expert-invites/accept` `{user, token}`
Trả `{user}` mới. Mã dùng xong thì hủy trong cùng giao dịch.

Khai báo xung đột phải do chính người nhận làm: mọi phân công `accepted` đang mở của chuyên gia đó trở về `pending`, kể cả khi trước đó một tài khoản khác đã xác nhận, và mỗi hồ sơ có một dòng nhật ký. Phiếu `submitted` giữ nguyên. Bản nháp cán bộ nhập trước đó (`a.draft` trong kho) bị bỏ.

Lỗi chung: 400 `invite_link` cho mọi mã sai, hết hạn, đã dùng, đã thu hồi, hoặc người tạo không còn là cán bộ. Không phân biệt để không lộ thông tin. 429 `too_many`: tối đa 30 lần mỗi 15 phút theo mạng, 10 lần theo tài khoản.

## Dành cho chuyên gia

### `GET /expert/state`
```json
{"user": "…", "expert": "ex3", "rev": 12, "state": { }}
```
`state` có cùng dạng với kho của ban tổ chức (`v: 2`) để dùng lại các hàm đọc trong `admin-core.js`, nhưng chỉ có:

- `experts`: đúng một người, là chính mình. gồm `id, role, status, name, title, org, field, sectors, email, pause: {by, at, reason}`. `pause.reason` chỉ có khi tự mình tạm ngừng.
- `config`: `{weights, sla: {evaluating}, ai: false}`.
- `cases` (phân công bị thu hồi, hoặc do cán bộ khai xung đột thay, không che phiếu mình đã nộp trong cùng vòng; tự mình khai xung đột thì hồ sơ không còn hiện): hồ sơ mà phân công mới nhất của mình là `pending`, `accepted` hoặc `submitted`; và hồ sơ mình đã nộp phiếu ở vòng trước. Chỉ tính phiếu do chính tài khoản chuyên gia nộp, không tính phiếu cán bộ nhập thay. Mỗi hồ sơ có `id, code, source, problemId, status, statusAt, extraDays, author: {name, org}, cls: {sector}, evalSetup: {weights, version}, versions, assignments, rounds`, và `own: true` nếu mình là tác giả.
  - `versions`: đúng phiên bản được chấm, dạng `{n, at, data}`, có đủ nội dung. Tác giả có liệt kê tài liệu thì `data` thêm `files`, dạng `[{name, size}]`, tối đa 5: chỉ là tên và dung lượng trình duyệt khai, máy chủ không giữ tệp nào. Phiên bản chỉ được chấm ở vòng trước thì `data` chỉ có `title`. Xếp theo `n` tăng dần.
  - `assignments`: chỉ phân công mới nhất của mình, kèm `draft` và `draftAt` nếu có nháp.
  - `rounds`: giữ đúng thứ tự vòng; mỗi vòng chỉ có `{at, version, evalSetup, assignments}` và chỉ phiếu của mình.
- `problems`: bài toán mà các hồ sơ trên dẫn tới, `{id, code, status, data}` với phần công khai, không có liên hệ.
- `log: []`, `ops: []`.

Không có: email tác giả, phiếu, tên và số lượng chuyên gia khác, ghi chú nội bộ, biên bản, quyết định, yêu cầu bổ sung, gợi ý và tóm tắt AI.

### `POST /expert/action` `{user, name, id, payload}`
`name` giữ tên lệnh sẵn có. Trả `{at?, rev, state}`, `state` như trên và đã có thay đổi.

| `name` | `id` | `payload` | Điều kiện |
|---|---|---|---|
| `acceptReview` | hồ sơ | `{sheet}` | phân công `pending` |
| `recuse` | hồ sơ | `{sheet, reason}` | `pending` hoặc `accepted` |
| `saveDraft` | hồ sơ | `{sheet, base?, s_*, r_*, recommend, comment}` | `accepted` |
| `submitReview` | hồ sơ | như `saveDraft` | `accepted` |
| `pauseExpert` | chính mình | `{reason}`, từ 10 đến 500 ký tự | đang `active` |
| `resumeExpert` | chính mình | `{}` | tự mình tạm ngừng |

- `sheet` bắt buộc, là `sheetKey(c, a)` như hiện nay: `a.at + '|' + evalSetup.version`.
- `base` là `draftAt` mà trang đang dựa vào, `''` khi chưa có nháp. Bỏ trống là chủ động lưu đè.
- Bản nháp nằm ở bảng riêng, cán bộ không đọc được và `rev` không tăng. Nộp phiếu, rút, hồ sơ đổi vòng hoặc bị thu hồi thì nháp bị xóa.
- Mọi thao tác gửi lại đúng nội dung vừa lưu (mất phản hồi) đều trả thành công, không ghi hai lần. Không cần mã `op`.
- Giờ, người ghi và dòng nhật ký do máy chủ đặt. `payload` có ô lạ thì bỏ qua.
- Máy chủ kiểm lại: đủ 5 tiêu chí, điểm nguyên 0 đến 5, căn cứ và lý do từ 10 ký tự, khuyến nghị hợp lệ, mỗi ô chữ tối đa 5.000 ký tự.

Lỗi:

| Mã | Khi nào |
|---|---|
| 400 `action` | tên lệnh lạ, `payload` sai dạng, hoặc `id` không phải mã của mình ở hai lệnh tạm ngừng |
| 400 `sheet` + `field` | phiếu thiếu hoặc sai; `field` là tên ô, ví dụ `r_fit` |
| 400 `reason` | lý do quá ngắn hoặc quá dài |
| 403 `own_case` | mình là tác giả hồ sơ; chỉ được khai báo xung đột |
| 404 `case` | hồ sơ không tồn tại hoặc không được giao, không phân biệt |
| 409 `step` | phân công không ở bước phù hợp, gồm cả phiếu đã nộp |
| 409 `sheet_changed` | hồ sơ đã sang phiên bản hoặc vòng khác |
| 409 `draft_newer` | có bản nháp mới hơn `base` |

Giới hạn: 240 lần mỗi phút cho đọc, 120 lần cho ghi. Tạm ngừng và tham gia trở lại: tổng cộng 10 lần đổi mỗi giờ, quá thì 429 `too_many`; gửi lại đúng trạng thái đang có không tính.

### Ghi cùng lúc với cán bộ
Máy chủ đọc bản mới nhất, sửa đúng phần của chuyên gia rồi tăng `rev` trong một giao dịch, nên chuyên gia không gặp `state_conflict`. Cán bộ đang giữ `rev` cũ nhận 409 `state_conflict`, tải lại và chạy lại thao tác như hiện nay.

## Khi trang quản trị ở địa chỉ riêng (`STAFF_URL`)
API của cán bộ và chuyên gia chỉ có ở địa chỉ quản trị, `check` và `accept` chỉ có ở cổng; gọi nhầm địa chỉ thì nhận 404. Phiên hai nơi tách nhau. `POST /expert-invites` trả thêm `site`, là địa chỉ cổng để ghép liên kết mời.

`GET /me` ở địa chỉ quản trị có `apart: true`, ở cổng có `split: true`. Phiên quản trị mất quyền thì `/me` trả `{"user": null, "apart": true, "ended": "removed"}`, mọi đường khác trả 401. Cấp lại quyền không làm phiên đó dùng lại được. Trang gửi mã tài khoản đang mở trong `X-Account`; không khớp với phiên thì máy chủ không trả `ended`. Thiếu hoặc để trống header thì vẫn trả: trang đăng nhập cần câu này để báo lý do, và nó chưa hiện dữ liệu của ai.

Chuyên gia đăng nhập hoặc nhận lời mời ở cổng thì ở lại cổng và thấy liên kết sang trang thẩm định. Phần dưới đây là khi không đặt `STAFF_URL`.

## Vào trang thẩm định

Trên cổng, tài khoản có `expert` vào thẳng `/admin.html` ngay sau khi đăng nhập hoặc nhận lời mời. Đang làm dở việc khác trên cổng (ví dụ gửi hồ sơ của mình) thì đăng nhập xong quay lại đúng việc đó.

## Trang tĩnh

`/admin*` mở cho cán bộ và tài khoản chuyên gia đang liên kết. Các tệp này chỉ là mã, dữ liệu vẫn qua API. `admin.js` xem `me.user.expert` để vào chế độ chuyên gia. Người khác vẫn bị chuyển về trang đăng nhập.

## Cơ sở dữ liệu

Chỉ thêm bốn bảng: `expert_accounts`, `expert_invites` (chỉ lưu bản băm SHA-256), `expert_drafts`, ba bảng này xóa theo tài khoản; và `expert_unlinks` chỉ có mã chuyên gia và giờ gỡ. Bản mã trước đó bỏ qua các bảng này. Khi lùi về bản đó, chuyên gia không vào được và phần khóa phiếu ở `PUT /admin-state` không còn tác dụng. Phiếu đã nộp nằm trong kho chung nên còn nguyên khi lên lại bản mới; có test cho việc này.

Xóa tài khoản chuyên gia: mất liên kết và nháp, phiếu đã nộp được giữ, nhật ký thay tên tài khoản bằng "Tài khoản đã xóa". Hồ sơ chuyên gia do cán bộ nhập vẫn còn trong danh sách.
