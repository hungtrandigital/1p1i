# Ảnh của backend mới. backend.sh gửi đúng nội dung một commit vào đây, nên không có .env hay tệp chưa commit.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
ENV NODE_ENV=production
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force >/dev/null 2>&1
COPY backend/ ./
# Volume trống lấy chủ sở hữu từ đây.
RUN rm -rf tests && install -d -o node -g node -m 700 /data/files /data/outbox
USER node
CMD ["node", "main.ts"]
