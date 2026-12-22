#!/usr/bin/env bash
# Vận hành backend mới, chạy ngay trên máy chủ, trong thư mục của môi trường. Gọi từ xa qua backend.sh.
set -euo pipefail
umask 077
here=$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)
[ "$(basename "$here")" = next ] && app=$(dirname "$here") || app=$here
cd "$app"
OPS="compose.yaml bootstrap.sh server.sh"
KEEP_DAYS=14 KEEP_MIN=5 # bản sao lưu cũ hơn 14 ngày bị xóa, nhưng luôn giữ 5 bản mới nhất

say() { echo "== $*"; }
die() { echo "Dừng: $*" >&2; exit 1; }
get() { sed -n "s/^$1=//p" .env; }
put() { sed "s|^$1=.*|$1=$2|" .env > .env.new; grep -qxF "$1=$2" .env.new || die ".env thiếu dòng $1"; mv .env.new .env; }
dc() { docker compose --profile tool --profile scan "$@" </dev/null; }
sql() { docker compose exec -T db psql -U postgres -d innovationworks -v ON_ERROR_STOP=1 -Atqc "$1" </dev/null; }
healthy() { local c; for _ in $(seq 1 90); do c=$(docker compose ps -q "$1"); [ -n "$c" ] && [ "$(docker inspect -f '{{.State.Health.Status}}' "$c")" = healthy ] && return 0; sleep 1; done; echo "$1 không chạy được:"; dc logs --no-log-prefix --tail 20 "$1"; return 1; }
start_db() { dc up -d db 2>/dev/null || return 1; healthy db; }
start_apps() { dc up -d portal staff 2>/dev/null || { echo "Không mở được hai tiến trình."; return 1; }; healthy portal && healthy staff; }
stop_apps() { dc stop portal staff 2>/dev/null; }
lock() { exec 9>.lock; flock -n 9 || die "đang có lệnh khác chạy"; }
ready() { [ -f .env ] || die "chưa có môi trường, chạy init trước"; }
in_image() { docker run --rm --network none --entrypoint sh "$(get IMAGE)" -c "$1" </dev/null; }

# --- Dựng lần đầu. Chạy lại được: phần nào có rồi thì giữ nguyên.
init() { # project portal_url staff_url portal_port staff_port net
  mkdir -p secrets config private backups; chmod 700 . secrets config private backups
  if [ ! -f .env ]; then
    local s; s=$(date +%Y%m%d%H%M%S)
    printf '%s\n' "PROJECT=$1" "PORTAL_URL=$2" "STAFF_URL=$3" "PORTAL_PORT=$4" "STAFF_PORT=$5" "TRY_PORTS=$4 $5" "NET=$6" "IMAGE=none" "DB_VOLUME=$1-db-$s" "FILES_VOLUME=$1-files-$s" > .env
  fi
  if [ ! -f secrets/owner.env ]; then # viết sau cùng, nên có tệp này là đã đủ bộ
    local o p t; o=$(openssl rand -hex 24) p=$(openssl rand -hex 24) t=$(openssl rand -hex 24)
    printf '%s\n' "POSTGRES_PASSWORD=$(openssl rand -hex 24)" "OWNER_PASSWORD=$o" "PORTAL_PASSWORD=$p" "STAFF_PASSWORD=$t" > secrets/db.env
    echo "PORTAL_DATABASE_URL=postgres://iw_portal:$p@db:5432/innovationworks" > secrets/portal.env
    echo "STAFF_DATABASE_URL=postgres://iw_staff:$t@db:5432/innovationworks" > secrets/staff.env
    echo "OWNER_DATABASE_URL=postgres://iw_owner:$o@db:5432/innovationworks" > secrets/owner.env
  fi
  local v; for v in "$(get DB_VOLUME)" "$(get FILES_VOLUME)" "$(get PROJECT)-outbox" "$(get PROJECT)-clamav"; do docker volume create "$v" >/dev/null; done
  local f; for f in $OPS; do [ -f "$f" ] || cp "next/$f" "$f"; done; chmod 644 bootstrap.sh
  start_db || die "PostgreSQL chưa chạy"
  [ "$(sql "SELECT count(*) FROM pg_roles WHERE rolname IN ('iw_owner','iw_portal','iw_staff')")" = 3 ] || die "thiếu tài khoản cơ sở dữ liệu"
  echo "Đã dựng: $app. PostgreSQL chạy, chưa có bảng nào."
}

