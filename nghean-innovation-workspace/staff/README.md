# Giao diện cán bộ và chuyên gia

Giao diện mới, dùng API của [../backend](../backend/README.md). Trang quản trị trong `../dist/` vẫn là trang đang chạy trên staging và không bị thay đổi.

Bước 1 đã có: đăng nhập hai lớp, phiên, đăng xuất, danh sách hồ sơ, nhập hồ sơ trực tiếp và một hồ sơ đi hết từ tiếp nhận tới theo dõi sau kết quả. Chưa có: nhận lời mời và đặt lại mật khẩu, màn hình chuyên gia, bài toán, danh sách chuyên gia, đơn vị, tài khoản, cài đặt, báo cáo, thông báo, nhật ký hệ thống.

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

## Quy ước cần giữ

- **Chữ đang gõ** nằm trong `Drafts`, trong bộ nhớ của tab, không ghi xuống máy. Còn nguyên khi mất mạng, hết phiên, hay mục bị người khác sửa. Chỉ trả lại cho đúng tài khoản đã gõ. Mục đã sang bước khác thì chữ hiện ra để chép lại.
- **Gửi lại**: lỗi chưa rõ kết quả thì lần bấm sau dùng đúng khóa, nội dung và `version` cũ. Sửa chữ thì là lần gửi mới.
- **Rời tab** thì che ngay, quay lại phải hỏi được `/me` mới hiện. Đăng xuất thì mọi tab bỏ dữ liệu.
- **Người khác sửa trước**: tải bản mới, ô chưa đụng tới thì theo bản mới, ô cả hai cùng sửa thì giữ chữ đang gõ và nói rõ. Không bao giờ lặng lẽ gửi theo version mới nhất.
- **Ai được làm gì** do máy chủ trả lời. Trang không tự chặn người lập biên bản quyết định; quy tắc đó là một cài đặt ở máy chủ.
- **CSP** dự định nằm trong `vite.config.ts`: không script hay kiểu dáng chèn trong trang, không gọi ra ngoài. `npm run preview` và Playwright chạy với bộ này. Máy chủ thật cần gửi cùng bộ header.
