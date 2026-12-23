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
# Docker báo tiến độ qua stderr: chỉ hiện khi lệnh hỏng.
quiet() { local e; e=$("$@" 2>&1 >/dev/null) || { tail -n 8 <<<"$e"; return 1; }; }
# Tải ảnh PostgreSQL trước khi đụng tới bản đang chạy; Docker Hub thỉnh thoảng hỏng thoáng qua.
pull_db() { # tệp compose sắp dùng
  local i n; i=$(docker compose --project-directory "$app" -f "$1" config --images db </dev/null | grep ^postgres) || die "không đọc được $1"
  docker image inspect "$i" >/dev/null 2>&1 && return 0
  for n in 1 2 3; do if quiet docker pull -q "$i"; then return 0; fi; sleep $((n * 5)); done; die "chưa tải được ảnh $i, chưa đổi gì"
}
start_db() { quiet dc up -d db && healthy db; }
start_apps() { quiet dc up -d portal staff web || { echo "Không mở được các container."; return 1; }; healthy portal && healthy staff && healthy web; }
stop_apps() { dc stop portal staff 2>/dev/null; } # web vẫn chạy và trả 503 cho API trong lúc này
app_image() { echo "iw-backend:$(get TAG)"; }
have_images() { docker image inspect "iw-backend:$1" "iw-web:$1" >/dev/null 2>&1; }
lock() { exec 9>.lock; flock -n 9 || die "đang có lệnh khác chạy"; }
ready() { [ -f .env ] || die "chưa có môi trường, chạy init trước"; }

# --- Dựng lần đầu. Chạy lại được: phần nào có rồi thì giữ nguyên.
init() { # project portal_url staff_url portal_port staff_port net
  mkdir -p secrets config private backups; chmod 700 . secrets config private backups
  if [ ! -f .env ]; then
    local s; s=$(date +%Y%m%d%H%M%S)
    printf '%s\n' "PROJECT=$1" "PORTAL_URL=$2" "STAFF_URL=$3" "PORTAL_PORT=$4" "STAFF_PORT=$5" "TRY_PORTS=$4 $5" "NET=$6" "NOINDEX=1" "TAG=none" "DB_VOLUME=$1-db-$s" "FILES_VOLUME=$1-files-$s" > .env
  fi
  if [ ! -f secrets/owner.env ]; then # viết sau cùng, nên có tệp này là đã đủ bộ
    local o p t; o=$(openssl rand -hex 24) p=$(openssl rand -hex 24) t=$(openssl rand -hex 24)
    printf '%s\n' "POSTGRES_PASSWORD=$(openssl rand -hex 24)" "OWNER_PASSWORD=$o" "PORTAL_PASSWORD=$p" "STAFF_PASSWORD=$t" > secrets/db.env
    echo "PORTAL_DATABASE_URL=postgres://iw_portal:$p@db:5432/innovationworks" > secrets/portal.env
    echo "STAFF_DATABASE_URL=postgres://iw_staff:$t@db:5432/innovationworks" > secrets/staff.env
    echo "OWNER_DATABASE_URL=postgres://iw_owner:$o@db:5432/innovationworks" > secrets/owner.env
  fi
  [ -f config/common.env ] || echo "APP_ENV=dev" > config/common.env
  local v; for v in "$(get DB_VOLUME)" "$(get FILES_VOLUME)" "$(get PROJECT)-outbox" "$(get PROJECT)-clamav"; do docker volume create "$v" >/dev/null; done
  local f; for f in $OPS; do [ -f "$f" ] || cp "next/$f" "$f"; done; chmod 644 bootstrap.sh
  pull_db compose.yaml; start_db || die "PostgreSQL chưa chạy"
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
  docker run --rm --network none -v "$(get FILES_VOLUME):/data/files:ro" "$(app_image)" tar cf - -C /data/files . </dev/null > "$b.part/files.tar" || { echo "Sao lưu tệp hỏng."; return 1; }
  get TAG > "$b.part/tag"; (cd "$b.part" && sha256sum db.dump counts files.tar tag > SHA256SUMS && sha256sum -c --quiet SHA256SUMS) || return 1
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
  docker run --rm -i --network none -v "$(get FILES_VOLUME):/data/files" "$(app_image)" tar xpf - -C /data/files < "$1/files.tar" || return 1
  sql "$COUNTS" | diff "$1/counts" - || { echo "Số dòng sau khôi phục khác bản sao lưu."; return 1; }
  [ "$(sql "SELECT has_database_privilege('iw_portal', current_database(), 'TEMP') OR EXISTS (SELECT 1 FROM pg_database d, aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a WHERE d.datname = current_database() AND a.grantee = 0)")" = f ] || { echo "Quyền mức cơ sở dữ liệu không được giữ."; return 1; }
  # Việc dọn của tiến trình cán bộ xóa tệp lạ, nên hai bên phải khớp trước khi mở lại.
  [ -z "$(sql "SELECT to_regclass('public.files')")" ] && return 0
  sql "SELECT storage_key FROM files WHERE removed_at IS NULL ORDER BY 1" | LC_ALL=C sort > .want
  docker run --rm --network none -v "$(get FILES_VOLUME):/data/files:ro" "$(app_image)" sh -c 'cd /data/files && find . -type f' </dev/null | sed 's|^\./||' | LC_ALL=C sort > .have
  local lost; lost=$(LC_ALL=C comm -23 .want .have | wc -l); rm -f .want .have; [ "$lost" = 0 ] || { echo "Thiếu $lost tệp so với cơ sở dữ liệu."; return 1; }
}

