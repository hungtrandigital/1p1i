#!/usr/bin/env bash
# Chạy trên máy chủ qua staging.sh: mở thử máy chủ với đúng .env trong một container tạm, cơ sở dữ liệu trống ở /tmp.
# Volume trống che /data thật. Không đụng container đang chạy, không mở cổng nào ra ngoài.
#   try.sh <thư mục ứng dụng> <thư mục chứa server/ và compose.yaml> [TÊN=giá trị mong đợi]...
set -euo pipefail
cd "$1"; from=$2; shift 2
for e in "$@"; do k=${e%%=*}; [ -z "${e#*=}" ] || grep -q "$k" "$from/server/server.js" || { echo "Bản máy chủ này chưa hiểu $k."; exit 1; }; done
err=$(mktemp); trap 'rm -f "$err"' EXIT
out=$(docker compose -f "$from/compose.yaml" --project-directory . run --rm --no-deps -T \
  -v "$PWD/$from/server:/app/server:ro" -v /data -e DB_FILE=/tmp/thu.db web sh -c '
    for k in SITE_URL STAFF_URL OLD_SITE_URL; do echo "$k=$(printenv $k)"; done
    node --disable-warning=ExperimentalWarning server/server.js 2>&1 & p=$!
    for i in $(seq 20); do
      kill -0 $p 2>/dev/null || exit 1
      wget -q -T 2 -O /dev/null http://127.0.0.1/healthz 2>/dev/null && { echo CHAY_DUOC; exit 0; }
      sleep 0.5
    done; exit 1' </dev/null 2>"$err") || true
if ! grep -qx CHAY_DUOC <<<"$out"; then echo "Máy chủ không khởi động được với .env hiện tại:"; grep -E '^[A-Za-z]*Error' <<<"$out" && exit 1
  # Lỗi của Docker. Lỗi đọc .env có thể kèm nội dung file nên chỉ báo số dòng.
  if grep -q '\.env' "$err"; then echo "docker compose không đọc được .env, $(grep -oE 'line [0-9]+' "$err" | head -1 || true)"; else grep -vE '^ *(Container|Network|Volume) |warning|variable is not set' "$err" | tail -3 | grep . || echo "(không có thông báo lỗi)"; fi
  exit 1
fi
value() { sed -n "s/^$1=//p" <<<"$out" | head -1; }
for e in "$@"; do k=${e%%=*}; got=$(value "$k"); [ "$got" = "${e#*=}" ] || { echo "Sai: với .env hiện tại, $k là '${got:-trống}', mong đợi '${e#*=}'."; exit 1; }; done
echo "Mở thử được với .env hiện tại. SITE_URL: $(value SITE_URL), STAFF_URL: $(v=$(value STAFF_URL); echo "${v:-trống}"), OLD_SITE_URL: $(v=$(value OLD_SITE_URL); echo "${v:-trống}")."
