#!/usr/bin/env bash
# Đưa một commit trên origin/main lên staging. Chạy từ worktree bất kỳ của repo.
#   deploy/staging.sh                        commit mới nhất của origin/main
#   deploy/staging.sh <commit>               một commit cụ thể đã nằm trên origin/main
#   deploy/staging.sh --rollback <commit>    quay về commit cũ hơn bản đang chạy
#   deploy/staging.sh --check [TÊN=giá trị]  chỉ so trang thật với bản đang chạy, không đổi gì
#   deploy/staging.sh --try [TÊN=giá trị]    sau khi sửa .env, trước docker compose up -d: mở thử máy chủ trong container tạm
# TÊN là SITE_URL, STAFF_URL hoặc OLD_SITE_URL, ghi được nhiều cái. Giá trị thật phải đúng như vậy; STAFF_URL= nghĩa là phải trống.
# Máy chạy lệnh cần: git config staging.ssh <user@host>
set -euo pipefail
self=$(cd "$(dirname "$0")" && pwd)/staging.sh
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false

APP=apps/1p1ip
WEB=nghean-innovation-workspace

rollback=0; only=0; try=0
case ${1:-} in --rollback) rollback=1; shift;; --check) only=1; shift;; --try) try=1; shift;; esac
expect=()
if [ $((only + try)) = 1 ]; then
  for e in "$@"; do case $e in SITE_URL=*|STAFF_URL=*|OLD_SITE_URL=*) expect+=("$e");; *) echo "Không hiểu '$e'. Ghi dạng STAFF_URL=https://ten-mien."; exit 1;; esac; done
fi
cd "$(git rev-parse --show-toplevel)"
host=$(git config staging.ssh) || { echo "Thiếu cấu hình: git config staging.ssh <user@host>"; exit 1; }
remote_try() { ssh -o BatchMode=yes "$host" "bash -s -- $(printf '%q ' "$@")" < "$(dirname "$self")/try.sh"; }
if [ $try = 1 ]; then remote_try "$APP" . "${expect[@]}"; exit; fi
git fetch -q origin main
live=$(ssh -o BatchMode=yes "$host" "cat $APP/DEPLOYED 2>/dev/null | cut -d' ' -f1" || true)
if [ $only = 1 ]; then [ -n "$live" ] || { echo "Không đọc được bản đang chạy."; exit 1; }; set -- "$live"; fi
sha=$(git rev-parse --verify "${1:-origin/main}^{commit}")
v=${sha:0:10}
git merge-base --is-ancestor "$sha" origin/main || { echo "Commit $v chưa nằm trên origin/main."; exit 1; }
if [ -n "$live" ] && [ $rollback = 0 ] && ! git merge-base --is-ancestor "$live" "$sha"; then
  echo "Bản đang chạy (${live:0:10}) mới hơn $v. Muốn quay lại thì thêm --rollback."; exit 1
fi

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
git archive "$sha" "$WEB" | tar xf - -C "$tmp"
cd "$tmp/$WEB"
if [ $only = 0 ]; then
  echo "== Kiểm thử $v"
  node --test > "$tmp/test.log" 2>&1 || { grep -E '^✖|^ℹ (pass|fail)' "$tmp/test.log"; exit 1; }
  grep -E '^ℹ (pass|fail)' "$tmp/test.log"
fi

# Đóng số phiên bản vào mọi liên kết ?v=, nên không ai phải tăng số bằng tay.
grep -rlE --include='*.html' --include='*.js' --include='*.css' '\?v=[A-Za-z0-9._-]+' dist | xargs sed -i -E "s/\?v=[A-Za-z0-9._-]+/?v=$v/g"

# Cloudflare giữ .js và .css không có ?v= tới 4 giờ, nên trang mới có thể chạy với file cũ.
if grep -rnoE --include='*.html' '(src|href)="[^":?#]+\.(js|css)"' dist; then echo "Các liên kết trên thiếu ?v=, thêm ?v=1 rồi chạy lại."; exit 1; fi

# Ba địa chỉ, đọc từ container đang chạy. STAFF_URL trống: trang admin nằm chung với cổng. OLD_SITE_URL trống: không có địa chỉ cũ.
urls() {
  local got; got=$(ssh -o BatchMode=yes "$host" "cd $APP && docker compose exec -T web sh -c 'echo \"\$SITE_URL|\$STAFF_URL|\$OLD_SITE_URL\"'" </dev/null 2>/dev/null | tr -d '\r') || true
  IFS='|' read -r SITE_URL STAFF_URL OLD_SITE_URL <<<"$got" || true
}
# Khung tài khoản xem thử đang bật thì sau khi deploy phải còn. Chỉ xem có email hay không, không in nội dung.
demo() { curl -s -m 30 "$1/api/demo-login" | grep -q '"email"' && echo bật || echo tắt; }
urls; was=$SITE_URL; demo_before=; [ -z "$was" ] || demo_before=$(demo "${STAFF_URL:-$SITE_URL}")

