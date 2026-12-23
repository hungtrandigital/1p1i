/* Nhận tệp, mất kết nối, hết kết nối: tiến trình không được dừng và không được giữ cơ sở dữ liệu vì một đường truyền chậm. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp, readdir, rm, utimes} from 'node:fs/promises';
import {request} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {sql} from 'kysely';
import {Type} from 'typebox';
import {FileName} from '../contracts/models.ts';
import {Id, routes} from '../contracts/route.ts';
import type {Actor} from '../core/actor.ts';
import {audit} from '../core/audit.ts';
import {readConfig} from '../core/config.ts';
import {Problem} from '../core/errors.ts';
import {diskStore} from '../core/files.ts';
import {createRun} from '../core/run.ts';
import {openFile} from '../core/scope.ts';
import {createServer} from '../core/server.ts';
import {removeStrays} from '../core/worker.ts';
import {connect} from '../db/client.ts';
import {placeOf} from '../scripts/setup.ts';
import * as t from './pg.ts';

const dir = await mkdtemp(join(tmpdir(), 'iw-')), store = diskStore(dir), blobs = async () => (await readdir(dir, {recursive: true, withFileTypes: true})).filter(x => x.isFile()).map(x => x.name);
const lost: Error[] = [], db = connect(t.url.portal, 'nhan-tep', e => { lost.push(e); }, 2); t.onClose(async () => { /* app.close() chờ mọi kết nối xong, nên ngắt trước: một test trượt giữa chừng không được làm treo cả bộ. */ app.server.closeAllConnections(); await app.close(); await db.destroy(); await rm(dir, {recursive: true, force: true}); });
const u = await t.unit(true), a = await t.author(), c = await t.draft(a, u), me: Actor = {app: 'portal', accountId: a, sessionId: a, roles: ['author'], verified: true};
const R = routes({
  put: {method: 'POST', path: '/cases/{id}/files', summary: '', access: 'case.edit_draft', key: true, upload: true, params: Id, query: FileName, response: Type.Any(), status: 201},
  ping: {method: 'GET', path: '/ping', summary: '', access: 'public', response: Type.Any(), status: 200}, cut: {method: 'GET', path: '/cut', summary: '', access: 'public', response: Type.Any(), status: 200}, hold: {method: 'GET', path: '/hold', summary: '', access: 'public', response: Type.Any(), status: 200},
});
let fail: Error | null = null;
const H = {
  put: async (x: {tx: Parameters<typeof audit>[0]; params: {id: string}; query: {name: string}; body: {key: string; size: number; sha256: string}}) => { if (fail) throw fail; const f = x.body; return x.tx.insertInto('files').values({storage_key: f.key, name: x.query.name, mime: 'application/pdf', size_bytes: String(f.size), sha256: f.sha256, case_id: x.params.id, uploaded_by_portal: a}).returning('id').executeTakeFirstOrThrow(); },
  ping: async (x: {tx: Parameters<typeof audit>[0]}) => (await sql`SELECT 1 one`.execute(x.tx)).rows[0],
  cut: async (x: {tx: Parameters<typeof audit>[0]}) => { const {rows: [p]} = await sql<{pid: number}>`SELECT pg_backend_pid() pid`.execute(x.tx); await sql`SELECT pg_terminate_backend(${p!.pid}::int)`.execute(db); await new Promise(r => setTimeout(r, 200)); return (await sql`SELECT 1`.execute(x.tx)).rows; },
  hold: async (x: {tx: Parameters<typeof audit>[0]}) => (await sql`SELECT pg_sleep(7)`.execute(x.tx)).rows,
};
const app = createServer({config: readConfig({APP: 'portal', PORTAL_URL: 'http://portal.localhost:8201', PORTAL_DATABASE_URL: 'x', LOG_LEVEL: 'silent'}), store, healthy: async () => true, log: false, authenticate: async () => me, run: createRun(db, 'portal', R, H as never, {put: async (_c: unknown, id: string) => ({id, again: true})} as never)}, R, H as never);
await app.listen({host: '127.0.0.1', port: 0}); const port = (app.server.address() as {port: number}).port;
const headers = (key: string) => ({host: 'portal.localhost:8201', origin: 'http://portal.localhost:8201', 'content-type': 'application/octet-stream', 'idempotency-key': key, 'x-account': a});
const put = (key: string, body: string) => app.inject({method: 'POST', url: `/api/v1/cases/${c}/files?name=a.pdf`, headers: headers(key), payload: Buffer.from(body)}), get = (path: string) => app.inject({url: '/api/v1' + path, headers: {host: 'portal.localhost:8201'}});

