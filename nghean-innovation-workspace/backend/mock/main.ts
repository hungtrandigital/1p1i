/* Chạy API giả cho phiên giao diện: `npm run mock`. Chỉ nghe trên máy này. */
import {readConfig} from '../core/config.ts';
import {createMock} from './staff.ts';

const origin = process.env.STAFF_URL || 'http://localhost:5173';
if (!/^http:\/\/(localhost|127\.0\.0\.1|[a-z0-9-]+\.localhost)(:\d+)?$/.test(origin)) throw new Error('API giả nhận mọi mật khẩu nên chỉ chạy với địa chỉ localhost');
const config = readConfig({APP: 'staff', STAFF_URL: origin, STAFF_DATABASE_URL: 'khong-dung', PORT: process.env.PORT || '8290', LOG_LEVEL: process.env.LOG_LEVEL || 'warn'});
const {app} = createMock(config);
await app.listen({host: '127.0.0.1', port: config.port});
console.log(`API giả: http://127.0.0.1:${config.port}/api/v1, giao diện: ${origin}`);
