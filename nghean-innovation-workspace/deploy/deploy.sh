#!/usr/bin/env bash
# Đưa một commit trên origin/main lên một môi trường. Chạy từ worktree bất kỳ của repo.
#   deploy/deploy.sh dev                        commit mới nhất của origin/main
#   deploy/deploy.sh dev <commit>               một commit cụ thể đã nằm trên origin/main
#   deploy/deploy.sh dev --rollback <commit>    quay về commit cũ hơn bản đang chạy
#   deploy/deploy.sh dev --check                chỉ so trang thật với bản đang chạy, không đổi gì
#   deploy/deploy.sh dev --try                  sau khi sửa .env, trước docker compose up -d: mở thử máy chủ trong container tạm
# stg là bản cho bên ĐMST xem: chỉ deploy khi chủ dự án yêu cầu.
# Máy chạy lệnh cần: git config staging.ssh <user@host>
set -euo pipefail
self=$(cd "$(dirname "$0")" && pwd)/deploy.sh
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false

# Địa chỉ đúng của từng môi trường. .env trên máy chủ phải khớp, không khớp thì script dừng.
case ${1:-} in
  dev) APP=apps/1p1i-dev; SITE=https://dev-1p1i.prismate.online;  STAFF=https://dev-admin-1p1i.prismate.online; HIDE=1;;
  stg) APP=apps/1p1ip;    SITE=https://stg-1p1ip.prismate.online; STAFF=; HIDE=;;
  *) echo "Ghi rõ môi trường: deploy.sh dev hoặc deploy.sh stg"; exit 1;;
esac
name=$1; shift
WEB=nghean-innovation-workspace

rollback=0; only=0; try=0
case ${1:-} in --rollback) rollback=1; shift;; --check) only=1; shift;; --try) try=1; shift;; esac
cd "$(git rev-parse --show-toplevel)"
host=$(git config staging.ssh) || { echo "Thiếu cấu hình: git config staging.ssh <user@host>"; exit 1; }
remote_try() { ssh -o BatchMode=yes "$host" "bash -s -- $(printf '%q ' "$@")" < "$(dirname "$self")/try.sh"; }
if [ $try = 1 ]; then remote_try "$APP" . "$SITE" "$STAFF"; exit; fi
git fetch -q origin main
# Địa chỉ nào đã chuyển sang backend mới (deploy/backend) thì bản này không còn nghe ở đó.
moved=$(ssh -o BatchMode=yes "$host" "cat $APP/SWITCHED 2>/dev/null" </dev/null || true)
case $moved in *portal*) echo "Cổng của $name đã chuyển sang backend mới. Quay lại bằng: deploy/backend/backend.sh $name switch-back portal"; exit 1;; esac
export STAFF_MOVED=; case $moved in *staff*) STAFF_MOVED=1; echo "Địa chỉ quản trị đã chuyển sang backend mới: chỉ kiểm cổng.";; esac
seen=$STAFF; [ -z "$STAFF_MOVED" ] || seen= # địa chỉ quản trị mà bản này còn phục vụ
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

# Địa chỉ mà container đang chạy thật sự nhận.
urls() { ssh -o BatchMode=yes "$host" "cd $APP && docker compose exec -T web sh -c 'echo \"\$SITE_URL \$STAFF_URL\"'" </dev/null 2>/dev/null | tr -d '\r' || true; }
# Khung tài khoản xem thử đang bật thì sau khi deploy phải còn. Chỉ xem có email hay không, không in nội dung.
demo() { curl -s -m 30 "$1/api/demo-login" | grep -q '"email"' && echo bật || echo tắt; }
demo_before=$(demo "${seen:-$SITE}")

if [ $only = 0 ]; then
echo "== Chép lên máy chủ ($name)"
stage=$(tar cf - dist server -C deploy compose.yaml | ssh -o BatchMode=yes "$host" "cd $APP && s=\$(mktemp -d ./stage.XXXXXX) && tar xmf - -C \$s && chmod -R u=rwX,go=rX \$s && echo \$s")
case $stage in ./stage.*) ;; *) echo "Thư mục tạm lạ: $stage"; exit 1;; esac
# .env sai hoặc bản mới hỏng thì dừng ở đây, trang đang chạy không bị đụng tới.
remote_try "$APP" "$stage" "$SITE" "$STAFF" || { ssh -o BatchMode=yes "$host" "cd $APP && rm -rf $stage"; echo "Đã dừng, chưa đổi gì trên trang thật."; exit 1; }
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

got=$(urls); [ "$got" = "$SITE $STAFF" ] || { echo "Sai: container đang nhận địa chỉ '$got', phải là '$SITE $STAFF'. Kiểm tra .env, rồi docker compose up -d (restart không nạp lại .env)."; exit 1; }
where="$name, $SITE${seen:+ và $seen}"
echo "== Kiểm tra trang thật: $where"
bad=0; bash "$(dirname "$self")/check.sh" dist "$v" "$SITE" "$STAFF" || bad=1
[ "$(demo "${seen:-$SITE}")" = "$demo_before" ] || { echo "Sai: khung tài khoản xem thử trước đó $demo_before, giờ không còn như vậy. Xem ~/$APP/.env."; bad=1; }
# Bản máy chủ chưa có phần nào thì bỏ qua phần đó.
headers() { curl -s -m 30 -o /dev/null -D - "$@" | tr -d '\r'; }
fail() { echo "Sai: $1"; bad=1; }
for u in "$SITE" ${seen:+"$seen"}; do
  if [ -n "$HIDE" ] && grep -q NOINDEX server/server.js; then
    headers "$u/" | grep -qi '^x-robots-tag:.*noindex' || fail "$u chưa chặn công cụ tìm kiếm. Đặt NOINDEX=1 trong ~/$APP/.env rồi docker compose up -d."
  fi
  if grep -q Strict-Transport-Security server/server.js; then
    h=http://${u#https://}
    [ "$(curl -s -m 30 -o /dev/null -w '%{http_code} %{redirect_url}' "$h/version2/?v=$v&thu=1")" = "302 $u/version2/?v=$v&thu=1" ] || fail "$h không chuyển sang https cùng đường dẫn"
    curl -s -m 30 -H "Origin: $h" -H 'Content-Type: application/json' -d '{}' "$h/api/logout" | grep -q '"https"' || fail "$h còn nhận dữ liệu không mã hóa"
    [ "$(curl -s -m 30 -o /dev/null -w '%{http_code}' "$h/healthz")" = 200 ] || fail "$h/healthz bị chuyển hướng"
    headers "$u/" | grep -qi '^strict-transport-security:' || fail "$u thiếu Strict-Transport-Security"
  fi
done
[ $bad = 0 ] && echo "Xong: $v đang chạy trên $where" || { echo "Trang thật chưa khớp với $v."; exit 1; }
