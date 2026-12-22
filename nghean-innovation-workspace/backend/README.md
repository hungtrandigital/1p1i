# Backend mới

Thiết kế: [DESIGN.md](DESIGN.md), đang chờ kiểm lại phần sửa. Hiện có khung HTTP, hợp đồng từng route, OpenAPI, bảng quyền, máy trạng thái và API giả bên cán bộ; chưa có migration và máy chủ thật chưa chạy được thành tiến trình. Staging vẫn dùng `../server/`.

Cần Node 24.12 trở lên và Docker. Node chạy thẳng TypeScript, không có bước build.

```bash
npm ci --ignore-scripts
npm run setup                # tạo .env với mật khẩu ngẫu nhiên
docker compose up -d --wait  # PostgreSQL 18 ở 127.0.0.1:15437
npm run check && npm test
```

File test đặt tên `*.spec.ts`, không phải `*.test.ts`: `deploy/staging.sh` chạy `node --test` ở thư mục cha, nơi không cài thư viện của backend, nên `*.test.ts` sẽ làm hỏng lần deploy staging.

## Hợp đồng

- Route, schema vào ra và quyền: [contracts/portal.ts](contracts/portal.ts), [contracts/staff.ts](contracts/staff.ts). Bản OpenAPI đã khóa nằm cạnh đó (`*.openapi.json`).
- Đổi hợp đồng thì chạy `npm run openapi` và commit cả tệp sinh ra; test báo lỗi nếu hai bên lệch nhau.

## API giả cho giao diện cán bộ và chuyên gia

```bash
npm run mock   # http://127.0.0.1:8290, không cần Docker hay .env
```

- Chạy trên đúng khung và hợp đồng của máy chủ thật: quyền, phạm vi đơn vị, bước, `version`, `Idempotency-Key`, phân trang. Dữ liệu hư cấu, nằm trong bộ nhớ, tắt là mất.
- Đăng nhập bằng mật khẩu bất kỳ, mã hai lớp là sáu số bất kỳ. Tài khoản `@example.test`: `dieuphoi`, `thamquyen`, `haivaitro` (điều phối và thẩm quyền), `donvikhac` (chỉ thấy đơn vị mình), `kythuat`, `chuacai2lop`, `chuyengia1` đến `chuyengia4`.
- Giao diện gọi `/api` cùng địa chỉ với mình: để máy chủ dev của giao diện chuyển tiếp `/api` sang cổng 8290 và **giữ nguyên Host**. Mặc định giao diện ở `http://localhost:5173`; khác thì đặt `STAFF_URL`. Cổng của API giả đặt bằng `PORT`.
- Lệnh ghi cần `Origin` đúng (trình duyệt tự gửi), `X-Account` là `id` từ `GET /me`, và `Idempotency-Key` với các lệnh hợp đồng có đánh dấu.
- Cookie có `Secure`: dùng Chrome, Edge hoặc Firefox với `localhost`; Safari không nhận.
- Chưa giả lập: email, quét tệp, nội dung tệp thật, chặn hồ sơ của chính mình, thời hạn phiên. Chưa có API giả cho cổng tác giả.