# --- Sao lưu: cơ sở dữ liệu trước, tệp sau. Số dòng đếm trong đúng ảnh chụp mà pg_dump dùng, để so khi khôi phục.
COUNTS="SELECT schemaname||'.'||tablename||' '||(xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', schemaname, tablename), false, true, '')))[1]::text FROM pg_tables WHERE schemaname IN ('public','pgboss','iw_meta') ORDER BY 1"
backup() { # nhãn; đặt biến $made
  local b; b=backups/$(date +%Y%m%d-%H%M%S)-$1; mkdir "$b.part"
  docker compose exec -T db psql -U postgres -d innovationworks -v ON_ERROR_STOP=1 -Atq > "$b.part/db.dump" <<SQL || { echo "Sao lưu cơ sở dữ liệu hỏng."; return 1; }
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT pg_export_snapshot() AS snap \gset
\setenv SNAP :snap
\! pg_dump -U postgres -d innovationworks -Fc --snapshot="\$SNAP"
\if :SHELL_ERROR
SELECT 1/0;
\endif
\o /tmp/counts
$COUNTS;
\o
COMMIT;
SQL
  docker compose exec -T db cat /tmp/counts </dev/null > "$b.part/counts" || return 1
  docker compose exec -T db pg_restore --list < "$b.part/db.dump" > /dev/null || { echo "Bản sao lưu không đọc lại được."; return 1; }
  docker run --rm --network none -v "$(get FILES_VOLUME):/data/files:ro" "$(get IMAGE)" tar cf - -C /data/files . </dev/null > "$b.part/files.tar" || { echo "Sao lưu tệp hỏng."; return 1; }
  get IMAGE > "$b.part/image"; (cd "$b.part" && sha256sum db.dump counts files.tar image > SHA256SUMS && sha256sum -c --quiet SHA256SUMS) || return 1
  mv "$b.part" "$b"; made=$b; echo "Sao lưu: $app/$b ($(du -sh "$b" | cut -f1))"
}
prune() { # chỉ đụng thư mục đúng dạng tên do backup() đặt
  find backups -mindepth 1 -maxdepth 1 -type d -regextype posix-extended -regex 'backups/[0-9]{8}-[0-9]{6}-[a-z0-9-]+' | sort -r | tail -n +$((KEEP_MIN + 1)) | while IFS= read -r d; do
    [ -n "$(find "$d" -maxdepth 0 -mtime +$KEEP_DAYS)" ] || continue; rm -rf -- "$d"; echo "Đã xóa bản sao lưu quá $KEEP_DAYS ngày: $d"
  done
}

# --- Khôi phục vào cụm PostgreSQL và kho tệp mới tinh. Hai volume đang dùng không bị sửa; hỏng thì quay lại chúng.
restore_into() { # thư mục sao lưu; hai tiến trình phải đang dừng
  local b=$1 s old_db old_files; s=$(date +%Y%m%d%H%M%S); old_db=$(get DB_VOLUME) old_files=$(get FILES_VOLUME)
  (cd "$b" && sha256sum -c --quiet SHA256SUMS) || { echo "Bản sao lưu bị hỏng: $b"; return 1; }
  put DB_VOLUME "$(get PROJECT)-db-$s"; put FILES_VOLUME "$(get PROJECT)-files-$s"
  docker volume create "$(get DB_VOLUME)" >/dev/null; docker volume create "$(get FILES_VOLUME)" >/dev/null
  if fill "$b"; then echo "Đã khôi phục vào volume mới. Volume cũ còn nguyên: $old_db, $old_files"; return 0; fi
  put DB_VOLUME "$old_db"; put FILES_VOLUME "$old_files"; start_db; echo "Khôi phục hỏng, đã nối lại dữ liệu trước đó."; return 1
}
fill() {
  start_db || return 1
  docker compose exec -T db pg_restore -U postgres -d postgres --create --clean --if-exists --exit-on-error < "$1/db.dump" || return 1
  docker run --rm -i --network none -v "$(get FILES_VOLUME):/data/files" "$(get IMAGE)" tar xpf - -C /data/files < "$1/files.tar" || return 1
  sql "$COUNTS" | diff "$1/counts" - || { echo "Số dòng sau khôi phục khác bản sao lưu."; return 1; }
  [ "$(sql "SELECT has_database_privilege('iw_portal', current_database(), 'TEMP') OR EXISTS (SELECT 1 FROM pg_database d, aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a WHERE d.datname = current_database() AND a.grantee = 0)")" = f ] || { echo "Quyền mức cơ sở dữ liệu không được giữ."; return 1; }
  # Việc dọn của tiến trình cán bộ xóa tệp lạ, nên hai bên phải khớp trước khi mở lại.
  [ -z "$(sql "SELECT to_regclass('public.files')")" ] && return 0
  sql "SELECT storage_key FROM files WHERE removed_at IS NULL ORDER BY 1" | LC_ALL=C sort > .want
  docker run --rm --network none -v "$(get FILES_VOLUME):/data/files:ro" "$(get IMAGE)" sh -c 'cd /data/files && find . -type f' </dev/null | sed 's|^\./||' | LC_ALL=C sort > .have
  local lost; lost=$(LC_ALL=C comm -23 .want .have | wc -l); rm -f .want .have; [ "$lost" = 0 ] || { echo "Thiếu $lost tệp so với cơ sở dữ liệu."; return 1; }
}

