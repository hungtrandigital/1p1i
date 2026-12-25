/* Tạo .env cho máy phát triển với mật khẩu ngẫu nhiên. File đã có thì chỉ thêm dòng còn thiếu, không đổi dòng nào.
   Mỗi worktree một bộ tên Docker, cổng và dải mạng riêng, tính từ đường dẫn thư mục. */
import {createHash, randomBytes} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';

export function placeOf(dir: string) {
  const h = createHash('sha256').update(dir.replaceAll('\\', '/').toLowerCase()).digest(), slot = h.readUInt16BE(4) % 4096;
  return {name: 'iw-dev-' + h.toString('hex', 0, 4), port: 20000 + h.readUInt16BE(2) % 10000, app: 30000 + h.readUInt16BE(6) % 5000 * 2, subnet: `10.250.${slot >> 4}.${(slot & 15) * 16}/28`};
}
const free = (port: number) => new Promise<boolean>(done => { const s = createServer(); s.once('error', () => done(false)); s.listen(port, '127.0.0.1', () => s.close(() => done(true))); });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL('../.env', import.meta.url), at = placeOf(fileURLToPath(new URL('..', import.meta.url))), pw = () => randomBytes(18).toString('base64url');
  if (existsSync(file)) {
    const old = readFileSync(file, 'utf8'), add = [['COMPOSE_PROJECT_NAME', at.name], ['DB_SUBNET', at.subnet], ['APP_ENV', 'dev'], ['MAIL_MODE', 'outbox'], ['STAFF_MFA', 'off']].filter(([k]) => !new RegExp(`^${k}=`, 'm').test(old)).map(([k, v]) => `${k}=${v}\n`).join('');
    if (add) { writeFileSync(file, old.replace(/\n?$/, '\n') + add, {mode: 0o600}); console.log('Đã thêm vào .env:\n' + add); if (add.includes('COMPOSE')) console.log('Container cũ tên iw-backend-dev (nếu của thư mục này) cần gỡ bằng: docker compose -p iw-backend-dev down -v'); } else console.log('.env đã có, giữ nguyên.');
  } else {
    let port = at.port; while (!await free(port)) port++; let app = at.app; while (!await free(app) || !await free(app + 1)) app += 2;
    const owner = pw(), portal = pw(), staff = pw(), url = (user: string, p: string) => `postgres://${user}:${p}@127.0.0.1:${port}/innovationworks`;
    writeFileSync(file, `COMPOSE_PROJECT_NAME=${at.name}
DB_PORT=${port}
DB_SUBNET=${at.subnet}
POSTGRES_USER=postgres
POSTGRES_PASSWORD=${pw()}
OWNER_PASSWORD=${owner}
PORTAL_PASSWORD=${portal}
STAFF_PASSWORD=${staff}
OWNER_DATABASE_URL=${url('iw_owner', owner)}
PORTAL_DATABASE_URL=${url('iw_portal', portal)}
STAFF_DATABASE_URL=${url('iw_staff', staff)}
PORTAL_URL=http://portal.localhost:${app}
STAFF_URL=http://staff.localhost:${app + 1}
APP_ENV=dev
FILES_DIR=var/files
MAIL_MODE=outbox
STAFF_MFA=off
`, {mode: 0o600});
    console.log(`Đã tạo .env. PostgreSQL của thư mục này: cổng ${port}, tên Docker ${at.name}. Cổng tác giả: http://portal.localhost:${app}, cán bộ: http://staff.localhost:${app + 1}.`);
  }
}
