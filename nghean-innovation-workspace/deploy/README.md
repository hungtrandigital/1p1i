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

- `deploy/staging.sh --try` mở thử máy chủ với `.env` hiện tại trong một container tạm, cơ sở dữ liệu trống. Dùng sau khi sửa `.env`, trước `docker compose up -d`. Mỗi lần deploy cũng tự chạy bước này với bản mới.
- `deploy/staging.sh --check` chỉ so trang thật với bản đang chạy, không đổi gì. Dùng sau `docker compose up -d`.

## Địa chỉ của trang

Ba biến trong `.env`, dạng `https://ten-mien`, không có `/` cuối. Cùng container, cùng cơ sở dữ liệu.

| Biến | Nghĩa | Để trống |
|---|---|---|
| `SITE_URL` | Cổng. Lệnh tạo liên kết đặt lại mật khẩu cũng dùng địa chỉ này. | `https://stg-1p1ip.prismate.online` |
| `STAFF_URL` | Trang quản trị và chuyên gia | Nằm chung với cổng |
| `OLD_SITE_URL` | Địa chỉ cổng trước đây, chuyển hướng 302 sang `SITE_URL`, giữ đường dẫn | Không chuyển hướng |

### Đổi địa chỉ

Đổi cả ba trong một lần để mọi người chỉ đăng nhập lại một lần. Ví dụ dưới dùng `dev-1p1i` cho cổng và `dev-admin-1p1i` cho trang quản trị.

1. Deploy bản máy chủ đã hiểu cả ba biến, chưa sửa `.env`. Người dùng không thấy gì đổi.
2. Trên Cloudflare, trong tunnel đang phục vụ cổng, thêm hai public hostname trỏ tới đúng dịch vụ của cổng (`http://127.0.0.1:18171`), không đặt HTTP Host Header: máy chủ phân biệt các địa chỉ bằng Host. Giữ hostname cũ.
3. Kiểm chứng chỉ và Host của từng tên mới. Lúc này tên mới còn hiện y như cổng. Cả hai lệnh phải trả 200; lệnh thứ hai trả 403 nghĩa là Host bị đổi trên đường đi.

   ```bash
   for u in https://dev-1p1i.prismate.online https://dev-admin-1p1i.prismate.online; do
     curl -s -o /dev/null -w "$u %{http_code}\n" "$u/healthz"
     curl -s -o /dev/null -w "$u %{http_code}\n" -H "Origin: $u" -H 'Content-Type: application/json' -d '{}' "$u/api/logout"
   done
   ```

4. Nhờ cán bộ lưu việc, mở trang admin ở địa chỉ cũ và bấm nút tải dữ liệu nếu trang có hiện, rồi đóng các tab đó. Dữ liệu lưu trong trình duyệt không theo sang địa chỉ mới. Báo mọi người sẽ phải đăng nhập lại.
5. Thêm ba biến vào `.env` rồi mở thử. Chưa đạt thì **không** chạy `up -d`: máy chủ từ chối khởi động với giá trị sai, và cả cổng cũng ngừng.

   ```bash
   new="SITE_URL=https://dev-1p1i.prismate.online STAFF_URL=https://dev-admin-1p1i.prismate.online OLD_SITE_URL=https://stg-1p1ip.prismate.online"
   deploy/staging.sh --try $new
   ```

6. Trong thư mục ứng dụng trên máy chủ, chạy `docker compose up -d` (`restart` không nạp lại `.env`) và xem `docker compose ps`. Rồi chạy `deploy/staging.sh --check $new`: lệnh báo lỗi nếu container không nhận đúng ba giá trị đó.

### Quay về địa chỉ cũ

```bash
old="SITE_URL=https://stg-1p1ip.prismate.online STAFF_URL= OLD_SITE_URL="
# xóa ba biến khỏi .env, rồi:
deploy/staging.sh --try $old
# trên máy chủ: docker compose up -d
deploy/staging.sh --check $old
```

Phiên ở địa chỉ cũ còn hạn thì dùng lại được. Hai tên mới lại hiện y như cổng, nên link đã gửi vẫn mở được.

**Quay về địa chỉ cũ trước, rồi mới `--rollback` về bản không đọc `SITE_URL` từ `.env`** (`dff68ca` trở về trước). Script dừng nếu lượt deploy hoặc rollback làm đổi địa chỉ cổng.

### Script kiểm những gì

Script đọc ba biến từ container đang chạy. Khi có `STAFF_URL`, `deploy/check.sh` kiểm từng file ở cả hai địa chỉ: cổng không phục vụ file admin nào, địa chỉ quản trị chỉ phục vụ trang đăng nhập và các file dùng chung cho khách, API cán bộ và khung tài khoản xem thử chỉ có ở địa chỉ quản trị. Khi có `OLD_SITE_URL`, từng đường dẫn ở địa chỉ cũ phải chuyển 302 sang đúng đường dẫn đó ở cổng, API ở địa chỉ cũ phải đóng.

## Tài khoản xem thử trên staging

`DEMO_EMAIL` và `DEMO_PASSWORD` nằm trong file `.env` ở thư mục ứng dụng trên máy chủ (quyền 600), không nằm trong repo. Script deploy không đọc hay ghi file này. Sửa `.env` xong thì chạy `docker compose up -d`.

Đặt hai biến là công khai một tài khoản vào được trang quản trị cho bất kỳ ai có link.

