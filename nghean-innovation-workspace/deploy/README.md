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
- Quay lại: `staging.sh --rollback <commit>`. Lệnh này chỉ đổi mã, không đổi dữ liệu. Bản sao cơ sở dữ liệu nằm trong thư mục sao lưu của từng lượt.
- Máy chạy script cần khóa SSH và `git config staging.ssh <user@host>`. Địa chỉ máy chủ không ghi trong repo.
