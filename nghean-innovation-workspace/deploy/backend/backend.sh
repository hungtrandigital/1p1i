#!/usr/bin/env bash
# Vận hành backend mới từ xa.
#   backend.sh dev init                    dựng thư mục, mật khẩu, PostgreSQL trống
#   backend.sh dev deploy [commit]         kiểm thử, dựng ảnh, sao lưu, migration, đổi bản, kiểm; hỏng thì tự trả lại
#   backend.sh dev deploy --rollback <commit>   về bản cũ hơn khi cơ sở dữ liệu không đổi
#   backend.sh dev build <commit>          chỉ dựng ảnh
#   backend.sh dev backup | restore <tên> | check | status
#   backend.sh dev run scripts/sample.ts load   lệnh một lần bằng tài khoản chủ bảng
#   backend.sh dev scan on | off           quét virus
#   backend.sh dev switch portal|staff     đưa một địa chỉ dev- sang bản này; switch-back để trả lại
# Máy chạy lệnh cần Docker, Node 24 và: git config staging.ssh <user@host>
set -euo pipefail
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
APP=apps/1p1i-dev-api OLD=../1p1i-dev WEB=nghean-innovation-workspace
INIT="1p1i-dev-api https://dev-1p1i.prismate.online https://dev-admin-1p1i.prismate.online 18182 18183 10.251.7"
case ${1:-} in
  dev) host=$(git config staging.ssh) || { echo "Thiếu cấu hình: git config staging.ssh <user@host>"; exit 1; }; opts=(-o BatchMode=yes); ref=origin/main; git fetch -q origin main;;
  thu) host=iw-thu; opts=(-F "${IW_SSH_CONFIG:?}"); ref=HEAD;; # máy chủ giả để diễn tập, xem rehearse.sh
  *) echo "Ghi rõ môi trường: backend.sh dev <lệnh>"; exit 1;;
esac
cmd=${2:-}; shift; [ $# = 0 ] || shift
on() { ssh "${opts[@]}" "$host" "$@"; }
server() { on "bash $APP/$(printf '%q ' "$@")" </dev/null; }
commit() { sha=$(git rev-parse --verify "$1^{commit}"); git merge-base --is-ancestor "$sha" "$ref" || { echo "Commit ${sha:0:10} chưa nằm trên $ref."; exit 1; }; tag=${sha:0:10}; }
# Bộ vận hành luôn lấy ở bản mới nhất, kể cả khi lùi về commit cũ.
send_ops() { { git archive "$ref:$WEB/deploy/backend" compose.yaml server.sh; } | on "umask 077; mkdir -p $APP/next && tar xf - -C $APP/next"; git show "$ref:$WEB/backend/db/bootstrap.sh" | on "cat > $APP/next/bootstrap.sh"; }
build() { # ảnh dựng trên máy chủ, trong Docker, từ đúng nội dung commit
  if on "docker image inspect iw-backend:$tag iw-web:$tag" </dev/null >/dev/null 2>&1; then echo "Đã có ảnh của $tag"; return; fi
  echo "== Dựng ảnh $tag"; local t x; t=$(mktemp -d)
  git archive "$sha:$WEB" backend staff dist | tar xf - -C "$t"; git archive "$ref:$WEB/deploy/backend" Dockerfile web | tar xf - -C "$t"
  for x in backend web; do tar cf - -C "$t" . | on "docker build -q --target $x -t iw-$x:$tag --label iw.commit=$sha -"; done; rm -rf "$t"
}
tests() { # cơ sở dữ liệu tạm, tên riêng theo thư mục, xóa khi xong
  echo "== Kiểm thử ${sha:0:10}"; local t; t=$(mktemp -d); git archive "$sha:$WEB/backend" | tar xf - -C "$t"
  ( cd "$t"; trap 'docker compose down -v >/dev/null 2>&1; cd /; rm -rf "$t"' EXIT
    npm ci --ignore-scripts --no-audit --no-fund >/dev/null; npm run -s setup >/dev/null; docker compose up -d --wait >/dev/null 2>&1; npm run -s check
    timeout 600 npm test > log 2>&1 || { rc=$?; grep -E '^ℹ (pass|fail)' log || true; sed -n '/failing tests:/,$p' log | head -n 60; [ $rc != 124 ] || echo "Kiểm thử quá 10 phút, đã dừng."; exit 1; }; grep -E '^ℹ (pass|fail)' log )
}
case $cmd in
  init) on "mkdir -p $APP" </dev/null; send_ops; server next/server.sh init $INIT;;
  build) commit "${1:?thiếu commit}"; build;;
  deploy)
    back=0; [ "${1:-}" != --rollback ] || { back=1; shift; [ -n "${1:-}" ] || { echo "Ghi commit muốn về."; exit 1; }; }
    commit "${1:-$ref}"; live=$(on "sed -n 's/^TAG=//p' $APP/.env" </dev/null)
    if [ $back = 0 ]; then
      [ -z "$live" ] || [ "$live" = none ] || git merge-base --is-ancestor "$live" "$sha" || { echo "Bản đang chạy ($live) mới hơn ${sha:0:10}. Muốn quay lại thì thêm --rollback."; exit 1; }
      # Bỏ qua kiểm thử chỉ được ở máy chủ giả, để diễn tập bản hỏng.
      [ "$ref" = HEAD ] && [ -n "${IW_SKIP_TESTS:-}" ] || tests
    fi
    build; send_ops; server next/server.sh deploy "$tag";;
  switch|switch-back) server server.sh "$cmd" "${1:-}" "$OLD";;
  backup|restore|check|status|run|scan) server server.sh "$cmd" "$@";;
  *) sed -n '2,13p' "$0"; exit 1;;
esac