# --- Kiểm. Không đổi gì.
PAGE_CSP="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
check() {
  local want bad=0 x a u h port t page file; no() { echo "Sai: $1"; bad=1; }
  code() { curl -s -m 10 -o /dev/null -w '%{http_code}' "$@"; }
  t=$(get TAG)
  for a in portal staff web; do
    x=$(docker compose ps -q $a); [ -n "$x" ] || { no "$a không chạy"; continue; }
    [ "$(docker inspect -f '{{.Config.Image}} {{.HostConfig.ReadonlyRootfs}} {{.Config.User}}' "$x")" = "$([ $a = web ] && echo "iw-web:$t true nginx" || echo "iw-backend:$t true node")" ] || no "$a không chạy đúng ảnh, đúng người dùng, hệ tệp chỉ đọc"
  done
  for a in portal staff; do
    [ $a = portal ] && { u=$(get PORTAL_URL); port=$(get PORTAL_PORT); } || { u=$(get STAFF_URL); port=$(get STAFF_PORT); }
    h=${u#https://}; x=http://127.0.0.1:$port
    [[ $(curl -s -m 10 -H "Host: $h" "$x/healthz") == *"\"ok\":true,\"app\":\"$a\""* ]] || no "$u/healthz"
    [ "$(code -H "Host: $h" "$x/api/v1/catalog")" = "$([ $a = portal ] && echo 200 || echo 401)" ] || no "$u/api/v1 không trả lời đúng"
    [ "$(code -H "Host: $h" "$x/api/khac")" = 404 ] || no "$u/api/khac"
    [ "$(code -H 'Host: la.example' "$x/api/v1/catalog")" = 421 ] || no "$a nhận tên miền lạ"
    [ "$(code -X POST -H "Host: $h" "$x/api/v1/auth/logout")" = 403 ] || no "$a nhận lệnh ghi thiếu Origin"
    [ "$(curl -s -m 10 -o /dev/null -w '%{http_code} %{redirect_url}' -H "Host: $h" -H 'X-Forwarded-Proto: http' "$x/a/b?c=1&d=2")" = "302 $u/a/b?c=1&d=2" ] || no "$u không chuyển http sang https cùng đường dẫn"
    [[ $(curl -s -m 10 -d '{}' -H "Host: $h" -H "Origin: $u" -H 'X-Forwarded-Proto: http' "$x/api/v1/auth/login") == *'"origin_refused"'* ]] || no "$u nhận dữ liệu gửi qua http"
    page=$(curl -s -m 10 -D - -H "Host: $h" "$x/healthz" | tr -d '\r' | tr 'A-Z' 'a-z')
    for x in 'strict-transport-security: max-age=86400' 'x-content-type-options: nosniff' 'x-frame-options: deny' 'referrer-policy: no-referrer' "content-security-policy: default-src 'none'" $([ "$(get NOINDEX)" != 1 ] || echo x-robots-tag:); do [[ $page == *"$x"* ]] || no "$u thiếu header $x"; done
    x=http://127.0.0.1:$port; has_page $a || continue
    page=$(curl -s -m 10 -H "Host: $h" "$x/"); file=$(grep -oE '/assets/[^"]+\.js' <<<"$page" | head -n 1)
    [ -n "$file" ] && [[ $(curl -s -m 10 -D - -o /dev/null -w '%{http_code}' -H "Host: $h" "$x$file") == *immutable*200 ]] || no "$u không mở được trang"
    # So nguyên văn: nới CSP (như thêm unsafe-inline) cũng là sai. Trùng với CSP trong staff/vite.config.ts.
    for t in / /mot/duong-dan "$file"; do
      page=$(curl -s -m 10 -D - -o /dev/null -H "Host: $h" "$x$t" | tr -d '\r' | tr 'A-Z' 'a-z')
      for want in "content-security-policy: $PAGE_CSP" 'referrer-policy: no-referrer' 'x-content-type-options: nosniff' 'x-frame-options: deny'; do [ "$(grep "^${want%%:*}:" <<<"$page")" = "$want" ] || no "$u$t: header ${want%%:*} khác thiết kế"; done
    done; t=$(get TAG)
    [ "$(code -H "Host: $h" "$x/assets/khong-co.js") $(code -H "Host: $h" "$x/khong-co.png")" = "404 404" ] || no "$u trả trang thay cho file không có"
  done
  # Mỗi tiến trình chỉ biết mật khẩu của mình.
  for a in portal staff web; do
    x=$(docker compose exec -T $a env </dev/null | sed -n 's/=.*//p' | grep -E '_DATABASE_URL$|PASSWORD' || true)
    [ "$x" = "$([ $a = web ] || echo "$(tr a-z A-Z <<<$a)_DATABASE_URL")" ] || no "$a thấy các biến: $(echo $x)"
  done
  # Ai gọi thẳng được tiến trình thì tự khai được địa chỉ và vượt giới hạn đăng nhập, nên nó chỉ nghe trên mạng nối với nginx.
  for a in portal:62 staff:78; do
    x=$(docker compose exec -T ${a%:*} netstat -ltn </dev/null | awk '$4 !~ /^127\./ && $6 == "LISTEN" {print $4}' | sort | xargs)
    [ "$x" = "$(get NET).${a#*:}:8080" ] || no "${a%:*} nghe ở: $x"
  done
  # Cả bộ chỉ được mở đúng hai cổng của nginx, trên 127.0.0.1.
  x=$(docker ps -q --filter "label=com.docker.compose.project=$(get PROJECT)" | xargs docker inspect -f '{{$n := index .Config.Labels "com.docker.compose.service"}}{{range $p, $l := .NetworkSettings.Ports}}{{range $l}}{{$n}} {{.HostIp}}:{{.HostPort}} {{$p}}{{"\n"}}{{end}}{{end}}{{if eq .HostConfig.NetworkMode "host"}}{{$n}} dùng mạng của máy chủ{{"\n"}}{{end}}' | sed '/^$/d' | sort)
  [ "$x" = "$(printf '%s\n' "web 127.0.0.1:$(get PORTAL_PORT) 8081/tcp" "web 127.0.0.1:$(get STAFF_PORT) 8082/tcp" | sort)" ] || no "cổng mở trên máy chủ khác thiết kế: $(tr '\n' ';' <<<"$x")"
  for a in "portal-web portal web" "staff-web staff web" "portal-db db portal" "staff-db db staff" "edge web" "out staff" "scan staff" "signatures"; do # lệnh run giữ khóa nên không có container tool lúc kiểm
    [ -z "$(dc ps -q clamav)" ] || case $a in scan*) a="scan clamav staff";; signatures) a="signatures clamav";; esac
    x=$(docker network inspect -f '{{range .Containers}}{{.Name}}{{"\n"}}{{end}}' "$(get PROJECT)_${a%% *}" 2>/dev/null | sed "/^$/d; s/^$(get PROJECT)-//; s/-1$//" | sort | xargs || true) # mạng chưa có thì coi như trống
    [ "$a" = "${a%% *}${x:+ $x}" ] || no "mạng ${a%% *} có: $x"
  done
  [ "$(sql "SELECT has_table_privilege('iw_portal','public.staff_accounts','SELECT') OR has_table_privilege('iw_portal','public.reviews','SELECT') OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('iw_owner','iw_portal','iw_staff') AND rolsuper)")" = f ] || no "quyền cơ sở dữ liệu rộng hơn thiết kế"
  [ $bad = 0 ] && echo "Đạt: bản $t ở cổng $(get PORTAL_PORT) và $(get STAFF_PORT)"; return $bad
}
has_page() { docker compose exec -T web test -f "/srv/$1/index.html" </dev/null 2>/dev/null; }

