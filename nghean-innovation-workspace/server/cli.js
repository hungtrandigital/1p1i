/* Lệnh cho người vận hành:
   node server/cli.js users                     danh sách tài khoản
   node server/cli.js staff <email> [off]       cấp hoặc gỡ quyền vào trang quản trị
   node server/cli.js resets                    ai đang chờ đặt lại mật khẩu
   node server/cli.js reset <email>             tạo liên kết đặt lại mật khẩu, dùng một lần trong 24 giờ */
'use strict';
const path = require('node:path'), {createAccounts} = require('./accounts.js');
const a = createAccounts(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'innovationworks.db'), {demoEmail: process.env.DEMO_PASSWORD && process.env.DEMO_EMAIL, split: !!process.env.STAFF_URL});
const [cmd, email, extra] = process.argv.slice(2), site = process.env.SITE_URL || 'http://localhost:8137';
if (cmd === 'users') console.table(a.list());
else if (cmd === 'resets') console.table(a.pendingResets());
else if (cmd === 'staff' && email) console.log(a.setStaff(email, extra !== 'off') ? 'Đã cập nhật quyền của ' + email : 'Không có tài khoản ' + email);
else if (cmd === 'reset' && email) { const t = a.issueReset(email); console.log(t ? `Gửi riêng liên kết này cho ${email}:\n${site}/index.html#reset/${t}` : 'Không có tài khoản ' + email); }
else console.log(require('node:fs').readFileSync(__filename, 'utf8').split('*/')[0].replace('/* ', ''));
a.close();
