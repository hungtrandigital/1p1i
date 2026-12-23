# Vận hành backend mới ở dev

Bộ này chạy `../../backend/` cạnh bản dev đang dùng. Chưa có gì trên máy chủ cho tới khi PR được duyệt.

| | Bản dev đang dùng | Backend mới |
|---|---|---|
| Thư mục | `~/apps/1p1i-dev` | `~/apps/1p1i-dev-api` |
| Cổng máy chủ (cổng, quản trị) | 18172, 18173 | 18182, 18183 khi thử; mỗi địa chỉ sang 18172, 18173 khi được chuyển |
| Lệnh | `deploy/deploy.sh dev` | `deploy/backend/backend.sh dev <lệnh>` |

## Lệnh

| Lệnh | Việc |
|---|---|
| `init` | Dựng thư mục, sinh mật khẩu ngay trên máy chủ, mở PostgreSQL trống. Chạy lại thì giữ nguyên |
| `deploy [commit]` | Chạy test, dựng ảnh từ đúng commit, dừng hai tiến trình, sao lưu, migration, đổi bản, kiểm. Hỏng ở bước nào sau sao lưu thì tự trả lại cả bản cũ lẫn dữ liệu |
| `deploy --rollback <commit>` | Về bản cũ hơn. Bị từ chối nếu cơ sở dữ liệu đã có migration mà bản đó không biết; khi đó dùng `restore` |
| `backup`, `restore <tên>` | Sao lưu tay; khôi phục cả cơ sở dữ liệu, tệp và bản mã của lúc đó |
| `check`, `status` | Kiểm, không đổi gì; xem tình trạng, bản sao lưu, volume cũ |
| `run scripts/<tệp>.ts …` | Lệnh một lần: dữ liệu mẫu (`sample.ts load`), cán bộ đầu tiên (`staff-account.ts`) |
| `scan on`, `scan off` | ClamAV ở `clamav:3310`, chỉ tiến trình cán bộ nối được. Mặc định tắt |
| `switch staff`, `switch portal` | Đưa một địa chỉ `dev-` sang bản này, gián đoạn vài giây, không đổi Cloudflare. Địa chỉ kia giữ nguyên. Bị từ chối khi bản này chưa có trang cho địa chỉ đó |
| `switch-back staff`, `switch-back portal` | Trả riêng địa chỉ đó về bản cũ |

Mỗi lần deploy, API ngừng một lúc ngắn, vì hai tiến trình dừng trước khi sao lưu để không mất dữ liệu ghi giữa chừng. Trang vẫn mở được và API trả 503 với lời nhắn thử lại.

## Lớp web

Cloudflare → cloudflared → nginx (`web/`) → tiến trình. nginx là container duy nhất mở cổng, và chỉ trên 127.0.0.1.

- Mỗi địa chỉ một cổng và một thư mục trang: quản trị là bản build của `staff/`, làm trong Docker từ `package-lock.json`. Trang của cổng còn trống cho tới khi giao diện nối xong. Chỉ `/api/v1/` và `/healthz` được chuyển tới tiến trình của đúng địa chỉ đó; tên miền lạ nhận 421.
- `http` sang `https` bằng 302, giữ đường dẫn và query; gửi dữ liệu qua `http` nhận 403 `origin_refused`; `/healthz` không chuyển. HSTS một ngày, `NOINDEX=1` trong `.env` chặn công cụ tìm kiếm, cùng CSP, nosniff, chặn nhúng khung, Referrer-Policy.
- **Địa chỉ người dùng.** Người dùng tự viết được phần đầu `X-Forwarded-For`, còn Cloudflare luôn nối địa chỉ thật vào cuối (đo ngày 2026-12-22). nginx chỉ tin kết nối từ tunnel, lấy phần cuối, rồi ghi đè thành một địa chỉ. `TRUST_PROXY` đếm số địa chỉ cuối do proxy của mình ghi, nên ở đây là 1; đổi nginx sang nối thêm thì phải là 2. Đặt thêm proxy trước nginx cũng phải xem lại chỗ này, vì giới hạn đăng nhập sai tính theo địa chỉ.
- **Ai gọi thẳng được tiến trình thì tự khai được địa chỉ và vượt giới hạn đăng nhập.** Vì vậy mỗi tiến trình chỉ nghe ở một địa chỉ cố định trên mạng riêng nối nó với nginx; PostgreSQL, ClamAV và container chạy lệnh một lần không gọi tới được. ClamAV có mạng `scan` riêng với tiến trình cán bộ và đường tải mẫu virus riêng. `check` so địa chỉ đang nghe, mọi cổng mở trên máy chủ và thành viên từng mạng; khác thiết kế là báo lỗi. Người đã vào được máy chủ vẫn gọi thẳng được địa chỉ container.
- Tệp gửi lên đi thẳng tới tiến trình, tối đa 20 MB như `MAX_FILE` của backend. Đổi một bên thì đổi cả hai.
- nginx không ghi log truy cập; tiến trình đã ghi một dòng mỗi yêu cầu API, không có IP.