# --- Deploy một bản đã dựng ảnh. Lùi về bản cũ cũng là lệnh này.
deploy() { # 10 ký tự đầu của commit
  local new=$1 old f have applied; have_images "$new" || die "chưa có ảnh của $new"
  [ "$here" = "$app" ] || pull_db next/compose.yaml; old=$(get TAG); start_db || die "PostgreSQL không chạy"
  applied=$([ -z "$(sql "SELECT to_regclass('iw_meta.kysely_migration')")" ] || sql "SELECT name FROM iw_meta.kysely_migration ORDER BY 1")
  have=$(docker run --rm --network none "iw-backend:$new" sh -c 'ls db/migrations' </dev/null | sed 's/\.sql$//')
  for f in $applied; do grep -qx "$f" <<<"$have" || die "cơ sở dữ liệu đã có migration $f mà bản này chưa biết. Muốn về bản này phải khôi phục bản sao lưu trước đó: restore <tên>"; done
  made=
  if [ "$old" != none ]; then
    say "Dừng hai tiến trình và sao lưu"; stop_apps
    backup "before-$new" || { start_apps; die "chưa đổi gì, bản cũ chạy lại"; }
  fi
  mkdir -p previous; for f in $OPS; do cp "$f" "previous/$f"; done
  [ "$here" = "$app" ] || for f in $OPS; do cp "next/$f" "$f.new"; chmod 644 "$f.new"; mv "$f.new" "$f"; done
  put TAG "$new"
  say "Migration"
  if start_db && dc run --rm -T tool node db/migrate.ts && start_apps && check; then
    echo "$new $(date -Is)" >> RELEASES; echo "Xong: $new, trước đó $old"; prune; return 0
  fi
  [ "$old" != none ] || { dc stop portal staff web 2>/dev/null; put TAG none; die "lần đầu chưa chạy được, hai tiến trình đã dừng"; }
  say "Bản mới hỏng, trả lại bản cũ và dữ liệu lúc trước khi deploy"; stop_apps
  for f in $OPS; do cp "previous/$f" "$f.new"; chmod 644 "$f.new"; mv "$f.new" "$f"; done; put TAG "$old"
  if restore_into "$made" && start_apps && check; then die "bản mới không dùng được, bản cũ đã chạy lại"; fi
  die "NGUY CẤP: bản cũ cũng chưa chạy lại. Sao lưu ở $app/$made"
}
restore() { # tên thư mục trong backups/
  local b=backups/$1 now old; [[ $1 =~ ^[0-9a-z-]+$ ]] && [ -f "$b/SHA256SUMS" ] || die "không có bản sao lưu $1"
  now=$(get TAG); old=$(cat "$b/tag"); [ "$old" != none ] && have_images "$old" || die "chưa có ảnh của $old; dựng ảnh trước: backend.sh <môi trường> build $old"
  local db files; db=$(get DB_VOLUME) files=$(get FILES_VOLUME); stop_apps
  if [ "$now" != none ]; then backup before-restore || { start_apps; die "chưa đổi gì"; }; else put TAG "$old"; fi
  put TAG "$old"
  if restore_into "$b" && start_apps && check; then echo "$old $(date -Is) restore $1" >> RELEASES; echo "Đã khôi phục $1"; return 0; fi
  stop_apps; put TAG "$now"; put DB_VOLUME "$db"; put FILES_VOLUME "$files"; start_db; [ "$now" = none ] || start_apps || true
  die "khôi phục không thành, đã nối lại dữ liệu trước đó"
}

