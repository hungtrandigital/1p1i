#!/usr/bin/env bash
# Chạy trên máy chủ qua staging.sh: mở thử máy chủ với đúng .env trong một container tạm, cơ sở dữ liệu trống ở /tmp.
# Không đụng container đang chạy, không mở cổng nào ra ngoài.
#   try.sh <thư mục ứng dụng> <thư mục chứa server/ và compose.yaml> [STAFF_URL mong đợi, có thể trống]
set -euo pipefail
cd "$1"; from=$2
if [ $# -ge 3 ] && [ -n "$3" ] && ! grep -q STAFF_URL "$from/server/server.js"; then echo "Bản máy chủ này chưa hiểu STAFF_URL."; exit 1; fi
out=$(docker compose -f "$from/compose.yaml" --project-directory . run --rm --no-deps -T \
  -v "$PWD/$from/server:/app/server:ro" -e DB_FILE=/tmp/thu.db web sh -c '
    echo "STAFF_URL=$STAFF_URL"
    node --disable-warning=ExperimentalWarning server/server.js 2>&1 & p=$!
    for i in $(seq 20); do
      kill -0 $p 2>/dev/null || exit 1
      wget -q -O /dev/null http://127.0.0.1/healthz 2>/dev/null && { echo CHAY_DUOC; exit 0; }
      sleep 0.5
    done; exit 1' </dev/null 2>/dev/null) || true
if ! grep -qx CHAY_DUOC <<<"$out"; then echo "Máy chủ không khởi động được với .env hiện tại:"; grep -E '^[A-Za-z]*Error' <<<"$out" || echo "(không có thông báo lỗi)"; exit 1; fi
got=$(sed -n 's/^STAFF_URL=//p' <<<"$out" | head -1)
if [ $# -ge 3 ] && [ "$got" != "$3" ]; then echo "Sai: .env cho STAFF_URL là '${got:-trống}', mong đợi '${3:-trống}'."; exit 1; fi
echo "Mở thử được với .env hiện tại, STAFF_URL: ${got:-trống}."
