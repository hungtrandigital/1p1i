#!/usr/bin/env bash
# So trang thật với bản vừa đưa lên. staging.sh gọi file này; chạy riêng thì dùng deploy/staging.sh --check.
#   deploy/check.sh <thư mục dist đã đóng ?v=> <số phiên bản> <địa chỉ cổng> [địa chỉ quản trị] [địa chỉ cổng cũ]
# Không có địa chỉ quản trị: trang admin nằm chung với cổng.
set -euo pipefail
dist=$1; v=$2; SITE=$3; STAFF=${4:-}; OLD=${5:-}
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT

same() {   # same <địa chỉ> <file>: trả 200 và đúng nội dung
  local got code; got=$(mktemp "$tmp/got.XXXXXX")
  code=$(curl -s -m 30 -o "$got" -w '%{http_code}' "$1/$2?v=$v") || code=000
  [ "$code" = 200 ] && cmp -s "$got" "$2" || { echo "Sai: $1/$2 ($code)"; return 1; }
}
sent() {   # sent <địa chỉ> <đường dẫn> <đích>: khách bị chuyển tới địa chỉ bắt đầu bằng <đích>
  local got; got=$(curl -s -m 30 -o /dev/null -w '%{http_code} %{redirect_url}' "$1/$2?v=$v") || got=000
  case $got in "301 $3"*|"302 $3"*) ;; *) echo "Sai: $1/$2 phải chuyển sang $3 ($got)"; return 1;; esac
}
code() {   # code <địa chỉ> <đường dẫn> <mã>
  local got; got=$(curl -s -m 30 -o /dev/null -w '%{http_code}' "$1/$2?v=$v") || got=000
  [ "$got" = "$3" ] || { echo "Sai: $1/$2 phải trả $3 ($got)"; return 1; }
}
moved() {   # moved <đường dẫn>: địa chỉ cũ chuyển sang đúng đường dẫn đó ở cổng, giữ cả chuỗi truy vấn. Phải là 302: trình duyệt nhớ 301 nên khó quay về
  local got; got=$(curl -s -m 30 --path-as-is -o /dev/null -w '%{http_code} %{redirect_url}' "$OLD/$1?v=$v&thu=1") || got=000
  [ "$got" = "302 $SITE/$1?v=$v&thu=1" ] || { echo "Sai: $OLD/$1 phải chuyển 302 sang $SITE/$1 ($got)"; return 1; }
}
portal() {
  case $1 in
    staff-login*) code "$SITE" "$1" 404;;
    admin.html) sent "$SITE" "$1" "${STAFF:-$SITE}/";;
    admin*) if [ -n "$STAFF" ]; then code "$SITE" "$1" 404; else sent "$SITE" "$1" "$SITE/"; fi;;
    *) same "$SITE" "$1";;
  esac
}
staff() {
  case $1 in
    admin*) sent "$STAFF" "$1" "$STAFF/staff-login.html";;
    staff-login*) same "$STAFF" "$1";;
    index.html) sent "$STAFF" "$1" "$SITE/";;
    *) if grep -qF "\"$1?v=" admin.html; then same "$STAFF" "$1"; else code "$STAFF" "$1" 404; fi;;   # admin.html chỉ dùng chung vài file với cổng
  esac
}
healthz() { curl -sf -m 30 "$1/healthz" >/dev/null || { echo "Sai: $1/healthz"; return 1; }; }
export -f same sent code moved portal staff; export tmp SITE STAFF OLD v

cd "$dist"; bad=0
each() { find . -type f -printf '%P\0' | xargs -0 -P 6 -I{} bash -c "$1"' "$1"' _ {}; }
each portal || bad=1
healthz "$SITE" || bad=1
# Trang trong thư mục con cũng phải mở được bằng địa chỉ kết thúc bằng /, ví dụ /version2/.
for d in $(find . -mindepth 2 -name index.html -printf '%P\n'); do
  curl -s -m 30 "$SITE/${d%index.html}?v=$v" | cmp -s - "$d" || { echo "Sai: $SITE/${d%index.html}"; bad=1; }
done

if [ -n "$STAFF" ]; then
  each staff || bad=1
  healthz "$STAFF" || bad=1
  sent "$STAFF" "" "$STAFF/admin.html" || bad=1
  sent "$SITE" admin "$STAFF/" || bad=1
  # API của cán bộ chỉ có ở địa chỉ quản trị, khung tài khoản xem thử cũng vậy.
  code "$SITE" api/admin-state 404 || bad=1; code "$STAFF" api/admin-state 401 || bad=1
  case $(curl -s -m 30 "$SITE/api/demo-login") in *'"email"'*) false;; esac || { echo "Sai: khung tài khoản xem thử còn hiện ở $SITE"; bad=1; }
fi

if [ -n "$OLD" ]; then
  each moved || bad=1
  healthz "$OLD" || bad=1
  moved "" || bad=1
  moved /example.com/x || bad=1   # //example.com/x không được thành chuyển hướng ra ngoài
  code "$OLD" api/me 421 || bad=1
fi
exit $bad