# --- Đưa từng tên miền dev- sang bản này. Tunnel giữ nguyên hai cổng: chỉ đổi ai nghe ở đó.
# shellcheck disable=SC2034 # đọc gián tiếp qua ${!k}
LIVE_portal=18172 LIVE_staff=18173 KEY_portal=PORTAL_PORT KEY_staff=STAFF_PORT
moved() { local k=KEY_$1 l=LIVE_$1; [ "$(get "${!k}")" = "${!l}" ]; }
place() { # portal|staff live|try
  local k=KEY_$1 l=LIVE_$1; set -- "$1" "$2" $(get TRY_PORTS)
  if [ "$2" = live ]; then put "${!k}" "${!l}"; elif [ "$1" = portal ]; then put "${!k}" "$3"; else put "${!k}" "$4"; fi
}
# Bản cũ chỉ còn nghe ở những địa chỉ chưa chuyển. Tệp cổng gốc của nó được giữ lại để trả về y nguyên.
old_follow() ( # thư mục bản cũ
  local keep='' gone='' a l; for a in portal staff; do l=LIVE_$a; if moved $a; then gone="$gone $a"; else keep="$keep ${!l}"; fi; done
  cd "$1"; f=compose.override.yaml; [ -f $f.goc ] || cp $f $f.goc
  if [ -z "$gone" ]; then mv $f.goc $f; rm -f SWITCHED; else
    echo "$gone" > SWITCHED; { printf 'services:\n  web:\n    ports: !override\n'; for l in ${keep:-0}; do echo "      - \"127.0.0.1:$l:80\""; done; } > $f
  fi
  if [ -z "$keep" ]; then docker compose stop </dev/null 2>/dev/null; else quiet docker compose up -d --wait; fi
)
switch() { # portal|staff, thư mục bản cũ
  local a=$1 old=$2; [ -f "$old/compose.override.yaml" ] || die "không thấy bản cũ ở $old"; ! moved "$a" || die "địa chỉ này đã chuyển rồi"
  has_page "$a" || die "bản này chưa có trang cho địa chỉ đó, chuyển thì người dùng thấy trang trống"
  check || die "bản này chưa đạt, chưa chuyển"
  place "$a" live
  if old_follow "$old" && start_apps && check; then echo "Đã chuyển $a sang backend mới. Quay lại: switch-back $a"; return 0; fi
  switch_back "$a" "$old"; die "chưa chuyển được, bản cũ đã nghe lại"
}
switch_back() {
  local a=$1 old=$2; moved "$a" || die "địa chỉ này đang ở bản cũ"; place "$a" try
  start_apps || { echo "Backend mới chưa chạy lại được ở cổng thử, tạm dừng nó."; dc stop web 2>/dev/null; }
  old_follow "$old" || die "bản cũ ở $old chưa chạy lại"; echo "Đã trả $a về bản cũ."
}
address() { case ${1:-} in portal|staff) ;; *) die "ghi rõ địa chỉ: portal hoặc staff";; esac; }

