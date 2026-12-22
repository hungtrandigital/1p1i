# Backend mới

Thiết kế: [DESIGN.md](DESIGN.md), đang chờ review. Hiện có khung HTTP, hợp đồng dạng dữ liệu, bảng quyền và máy trạng thái; chưa có migration và chưa chạy được thành tiến trình. Staging vẫn dùng `../server/`.

Cần Node 24.12 trở lên và Docker. Node chạy thẳng TypeScript, không có bước build.

```bash
npm ci --ignore-scripts
npm run setup                # tạo .env với mật khẩu ngẫu nhiên
docker compose up -d --wait  # PostgreSQL 18 ở 127.0.0.1:15437
npm run check && npm test
```

File test đặt tên `*.spec.ts`, không phải `*.test.ts`: `deploy/staging.sh` chạy `node --test` ở thư mục cha, nơi không cài thư viện của backend, nên `*.test.ts` sẽ làm hỏng lần deploy staging.