Máy chủ chỉ chặn tài khoản này khi `DEMO_EMAIL` còn đặt. Gỡ biến trước thì nó thành tài khoản cán bộ thường, với mật khẩu ai cũng biết.

Chủ dự án đồng ý (22/12/2026) giữ tài khoản này công khai trên staging cả khi trang quản trị nhận hồ sơ thật (PR 16 và PR 24). Quyết định này chỉ dành cho staging. Điều kiện kèm theo, phải thử trên bản sao cơ sở dữ liệu trước khi deploy hai PR: mọi API cán bộ trả 403 cho tài khoản này, trang quản trị chỉ hiện dữ liệu mẫu, và hồ sơ của nó không vào bảng nhận.

### Gỡ tài khoản xem thử

Làm đúng thứ tự, trong thư mục ứng dụng trên máy chủ:

```bash
cli() { docker compose exec -T web node --disable-warning=ExperimentalWarning server/cli.js "$@" </dev/null; }
cli staff <email> off      # 1. gỡ quyền cán bộ, có hiệu lực ngay với cả phiên đang mở
cli reset <email>          # 2. chủ tài khoản mở liên kết, đặt mật khẩu mới; mọi phiên cũ bị đăng xuất
```

3. Kiểm tra tài khoản có hồ sơ hay bài toán đã gửi không. Từ PR 29 tài khoản này chỉ đọc nên thường không có gì mới.
   - **Chưa có PR 24:** gỡ biến trước rồi dọn, và dọn xong mới deploy PR 24.
   - **Đã có PR 24:** kiểm tra trước khi gỡ biến, vì mục đã gửi sẽ vào bảng nhận thật ngay khi biến mất. Còn mục nào thì dừng và hỏi chủ dự án.
4. Xóa hai biến khỏi `.env` rồi chạy `docker compose up -d`.
5. Kiểm tra: `/api/demo-login` trả `{}`, mật khẩu cũ không đăng nhập được, và `cli users` ghi `staff` là 0 cho tài khoản này.

Khi `DEMO_EMAIL` còn đặt, máy chủ không cho lưu hay xóa tài khoản này. Xóa tài khoản là vĩnh viễn: phải hỏi chủ dự án trước và để họ chép lại ý tưởng muốn giữ. Chỉ cấp lại quyền cán bộ khi chủ dự án yêu cầu và cả năm bước đã xong.

## Quay lại bản cũ

```bash
nghean-innovation-workspace/deploy/staging.sh --rollback <commit>
```

**Lệnh này chỉ đổi mã, không đổi cơ sở dữ liệu.** Tài khoản và dữ liệu tạo sau lần deploy đó vẫn còn. Khi máy chủ mới không chạy được, script tự trả lại mã cũ và cũng không đụng tới dữ liệu.

### Khi bản mới đã đổi cấu trúc cơ sở dữ liệu

- PR đổi cấu trúc chỉ nên thêm bảng hoặc cột có giá trị mặc định, để mã cũ vẫn đọc và ghi được. Mô tả PR phải ghi mã của commit ngay trước đó có chạy được với cấu trúc mới không, và đã thử chưa.
- Chạy được: chỉ quay lại mã. Để nguyên cột và bảng mới.
- Không chạy được (đã xóa, đổi tên hoặc đổi nghĩa cột): sửa tiếp bằng một PR mới nếu có thể. Nếu buộc phải quay lại thì quay lại mã rồi khôi phục cơ sở dữ liệu như dưới đây.

### Khi lùi về bản chưa có tài khoản chuyên gia

- Chuyên gia không vào được trang thẩm định. Liên kết tài khoản vẫn còn trong cơ sở dữ liệu, lên lại bản mới là vào được.
- Phiếu chuyên gia đã nộp vẫn còn, nhưng **không còn được khóa trước cán bộ**: cán bộ sửa được điểm và nhận xét. Vì vậy dặn cán bộ không sửa phiếu trong lúc chạy bản cũ, và lên lại bản mới sớm nhất có thể.
- Không cần khôi phục cơ sở dữ liệu; bản cũ bỏ qua các bảng `expert_*`.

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

Kiểm tra `/healthz` và đăng nhập thử. Báo mọi cán bộ tải lại trang quản trị đang mở: trang chưa tải lại có thể vẫn hiện nội dung hồ sơ trước lúc khôi phục. Chưa xóa `data/before-restore-*` cho tới khi chắc chắn không cần nữa.

Nếu `docker logs 1p1ip-web-1` có dòng "Kho của ban tổ chức bị hỏng, chưa dọn được" thì cần khôi phục từ bản sao lưu. Trong lúc chờ, cổng vẫn chạy và vẫn nhận hồ sơ, nhưng trang quản trị không tải được kho và người dùng không xóa được tài khoản. Hồ sơ gửi sau bản sao lưu sẽ mất khi khôi phục, nên hỏi chủ dự án trước.

### Đã diễn tập ngày 22/12/2026

- Tự trả bản cũ: đưa một máy chủ cố ý hỏng vào thư mục và container tạm. Script trả lại bản cũ, tài khoản cũ đăng nhập được.
- Khôi phục cơ sở dữ liệu: cũng ở container tạm. Tài khoản tạo trước lúc sao lưu còn, tài khoản tạo sau đó mất, đăng ký mới được.
- `--rollback` trên staging: quay về commit trước rồi đưa lại bản mới nhất.
- Chưa thử: quay lại qua một lần đổi cấu trúc cơ sở dữ liệu.
