#!/usr/bin/env bash
# Chạy trên máy chủ qua deploy.sh: mở thử máy chủ với đúng .env trong một container tạm, cơ sở dữ liệu trống ở /tmp.
# Volume trống che /data thật. Không đụng container đang chạy, không mở cổng nào ra ngoài.
#   try.sh <thư mục ứng dụng> <thư mục chứa server/ và compose.yaml> <SITE_URL> <STAFF_URL, có thể trống>
set -euo pipefail
cd "$1"; from=$2; site=$3; staff=$4
if [ -n "$staff" ] && ! grep -q STAFF_URL "$from/server/server.js"; then echo "Bản máy chủ này chưa hiểu STAFF_URL."; exit 1; fi
err=$(mktemp); trap 'rm -f "$err"' EXIT
out=$(docker compose -f "$from/compose.yaml" --project-directory . run --rm --no-deps -T \
  -v "$PWD/$from/server:/app/server:ro" -v /data -e DB_FILE=/tmp/thu.db web sh -c '
    echo "SITE_URL=$SITE_URL"; echo "STAFF_URL=$STAFF_URL"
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
for e in "SITE_URL=$site" "STAFF_URL=$staff"; do
  got=$(grep -m1 "^${e%%=*}=" <<<"$out"); [ "$got" = "$e" ] || { echo "Sai: với .env hiện tại là '$got', phải là '$e'."; exit 1; }
done
echo "Mở thử được với .env hiện tại. Cổng $site${staff:+, quản trị $staff}."
