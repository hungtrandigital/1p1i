#!/bin/sh
# Tạo ba tài khoản cơ sở dữ liệu. Chạy một lần bằng tài khoản quản trị của PostgreSQL.
# iw_owner: chủ mọi bảng, chỉ dùng cho migration. iw_portal, iw_staff: tài khoản của hai tiến trình.
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v owner_pw="$OWNER_PASSWORD" -v portal_pw="$PORTAL_PASSWORD" -v staff_pw="$STAFF_PASSWORD" <<'SQL'
CREATE ROLE iw_owner LOGIN PASSWORD :'owner_pw';
CREATE ROLE iw_portal LOGIN PASSWORD :'portal_pw';
CREATE ROLE iw_staff LOGIN PASSWORD :'staff_pw';
SELECT format('ALTER DATABASE %I OWNER TO iw_owner', current_database()) \gexec
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO iw_portal, iw_staff', current_database()) \gexec
ALTER SCHEMA public OWNER TO iw_owner;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
SQL