cmd=${1:-}; [ $# = 0 ] || shift
case $cmd in
  init) lock; init "$@";;
  deploy) ready; lock; deploy "$1";;
  backup) ready; lock; made=; [ "$(get TAG)" != none ] || die "chưa deploy lần nào, chưa có gì để sao lưu"; backup "${1:-manual}"; prune;;
  restore) ready; lock; restore "$1";;
  check) ready; check;;
  status) ready; dc ps --format 'table {{.Service}}\t{{.Status}}\t{{.Ports}}'; echo; tail -n 5 RELEASES 2>/dev/null || true; echo; ls backups | tail -n 10; echo; p=$(get PROJECT); docker volume ls --format '{{.Name}}' | grep -E "^$p-(db|files)-" | grep -vxF -e "$(get DB_VOLUME)" -e "$(get FILES_VOLUME)" | sed 's/^/volume cũ, còn dữ liệu: /' || true;;
  run) ready; lock; [[ ${1:-} =~ ^scripts/[a-z-]+\.ts$ ]] || die "chỉ chạy tệp trong scripts/"; dc run --rm -T tool node "$@";;
  scan) ready; lock; case ${1:-} in on) dc up -d clamav;; off) dc stop clamav;; *) die "scan on hoặc scan off";; esac;;
  switch) ready; lock; address "${1:-}"; switch "$@";;
  switch-back) ready; lock; address "${1:-}"; switch_back "$@";;
  *) die "lệnh: init, deploy, backup, restore, check, status, run, scan, switch, switch-back";;
esac
