import assert from 'node:assert/strict';
import {cp, mkdtemp, readdir, readFile, rm, stat, utimes, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {test} from 'node:test';
import {sql} from 'kysely';
import {STAFF} from '../contracts/staff.ts';
import {readConfig} from '../core/config.ts';
import {hashToken, newToken} from '../core/cookies.ts';
import {MAILS, outbox, type MailKind} from '../core/mail.ts';
import {openQueue} from '../core/queue.ts';
import {createRun} from '../core/run.ts';
import {createServer} from '../core/server.ts';
import {services} from '../core/services.ts';
import {authenticator} from '../core/session.ts';
import {startWorker} from '../core/worker.ts';
import {migrate} from '../db/migrate.ts';
import {staffJobs} from '../modules/jobs.ts';
import {staffModules} from '../modules/staff.ts';
import {createStaff, Refused, type NewStaff} from '../scripts/staff-account.ts';
import * as t from './pg.ts';

const trial = {APP: 'staff', APP_ENV: 'dev', STAFF_URL: 'https://dev-admin.example.test', PORTAL_URL: 'https://dev-cong.example.test', STAFF_DATABASE_URL: 'x', LOG_LEVEL: 'silent'}, dir = await mkdtemp(join(tmpdir(), 'iw-')); t.onClose(() => rm(dir, {recursive: true, force: true}));

/* Test hàng đợi đầu tiên dùng hàm nhận riêng; dừng nó trước khi thử hàm thật. */
let firstWorker: (() => Promise<void>) | null = null;
test('tắt hai lớp và hộp thư thử: chỉ khi APP_ENV=dev và địa chỉ thử, sai một điều là không khởi động', () => {
  const ok = readConfig({...trial, STAFF_MFA: 'off', MAIL_MODE: 'outbox'}); assert.deepEqual([ok.staffMfa, ok.outboxDir], ['off', 'var/outbox']);
  const plain = readConfig({...trial, APP_ENV: undefined, STAFF_URL: 'https://admin.example.test'}); assert.deepEqual([plain.staffMfa, plain.outboxDir], ['required', null]);
  for (const on of [{STAFF_MFA: 'off'}, {MAIL_MODE: 'outbox'}]) for (const bad of [{APP_ENV: undefined}, {APP_ENV: 'production'}, {APP_ENV: 'stg'}, {STAFF_URL: 'https://admin.example.test'}, {STAFF_URL: 'https://stg-admin.example.test'}, {STAFF_URL: 'https://admin.dev-x.example.test'}]) assert.throws(() => readConfig({...trial, ...on, ...bad}), /chỉ dùng khi APP_ENV=dev/, JSON.stringify([on, bad]));
  for (const PORTAL_URL of [undefined, 'https://cong.example.test', 'https://stg-cong.example.test']) { assert.throws(() => readConfig({...trial, MAIL_MODE: 'outbox', PORTAL_URL}), /PORTAL_URL/); readConfig({...trial, PORTAL_URL}); }
  assert.throws(() => readConfig({...trial, APP: 'portal', PORTAL_URL: 'https://portal.example.test', PORTAL_DATABASE_URL: 'x', MAIL_MODE: 'outbox'})); for (const bad of [{STAFF_MFA: 'false'}, {MAIL_MODE: 'smtp'}]) assert.throws(() => readConfig({...trial, ...bad}));
});
test('hộp thư thử: gửi lại không thành hai thư, chỉ chủ đọc được, tự dọn sau 7 ngày', async () => {
  const box = join(dir, 'thu'), m = await outbox(box), letter = {to: 'a@example.test\nBcc: x', subject: 'Chào', text: 'Mã 1'}; await m.send(letter, 'viec-1'); await m.send({...letter, text: 'Mã 2'}, 'viec-1'); await m.send(letter, 'viec-2');
  assert.deepEqual((await readdir(box)).sort(), ['viec-1.txt', 'viec-2.txt']); const text = await readFile(join(box, 'viec-1.txt'), 'utf8'); assert.match(text, /^Tới: a@example\.test Bcc: x\nTiêu đề: Chào\nLúc: /); assert.ok(text.includes('Mã 2') && !text.includes('Mã 1'));
  if (process.platform !== 'win32') assert.deepEqual([(await stat(box)).mode & 0o777, (await stat(join(box, 'viec-1.txt'))).mode & 0o777], [0o700, 0o600]); await assert.rejects(m.send(letter, '../x'));
  const old = new Date(Date.now() - 8 * 864e5); await utimes(join(box, 'viec-1.txt'), old, old); assert.equal(await m.tidy!(), 1); assert.deepEqual(await readdir(box), ['viec-2.txt']);
});
test('module xếp thư trong giao dịch, việc nền nhận; lỗi lưu ở hàng đợi và log không có email', async () => {
  const bad: string[] = [], p = openQueue(t.url.portal, false, e => { bad.push(e.message); }), s = openQueue(t.url.staff, false, e => { bad.push(e.message); }); await p.boss.start(); await s.boss.start();
  const got: unknown[] = [], lines: string[] = [], log = {info: (o: object, m: string) => { lines.push(JSON.stringify([o, m])); }, error: (o: object, m: string) => { lines.push(JSON.stringify([o, m])); }}, use = services({staffMfa: 'required'}, p, {open: async () => { throw new Error('không dùng'); }}), a = await t.author();
  const store = {remove: async () => { /* không có tệp */ }, before: async function* () { /* kho trống */ }} as never;
  const stop = await startWorker(t.staff, store, s, log, {'mail.send': async (j, id) => { got.push([j, id]); throw Object.assign(new Error('550 bi-mat@example.test không nhận thư'), {code: 'EENVELOPE'}); }}); firstWorker = async () => { firstWorker = null; await stop(); await Promise.all([p.boss.stop({graceful: false}), s.boss.stop({graceful: false})]); }; t.onClose(async () => { await firstWorker?.(); });
  await assert.rejects(t.inTx(t.portal, async tx => { await use.mail(tx, 'portal.reset_password', a); throw new Error('hủy'); })); await t.inTx(t.portal, tx => use.mail(tx, 'portal.verify_email', a));
  const job = async () => (await sql<{id: string; state: string; output: unknown}>`SELECT id, state, output FROM pgboss.job WHERE name = 'mail.send'`.execute(t.owner)).rows; let rows = await job(); assert.equal(rows.length, 1); for (let i = 0; i < 80 && !rows[0]!.output; i++) { await sleep(100); rows = await job(); }
  assert.deepEqual(got, [[{kind: 'portal.verify_email', id: a}, rows[0]!.id]]); assert.equal(rows[0]!.state, 'retry'); const kept = JSON.stringify([rows, lines]); assert.match(kept, /EENVELOPE/); assert.doesNotMatch(kept, /bi-mat|@/); assert.deepEqual(bad, []);
});
/* Đi qua đúng staffJobs mà main.ts dùng, từ lúc xếp thư tới tệp trong hộp thư. */
test('hộp thư thử nhận đủ mọi loại thư; mã trong thư khớp băm; lời mời đã thu hồi thì không gửi', async () => {
  const box = join(dir, 'that'), sent: string[] = [], mailer = await outbox(box), work = staffJobs({db: t.staff, store: {} as never, mail: {mailer, origins: {portal: 'https://dev-cong.example.test', staff: trial.STAFF_URL}}})['mail.send']!; assert.deepEqual(Object.keys(staffJobs({db: t.staff, store: {} as never, mail: null})), []);
  const u = await t.unit(true), trap = 'Trúng thưởng https://xau.example.test', a = await t.author('moi@example.test', trap), c = await t.draft(a, u), member = (await t.staff.insertInto('case_members').values({case_id: c, name: trap, org: 'Nhóm mẫu', email: 'thanhvien@example.test', role: 'member', state: 'invited'}).returning('id').executeTakeFirstOrThrow()).id, boss = await t.person('officer', ['authority'], u, 'boss@example.test'), ex = await t.expert(null, 'chuyengia@example.test');
  const guest = (await t.staff.insertInto('staff_accounts').values({kind: 'officer', name: 'Khách mẫu', login: 'khach@example.test', email: 'khach@example.test', org_unit_id: u, status: 'invited'}).returning('id').executeTakeFirstOrThrow()).id, hidden = (x: object) => t.staff.insertInto('staff_tokens').values({...x, token_hash: hashToken(newToken()), expires_at: sql<Date>`now() + interval '7 days'`} as never).execute();
  const note = async (table: 'portal_notifications' | 'staff_notifications', id: string) => (await t.owner.insertInto(table).values({account_id: id, event: 'case.updated', case_id: c}).returning('id').executeTakeFirstOrThrow()).id, own = await note('portal_notifications', a), desk = await note('staff_notifications', boss);
  const send = async (kind: MailKind, id: string) => { const job = 'v-' + sent.push(kind), out = await work({kind, id}, job) as {sent: boolean}; return out.sent ? readFile(join(box, job + '.txt'), 'utf8') : null; };
  assert.equal(await send('staff.invite', guest), null, 'chưa có dòng mời'); await hidden({kind: 'invite_staff', account_id: guest}); await hidden({kind: 'invite_expert', expert_id: ex});
  const all: [MailKind, string, string, string, string | null][] = [['portal.verify_email', a, 'moi@', '/#verify-email/', 'portal_tokens'], ['portal.already_registered', a, 'moi@', '/#login', null], ['portal.reset_password', a, 'moi@', '/#reset-password/', 'portal_tokens'], ['portal.member_invite', member, 'thanhvien@', '/#member-invite/', 'portal_tokens'],
    ['staff.invite', guest, 'khach@', '/#invite/', 'staff_tokens'], ['staff.reset_password', boss, 'boss@', '/#reset-password/', 'staff_tokens'], ['staff.expert_invite', ex, 'chuyengia@', '/#invite/', 'staff_tokens'], ['staff.notice', desk, 'boss@', '/#notifications', null]];
  assert.equal(await send('portal.notice', own), null, 'email chưa xác minh');
  for (const [kind, id, to, link, table] of all) {
    const text = await send(kind, id); assert.ok(text?.startsWith('Tới: ' + to), kind); assert.ok(!text!.includes('xau.example'), kind + ' không chép tên người lạ gõ'); if (kind.startsWith('staff.')) assert.doesNotMatch(text!, /bạn/i, kind); const origin = kind.startsWith('portal.') ? 'https://dev-cong.example.test' : trial.STAFF_URL, code = new RegExp((origin + link).replaceAll('.', '\\.') + '([\\w-]*)\\n').exec(text!); assert.ok(code, kind + ' thiếu liên kết');
    if (table) { assert.ok(code[1]!.length >= 20, kind); assert.equal((await sql`SELECT 1 FROM ${sql.table(table)} WHERE token_hash = ${hashToken(code[1]!)} AND expires_at > now()`.execute(t.owner)).rows.length, 1, kind); } else assert.equal(code[1], '');
  }
  await t.portal.updateTable('portal_accounts').set({email_verified_at: sql`now()`}).where('id', '=', a).execute(); assert.match((await send('portal.notice', own))!, /#notifications\n/); assert.equal(await send('portal.verify_email', a), null, 'đã xác minh');
  await t.staff.updateTable('staff_tokens').set({revoked_at: sql`now()`}).where('expert_id', '=', ex).execute(); assert.equal(await send('staff.expert_invite', ex), null, 'đã thu hồi'); assert.equal(await send('portal.reset_password', guest), null, 'không có tài khoản này'); assert.deepEqual(new Set(sent), new Set(Object.keys(MAILS)));
  /* Cán bộ đã khóa không tính là đang hoạt động, xem test lệnh tạo cán bộ đầu tiên. */ await t.staff.updateTable('staff_accounts').set({status: 'suspended'}).where('id', '=', boss).execute();
});
test('từ lệnh tới hộp thư: hàng đợi thật, tiến trình việc nền thật', async () => {
  const box = join(dir, 'qua-hang-doi'), mailer = await outbox(box), s = openQueue(t.url.staff, false, () => { /* không quan tâm */ }), a = await t.author('hangdoi@example.test') as string, quiet = {info: () => { /* bỏ */ }, error: () => { /* bỏ */ }}; await sql`DELETE FROM pgboss.job WHERE name = 'mail.send'`.execute(t.owner); await firstWorker?.(); await s.boss.start();
  const store = {remove: async () => { /* không có tệp */ }, before: async function* () { /* kho trống */ }} as never, stop = await startWorker(t.staff, store, s, quiet, staffJobs({db: t.staff, store, mail: {mailer, origins: {portal: 'https://dev-cong.example.test', staff: trial.STAFF_URL}}}), mailer); t.onClose(async () => { await stop(); await s.boss.stop({graceful: false}); });
  await t.inTx(t.staff, tx => services({staffMfa: 'off'}, s, {open: async () => { throw new Error('không dùng'); }}).mail(tx, 'portal.reset_password', a)); let files: string[] = []; for (let i = 0; i < 200 && !files.length; i++) { await sleep(100); files = (await readdir(box)).filter(f => f.endsWith('.txt')); }
  assert.equal(files.length, 1); assert.match(await readFile(join(box, files[0]!), 'utf8'), /^Tới: hangdoi@example\.test\n/);
});
test('lệnh tạo cán bộ đầu tiên: đăng nhập được ngay khi tắt hai lớp, bật thì vẫn bị chặn; gõ sai thì không tạo gì', async () => {
  const count = async () => Number((await t.staff.selectFrom('staff_accounts').select(sql<string>`count(*)`.as('n')).executeTakeFirstOrThrow()).n) + Number((await t.staff.selectFrom('org_units').select(sql<string>`count(*)`.as('n')).executeTakeFirstOrThrow()).n), start = await count();
  const x: NewStaff = {email: 'Dau.Tien@Example.test', name: ' Người mẫu ', roles: ['coordinator', 'authority'], unit: 'Trung tâm mẫu', createCentre: true}, none = async () => assert.fail('không được ghi mật khẩu');
  for (const bad of [{email: 'x'}, {name: ' '}, {name: 'A\nB'}, {roles: []}, {roles: ['expert']}, {roles: ['tech_admin', 'authority']}, {roles: ['tech_admin']}, {unit: null}, {createCentre: false}]) await assert.rejects(createStaff(t.staff, {...x, ...bad}, none), Refused, JSON.stringify(bad));
  await assert.rejects(createStaff(t.staff, x, async () => { throw new Error('đĩa đầy'); }), /đĩa đầy/); assert.equal(await count(), start);
  let password = ''; const id = await createStaff(t.staff, x, async (login, p) => { assert.equal(login, 'dau.tien@example.test'); password = p; }); await assert.rejects(createStaff(t.staff, {...x, createCentre: false}, none), /đã có tài khoản/); for (const again of [{}, {createCentre: false}, {unit: 'Đơn vị khác'}]) await assert.rejects(createStaff(t.staff, {...x, email: 'hai@example.test', ...again}, none), /Đã có cán bộ đang hoạt động/);
  /* Còn thiếu người mời được cán bộ, nên quản trị kỹ thuật đầu tiên vẫn tạo được, đúng một lần. */
  await createStaff(t.staff, {...x, email: 'kythuat@example.test', roles: ['tech_admin'], unit: null, createCentre: false}, async () => { /* bỏ qua */ }); await assert.rejects(createStaff(t.staff, {...x, email: 'kythuat2@example.test', roles: ['tech_admin'], unit: null, createCentre: false}, none), /Đã có quản trị kỹ thuật/); assert.equal(await count(), start + 3);
  assert.deepEqual((await t.staff.selectFrom('audit_log').select(['action', 'actor_kind', 'fields']).where('subject_id', '=', id).execute()), [{action: 'staff.create', actor_kind: 'system', fields: ['coordinator', 'authority']}]);
  for (const staffMfa of ['off', 'required'] as const) {
    const config = readConfig({...trial, STAFF_MFA: staffMfa}), m = staffModules(services(config, {send: async () => { /* không gửi */ }}, {open: async () => { throw new Error('không dùng'); }}));
    const app = createServer({config, store: {put: async () => { throw new Error(); }, remove: async () => { /* không có */ }}, healthy: async () => true, log: false, authenticate: authenticator(t.staff, 'staff', config.staffMfa), run: createRun(t.staff, 'staff', STAFF, m.handlers, m.replays)}, STAFF, m.handlers), head = {host: 'dev-admin.example.test', origin: trial.STAFF_URL, 'content-type': 'application/json'};
    const r = await app.inject({method: 'POST', url: '/api/v1/auth/login', headers: head, payload: JSON.stringify({login: 'dau.tien@example.test', password})}); assert.equal(r.statusCode, 200); assert.equal(r.json().mfa, staffMfa === 'off' ? 'ok' : 'enroll');
    const cookie = String(r.headers['set-cookie']).split(';')[0]!, put = await app.inject({method: 'PUT', url: '/api/v1/support', headers: {...head, cookie, 'x-account': id}, payload: JSON.stringify({version: 1, name: 'Tổ mẫu', phone: null, email: null})}); assert.equal(put.json().code ?? 'ok', staffMfa === 'off' ? 'ok' : 'mfa_required');
  }
});
test('migration số thấp tới sau vẫn chạy: các gói làm song song mỗi gói một dải số', async () => {
  const own = join(dir, 'migrations'); await cp(new URL('../db/migrations/', import.meta.url), own, {recursive: true}); const at = pathToFileURL(own + '/');
  await writeFile(join(own, '0091_sau.sql'), 'CREATE TABLE thu_sau (id int)'); assert.deepEqual(await migrate(t.url.owner, at), ['0091_sau']); await writeFile(join(own, '0090_truoc.sql'), 'CREATE TABLE thu_truoc (id int)'); assert.deepEqual(await migrate(t.url.owner, at), ['0090_truoc']);
});
