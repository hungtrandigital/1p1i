# Vận hành backend mới ở dev

Bộ này chạy `../../backend/` cạnh bản dev đang dùng. Chưa có gì trên máy chủ cho tới khi PR được duyệt.

| | Bản dev đang dùng | Backend mới |
|---|---|---|
| Thư mục | `~/apps/1p1i-dev` | `~/apps/1p1i-dev-api` |
| Cổng máy chủ (cổng, quản trị) | 18172, 18173 | 18182, 18183 khi thử; 18172, 18173 sau khi chuyển |
| Lệnh | `deploy/deploy.sh dev` | `deploy/backend/backend.sh dev <lệnh>` |

## Lệnh

| Lệnh | Việc |
|---|---|
| `init` | Dựng thư mục, sinh mật khẩu ngay trên máy chủ, mở PostgreSQL trống. Chạy lại thì giữ nguyên |
| `deploy [commit]` | Chạy test, dựng ảnh từ đúng commit, dừng hai tiến trình, sao lưu, migration, đổi bản, kiểm. Hỏng ở bước nào sau sao lưu thì tự trả lại cả bản cũ lẫn dữ liệu |
| `deploy --rollback <commit>` | Về bản cũ hơn. Bị từ chối nếu cơ sở dữ liệu đã có migration mà bản đó không biết; khi đó dùng `restore` |
| `backup`, `restore <tên>` | Sao lưu tay; khôi phục cả cơ sở dữ liệu, tệp và bản mã của lúc đó |
| `check`, `status` | Kiểm, không đổi gì; xem tình trạng, bản sao lưu, volume cũ |
| `run scripts/<tệp>.ts …` | Lệnh một lần bằng tài khoản chủ bảng: dữ liệu mẫu, tạo cán bộ đầu tiên |
| `scan on`, `scan off` | ClamAV ở `clamav:3310`, chỉ tiến trình cán bộ nối được. Mặc định tắt |
| `switch`, `switch-back` | Đưa hai tên miền `dev-` sang bản này hoặc trả lại, gián đoạn vài chục giây. Không đổi Cloudflare |

Mỗi lần deploy có gián đoạn ngắn, vì hai tiến trình dừng trước khi sao lưu để không mất dữ liệu ghi giữa chừng.

## Trên máy chủ

- `.env`: địa chỉ, cổng, ảnh, tên volume. `secrets/`: mỗi tiến trình một tệp, chỉ chứa mật khẩu của nó. `config/portal.env`, `config/staff.env`, `config/tool.env`: biến thêm, không bắt buộc, ví dụ `STAFF_MFA`; sửa xong thì chạy `docker compose up -d` trong thư mục. Dữ liệu mẫu cần `APP_ENV=dev` trong `config/tool.env`.
- `private/`: tệp mật khẩu do lệnh `run` ghi ra. Giao cho người dùng rồi xóa.
- Thư mục hộp thư thử: volume gắn ở `/data/outbox`, chỉ tiến trình cán bộ có.
- `backups/`: mỗi bản có cơ sở dữ liệu, tệp, số dòng từng bảng và mã băm. Bản quá 14 ngày bị xóa ở lần sao lưu hoặc deploy kế tiếp, luôn giữ 5 bản mới nhất. Bản sao lưu chứa dữ liệu cá nhân và nằm cùng ổ đĩa với dữ liệu thật.
- Mỗi lần khôi phục tạo cụm PostgreSQL và kho tệp mới; volume cũ giữ nguyên và hiện ở `status`. Volume cũ cũng chứa dữ liệu cá nhân: kiểm xong thì xóa tay bằng `docker volume rm`.
- Giới hạn: PostgreSQL 1 GB RAM và 2 CPU, mỗi tiến trình 512 MB và 1 CPU, ClamAV 3 GB và 1 CPU.
- Mạng `10.251.7.0/26`, khai sẵn vì máy chủ gần hết dải mạng mặc định của Docker. Cơ sở dữ liệu không mở cổng và không ra được Internet.

## Trước khi chuyển tên miền

Backend mới chỉ có `/api/v1` và `/healthz`. Nó chưa phục vụ trang HTML, chưa chuyển http sang https, chưa gửi `Strict-Transport-Security` và `X-Robots-Tag`. Chuyển lúc này thì hai địa chỉ `dev-` mất giao diện. Cần có giao diện mới và ba phần đó trước.

Sau khi chuyển, `deploy.sh dev` của bản cũ từ chối chạy cho tới khi `switch-back`.

## Diễn tập

`rehearse.sh` dựng một máy chủ giả bằng Docker trên máy này rồi chạy đúng các lệnh ở trên, từ trống tới khôi phục sang máy mới. Chạy lại mỗi khi sửa thư mục này.
