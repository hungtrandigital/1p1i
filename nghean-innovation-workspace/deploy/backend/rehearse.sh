#!/usr/bin/env bash
# Diễn tập trên máy này, từ máy chủ trống: dựng, deploy, dữ liệu mẫu, sao lưu, bản hỏng, lùi, khôi phục, chuyển tên miền.
# Máy chủ giả là một container có Docker và SSH riêng, nên chạy đúng backend.sh và server.sh thật. Xong thì xóa hết.
#   rehearse.sh          chạy cả bài (10 đến 15 phút); KEEP=1 để giữ máy chủ giả lại xem
#   IW_SKIP_TESTS=1      bỏ bộ kiểm thử của backend ở lần deploy đầu, khi đã chạy riêng
#   PAGES_UNCHECKED=1    dựng trang quản trị mà không kiểm test và kiểu dữ liệu, khi staff/ chưa kịp khớp backend. Chỉ có ở bản diễn tập
# Chỉ thử mã đã commit ở nhánh hiện tại. WITH="ref ref" gộp thêm nhánh chưa vào main, ví dụ PR đang chờ.
set -euo pipefail
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false
top=$(git -C "$(dirname "$0")" rev-parse --show-toplevel); W=nghean-innovation-workspace; t=$(mktemp -d); box=iw-thu
end() { rc=$?; if [ -z "${KEEP:-}" ]; then docker rm -fv $box >/dev/null 2>&1 || true; rm -rf "$t"; else echo "Còn giữ: container $box, thư mục $t"; fi; exit $rc; }
if docker inspect $box >/dev/null 2>&1; then echo "Đang có container $box. Xóa nó trước nếu là của lần diễn tập cũ."; exit 1; fi
trap end EXIT
n=0; ok() { n=$((n + 1)); echo "  [đạt $n] $1"; }; no() { echo "  [HỎNG] $1"; exit 1; }
want() { local what=$1; shift; if "$@" >"$t/out" 2>&1; then ok "$what"; else cat "$t/out"; no "$what"; fi; }
deny() { local what=$1 text=$2; shift 2; if "$@" >"$t/out" 2>&1; then cat "$t/out"; no "$what"; elif grep -q "$text" "$t/out"; then ok "$what"; else cat "$t/out"; no "$what (sai lý do)"; fi; }

echo "== Máy chủ giả"
ssh-keygen -q -t ed25519 -N '' -f "$t/key"
docker run -d --privileged --name $box -p 127.0.0.1::22 docker:29-dind >/dev/null
docker exec -i $box sh -s >/dev/null <<S
set -e
apk add -q --no-progress bash openssh curl openssl coreutils findutils diffutils sed tar util-linux-misc flock
adduser -D -u 1000 -s /bin/bash thu 2>/dev/null; echo "thu:\$(openssl rand -hex 16)" | chpasswd; addgroup thu docker 2>/dev/null || { addgroup -g 2375 docker; addgroup thu docker; }
mkdir -p /home/thu/.ssh; echo "$(cat "$t/key.pub")" > /home/thu/.ssh/authorized_keys; chown -R thu /home/thu/.ssh; chmod 700 /home/thu/.ssh; chmod 600 /home/thu/.ssh/authorized_keys
ssh-keygen -A; /usr/sbin/sshd
until docker info >/dev/null 2>&1; do sleep 1; done; chgrp docker /var/run/docker.sock; chmod 660 /var/run/docker.sock
S
port=$(docker port $box 22 | head -1 | sed 's/.*://')
printf '%s\n' "Host iw-thu" "HostName 127.0.0.1" "Port $port" "User thu" "IdentityFile $(cygpath -m "$t/key" 2>/dev/null || echo "$t/key")" "IdentitiesOnly yes" "BatchMode yes" "StrictHostKeyChecking no" "UserKnownHostsFile /dev/null" "LogLevel ERROR" > "$t/ssh"
export IW_SSH_CONFIG=$t/ssh; on() { ssh -F "$t/ssh" iw-thu "$@"; }
want "vào được máy chủ giả, dùng được Docker" on 'docker version && flock --version'

