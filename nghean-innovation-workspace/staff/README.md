# Giao diện cán bộ và chuyên gia

Giao diện mới, dùng API của [../backend](../backend/README.md). Trang quản trị trong `../dist/` vẫn là trang đang chạy trên staging và không bị thay đổi.

Bước 1 đã có: đăng nhập hai lớp, phiên, đăng xuất, danh sách hồ sơ, nhập hồ sơ trực tiếp và một hồ sơ đi hết từ tiếp nhận tới theo dõi sau kết quả. Bước 2 đã có: trang riêng cho chuyên gia, danh sách chuyên gia, tạo tài khoản và cấp lại mật khẩu, sửa liên hệ hỗ trợ trong Cài đặt. Bước 3 đã có: mở liên kết từ thư (nhận lời mời, đặt lại mật khẩu), quên mật khẩu, thông báo. Chưa có: bài toán, đơn vị, tài khoản cán bộ, báo cáo, nhật ký hệ thống, chuyên gia tự đổi mật khẩu.

Cần Node 24.12 trở lên.

```bash
npm ci --ignore-scripts          # chạy ở cả ../backend
npm run mock --prefix ../backend # API giả, 127.0.0.1:8290
npm run dev                      # http://localhost:5173
```

Đăng nhập bằng `dieuphoi@example.test`, `thamquyen@example.test`, `haivaitro@example.test` hoặc tài khoản khác trong README của backend, mật khẩu và mã sáu số bất kỳ.

```bash
npm run check && npm test   # kiểu dữ liệu và phần luật, không cần trình duyệt
npm run e2e                 # Chrome có sẵn trên máy, 1440 và 375 px, tự bật API giả ở cổng riêng
npm run api                 # sinh lại kiểu dữ liệu khi hợp đồng đổi
```

Tên tệp test là `*.spec.ts` và `*.e2e.ts`, không phải `*.test.ts`, vì `node --test` ở thư mục cha chạy lúc deploy mà không cài thư viện ở đây.

## Cách tổ chức

- `src/rules`: luật không đụng tới React hay DOM, có test riêng.
- `src/api`: kiểu dữ liệu sinh từ OpenAPI và hàm gọi máy chủ. Tên trạng thái, danh mục, tên quyền đọc thẳng từ `../backend/contracts`.
- `src/ui`, `src/pages`: mảnh dùng chung và các trang. `case-commands.ts` khai mọi lệnh trên hồ sơ; nút nào hiện là do `actions` và `permissions` máy chủ trả về.
- Kiểu dáng lấy từ `../dist/admin.css`, chuyển động logo từ `../dist/logo.js`; `src/styles/app.css` chỉ có phần thêm. Sửa hai tệp đó là đổi cả trang này.

## Đưa lên máy chủ

- **Build**: `npm ci --ignore-scripts && npm run build` trong thư mục này. Cần có sẵn `../backend/contracts` và `../dist` lúc build; không cần thư viện của backend, không cần biến môi trường.
- **Thư mục ra**: `build/`. Mọi tệp trong `build/assets/` có mã băm trong tên, để bộ nhớ đệm lâu được. Chỉ `index.html` là không, nên gửi kèm `Cache-Control: no-store`.
- **Đường dẫn**: trang dùng phần sau dấu `#`, nên chỉ cần trả `index.html` ở `/`; trả thêm cho đường dẫn lạ cũng được. `/api/v1` chuyển nguyên vẹn vào backend, giữ `Host`. Trang gọi API ở chính địa chỉ đang mở, tin nhắn gửi chuyên gia cũng lấy địa chỉ đó.
- **CSP** đúng bằng hằng `CSP` trong `vite.config.ts`, không cần `unsafe-inline`:

  ```text
  default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
  ```

  `vite preview` chỉ để thử; khi triển khai, proxy phải tự đặt. Gửi thêm `Referrer-Policy: no-referrer` và `X-Content-Type-Options: nosniff`.

## Quy ước cần giữ

