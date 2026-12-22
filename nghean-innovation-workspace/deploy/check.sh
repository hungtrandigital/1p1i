#!/usr/bin/env bash
# So trang thật với bản vừa đưa lên. staging.sh gọi file này; chạy riêng thì dùng deploy/staging.sh --check.
#   deploy/check.sh <thư mục dist đã đóng ?v=> <số phiên bản> <địa chỉ cổng> [địa chỉ quản trị]
# Không có địa chỉ quản trị: trang admin nằm chung với cổng.
set -euo pipefail
dist=$1; v=$2; SITE=$3; STAFF=${4:-}
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT

same() {   # same <địa chỉ> <file>: trả 200 và đúng nội dung
  local got code; got=$(mktemp "$tmp/got.XXXXXX")
  code=$(curl -s -m 30 -o "$got" -w '%{http_code}' "$1/$2?v=$v") || code=000
  [ "$code" = 200 ] && cmp -s "$got" "$2" || { echo "Sai: $1/$2 ($code)"; return 1; }
}
sent() {   # sent <địa chỉ> <file> <đích>: khách bị chuyển tới một trang nằm trên <đích>
  local got; got=$(curl -s -m 30 -o /dev/null -w '%{http_code} %{redirect_url}' "$1/$2?v=$v") || got=000
  case $got in "301 $3/"*|"302 $3/"*) ;; *) echo "Sai: $1/$2 phải chuyển sang $3 ($got)"; return 1;; esac
}
check() { case $1 in admin*) sent "$SITE" "$1" "${STAFF:-$SITE}";; *) same "$SITE" "$1";; esac; }
staff() { case $1 in admin*) sent "$STAFF" "$1" "$STAFF";; *) same "$STAFF" "$1";; esac; }
healthz() { curl -sf -m 30 "$1/healthz" >/dev/null || { echo "Sai: $1/healthz"; return 1; }; }
export -f same sent check staff; export tmp SITE STAFF v

cd "$dist"; bad=0
find . -type f -printf '%P\0' | xargs -0 -P 6 -I{} bash -c 'check "$1"' _ {} || bad=1
healthz "$SITE" || bad=1
# Trang trong thư mục con cũng phải mở được bằng địa chỉ kết thúc bằng /, ví dụ /version2/.
for d in $(find . -mindepth 2 -name index.html -printf '%P\n'); do
  curl -s -m 30 "$SITE/${d%index.html}?v=$v" | cmp -s - "$d" || { echo "Sai: $SITE/${d%index.html}"; bad=1; }
done

if [ -n "$STAFF" ]; then
  healthz "$STAFF" || bad=1
  # Các file admin, và mọi file mà admin.html gọi tới.
  { find . -maxdepth 1 -name 'admin*' -printf '%P\n'; grep -oE '(src|href)="[^":?#]+\?v=' admin.html | sed -E 's/^[a-z]+="//; s/\?v=$//'; } | sort -u | tr '\n' '\0' \
    | xargs -0 -P 6 -I{} bash -c 'staff "$1"' _ {} || bad=1
  # Khung tài khoản xem thử chỉ được nằm ở địa chỉ quản trị.
  case $(curl -s -m 30 "$SITE/api/demo-login") in *'"email"'*) false;; esac || { echo "Sai: khung tài khoản xem thử còn hiện ở $SITE"; bad=1; }
fi
exit $bad
