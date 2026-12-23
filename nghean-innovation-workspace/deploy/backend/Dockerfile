# Hai ảnh của một commit: backend và web. backend.sh gửi đúng nội dung commit vào đây, nên không có .env hay tệp chưa commit.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS node
WORKDIR /src/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node AS backend
COPY backend/ ./
# Volume trống lấy chủ sở hữu từ đây.
RUN rm -rf tests && install -d -o node -g node -m 700 /data/files /data/outbox
ENV NODE_ENV=production
USER node
CMD ["node", "main.ts"]

# Trang quản trị dùng chung hợp đồng với ../backend, kiểu dáng với ../dist.
FROM node AS pages
WORKDIR /src/staff
COPY staff/package.json staff/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY backend/contracts ../backend/contracts
COPY dist ../dist
COPY staff/ ./
RUN npm test && npm run build

FROM nginx:1.30-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce AS web
COPY web/nginx.conf web/site.conf /etc/iw/
COPY web/start.sh /start.sh
# /srv/portal còn trống: giao diện cổng nối xong thì chép vào đây.
RUN mkdir -p /srv/portal && rm -rf /etc/nginx/conf.d
COPY --from=pages /src/staff/build /srv/staff
USER nginx
ENTRYPOINT ["sh", "/start.sh"]