- **Chữ đang gõ** nằm trong `Drafts`, trong bộ nhớ của tab, không ghi xuống máy. Còn nguyên khi mất mạng, hết phiên, hay mục bị người khác sửa. Chỉ trả lại cho đúng tài khoản đã gõ. Mục đã sang bước khác thì chữ hiện ra để chép lại.
- **Gửi lại**: lỗi chưa rõ kết quả thì lần bấm sau dùng đúng khóa, nội dung và `version` cũ. Sửa chữ thì là lần gửi mới.
- **Rời tab** thì che ngay, quay lại phải hỏi được `/me` mới hiện. Đăng xuất thì mọi tab bỏ dữ liệu.
- **Người khác sửa trước**: tải bản mới, ô chưa đụng tới thì theo bản mới, ô cả hai cùng sửa thì giữ chữ đang gõ và nói rõ. Không bao giờ lặng lẽ gửi theo version mới nhất.
- **Ký đúng thứ đang thấy**: lập, trả lại biên bản, quyết định và nộp phiếu đều gửi mã của biên bản, các phiếu hay phiên bản hồ sơ đang hiện (`basis` trong `Command`). Không lấy mã mới lúc bấm nút. Máy chủ báo đã khác thì tải lại và phải xác nhận lại.
- **Ai được làm gì** do máy chủ trả lời. Trang không tự chặn người lập biên bản quyết định; quy tắc đó là một cài đặt ở máy chủ.
- **Trang chuyên gia** (`src/pages/work.tsx`) dành cho người ít dùng web: mỗi màn hình một việc, chữ to, không thanh điều hướng, một việc thì vào thẳng. Phiếu tự lưu lên máy chủ (`src/rules/sheet.ts`), nên đổi máy vẫn vào đúng câu đang dở. Hai máy trả lời khác nhau cùng một câu thì dừng lưu và hỏi giữ câu nào. Ô xác nhận trước khi nộp gắn với đúng nội dung đang hiện; phiếu đổi thì phải xác nhận lại. Thêm gì vào đây thì phải bớt được việc cho họ. Xưng hô trang trọng: câu không có đại từ, cần gọi thì dùng “Quý chuyên gia”, không gọi “bạn”.
- **Mật khẩu cấp cho chuyên gia** chỉ nằm trong hộp thoại đang mở, không vào `Drafts` và không ghi xuống máy. Đóng là hết, chỉ cấp lại được. Mất câu trả lời khi tạo thì cũng phải cấp lại.
- **Đổi người trên cùng một máy**: chủ động đăng xuất hoặc người khác vào thì về trang đầu. Mọi lệnh và lượt tự lưu của người trước phải dừng, kiểm `session.account` ngay trước khi gửi.
- **Mã trong liên kết thư** (`../backend/contracts/links.ts`) chỉ giữ trong bộ nhớ, xóa khỏi thanh địa chỉ trước khi trang vẽ, và gửi không kèm `X-Account`, vì máy có thể đang mở tài khoản của người khác. Trình duyệt vẫn gửi cookie phiên (cùng nguồn), nên máy chủ không được dùng phiên đó cho hai lệnh này.
- **Ô một dòng** đổi tab và xuống dòng thành dấu cách khi dán (`oneLine`), bỏ hẳn ký tự vô hình khi gửi (`visible`), vì máy chủ không nhận. Đoạn văn thì bỏ ký tự ép chiều và đưa về NFC (`plain`); mọi chỗ so chữ đã gõ với bản đọc lại phải dùng `plain`, nếu không phiếu của chuyên gia sẽ lưu lặp. Đừng bỏ trong lúc gõ: có bộ gõ tiếng Việt dùng tạm ký tự đó.
- **CSP** dự định nằm trong `vite.config.ts`: không script hay kiểu dáng chèn trong trang, không gọi ra ngoài. `npm run preview` và Playwright chạy với bộ này. Máy chủ thật cần gửi cùng bộ header: DevOps chép nguyên văn hằng này ở hai nơi (`web/nginx.conf` và `PAGE_CSP` trong `server.sh`), nên đổi ở đây thì phải báo họ. Không thêm `unsafe-inline`.