## Trên máy chủ

- `.env`: địa chỉ, cổng, bản đang chạy, tên volume. `secrets/`: mỗi tiến trình một tệp, chỉ chứa mật khẩu của nó.
- `config/common.env` có sẵn `APP_ENV=dev`. Biến riêng của tiến trình cán bộ đặt trong `config/staff.env`: `MAIL_MODE=outbox` để ghi thư ra hộp thư thử, `STAFF_MFA=off` để bỏ đăng nhập hai lớp. `STAFF_MFA=off` làm trang quản trị trên Internet chỉ còn một lớp mật khẩu, nên `init` không tự đặt. Sửa xong chạy `docker compose up -d` trong thư mục.
- **Thứ tự lần đầu**: `deploy`, rồi `run scripts/staff-account.ts …` cho người thật, rồi mới `run scripts/sample.ts load`. Lệnh tạo cán bộ từ chối khi đã có cán bộ đang hoạt động, kể cả tài khoản mẫu. `deploy` không tự chạy hai lệnh này. Không đặt người thật vào đơn vị mẫu, vì sẽ không xóa được dữ liệu mẫu.
- `private/`: tệp mật khẩu do lệnh `run` ghi ra. Giao cho người dùng rồi xóa.
- Thư mục hộp thư thử: volume gắn ở `/data/outbox`, chỉ tiến trình cán bộ có.
- `backups/`: mỗi bản có cơ sở dữ liệu, tệp, số dòng từng bảng và mã băm. Bản quá 14 ngày bị xóa ở lần sao lưu hoặc deploy kế tiếp, luôn giữ 5 bản mới nhất. Bản sao lưu chứa dữ liệu cá nhân và nằm cùng ổ đĩa với dữ liệu thật.
- Mỗi lần khôi phục tạo cụm PostgreSQL và kho tệp mới; volume cũ giữ nguyên và hiện ở `status`. Volume cũ cũng chứa dữ liệu cá nhân: kiểm xong thì xóa tay bằng `docker volume rm`.
- Giới hạn: PostgreSQL 1 GB RAM và 2 CPU, mỗi tiến trình 512 MB và 1 CPU, nginx 128 MB, ClamAV 3 GB và 1 CPU.
- Mạng `10.251.7.0/25`, khai sẵn vì máy chủ gần hết dải mạng mặc định của Docker. Cơ sở dữ liệu và tiến trình cổng không mở cổng, không ra được Internet, và cổng không gọi thẳng được tiến trình cán bộ.

## Khi chuyển từng địa chỉ

Địa chỉ quản trị chuyển trước. Trong lúc cổng còn ở bản cũ, hồ sơ gửi từ cổng nằm trong cơ sở dữ liệu cũ và không hiện ở trang quản trị mới. Tài khoản và dữ liệu hai bên tách hẳn.

`deploy.sh dev` của bản cũ biết địa chỉ nào đã chuyển: chuyển quản trị rồi thì nó vẫn deploy và kiểm cổng cũ; chuyển cả cổng thì nó từ chối chạy.

## Diễn tập

`rehearse.sh` dựng một máy chủ giả bằng Docker trên máy này rồi chạy đúng các lệnh ở trên, từ trống tới khôi phục sang máy mới. Chạy lại mỗi khi sửa thư mục này. `WITH="ref ref" rehearse.sh` gộp thêm nhánh chưa vào `main`.