# --- Kiểm. Không đổi gì.
check() {
  local bad=0 x a url port p h; no() { echo "Sai: $1"; bad=1; }
  for a in portal staff; do
    [ $a = portal ] && { url=$(get PORTAL_URL); port=$(get PORTAL_PORT); } || { url=$(get STAFF_URL); port=$(get STAFF_PORT); }
    p=http://127.0.0.1:$port; h=${url#https://}
    x=$(docker compose ps -q $a); [ -n "$x" ] || { no "$a không chạy"; continue; }
    [ "$(docker inspect -f '{{.Config.Image}} {{.HostConfig.ReadonlyRootfs}} {{.Config.User}}' "$x")" = "$(get IMAGE) true node" ] || no "$a không chạy đúng ảnh, đúng người dùng, hệ tệp chỉ đọc"
    [[ $(curl -s -m 10 "$p/healthz") == *"\"ok\":true,\"app\":\"$a\""* ]] || no "$a/healthz"
    [ "$(curl -s -m 10 -o /dev/null -w '%{http_code}' -H "Host: $h" "$p/api/v1/catalog")" = "$([ $a = portal ] && echo 200 || echo 401)" ] || no "$a không trả lời đúng ở $url"
    [ "$(curl -s -m 10 -o /dev/null -w '%{http_code}' -H 'Host: la.example' "$p/api/v1/catalog")" = 421 ] || no "$a nhận tên miền lạ"
    [ "$(curl -s -m 10 -o /dev/null -w '%{http_code}' -X POST -H "Host: $h" "$p/api/v1/auth/logout")" = 403 ] || no "$a nhận lệnh ghi thiếu Origin"
  done
  # Mỗi tiến trình chỉ biết mật khẩu của mình.
  for a in portal staff; do
    x=$(docker compose exec -T $a env </dev/null | sed -n 's/=.*//p' | grep -E '_DATABASE_URL$|PASSWORD' || true)
    [ "$x" = "$(tr a-z A-Z <<<$a)_DATABASE_URL" ] || no "$a thấy các biến: $(echo $x)"
  done
  [ -z "$(docker port "$(docker compose ps -q db)")" ] || no "cơ sở dữ liệu mở cổng ra ngoài"
  [ "$(sql "SELECT has_table_privilege('iw_portal','public.staff_accounts','SELECT') OR has_table_privilege('iw_portal','public.reviews','SELECT') OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('iw_owner','iw_portal','iw_staff') AND rolsuper)")" = f ] || no "quyền cơ sở dữ liệu rộng hơn thiết kế"
  [ $bad = 0 ] && echo "Đạt: $(get IMAGE) ở cổng $(get PORTAL_PORT) và $(get STAFF_PORT)"; return $bad
}

