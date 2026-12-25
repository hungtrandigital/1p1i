import {defineConfig} from '@playwright/test';
/* Chạy trên bản dựng, đúng CSP dự định, với API giả của backend. Dùng Chrome có sẵn trên máy nên không phải tải trình duyệt.
   Cần `npm ci --ignore-scripts` ở cả ../backend. Hai cổng riêng để không đụng `npm run mock` đang mở. */
const web = 5391, mock = 8391, origin = `http://localhost:${web}`;
export default defineConfig({
  testDir: 'e2e', testMatch: '*.e2e.ts', fullyParallel: false, workers: 2, retries: 0, timeout: 60_000, expect: {timeout: 7_000}, forbidOnly: !!process.env.CI, reporter: 'list',
  use: {baseURL: origin, channel: process.env.PW_CHANNEL ?? 'chrome', locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', trace: 'retain-on-failure'},
  projects: [{name: '1440', use: {viewport: {width: 1440, height: 1000}}}, {name: '375', use: {viewport: {width: 375, height: 812}, hasTouch: true}}],
  webServer: [
    {command: 'node mock/main.ts', cwd: '../backend', port: mock, env: {PORT: String(mock), STAFF_URL: origin}, reuseExistingServer: false},
    {command: 'npm run build && npm run preview', url: origin, env: {PORT: String(web), API_URL: `http://127.0.0.1:${mock}`}, reuseExistingServer: false, timeout: 120_000},
  ],
});
