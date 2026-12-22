/* Một mã nguồn, hai tiến trình: APP=portal hoặc APP=staff. Mỗi tiến trình chỉ đăng ký route của mình. */
import {sql} from 'kysely';
import {PORTAL} from './contracts/portal.ts';
import {STAFF} from './contracts/staff.ts';
import {readConfig} from './core/config.ts';
import {diskStore} from './core/files.ts';
import {outbox} from './core/mail.ts';
import {openQueue} from './core/queue.ts';
import {createRun} from './core/run.ts';
import {createServer} from './core/server.ts';
import {services} from './core/services.ts';
import {authenticator} from './core/session.ts';
import {startWorker} from './core/worker.ts';
import {connect} from './db/client.ts';
import {staffJobs} from './modules/jobs.ts';
import {portalModules} from './modules/portal.ts';
import {staffModules} from './modules/staff.ts';

const config = readConfig(process.env);
/* Hàm ghi lỗi có trước máy chủ, nên giữ qua một biến. Chỉ ghi mã lỗi: câu lỗi của PostgreSQL có thể chứa dữ liệu. */
let log: {error(o: object, m: string): void} = {error: (o, m) => console.error(JSON.stringify({app: config.app, ...o, msg: m}))};
const lost = (where: string) => (e: Error) => log.error({err: {name: e.name, code: (e as {code?: string}).code}}, where);
const db = connect(config.databaseUrl, 'iw-' + config.app, lost('postgres')), queue = openQueue(config.databaseUrl, config.app === 'staff', lost('queue')), store = diskStore(config.filesDir);
const common = {config, store, authenticate: authenticator(db, config.app, config.staffMfa), healthy: async () => { await sql`SELECT 1`.execute(db); return true; }};
const use = services(config, queue, store);
function serve() {
  if (config.app === 'portal') { const m = portalModules(use); return createServer({...common, run: createRun(db, 'portal', PORTAL, m.handlers, m.replays)}, PORTAL, m.handlers); }
  const m = staffModules(use); return createServer({...common, run: createRun(db, 'staff', STAFF, m.handlers, m.replays)}, STAFF, m.handlers);
}
const app = serve();
log = app.log;
if (config.app === 'staff' && config.staffMfa === 'off') app.log.warn('Môi trường thử: đăng nhập hai lớp đang tắt');

await queue.boss.start();
/* Cổng chỉ xếp thư; tiến trình cán bộ gửi. */
const mailer = config.app === 'staff' && config.outboxDir ? await outbox(config.outboxDir) : null;
const stopWorker = config.app === 'staff' ? await startWorker(db, store, queue, app.log, staffJobs({db, store, mail: mailer && {mailer, origins: {staff: config.origin, portal: config.portalOrigin!}}}), mailer) : async () => { /* cổng không chạy việc nền */ };
await app.listen({host: config.listenHost, port: config.port});

/* Dừng êm: thôi nhận yêu cầu, chờ yêu cầu và việc đang chạy xong rồi mới đóng kết nối. */
let stopping = false;
async function stop(signal: string) {
  if (stopping) return; stopping = true; app.log.info({signal}, 'stopping'); setTimeout(() => process.exit(1), 25_000).unref();
  await app.close(); await stopWorker(); await queue.boss.stop({graceful: true, timeout: 15_000}); await db.destroy(); process.exit(0);
}
for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => { void stop(s); });