# --- Deploy một ảnh đã dựng. Lùi về bản cũ cũng là lệnh này.
deploy() { # ảnh
  local new=$1 old f have applied; docker image inspect "$new" >/dev/null 2>&1 || die "chưa có ảnh $new"
  old=$(get IMAGE); start_db || die "PostgreSQL không chạy"
  applied=$([ -z "$(sql "SELECT to_regclass('iw_meta.kysely_migration')")" ] || sql "SELECT name FROM iw_meta.kysely_migration ORDER BY 1")
  have=$(docker run --rm --network none "$new" sh -c 'ls db/migrations' </dev/null | sed 's/\.sql$//')
  for f in $applied; do grep -qx "$f" <<<"$have" || die "cơ sở dữ liệu đã có migration $f mà bản này chưa biết. Muốn về bản này phải khôi phục bản sao lưu trước đó: restore <tên>"; done
  made=
  if [ "$old" != none ]; then
    say "Dừng hai tiến trình và sao lưu"; stop_apps
    backup "before-${new##*:}" || { start_apps; die "chưa đổi gì, bản cũ chạy lại"; }
  fi
  mkdir -p previous; for f in $OPS; do cp "$f" "previous/$f"; done
  [ "$here" = "$app" ] || for f in $OPS; do cp "next/$f" "$f.new"; chmod 644 "$f.new"; mv "$f.new" "$f"; done
  put IMAGE "$new"
  say "Migration"
  if start_db && dc run --rm -T tool node db/migrate.ts && start_apps && check; then
    echo "$new $(date -Is)" >> RELEASES; echo "Xong: $new, trước đó $old"; prune; return 0
  fi
  [ "$old" != none ] || { stop_apps; put IMAGE none; die "lần đầu chưa chạy được, hai tiến trình đã dừng"; }
  say "Bản mới hỏng, trả lại bản cũ và dữ liệu lúc trước khi deploy"; stop_apps
  for f in $OPS; do cp "previous/$f" "$f.new"; chmod 644 "$f.new"; mv "$f.new" "$f"; done; put IMAGE "$old"
  if restore_into "$made" && start_apps && check; then die "bản mới không dùng được, bản cũ đã chạy lại"; fi
  die "NGUY CẤP: bản cũ cũng chưa chạy lại. Sao lưu ở $app/$made"
}
restore() { # tên thư mục trong backups/
  local b=backups/$1 now old; [[ $1 =~ ^[0-9a-z-]+$ ]] && [ -f "$b/SHA256SUMS" ] || die "không có bản sao lưu $1"
  now=$(get IMAGE); old=$(cat "$b/image"); [ "$old" != none ] && docker image inspect "$old" >/dev/null 2>&1 || die "chưa có ảnh $old; dựng ảnh trước: backend.sh <môi trường> build ${old##*:}"
  local db files; db=$(get DB_VOLUME) files=$(get FILES_VOLUME); stop_apps
  if [ "$now" != none ]; then backup before-restore || { start_apps; die "chưa đổi gì"; }; else put IMAGE "$old"; fi
  put IMAGE "$old"
  if restore_into "$b" && start_apps && check; then echo "$old $(date -Is) restore $1" >> RELEASES; echo "Đã khôi phục $1"; return 0; fi
  stop_apps; put IMAGE "$now"; put DB_VOLUME "$db"; put FILES_VOLUME "$files"; start_db; [ "$now" = none ] || start_apps || true
  die "khôi phục không thành, đã nối lại dữ liệu trước đó"
}

# --- Đưa hai tên miền dev- sang bản này. Tunnel giữ nguyên hai cổng 18172, 18173: chỉ đổi ai nghe ở đó.
LIVE_PORTS="18172 18173"
ports() { set -- $1; put PORTAL_PORT "$1"; put STAFF_PORT "$2"; }
switch() { # thư mục của bản cũ
  local old=$1; [ -f "$old/compose.yaml" ] || die "không thấy bản cũ ở $old"; [ "$(get PORTAL_PORT) $(get STAFF_PORT)" != "$LIVE_PORTS" ] || die "đã chuyển rồi"
  check || die "bản này chưa đạt, chưa chuyển"
  (cd "$old" && docker compose stop </dev/null 2>/dev/null && date -Is > SWITCHED); ports "$LIVE_PORTS"
  if start_apps && check; then echo "Hai cổng $LIVE_PORTS giờ do backend mới nghe. Quay lại: switch-back"; return 0; fi
  switch_back "$old"; die "chưa chuyển được, bản cũ đã nghe lại"
}
switch_back() {
  local old=$1; ports "$(get TRY_PORTS)"; start_apps || { echo "Backend mới chưa chạy lại được ở cổng thử."; stop_apps; }
  (cd "$old" && docker compose start </dev/null 2>/dev/null && rm -f SWITCHED) || die "bản cũ ở $old chưa chạy lại"
  echo "Bản cũ nghe lại ở $LIVE_PORTS."
}

cmd=${1:-}; [ $# = 0 ] || shift
case $cmd in
  init) lock; init "$@";;
  deploy) ready; lock; deploy "$1";;
  backup) ready; lock; made=; [ "$(get IMAGE)" != none ] || die "chưa deploy lần nào, chưa có gì để sao lưu"; backup "${1:-manual}"; prune;;
  restore) ready; lock; restore "$1";;
  check) ready; check;;
  status) ready; dc ps --format 'table {{.Service}}\t{{.Status}}\t{{.Ports}}'; echo; tail -n 5 RELEASES 2>/dev/null || true; echo; ls backups | tail -n 10; echo; p=$(get PROJECT); docker volume ls --format '{{.Name}}' | grep -E "^$p-(db|files)-" | grep -vxF -e "$(get DB_VOLUME)" -e "$(get FILES_VOLUME)" | sed 's/^/volume cũ, còn dữ liệu: /' || true;;
  run) ready; lock; [[ ${1:-} =~ ^scripts/[a-z-]+\.ts$ ]] || die "chỉ chạy tệp trong scripts/"; dc run --rm -T tool node "$@";;
  scan) ready; lock; case ${1:-} in on) dc up -d clamav;; off) dc stop clamav;; *) die "scan on hoặc scan off";; esac;;
  switch) ready; lock; switch "$1";;
  switch-back) ready; lock; switch_back "$1";;
  *) die "lệnh: init, deploy, backup, restore, check, status, run, scan, switch, switch-back";;
esac
