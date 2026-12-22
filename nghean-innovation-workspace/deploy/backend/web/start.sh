#!/bin/sh
# Điền tên miền vào cấu hình rồi chạy nginx. Hệ tệp chỉ đọc nên cấu hình đã điền nằm ở /tmp.
set -eu
host() { case $1 in https://*/*|*[!a-z0-9.:/-]*) echo "Địa chỉ sai: $1" >&2; exit 1;; https://?*) echo "${1#https://}";; *) echo "Địa chỉ sai: $1" >&2; exit 1;; esac; }
portal=$(host "$PORTAL_URL"); staff=$(host "$STAFF_URL"); robots=; [ "${NOINDEX:-}" != 1 ] || robots='noindex, nofollow'
mkdir -p /tmp/nginx
for f in nginx.conf site.conf; do sed -e "s/@PORTAL_HOST@/$portal/" -e "s/@STAFF_HOST@/$staff/" -e "s|@TUNNEL@|$TUNNEL|" -e "s/@ROBOTS@/$robots/" "/etc/iw/$f" > "/tmp/nginx/$f"; done
exec nginx -c /tmp/nginx/nginx.conf -g 'daemon off;'