if [ $only = 0 ]; then
echo "== Chép lên máy chủ"
stage=$(tar cf - dist server -C deploy compose.yaml | ssh -o BatchMode=yes "$host" "cd $APP && s=\$(mktemp -d ./stage.XXXXXX) && tar xmf - -C \$s && chmod -R u=rwX,go=rX \$s && echo \$s")
case $stage in ./stage.*) ;; *) echo "Thư mục tạm lạ: $stage"; exit 1;; esac
# .env sai hoặc bản mới hỏng thì dừng ở đây, trang đang chạy không bị đụng tới.
# Lượt deploy không được đổi địa chỉ cổng: compose.yaml cũ ghi cứng SITE_URL, .env có thể đã sửa mà chưa kiểm.
remote_try "$APP" "$stage" ${was:+"SITE_URL=$was"} || { ssh -o BatchMode=yes "$host" "cd $APP && rm -rf $stage"; echo "Đã dừng, chưa đổi gì trên trang thật."; exit 1; }
ssh -o BatchMode=yes "$host" bash -s -- "$APP" "$stage" "$sha" <<'R'
set -euo pipefail
cd "$1"; stage=$2; sha=$3
case $stage in ./stage.*) ;; *) echo "Thư mục tạm lạ: $stage"; exit 1;; esac
trap 'rm -rf "$stage"' EXIT
exec 9>.deploy.lock; flock -n 9 || { echo "Đang có lượt deploy khác."; exit 1; }
b=backups/$(date +%Y%m%d-%H%M%S)-before-${sha:0:10}
mkdir -m 700 "$b"; cp -a dist server compose.yaml "$b/"; [ ! -f DEPLOYED ] || cp DEPLOYED "$b/"
# SQLite chạy WAL nên sao lưu bằng VACUUM INTO, không chép thẳng file .db.
docker compose exec -T web node --disable-warning=ExperimentalWarning -e '
  const {DatabaseSync} = require("node:sqlite"), d = new DatabaseSync(process.env.DB_FILE);
  d.exec("VACUUM INTO \x27/data/.backup.db\x27"); d.close();' </dev/null
mv data/.backup.db "$b/innovationworks.db"; chmod 600 "$b/innovationworks.db"

put() {   # HTML chép sau cùng để trang mới không gọi file chưa có; --delete dọn file đã bỏ khỏi repo
  rsync -rc --exclude='*.html' "$1/dist/" dist/
  rsync -rc "$1/dist/" dist/; rsync -rc --delete "$1/dist/" dist/
  rsync -rc --delete "$1/server/" server/; cp "$1/compose.yaml" compose.yaml
}
healthy() { for _ in $(seq 1 30); do [ "$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q web)")" = healthy ] && return 0; sleep 1; done; return 1; }
restart=0; { diff -rq "$stage/server" server && cmp compose.yaml "$stage/compose.yaml"; } >/dev/null || restart=1
put "$stage"
if [ $restart = 1 ]; then docker compose up -d --force-recreate </dev/null; fi
if ! healthy; then
  docker compose logs --tail 30 </dev/null; put "$b"; docker compose up -d --force-recreate </dev/null
  if healthy; then echo "Bản mới không chạy được, đã trả lại bản cũ."; else echo "NGUY CẤP: bản cũ trả lại cũng không chạy. Sao lưu ở $b."; fi
  exit 1
fi
echo "$sha $(date -Is)" > DEPLOYED
echo "Sao lưu: ~/$1/$b"; [ $restart = 1 ] && echo "Đã khởi động lại máy chủ." || echo "Không cần khởi động lại."
R
fi

urls
[ -n "$SITE_URL" ] || { echo "Không đọc được địa chỉ cổng từ container. Xem docker compose ps."; exit 1; }
# Lùi về bản chưa hiểu một biến thì biến đó không có tác dụng, dù còn đặt.
for k in STAFF_URL OLD_SITE_URL; do
  if [ -n "${!k}" ] && ! grep -q "$k" server/server.js; then echo "Bản $v chưa hiểu $k, bỏ qua giá trị ${!k}."; printf -v "$k" ''; fi
done
for e in "${expect[@]}"; do
  k=${e%%=*}; [ "${!k}" = "${e#*=}" ] && continue
  echo "Sai: $k đang chạy là '${!k:-trống}', mong đợi '${e#*=}'. Kiểm tra .env, rồi docker compose up -d (restart không nạp lại .env)."; exit 1
done
where=$SITE_URL${STAFF_URL:+, quản trị $STAFF_URL}${OLD_SITE_URL:+, địa chỉ cũ $OLD_SITE_URL}
echo "== Kiểm tra trang thật: $where"
bad=0; bash "$(dirname "$self")/check.sh" dist "$v" "$SITE_URL" "$STAFF_URL" "$OLD_SITE_URL" || bad=1
[ -z "$demo_before" ] || [ "$(demo "${STAFF_URL:-$SITE_URL}")" = "$demo_before" ] || { echo "Sai: khung tài khoản xem thử trước đó $demo_before, giờ không còn như vậy. Xem ~/$APP/.env."; bad=1; }
[ $bad = 0 ] && echo "Xong: $v đang chạy trên $where" || { echo "Trang thật chưa khớp với $v."; exit 1; }
