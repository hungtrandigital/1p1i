#!/usr/bin/env bash
# Đưa một commit trên origin/main lên staging. Chạy từ worktree bất kỳ của repo.
#   deploy/staging.sh                        commit mới nhất của origin/main
#   deploy/staging.sh <commit>               một commit cụ thể đã nằm trên origin/main
#   deploy/staging.sh --rollback <commit>    quay về commit cũ hơn bản đang chạy
# Máy chạy lệnh cần: git config staging.ssh <user@host>
set -euo pipefail
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false

SITE=https://stg-1p1ip.prismate.online
APP=apps/1p1ip
WEB=nghean-innovation-workspace

rollback=0; [ "${1:-}" = --rollback ] && { rollback=1; shift; }
cd "$(git rev-parse --show-toplevel)"
host=$(git config staging.ssh) || { echo "Thiếu cấu hình: git config staging.ssh <user@host>"; exit 1; }
git fetch -q origin main
sha=$(git rev-parse --verify "${1:-origin/main}^{commit}")
v=${sha:0:10}
git merge-base --is-ancestor "$sha" origin/main || { echo "Commit $v chưa nằm trên origin/main."; exit 1; }
live=$(ssh -o BatchMode=yes "$host" "cat $APP/DEPLOYED 2>/dev/null | cut -d' ' -f1" || true)
if [ -n "$live" ] && [ $rollback = 0 ] && ! git merge-base --is-ancestor "$live" "$sha"; then
  echo "Bản đang chạy (${live:0:10}) mới hơn $v. Muốn quay lại thì thêm --rollback."; exit 1
fi

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
git archive "$sha" "$WEB" | tar xf - -C "$tmp"
cd "$tmp/$WEB"
echo "== Kiểm thử $v"
node --test > "$tmp/test.log" 2>&1 || { grep -E '^✖|^ℹ (pass|fail)' "$tmp/test.log"; exit 1; }
grep -E '^ℹ (pass|fail)' "$tmp/test.log"

# Đóng số phiên bản vào mọi liên kết ?v=, nên không ai phải tăng số bằng tay.
grep -rlE --include='*.html' --include='*.js' --include='*.css' '\?v=[A-Za-z0-9._-]+' dist | xargs sed -i -E "s/\?v=[A-Za-z0-9._-]+/?v=$v/g"

# Cloudflare giữ .js và .css không có ?v= tới 4 giờ, nên trang mới có thể chạy với file cũ.
if grep -rnoE --include='*.html' '(src|href)="[^":?#]+\.(js|css)"' dist; then echo "Các liên kết trên thiếu ?v=, thêm ?v=1 rồi chạy lại."; exit 1; fi

# Khung tài khoản xem thử đang bật thì sau khi deploy phải còn. Chỉ xem có email hay không, không in nội dung.
demo() { curl -s -m 30 "$SITE/api/demo-login" | grep -q '"email"' && echo bật || echo tắt; }
demo_before=$(demo)

echo "== Chép lên máy chủ"
stage=$(tar cf - dist server -C deploy compose.yaml | ssh -o BatchMode=yes "$host" "cd $APP && s=\$(mktemp -d ./stage.XXXXXX) && tar xmf - -C \$s && chmod -R u=rwX,go=rX \$s && echo \$s")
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

echo "== Kiểm tra trang thật"
check() {
  case $1 in admin*) want=302;; *) want=200;; esac
  got=$(mktemp "$tmp/got.XXXXXX")
  code=$(curl -s -m 30 -o "$got" -w '%{http_code}' "$SITE/$1?v=$v") || code=000
  if [ "$code" != $want ] || { [ $want = 200 ] && ! cmp -s "$got" "dist/$1"; }; then echo "Sai: $1 ($code)"; return 1; fi
}
export -f check; export tmp SITE v
bad=0
(cd dist && find . -type f -printf '%P\0') | xargs -0 -P 6 -I{} bash -c 'check "$1"' _ {} || bad=1
curl -sf -m 30 "$SITE/healthz" >/dev/null || { echo "Sai: healthz"; bad=1; }
# Trang trong thư mục con cũng phải mở được bằng địa chỉ kết thúc bằng /, ví dụ /version2/.
for d in $(cd dist && find . -mindepth 2 -name index.html -printf '%P\n'); do
  curl -s -m 30 "$SITE/${d%index.html}?v=$v" | cmp -s - "dist/$d" || { echo "Sai: /${d%index.html}"; bad=1; }
done
[ "$(demo)" = "$demo_before" ] || { echo "Sai: khung tài khoản xem thử trước đó $demo_before, giờ không còn như vậy. Xem ~/apps/1p1ip/.env."; bad=1; }
[ $bad = 0 ] && echo "Xong: $v đang chạy trên $SITE" || { echo "Trang thật chưa khớp với $v."; exit 1; }