/* Chờ tới khi đúng chứ không chờ một khoảng cố định: máy bận thì lâu hơn. */
const blobsAre = async (n: number) => { const end = Date.now() + 20_000; while ((await blobs()).length !== n && Date.now() < end) await new Promise(r => setTimeout(r, 25)); return (await blobs()).length; };
test('mười hai lượt gửi tệp treo giữa chừng: yêu cầu khác vẫn chạy ngay', async () => {
  const hung = Array.from({length: 12}, (_, i) => { const r = request({port, host: '127.0.0.1', method: 'POST', path: `/api/v1/cases/${c}/files?name=a.pdf`, headers: {...headers('khoa-treo-' + i), 'content-length': 1000}}); r.on('error', () => { /* tự ngắt bên dưới */ }); r.write('nua chung'); return r; });
  try { assert.equal(await blobsAre(12), 12, 'đang nhận'); const at = Date.now(); assert.equal((await get('/ping')).statusCode, 200); assert.ok(Date.now() - at < 4000); } finally { for (const r of hung) r.destroy(); }
  assert.equal(await blobsAre(0), 0, 'ngắt giữa chừng thì không còn mảnh nào');
});
test('gửi xong thì tệp ở lại; gửi lặp, bị từ chối, tệp rỗng thì không để lại tệp thừa', async () => {
  const x = await put('khoa-gui-01', 'noi dung'); assert.equal(x.statusCode, 201); assert.equal((await blobs()).length, 1); const y = await put('khoa-gui-01', 'noi dung'); assert.deepEqual(y.json(), {id: x.json().id, again: true}); assert.equal((await blobs()).length, 1);
  fail = new Problem('state_conflict'); assert.equal((await put('khoa-gui-02', 'x')).statusCode, 409); fail = null; assert.equal((await blobs()).length, 1); assert.equal((await put('khoa-gui-03', '')).json().fields[0].code, 'empty'); assert.equal((await blobs()).length, 1);
  /* Lỗi không rõ: giữ tệp, sau hai ngày việc dọn mới bỏ. */
  fail = new Error('đứt'); assert.equal((await put('khoa-gui-04', 'x')).statusCode, 500); fail = null; assert.equal((await blobs()).length, 2); assert.equal(await removeStrays(t.staff, store), 0); const old = new Date(Date.now() - 3 * 864e5);
  for (const f of await blobs()) await utimes(join(dir, f.slice(0, 2), f), old, old); assert.equal(await removeStrays(t.staff, store), 1); assert.equal((await blobs()).length, 1, 'tệp có dòng trong cơ sở dữ liệu còn nguyên');
});
test('kết nối bị ngắt khi đang dùng: tiến trình sống, người gọi nhận 503', async () => { const r = await get('/cut'); assert.equal(r.statusCode, 503); assert.ok(lost.length > 0, 'có ghi lại'); assert.equal((await get('/ping')).statusCode, 200); });
test('hết kết nối thì 503, không phải 500', async () => { const busy = [get('/hold'), get('/hold')]; await new Promise(r => setTimeout(r, 200)); const r = await get('/ping'); assert.deepEqual([r.statusCode, r.json().code], [503, 'unavailable']); await Promise.all(busy); });

test('bản quét phiếu giấy: điều phối mở được, người có thẩm quyền chỉ sau biên bản, không ai khác', async () => {
  const coord = await t.person('officer', ['coordinator'], u), auth = await t.person('officer', ['authority'], u), k = await t.draft(a, u), own = await t.file(t.portal, k, a), dirty = await t.file(t.portal, k, a, false); await t.portal.insertInto('case_draft_files').values({case_id: k, file_id: own}).execute(); await t.submit(k, a);
  const r = await t.round(k, coord, [await t.expert()]), scan = await t.file(t.staff, k, coord), loose = await t.file(t.staff, k, coord), f = await t.staff.selectFrom('files').selectAll().where('id', '=', scan).executeTakeFirstOrThrow();
  await t.inTx(t.staff, async tx => { const audit_id = await audit(tx, t.actor('staff', coord), {action: 'assignment.attach_paper', subject: ['assignment', r.assignments[0]!], caseId: k}); await tx.insertInto('reviews').values({assignment_id: r.assignments[0]!, channel: 'paper', submitted_by: coord, audit_id, paper_file_id: scan, paper_sha256: f.sha256, paper_size: f.size_bytes}).execute(); });
  const staff = (id: string, role: 'coordinator' | 'authority') => ({scope: 'unit' as const, actor: {app: 'staff' as const, accountId: id, sessionId: id, roles: [role], verified: true, unit: {id: u, seesAll: true}}}), C = staff(coord, 'coordinator'), A = staff(auth, 'authority');
  const open = (w: typeof C, id: string) => t.inTx(t.staff, tx => openFile(tx, w, 'case.read', id)).then(() => 'ok', e => e instanceof Problem ? e.code : String(e));
  assert.deepEqual([await open(C, own), await open(A, own), await open(C, scan), await open(A, scan), await open(C, loose), await open(A, loose), await open(C, dirty), await open(C, randomUUID())], ['ok', 'ok', 'ok', 'not_found', 'ok', 'not_found', 'state_conflict', 'not_found']);
  await t.minutes(k, r.id, coord); assert.deepEqual([await open(A, scan), await open(A, loose)], ['ok', 'not_found']);
});
test('mỗi worktree một tên Docker, một cổng, một dải mạng', () => {
  const x = placeOf('F:\\a\\backend\\'), y = placeOf('F:/b/backend/'); assert.deepEqual(placeOf('f:/a/backend/'), x); assert.notEqual(x.name, y.name); assert.notEqual(x.port, y.port); assert.notEqual(x.app, y.app); assert.ok(x.app >= 30000 && x.app < 40000 && x.app % 2 === 0); assert.notEqual(x.subnet, y.subnet); assert.match(x.subnet, /^10\.250\.\d{1,3}\.\d{1,3}\/28$/);
});