# Các commit thử nằm trong bản sao của repo, không đụng repo thật.
git clone -q "$top" "$t/repo"; cd "$t/repo"; git config user.name thu; git config user.email thu@example.test
for r in ${WITH:-}; do git fetch -q "$top" "$(git -C "$top" rev-parse "$r"):refs/heads/them-$n-${r//\//-}"; git merge -q --no-edit "them-$n-${r//\//-}"; done
[ -z "${PAGES_UNCHECKED:-}" ] || { sed -i "s/^RUN npm test && npm run build$/RUN npx vite build/" $W/deploy/backend/Dockerfile; git commit -qam "bỏ kiểm trang"; echo "Trang quản trị dựng không qua kiểm thử."; }
good=$(git rev-parse HEAD); run() { bash "$t/repo/$W/deploy/backend/backend.sh" thu "$@"; }
sql() { on "cd apps/1p1i-dev-api && docker compose exec -T db psql -U postgres -d innovationworks -Atqc \"$1\"" </dev/null; }
state() { sql "SELECT (SELECT count(*) FROM cases)||' '||(SELECT count(*) FROM staff_accounts)||' '||(SELECT count(*) FROM audit_log)||' '||(SELECT count(*) FROM files)"; }

echo "== Bản dev cũ đang chạy ở 18172, 18173"
on 'mkdir -p apps/1p1i-dev/data'; git archive "HEAD:$W" dist server | on 'tar xf - -C apps/1p1i-dev'; git archive "HEAD:$W/deploy" compose.yaml | on 'tar xf - -C apps/1p1i-dev'
on 'cd apps/1p1i-dev && printf "%s\n" SITE_URL=https://dev-1p1i.prismate.online STAFF_URL=https://dev-admin-1p1i.prismate.online WEB_PORT=18172 NOINDEX=1 > .env && printf "services:\n  web:\n    ports: [\"127.0.0.1:18173:80\"]\n" > compose.override.yaml && docker compose up -d --quiet-pull >/dev/null 2>&1'
old_up() { on "curl -sf --retry 15 --retry-all-errors --retry-delay 1 -o /dev/null -H 'Host: dev-1p1i.prismate.online' http://127.0.0.1:18172/"; }; want "bản cũ trả lời" old_up

