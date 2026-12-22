/* Tạo .env cho máy phát triển với mật khẩu ngẫu nhiên. Không ghi đè file đã có. */
import {randomBytes} from 'node:crypto';
import {existsSync, writeFileSync} from 'node:fs';
const file = new URL('../.env', import.meta.url), pw = () => randomBytes(18).toString('base64url');
if (existsSync(file)) console.log('.env đã có, giữ nguyên.');
else {
  const port = 15437, owner = pw(), portal = pw(), staff = pw(), url = (user: string, p: string) => `postgres://${user}:${p}@127.0.0.1:${port}/innovationworks`;
  writeFileSync(file, `DB_PORT=${port}
POSTGRES_USER=postgres
POSTGRES_PASSWORD=${pw()}
OWNER_PASSWORD=${owner}
PORTAL_PASSWORD=${portal}
STAFF_PASSWORD=${staff}
OWNER_DATABASE_URL=${url('iw_owner', owner)}
PORTAL_DATABASE_URL=${url('iw_portal', portal)}
STAFF_DATABASE_URL=${url('iw_staff', staff)}
PORTAL_URL=http://portal.localhost:8201
STAFF_URL=http://staff.localhost:8202
APP_ENV=dev
FILES_DIR=var/files
`, {mode: 0o600});
  console.log('Đã tạo .env.');
}
