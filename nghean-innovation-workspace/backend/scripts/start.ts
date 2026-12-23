/* Chạy một tiến trình trên máy phát triển: npm run portal, npm run staff. Trên máy chủ thì đặt APP rồi chạy thẳng node main.ts.
   Cổng lấy từ PORTAL_URL hoặc STAFF_URL trong .env, nên mỗi worktree một cổng; đặt PORT thì dùng PORT. */
const app = process.argv[2] ?? '', address = process.env[app.toUpperCase() + '_URL']; process.env.APP = app;
if (!process.env.PORT && address && URL.canParse(address)) process.env.PORT = new URL(address).port;
 await import('../main.ts');
