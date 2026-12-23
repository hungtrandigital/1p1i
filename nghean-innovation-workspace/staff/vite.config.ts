import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

/* Giao diện gọi /api cùng địa chỉ với mình; Host giữ nguyên vì máy chủ chỉ nhận đúng địa chỉ của nó. */
const api = {'/api': {target: process.env.API_URL || 'http://127.0.0.1:8290', changeOrigin: false}};
/* CSP dự định cho bản chạy thật. `vite preview` gửi đúng bộ này nên Playwright báo ngay khi có gì vi phạm. */
export const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const port = Number(process.env.PORT || 5173);

export default defineConfig({
  plugins: [react()],
  /* Dùng lại admin.css và logo.js của trang hiện tại; tên trạng thái, danh mục đọc từ hợp đồng. */
  server: {host: 'localhost', port, strictPort: true, proxy: api, fs: {allow: ['.', '../dist', '../backend/contracts']}},
  preview: {host: 'localhost', port, strictPort: true, proxy: api, headers: {'Content-Security-Policy': CSP, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff'}},
  build: {outDir: 'build', assetsInlineLimit: 0, modulePreload: {polyfill: false}, target: 'es2023'},
});