echo "== Dựng và deploy lần đầu"
want "init từ trống" run init
sum() { on 'cd apps/1p1i-dev-api && sha256sum .env secrets/*'; }; before=$(sum); want "init lần hai" run init; [ "$before" = "$(sum)" ] && ok "init lần hai không đổi mật khẩu hay cấu hình" || no "init đổi tệp"
[ -z "$(on 'find apps/1p1i-dev-api -maxdepth 2 \( -path "*/secrets*" -o -name .env -o -name private -o -name backups \) -perm /077')" ] && ok "bí mật, sao lưu chỉ chủ thư mục đọc được" || no "quyền tệp"
want "deploy lần đầu${IW_SKIP_TESTS:+ (bỏ kiểm thử backend)}" run deploy; grep -E 'pass|Đạt' "$t/out"
want "kiểm lại độc lập" run check; want "bản cũ không bị ảnh hưởng" old_up
on 'cd apps/1p1i-dev-api && printf "services:\n  staff:\n    networks: [staff-web, edge]\n    ports: [\"0.0.0.0:18199:8080\"]\n" > compose.override.yaml && docker compose up -d --wait staff 2>/dev/null' </dev/null
deny "mở thêm một cổng thì lệnh kiểm báo lỗi" "cổng mở trên máy chủ khác thiết kế" run check; grep -q 'mạng edge có: staff web' "$t/out" && ok "nối thêm mạng cũng bị báo" || no "nối thêm mạng"
on 'cd apps/1p1i-dev-api && rm compose.override.yaml && docker compose up -d --wait staff 2>/dev/null' </dev/null; want "gỡ ra thì đạt lại" run check
from() { on "docker run --rm --network 1p1i-dev-api_$1 \$(sed -n 's/^TAG=/iw-backend:/p' apps/1p1i-dev-api/.env) wget -T 3 -O - http://$2:8080/healthz" </dev/null; }
for m in scan staff-db out; do from $m staff >"$t/out" 2>&1 && no "mạng $m gọi được tiến trình cán bộ" || ok "mạng $m không gọi được tiến trình cán bộ"; from $m 10.251.7.78 >"$t/out" 2>&1 && no "mạng $m gọi được bằng địa chỉ" || ok "mạng $m không gọi được cả bằng địa chỉ"; done
want "mạng của nginx thì gọi được (phép thử trên có giá trị)" from staff-web staff
on 'cd apps/1p1i-dev-api && printf "services:\n  staff:\n    environment: {HOST: 0.0.0.0}\n" > compose.override.yaml && docker compose up -d --wait staff 2>/dev/null' </dev/null
deny "tiến trình nghe mọi mạng thì lệnh kiểm báo lỗi" "staff nghe ở: " run check; from scan staff >/dev/null 2>&1 && ok "và đúng là khi đó mạng quét gọi được" || no "phép thử mạng không phân biệt được"
on 'cd apps/1p1i-dev-api && rm compose.override.yaml && docker compose up -d --wait staff 2>/dev/null' </dev/null; want "trả lại thì đạt" run check
on 'cd apps/1p1i-dev-api && c=$(docker compose ps -q web) && docker exec $c cat /etc/iw/nginx.conf | sed "s/script-src .self./& '"'unsafe-inline'"'/" > /tmp/long.conf && printf "services:\n  web:\n    volumes: [\"/tmp/long.conf:/etc/iw/nginx.conf:ro\"]\n" > compose.override.yaml && docker compose up -d --wait web 2>/dev/null' </dev/null
deny "nới CSP của trang thì lệnh kiểm báo lỗi" "header content-security-policy khác thiết kế" run check
on 'cd apps/1p1i-dev-api && rm compose.override.yaml && docker compose up -d --wait web 2>/dev/null' </dev/null; want "trả lại CSP thì đạt" run check
want "nạp dữ liệu mẫu" run run scripts/sample.ts load; run run scripts/sample.ts load >/dev/null 2>&1 && no "nạp hai lần" || ok "nạp lần hai bị từ chối"
[ "$(on 'stat -c %a apps/1p1i-dev-api/private/sample-accounts.txt')" = 600 ] && ok "tệp mật khẩu mẫu quyền 600" || no "quyền tệp mẫu"
# Đăng nhập thật bằng một tài khoản mẫu; mật khẩu không ra khỏi máy chủ giả.
login() { on 'cd apps/1p1i-dev-api && IFS="	" read -r u p _ < private/sample-accounts.txt && curl -s -o /dev/null -w "%{http_code}" -H "Host: dev-admin-1p1i.prismate.online" -H "Origin: https://dev-admin-1p1i.prismate.online" -H "Content-Type: application/json" -d "{\"login\":\"$u\",\"password\":\"$p\"}" http://127.0.0.1:'"$1"'/api/v1/auth/login'; }
[ "$(login 18183)" = 200 ] && ok "đăng nhập cán bộ mẫu" || no "đăng nhập: $(login 18183)"
echo "== Lớp web"
S=dev-admin-1p1i.prismate.online; web() { on "curl -s -m 60 -H 'Host: $S' $*"; }
web -D - http://127.0.0.1:18183/ > "$t/page"; js=$(grep -oE '/assets/[^"]+\.js' "$t/page" | head -1); icon=$(grep -oE 'rel="icon" href="[^"]+' "$t/page" | sed 's/.*"//')
grep -qi '^cache-control: no-store' "$t/page" && grep -q 'id="root"' "$t/page" && ok "trang quản trị mở được, không cache" || no "trang quản trị"
codes() { on "for u in $2; do curl -s -o /dev/null -w '%{http_code} ' -H 'Host: $1' http://127.0.0.1:\$u; done"; }
[ "$(codes $S "18183$js 18183/mot/duong-dan 18183$icon 18183/assets/x.js 18183/x.map 18183/.env")" = "200 200 200 404 404 404 " ] && ok "file thật, đường dẫn của trang, file không có" || no "file tĩnh"
[ "$(codes dev-1p1i.prismate.online "18183/ 18182/")" = "421 404 " ] && ok "địa chỉ cổng không mở được trang quản trị" || no "lẫn địa chỉ"
[ "$(web -D - -o /dev/null http://127.0.0.1:18183/api/v1/me | tr -d '\r' | grep -ciE '^(cache-control|x-content-type-options|content-security-policy|strict-transport-security):')" = 4 ] && ok "API không bị lặp header" || no "header API"
# Người dùng tự gửi phần đầu của X-Forwarded-For; Cloudflare nối địa chỉ thật vào cuối. Giới hạn 60 lần sai mỗi địa chỉ phải tính theo phần cuối.
try() { web "-o /dev/null -w '%{http_code}\n' -H 'Origin: https://$S' -H 'Content-Type: application/json' -H 'X-Real-IP: 9.9.9.$1' -H 'Forwarded: for=9.9.9.$1' -H 'X-Forwarded-For: 9.9.9.$1,$2' -d '{\"login\":\"khongco$1@example.test\",\"password\":\"saisaisai\"}' http://127.0.0.1:18183/api/v1/auth/login"; }
last=; for i in $(seq 1 64); do last=$(try "$i" 203.0.113.9); done
[ "$last" = 429 ] && ok "đổi địa chỉ giả không vượt được giới hạn đăng nhập" || no "giới hạn đăng nhập: $last"
last=$(try 200 203.0.113.10); [ "$last" != 429 ] && ok "người ở địa chỉ khác không bị chặn lây ($last)" || no "mọi người bị tính chung một địa chỉ"
up() { on "head -c $1 /dev/zero | curl -s -m 60 -w ' %{http_code}' -X POST -H 'Host: $S' -H 'Origin: https://$S' -H 'Content-Type: application/octet-stream' $2 --data-binary @- http://127.0.0.1:18183/api/v1/cases/019b0000-0001-7000-8000-000000000001/files"; }
[[ $(up 15000000 '') == *'"unauthenticated"'*401 ]] && ok "tệp 15 MB chưa đăng nhập: bị từ chối đúng mã, không phải 502" || no "tải tệp: $(up 15000000 '')"
[[ $(up 22000000 '') == *'"too_large"'*413 ]] && ok "tệp quá 20 MB: 413 đúng dạng lỗi" || no "tệp quá lớn: $(up 22000000 '')"
web -D - -d '{}' -H "'Origin: https://$S'" -H "'X-Forwarded-Proto: http'" http://127.0.0.1:18183/api/v1/auth/login | tr -d '\r' > "$t/plain"
id=$(sed -n 's/^X-Request-Id: //Ip' "$t/plain"); grep -q '^HTTP.* 403' "$t/plain" && grep -qi '^cache-control: no-store' "$t/plain" && [ -n "$id" ] && grep -q "\"code\":\"origin_refused\".*\"requestId\":\"$id\"" "$t/plain" && ok "gửi qua http bị từ chối, thân lỗi đúng hợp đồng" || { cat "$t/plain"; no "gửi qua http"; }
on 'cd apps/1p1i-dev-api && docker compose stop staff 2>/dev/null' </dev/null; [[ $(web -w ' %{http_code}' http://127.0.0.1:18183/api/v1/me) == *'"unavailable"'*503 ]] && ok "tiến trình tắt: 503 đúng dạng lỗi" || no "503"
on 'cd apps/1p1i-dev-api && docker compose up -d --wait staff 2>/dev/null' </dev/null; [ "$(login 18183)" = 200 ] && ok "tiến trình chạy lại thì web nối lại được" || no "web không nối lại"
[ "$(on "cd apps/1p1i-dev-api && docker compose logs --no-log-prefix web 2>&1 | grep -c '203.0.113'" </dev/null)" = 0 ] && ok "log web không có địa chỉ người dùng" || no "log có IP"
deny "cổng gọi thẳng tiến trình cán bộ" "bad address" on "cd apps/1p1i-dev-api && docker compose exec -T portal wget -T 3 -O - http://staff:8080/healthz" </dev/null

# Một tệp thật trong kho, có dòng trong cơ sở dữ liệu.
on 'cd apps/1p1i-dev-api && docker compose exec -T staff node -e "const f=require(\"fs\"),k=\"ab/ab000000-0000-4000-8000-000000000001\";f.mkdirSync(\"/data/files/ab\",{recursive:true});f.writeFileSync(\"/data/files/\"+k,\"noi dung thu\",{mode:0o600})"' </dev/null
sql "INSERT INTO files (storage_key,name,mime,size_bytes,sha256,case_id,uploaded_by_staff) SELECT 'ab/ab000000-0000-4000-8000-000000000001','thu.pdf','application/pdf',12,repeat('a',64),(SELECT id FROM cases LIMIT 1),(SELECT id FROM staff_accounts LIMIT 1)"
s1=$(state); blob() { on 'cd apps/1p1i-dev-api && docker compose exec -T portal cat /data/files/ab/ab000000-0000-4000-8000-000000000001' </dev/null; }; [ "$(blob)" = "noi dung thu" ] && ok "cổng và cán bộ dùng chung kho tệp" || no "kho tệp"

echo "== Bản hỏng thì tự trả lại"
export IW_SKIP_TESTS=1; add() { mkdir -p "$(dirname "$1")"; printf '%s\n' "$2" > "$1"; git add -A; git commit -qm "$3"; }
add $W/backend/db/migrations/0901_hong.sql "CREATE TABLE thu_hong (id int); SELECT 1/0;" "migration hỏng"
deny "migration hỏng: bản cũ chạy lại" "bản cũ đã chạy lại" run deploy; [ "$(state)" = "$s1" ] && [ "$(blob)" = "noi dung thu" ] && ok "dữ liệu và tệp còn đủ" || no "dữ liệu sau migration hỏng"
git reset -q --hard "$good"; add $W/backend/db/migrations/0902_them.sql "CREATE TABLE thu_them (id int);" "có bảng mới"; sed -i '1i process.exit(3);' $W/backend/main.ts; git commit -qam "không khởi động được"
deny "bản không khởi động được sau khi đã đổi bảng: bản cũ chạy lại" "bản cũ đã chạy lại" run deploy
[ "$(sql "SELECT to_regclass('public.thu_them') IS NULL")" = t ] && [ "$(state)" = "$s1" ] && ok "bảng mới đã được gỡ theo bản sao lưu" || no "bảng mới còn lại"
want "kiểm sau hai lần hỏng" run check; [ "$(login 18183)" = 200 ] && ok "mật khẩu cũ còn đăng nhập được" || no "đăng nhập sau khi trả lại"

echo "== Lùi bản và khôi phục"
git reset -q --hard "$good"; add $W/backend/ghi-chu.txt "bản mới, không đổi bảng" "bản mới"; new=$(git rev-parse HEAD)
want "deploy bản mới" run deploy; deny "bản cũ hơn bị từ chối khi thiếu --rollback" "thêm --rollback" run deploy "$good"
want "lùi về bản cũ" run deploy --rollback "$good"; want "lên lại bản mới" run deploy "$new"; [ "$(state)" = "$s1" ] && ok "dữ liệu không đổi khi lùi và lên lại" || no "dữ liệu khi lùi"
want "sao lưu tay" run backup moc; b=$(grep -o '[0-9]\{8\}-[0-9]\{6\}-moc' "$t/out" | head -1)
add $W/backend/db/migrations/0903_them.sql "CREATE TABLE thu_ba (id int);" "có bảng mới"; echo '  thu_ba: {kind: "S", portal: null, staff: null},' > "$t/line"; sed -i "/^export const TABLES/r $t/line" $W/backend/db/grants.ts; git commit -qam "quyền"
want "deploy bản có migration" run deploy; deny "lùi qua migration bị từ chối" "phải khôi phục" run deploy --rollback "$new"
sql "DELETE FROM staff_sessions; UPDATE org_units SET name = 'da sua'"; on 'cd apps/1p1i-dev-api && docker compose exec -T staff rm /data/files/ab/ab000000-0000-4000-8000-000000000001' </dev/null
want "khôi phục sang cụm mới" run restore "$b"; [ "$(state)" = "$s1" ] && [ "$(blob)" = "noi dung thu" ] && [ "$(sql "SELECT count(*) FROM org_units WHERE name = 'da sua'")" = 0 ] && ok "dữ liệu và tệp về đúng mốc" || no "khôi phục"
[ "$(login 18183)" = 200 ] && ok "đăng nhập được trên cụm mới" || no "đăng nhập sau khôi phục"
want "gửi, dọn tệp và hàng đợi không báo lỗi" on 'cd apps/1p1i-dev-api && sleep 5 && ! docker compose logs --no-log-prefix staff portal | grep "\"level\":50"'
on "cd apps/1p1i-dev-api/backups && cp -r $b 20200101-000000-hong && printf x >> 20200101-000000-hong/db.dump"; deny "bản sao lưu bị sửa thì không khôi phục" "đã nối lại dữ liệu" run restore 20200101-000000-hong; [ "$(state)" = "$s1" ] && ok "dữ liệu còn nguyên" || no "dữ liệu sau khôi phục hỏng"; want "kiểm" run check
want "deploy lại bản mới nhất" run deploy
before=$(sql "SELECT count(*) FROM cases"); on 'cd apps/1p1i-dev-api && docker compose --profile tool --profile scan down -v' >/dev/null 2>&1 </dev/null; want "mở lại sau down -v" on 'cd apps/1p1i-dev-api && docker compose up -d --wait'; [ "$(sql "SELECT count(*) FROM cases")" = "$before" ] && ok "down -v không xóa được dữ liệu" || no "mất dữ liệu"

echo "== Chuyển từng tên miền rồi quay lại"
deny "cổng chưa có trang thì không cho chuyển" "chưa có trang" run switch portal
at() { on "curl -s -m 10 -H 'Host: $1' http://127.0.0.1:$2/healthz"; }; new_staff() { [[ $(at $S 18173) == *'"app":"staff"'* ]]; }; portal_old() { old_up && [[ $(at dev-1p1i.prismate.online 18172) != *'"app"'* ]]; }
goc=$(on 'sha256sum < apps/1p1i-dev/compose.override.yaml'); want "chuyển riêng địa chỉ quản trị" run switch staff
want "địa chỉ quản trị là backend mới" new_staff; [ "$(login 18173)" = 200 ] && ok "đăng nhập ở cổng 18173" || no "đăng nhập 18173"; want "cổng vẫn là bản cũ" portal_old
deny "chuyển lần hai" "đã chuyển rồi" run switch staff; want "deploy khi đang ở cổng thật" run deploy
want "trả lại địa chỉ quản trị" run switch-back staff; new_staff && no "18173 vẫn là backend mới" || ok "18173 về bản cũ"; want "cổng vẫn trả lời" portal_old
[ "$goc" = "$(on 'sha256sum < apps/1p1i-dev/compose.override.yaml')" ] && [ -z "$(on 'ls apps/1p1i-dev | grep -E "goc|SWITCHED"')" ] && ok "cấu hình bản cũ về y nguyên" || no "cấu hình bản cũ"
want "backend mới về cổng thử" run check; want "chuyển lại lần nữa" run switch staff

echo "== Máy chủ khởi động lại, và máy chủ mới"
docker restart $box >/dev/null; docker exec $box sh -c '/usr/sbin/sshd; until docker info >/dev/null 2>&1; do sleep 1; done; chgrp docker /var/run/docker.sock; chmod 660 /var/run/docker.sock'
port=$(docker port $box 22 | head -1 | sed 's/.*://'); sed -i "s/^Port .*/Port $port/" "$t/ssh"
back() { for _ in $(seq 1 60); do run check >/dev/null 2>&1 && return 0; sleep 2; done; run check; }; want "tự chạy lại sau khi khởi động lại" back; want "bản cũ cũng chạy lại" old_up; want "địa chỉ quản trị vẫn ở backend mới" new_staff; want "trả lại" run switch-back staff
# Mất cả thư mục và volume, chỉ còn một bản sao lưu.
on "cp -r apps/1p1i-dev-api/backups/$b keep && cd apps/1p1i-dev-api && docker compose --profile tool --profile scan down >/dev/null 2>&1 && cd .. && docker volume ls -q | grep ^1p1i-dev-api- | xargs docker volume rm >/dev/null && docker image ls -q --filter "label=iw.commit" | sort -u | xargs docker image rm -f >/dev/null && rm -rf 1p1i-dev-api" </dev/null
want "init trên máy trống" run init; on "mv keep apps/1p1i-dev-api/backups/$b"; deny "thiếu ảnh thì báo rõ" "dựng ảnh trước" run restore "$b"; want "dựng ảnh" run build "$new"; want "khôi phục với mật khẩu cơ sở dữ liệu mới" run restore "$b"
[ "$(state)" = "$s1" ] && [ "$(blob)" = "noi dung thu" ] && ok "đủ dữ liệu trên máy mới" || no "dữ liệu máy mới"
want "xóa dữ liệu mẫu" run run scripts/sample.ts clear; [ "$(sql "SELECT count(*) FROM cases")" = 0 ] && ok "hết hồ sơ mẫu" || no "còn hồ sơ mẫu"; want "status" run status
echo "== Xong: $n phép thử đạt"
