/* Chạy API giả cho phiên giao diện: `npm run mock` cho cán bộ và chuyên gia, `npm run mock -- portal` cho cổng tác giả. Chỉ nghe trên máy này. */
import {readConfig} from '../core/config.ts';
import {createPortalMock} from './portal.ts';
import {createMock} from './staff.ts';

const portal = process.argv[2] === 'portal', origin = (portal ? process.env.PORTAL_URL : process.env.STAFF_URL) || 'http://localhost:' + (portal ? 5174 : 5173);
if (!/^http:\/\/(localhost|127\.0\.0\.1|[a-z0-9-]+\.localhost)(:\d+)?$/.test(origin)) throw new Error('API giả nhận mọi mật khẩu nên chỉ chạy với địa chỉ localhost');
const config = readConfig({APP: portal ? 'portal' : 'staff', PORTAL_URL: origin, STAFF_URL: origin, PORTAL_DATABASE_URL: 'khong-dung', STAFF_DATABASE_URL: 'khong-dung', PORT: process.env.PORT || (portal ? '8291' : '8290'), LOG_LEVEL: process.env.LOG_LEVEL || 'warn'});
const {app} = portal ? createPortalMock(config) : createMock(config);
await app.listen({host: '127.0.0.1', port: config.port});
console.log(`API giả${portal ? ' của cổng' : ''}: http://127.0.0.1:${config.port}/api/v1, giao diện: ${origin}`);
