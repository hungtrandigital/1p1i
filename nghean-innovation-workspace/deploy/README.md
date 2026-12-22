# Làm việc và deploy staging

Mã đi theo một đường: nhánh riêng → PR → `main` trên GitHub → staging. Không sửa trong thư mục gốc của repo và không chép tay lên máy chủ.

## Mỗi phiên làm một nhánh ngắn

Mỗi phiên có worktree riêng: `.claude/worktrees/ui`, `.claude/worktrees/admin`, `.claude/worktrees/content`.

```bash
cd F:/Projects/1p1i/.claude/worktrees/ui
git fetch origin
git switch -c ui/<việc> origin/main      # bắt đầu một việc mới
# sửa mã, rồi:
git add <các file của việc này>
git commit
git fetch origin && git rebase origin/main
(cd nghean-innovation-workspace && node --test)
git push -u origin HEAD                  # sau khi rebase nhánh đã push: git push --force-with-lease
gh pr create --base main --fill
```

Gửi số PR cho phiên DevOps. PR xung đột thì phiên mở PR tự rebase và xử lý.

- Không tăng `?v=` bằng tay. Script deploy ghi mã commit vào mọi liên kết `?v=`.
- Ghi changelog ngay trong nhánh. Nếu hai nhánh cùng thêm dòng, giữ cả hai khi rebase.
- Không dùng `git stash` trần: các worktree dùng chung một ngăn stash.
- PR đổi cơ sở dữ liệu hoặc phân quyền phải ghi rõ trong mô tả và chờ rà soát.

## Deploy (phiên DevOps)

```bash
gh pr merge <số> --squash --delete-branch
nghean-innovation-workspace/deploy/staging.sh
```

Script lấy mã từ commit trên `origin/main`, chạy `node --test`, sao lưu `dist`, `server`, `compose.yaml` và cơ sở dữ liệu, chép lên, chỉ khởi động lại khi `server/` hoặc `compose.yaml` đổi, rồi so từng file trên trang thật. Máy chủ mới không chạy được thì script tự trả lại bản cũ.

- Bản đang chạy: file `DEPLOYED` trong thư mục ứng dụng trên máy chủ.
- Máy chạy script cần khóa SSH và `git config staging.ssh <user@host>`. Địa chỉ máy chủ không ghi trong repo.

## Tài khoản xem thử trên staging

`DEMO_EMAIL` và `DEMO_PASSWORD` nằm trong file `.env` ở thư mục ứng dụng trên máy chủ (quyền 600), không nằm trong repo. Script deploy không đọc hay ghi file này. Sửa `.env` xong thì chạy `docker compose up -d`.

Đặt hai biến là công khai một tài khoản vào được trang quản trị cho bất kỳ ai có link.

Máy chủ chỉ chặn tài khoản này khi `DEMO_EMAIL` còn đặt. Gỡ biến trước thì nó thành tài khoản cán bộ thường, với mật khẩu ai cũng biết.

**Bắt buộc trước khi đưa PR 16 và PR 24 lên staging**, vì từ lúc đó trang quản trị hiện hồ sơ và email thật của người gửi. Làm đúng thứ tự, trong thư mục ứng dụng trên máy chủ:

```bash
cli() { docker compose exec -T web node --disable-warning=ExperimentalWarning server/cli.js "$@" </dev/null; }
cli staff <email> off      # 1. gỡ quyền cán bộ, có hiệu lực ngay với cả phiên đang mở
cli reset <email>          # 2. chủ tài khoản mở liên kết, đặt mật khẩu mới; mọi phiên cũ bị đăng xuất
```

3. Xóa hai biến khỏi `.env` rồi chạy `docker compose up -d`.
4. Kiểm tra nội dung người xem gửi thử, **trước khi deploy PR 24**, vì nội dung còn lại sẽ vào bảng nhận hồ sơ thật. Từ PR 29 tài khoản này chỉ đọc nên thường không có gì. Chủ tài khoản đăng nhập xem lại; chỉ có ý tưởng của mình thì bỏ qua bước này. Nếu có nội dung lạ, cách chắc chắn sạch là xóa tài khoản rồi đăng ký lại. Đây là xóa vĩnh viễn: phải hỏi chủ dự án trước và để họ chép lại ý tưởng muốn giữ. Bước này đi sau bước 3 vì máy chủ không cho lưu hay xóa khi `DEMO_EMAIL` còn đặt.
5. Kiểm tra: `/api/demo-login` trả `{}`, mật khẩu cũ không đăng nhập được, và `cli users` ghi `staff` là 0 cho tài khoản này.

Chỉ cấp lại quyền cán bộ khi chủ dự án yêu cầu và cả năm bước đã xong.

## Quay lại bản cũ

```bash
nghean-innovation-workspace/deploy/staging.sh --rollback <commit>
```

**Lệnh này chỉ đổi mã, không đổi cơ sở dữ liệu.** Tài khoản và dữ liệu tạo sau lần deploy đó vẫn còn. Khi máy chủ mới không chạy được, script tự trả lại mã cũ và cũng không đụng tới dữ liệu.

### Khi bản mới đã đổi cấu trúc cơ sở dữ liệu

- PR đổi cấu trúc chỉ nên thêm bảng hoặc cột có giá trị mặc định, để mã cũ vẫn đọc và ghi được. Mô tả PR phải ghi mã của commit ngay trước đó có chạy được với cấu trúc mới không, và đã thử chưa.
- Chạy được: chỉ quay lại mã. Để nguyên cột và bảng mới.
- Không chạy được (đã xóa, đổi tên hoặc đổi nghĩa cột): sửa tiếp bằng một PR mới nếu có thể. Nếu buộc phải quay lại thì quay lại mã rồi khôi phục cơ sở dữ liệu như dưới đây.

### Khôi phục cơ sở dữ liệu

Mọi thứ người dùng ghi sau thời điểm sao lưu sẽ mất, và thiết bị đang mở có thể gửi lại bản dữ liệu của nó. Hỏi chủ dự án trước khi làm. Chạy trong thư mục ứng dụng trên máy chủ:

```bash
b=backups/<thư mục sao lưu>
old=data/before-restore-$(date +%Y%m%d-%H%M%S)
docker compose stop web
mkdir -m 700 "$old" && mv data/innovationworks.db* "$old/"     # giữ bản hiện tại, gồm cả -wal và -shm
install -m 600 "$b/innovationworks.db" data/innovationworks.db
docker compose start web
```

Kiểm tra `/healthz` và đăng nhập thử. Chưa xóa `data/before-restore-*` cho tới khi chắc chắn không cần nữa.

### Đã diễn tập ngày 22/12/2026

- Tự trả bản cũ: đưa một máy chủ cố ý hỏng vào thư mục và container tạm. Script trả lại bản cũ, tài khoản cũ đăng nhập được.
- Khôi phục cơ sở dữ liệu: cũng ở container tạm. Tài khoản tạo trước lúc sao lưu còn, tài khoản tạo sau đó mất, đăng ký mới được.
- `--rollback` trên staging: quay về commit trước rồi đưa lại bản mới nhất.
- Chưa thử: quay lại qua một lần đổi cấu trúc cơ sở dữ liệu.
