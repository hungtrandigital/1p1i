/* Từng chốt ở cơ sở dữ liệu một. Bỏ chốt nào thì phải có test ở đây đỏ. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {sql, type RawBuilder} from 'kysely';
import pg from 'pg';
import {audit} from '../core/audit.ts';
import {ownsCase, type Person} from '../core/own.ts';
import {eraseAccount, sweep} from '../core/worker.ts';
import * as t from './pg.ts';

const erase = async (a: string) => { const {rows: [r]} = await sql<{id: string}>`SELECT request_erasure(${a}::uuid) id`.execute(t.portal); assert.equal(await eraseAccount(t.staff, r!.id), true); };
const verify = (a: string) => t.portal.updateTable('portal_accounts').set({email_verified_at: sql`now()`}).where('id', '=', a).execute();
const own = (p: Person, c: string) => t.inTx(t.staff, tx => ownsCase(tx, p, c));
/* Hàm hay trigger nào từ chối. 'ok' nếu không ai từ chối. */
const by = (p: Promise<unknown>) => p.then(() => 'ok', e => { const x = e as {code?: string; where?: string}; return x.code === 'IW001' ? /function (\w+)\(/.exec(x.where ?? '')?.[1] ?? 'IW001' : x.code ?? String(e); });
const columnsWith = async (mark: string) => {
  const {rows} = await sql<{t: string; c: string}>`SELECT table_name t, column_name c FROM information_schema.columns JOIN information_schema.tables USING (table_schema, table_name) WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`.execute(t.owner), hit: string[] = [];
  for (const x of rows) if ((await sql`SELECT 1 FROM ${sql.table(x.t)} WHERE ${sql.ref(x.c)}::text ILIKE ${'%' + mark + '%'} LIMIT 1`.execute(t.owner)).rows.length) hit.push(x.t + '.' + x.c); return hit.sort();
};
const session = async (url: string) => { const c = new pg.Client({connectionString: url}); c.on('error', () => { /* cơ sở dữ liệu bị xóa khi test xong */ }); await c.connect(); return c; };
const people = async () => { const u = await t.unit(true); return {u, coord: await t.person('officer', ['coordinator'], u), auth: await t.person('officer', ['authority'], u)}; };
/* Hồ sơ cán bộ nhập hộ: tác giả không có tài khoản. */
const direct = (u: string, coord: string, who: {name: string; email: string; role?: string}[]) => t.inTx(t.staff, async tx => {
  const {rows: [v]} = await sql<{id: string}>`SELECT uuidv7() id`.execute(tx), rule = await tx.selectFrom('rule_sets').select('id').orderBy('n').limit(1).executeTakeFirstOrThrow();
  const c = await tx.insertInto('cases').values({source: 'direct', org_unit_id: u, status: 'received', code: sql<string>`next_code('SK')`, received_at: sql`now()`, current_version_id: v!.id}).returning('id').executeTakeFirstOrThrow(); await tx.insertInto('case_versions').values({id: v!.id, case_id: c.id, n: 1, submitted_by_staff: coord, rule_set_id: rule.id}).execute(); await tx.insertInto('case_version_content').values({version_id: v!.id, content: JSON.stringify({title: who[0]!.name})}).execute();
  for (const [i, x] of who.entries()) { const role = i ? 'member' : 'lead', m = await tx.insertInto('case_members').values({case_id: c.id, name: x.name, org: x.name, email: x.email, role, state: 'active'}).returning('id').executeTakeFirstOrThrow(); await tx.insertInto('case_version_members').values({version_id: v!.id, member_id: m.id, role, name: x.name, org: x.name, email: x.email}).execute(); } return c.id;
});

test('xóa tài khoản: đi theo cả email đã xác minh, ở lời mời chưa nhận và hồ sơ cán bộ nhập hộ; dấu trùng người còn', async () => {
  const {u, coord} = await people(), mark = 'dauvetmoi', mail = mark + '@example.test', a = await t.author(mail, mark), lead = await t.author(), invited = await t.draft(lead, u); await t.join(invited, null, mail, mark); await t.submit(invited, lead);
  const mine = await direct(u, coord, [{name: mark, email: mail}, {name: 'Người khác', email: 'nguoikhac-dt@example.test'}]), theirs = await direct(u, coord, [{name: 'Đứng tên', email: 'dungten-dt@example.test'}, {name: mark, email: mail}]);
  const x = await t.expert(null, mail), y = await t.expert(null, 'nguoikhac-dt@example.test'); await verify(a); await erase(a);
  assert.deepEqual(await columnsWith(mark), ['experts.email', 'staff_identities.value'], 'chỉ còn ở hồ sơ chuyên gia, là người bên làm việc');
  const state = async (c: string) => { const r = await t.staff.selectFrom('cases').select(['status', 'content_erased_at']).where('id', '=', c).executeTakeFirstOrThrow(); return [r.status, !!r.content_erased_at]; };
  assert.deepEqual([await state(mine), await state(theirs), await state(invited)], [['closed', true], ['received', false], ['received', false]], 'hồ sơ nhập hộ mà mình đứng tên xử lý như hồ sơ tự gửi');
  assert.deepEqual([await own({expert: x}, invited), await own({expert: x}, mine), await own({expert: x}, theirs), await own({expert: y}, mine), await own({expert: y}, theirs)], [true, true, true, true, false]);
});
test('xóa tài khoản: email chưa xác minh thì không đụng tới hồ sơ của người khác', async () => {
  const {u, coord} = await people(), mail = 'chuaxacminh@example.test', c = await direct(u, coord, [{name: 'Tác giả thật', email: mail}]), a = await t.author(mail); await erase(a);
  const m = await t.staff.selectFrom('case_members').select(['name', 'email']).where('case_id', '=', c).executeTakeFirstOrThrow(); assert.deepEqual(m, {name: 'Tác giả thật', email: mail});
  const b = await t.author('doidiachi@example.test'); await verify(b); await t.portal.updateTable('portal_accounts').set({email: 'emailmoi@example.test'}).where('id', '=', b).execute();
  assert.equal((await t.staff.selectFrom('portal_accounts').select('email_verified_at').where('id', '=', b).executeTakeFirstOrThrow()).email_verified_at, null, 'đổi email thì phải xác minh lại');
});
test('dấu trùng người: mời bằng email phụ, người không có tài khoản, trùng số; đổi thông tin bên nào cũng không gỡ được', async () => {
  const {u} = await people(), lead = await t.author(), m = await t.author(), c = await t.draft(lead, u), alias = t.mail('phu'), solo = t.mail('le'); await t.join(c, m, alias); const s = await t.join(c, null, solo); await t.portal.updateTable('case_members').set({phone: '0922000111'}).where('id', '=', s).execute(); await t.submit(c, lead);
  const all: [string, Person][] = [];
  for (const [n, e] of [['email phụ', alias], ['không tài khoản', solo]] as const) { const x = await t.expert(null, e), o = await t.person('officer', ['authority'], u, e); all.push([n + ', chuyên gia', {expert: x}], [n + ', cán bộ', {staff: o}]); }
  const byPhone = await t.expert(null); await t.staff.updateTable('experts').set({phone: '0922000111'}).where('id', '=', byPhone).execute(); all.push(['số điện thoại', {expert: byPhone}]); const acc = await t.person('expert', ['expert'], null, 'x' + solo);
  const check = async (when: string) => { for (const [n, p] of all) assert.equal(await own(p, c), true, when + ': ' + n); assert.equal(await own({staff: acc}, c), false, when + ': người lạ'); }; await check('trước');
  for (const [, p] of all) { if (p.expert) await t.staff.updateTable('experts').set({email: t.mail('moi'), phone: null}).where('id', '=', p.expert as string).execute(); else { const e = t.mail('moi'); await t.staff.updateTable('staff_accounts').set({email: e, login: e}).where('id', '=', p.staff as string).execute(); } } await check('bên làm việc đổi thông tin');
  await t.portal.updateTable('case_members').set({email: t.mail('sua'), phone: null}).where('id', '=', s).execute(); await check('sửa thông tin thành viên'); await erase(lead); await check('trưởng nhóm xóa tài khoản');
  assert.equal(await t.code(t.staff.deleteFrom('staff_identities' as never).execute()), '42501'); assert.equal(await t.code(sql`UPDATE staff_identities SET value = 'x'`.execute(t.staff)), '42501');
  /* Gỡ tài khoản khỏi hồ sơ chuyên gia: dấu theo tài khoản cũ vẫn theo người đó. */
  const d = await t.draft(await t.author(), u), e4 = t.mail('gotk'), a4 = await t.person('expert', ['expert'], null, e4), x4 = await t.expert(a4); await t.join(d, null, e4); assert.equal(await own({expert: x4}, d), true); await t.staff.updateTable('experts').set({account_id: null}).where('id', '=', x4).execute(); assert.equal(await own({expert: x4}, d), true);
});

test('tệp đã nộp: giao dịch chụp dữ liệu từ trước cũng không đánh dấu xóa được', async () => {
  const {u, coord, auth} = await people(), a = await t.author(), c = await t.draft(a, u), f = await t.file(t.portal, c, a), k = await session(t.url.staff);
  await k.query('BEGIN ISOLATION LEVEL REPEATABLE READ'); await k.query('SELECT 1 FROM files'); await t.portal.insertInto('case_draft_files').values({case_id: c, file_id: f}).execute(); await t.submit(c, a);
  assert.equal(await by(k.query('UPDATE files SET deleted_at = now() WHERE id = $1', [f])), 'need_read_committed'); await k.query('ROLLBACK');
  const removed: string[] = []; await sweep(t.staff, {remove: async (x: string) => { removed.push(x); }} as never); assert.deepEqual(removed, []);
  /* Quyết định, phiếu, dừng vòng, xóa tài khoản cũng đọc bảng khác để quyết định. */
  const r = await t.round(c, coord, [await t.expert()]), m = await t.minutes(c, r.id, coord); await k.query('BEGIN ISOLATION LEVEL REPEATABLE READ'); const {rows: [l]} = await k.query(`INSERT INTO audit_log (actor_kind, staff_account_id, action, subject_kind, case_id) VALUES ('staff', $1, 'decision.create', 'round', $2) RETURNING id`, [auth, c]);
  assert.equal(await by(k.query(`INSERT INTO decisions (round_id, seq, minutes_id, outcome, ref, decided_by, audit_id) VALUES ($1, 1, $2, 'approved', 'x', $3, $4)`, [r.id, m, auth, l.id])), 'need_read_committed'); await k.query('ROLLBACK');
  await k.query('BEGIN ISOLATION LEVEL REPEATABLE READ'); assert.equal(await by(k.query('SELECT erase_account($1)', [a])), 'need_read_committed'); await k.query('ROLLBACK');
  await k.query('BEGIN ISOLATION LEVEL REPEATABLE READ'); assert.equal(await by(k.query(`INSERT INTO reviews (assignment_id, channel, submitted_by) VALUES ($1, 'account', $2)`, [r.assignments[0], coord])), 'need_read_committed'); await k.query('ROLLBACK'); await k.end();
  const p = await session(t.url.portal); for (const q of ['stop_round', 'request_erasure', 'discard_draft_case']) { await p.query('BEGIN ISOLATION LEVEL REPEATABLE READ'); assert.equal(await by(p.query(`SELECT ${q}($1)`, [q === 'request_erasure' ? a : c])), 'need_read_committed', q); await p.query('ROLLBACK'); } await p.end();
});
test('quyết định đợi biên bản đang ghi dở của cùng vòng rồi mới xét người lập', async () => {
  const {u, coord, auth} = await people(), a = await t.author(), c = await t.draft(a, u); await t.submit(c, a); await sql`INSERT INTO rule_sets (n, criteria, sla, min_reviews, separate_minutes_decision) SELECT max(n) + 1, '[]', '{}', 1, true FROM rule_sets`.execute(t.staff); const b = await t.draft(a, u); await t.submit(b, a);
  const r = await t.round(b, coord, [await t.expert()]), m = await t.minutes(b, r.id, coord), k = await session(t.url.staff); await k.query('BEGIN'); const {rows: [l]} = await k.query(`INSERT INTO audit_log (actor_kind, staff_account_id, action, subject_kind, case_id) VALUES ('staff', $1, 'minutes.create', 'round', $2) RETURNING id`, [auth, b]);
  await k.query(`INSERT INTO minutes (round_id, seq, recommend, average, spread, review_count, paper_count, created_by, audit_id) VALUES ($1, 2, 'approved', 80, 0, 1, 0, $2, $3)`, [r.id, auth, l.id]);
  const late = by(t.decide(b, r.id, m, auth)); await new Promise(x => setTimeout(x, 300)); await k.query('COMMIT'); await k.end(); assert.equal(await late, 'decision_person');
});

const PARENT = {
  audit_log: ['case_texts', 'problem_texts', 'supplement_requests', 'case_records', 'case_followups', 'reviews', 'review_exclusions', 'minutes', 'minutes_returns', 'decisions', 'password_issues'],
  case_versions: ['case_version_content', 'case_version_members', 'case_version_files'], problem_revisions: ['problem_content', 'problem_contacts'], reviews: ['review_scores'],
};
test('cùng giao dịch: bảng nào cũng từ chối dòng thêm sau, kể cả sau khi khôi phục sang cụm mới', async () => {
  const {u, coord, auth} = await people(), ex = await t.person('expert', ['expert']), a = await t.author(), c = await t.draft(a, u), f = await t.file(t.portal, c, a); await t.portal.insertInto('case_draft_files').values({case_id: c, file_id: f}).execute(); await t.submit(c, a);
  const r = await t.round(c, coord, [await t.expert(ex)]), rv = await t.review(c, r.assignments[0]!, ex), m = await t.minutes(c, r.id, coord); await t.decide(c, r.id, m, auth); const p = await t.problem(a, u); await t.inTx(t.staff, tx => audit(tx, t.actor('staff', coord), {action: 'problem.ask', subject: ['problem', p.id], problemId: p.id}, {ask: 'Hỏi thêm'}));
  const log = async (tx: Parameters<typeof audit>[0]) => audit(tx, t.actor('staff', coord), {action: 'thu.chot', subject: ['case', c], caseId: c}), add = (q: (id: string) => RawBuilder<unknown>) => t.inTx(t.staff, async tx => q(await log(tx)).execute(tx));
  await add(id => sql`INSERT INTO supplement_requests (case_id, n, requested_by, audit_id) VALUES (${c}, 1, ${coord}, ${id})`); await add(id => sql`INSERT INTO case_records (case_id, type, ref, date, created_by, audit_id) VALUES (${c}, 'ip', 'X', '2026-01-01', ${coord}, ${id})`); await add(id => sql`INSERT INTO case_followups (case_id, type, created_by, audit_id) VALUES (${c}, 'note', ${coord}, ${id})`);
  await add(id => sql`INSERT INTO review_exclusions (review_id, excluded_by, audit_id) VALUES (${rv}, ${coord}, ${id})`); await add(id => sql`INSERT INTO minutes_returns (minutes_id, returned_by, audit_id) VALUES (${m}, ${auth}, ${id})`); await add(id => sql`INSERT INTO password_issues (account_id, how, issued_by, audit_id) VALUES (${ex}, 'issued', ${coord}, ${id})`);
  const {rows} = await sql<{t: string}>`SELECT tgrelid::regclass::text t FROM pg_trigger WHERE tgname = 'same_tx'`.execute(t.owner); assert.deepEqual(rows.map(x => x.t).sort(), Object.values(PARENT).flat().sort());
  /* Chép lại chính một dòng có thật: thiếu chốt thì lỗi sẽ là trùng khóa. Giao dịch hỏng nên mỗi bảng một giao dịch. */
  const again = (name: string) => sql`INSERT INTO ${sql.table(name)} SELECT * FROM ${sql.table(name)} LIMIT 1`;
  for (const [parent, names] of Object.entries(PARENT)) for (const name of names) {
    assert.ok((await sql`SELECT 1 FROM ${sql.table(name)}`.execute(t.owner)).rows.length, name + ' phải có dòng để thử'); assert.equal(await by(again(name).execute(t.owner)), 'same_tx', name);
    /* Cụm mới đếm giao dịch từ thấp, nên sẽ có lúc trùng số với dòng cũ. */
    assert.equal(await by(t.inTx(t.owner, async tx => { await sql`UPDATE ${sql.table(parent)} SET created_tx = pg_current_xact_id()`.execute(tx); await again(name).execute(tx); })), 'same_tx', name + ', trùng mã giao dịch');
  }
  for (const name of Object.keys(PARENT)) { const {rows: [x]} = await sql<{ok: boolean}>`SELECT bool_and(created_tx_at <= now()) ok FROM ${sql.table(name)}`.execute(t.owner); assert.equal(x!.ok, true, name); }
  const {rows: [y]} = await sql<{ok: boolean}>`INSERT INTO audit_log (actor_kind, staff_account_id, action, subject_kind, created_tx, created_tx_at) VALUES ('staff', ${coord}, 'thu.chot', 'case', '9', '2020-01-01') RETURNING created_tx = pg_current_xact_id() AND created_tx_at = now() ok`.execute(t.owner); assert.equal(y!.ok, true, 'không tự khai được mã và giờ giao dịch');
});
test('nhật ký: bên nào ghi đúng phần bên đó, giờ do máy chủ đặt', async () => {
  const {u, coord} = await people(), a = await t.author(), c = await t.draft(a, u), note = (db: typeof t.portal, app: 'portal' | 'staff', who: string, kind: string) => by(t.inTx(db, tx => audit(tx, t.actor(app, who), {action: 'thu.chot', subject: ['case', c], caseId: c}, {[kind]: 'Chữ'}))); await t.submit(c, a);
  assert.equal(await note(t.portal, 'staff', coord, 'withdraw'), 'audit_actor'); assert.equal(await note(t.staff, 'portal', a, 'note'), 'audit_actor'); assert.equal(await note(t.portal, 'portal', a, 'supplement'), 'text_side'); assert.equal(await note(t.staff, 'staff', coord, 'withdraw'), 'text_side'); assert.equal(await note(t.portal, 'portal', a, 'withdraw'), 'ok'); assert.equal(await note(t.staff, 'staff', coord, 'note'), 'ok');
  assert.equal(await t.code(sql`INSERT INTO problem_texts (audit_id, kind, problem_id, body) VALUES (uuidv7(), 'ask', uuidv7(), 'x')`.execute(t.portal)), '42501');
  for (const [db, app, who] of [[t.portal, 'portal', a], [t.staff, 'staff', coord]] as const) { const back = await t.code(sql`INSERT INTO audit_log (at, actor_kind, ${sql.ref(app + '_account_id')}, action, subject_kind, case_id) VALUES ('2020-01-01', ${app}, ${who}, 'thu.gio', 'case', ${c})`.execute(db)); assert.ok(['ok', '42501'].includes(back), back); }
  assert.equal((await sql`SELECT 1 FROM audit_log WHERE at < now() - interval '1 day'`.execute(t.owner)).rows.length, 0);
});
test('phiếu giấy chỉ trỏ được tới bản quét sạch của chính hồ sơ đó', async () => {
  const {u, coord} = await people(), a = await t.author(), c = await t.draft(a, u), other = await t.draft(a, u); await t.submit(c, a); const r = await t.round(c, coord, [await t.expert()]);
  for (const [f, want] of [[await t.file(t.staff, c, coord, false), 'file_ref'], [await t.file(t.staff, other, coord), 'file_ref'], [await t.file(t.staff, c, coord), 'ok']] as const) assert.equal(await by(t.inTx(t.staff, async tx => { const audit_id = await audit(tx, t.actor('staff', coord), {action: 'assignment.attach_paper', subject: ['assignment', r.assignments[0]!], caseId: c}), x = await tx.selectFrom('files').selectAll().where('id', '=', f).executeTakeFirstOrThrow(); await tx.insertInto('reviews').values({assignment_id: r.assignments[0]!, channel: 'paper', submitted_by: coord, audit_id, paper_file_id: f, paper_sha256: x.sha256, paper_size: x.size_bytes}).execute(); })), want);
});
test('gỡ tài khoản chuyên gia: dấu cùng một người của tài khoản đó chuyển sang chuyên gia', async () => {
  const {u} = await people(), s = await t.person('expert', ['expert']), e = await t.expert(s), a = await t.author(), c = await t.draft(a, u); await t.submit(c, a);
  await t.staff.insertInto('staff_portal_links').values({staff_account_id: s, portal_account_id: a, source: 'declared'}).execute(); await t.staff.updateTable('experts').set({account_id: null}).where('id', '=', e).execute(); assert.equal(await own({expert: e}, c), true);
});
test('xóa tài khoản: email chỉ còn ở phiên bản đã nộp vẫn được nhận ra', async () => {
  const {u, coord} = await people(), mark = 'emailbancu', mail = mark + '@example.test', c = await direct(u, coord, [{name: mark, email: mail}]), a = await t.author(mail, mark); await verify(a);
  await t.owner.updateTable('case_members').set({email: 'emailmoi@example.test'}).where('case_id', '=', c).execute(); await erase(a); assert.deepEqual(await columnsWith(mark), []);
});
test('số điện thoại chỉ có một dạng ở mọi bảng; nơi hỗ trợ nhận số nước ngoài', async () => {
  const put = (phone: string) => by(t.staff.insertInto('experts').values({name: 'x', phone, sectors: sql`ARRAY['urban']` as never}).execute()); assert.deepEqual([await put('+84912345678'), await put('0912345678'), await put('+12025550100')], ['23514', 'ok', 'ok']);
  const support = (phone: string) => by(t.staff.updateTable('support_contact').set({phone}).execute()); assert.deepEqual([await support('+84912345678'), await support('+12025550100'), await support('02380000000')], ['23514', 'ok', 'ok']);
  const {rows} = await sql<{t: string; d: string}>`SELECT conrelid::regclass::text t, pg_get_constraintdef(oid) d FROM pg_constraint WHERE contype = 'c' AND pg_get_constraintdef(oid) ~ '(phone|login) ~'`.execute(t.owner); assert.equal(rows.length, 5); for (const r of rows) assert.ok(r.d.includes('(?!84)'), r.t);
});
test('mã hồ sơ đã cấp không đổi được; cột ngoài phần việc thì không sửa được', async () => {
  const {u} = await people(), a = await t.author(), c = await t.draft(a, u); await t.submit(c, a); assert.equal(await by(t.portal.updateTable('cases').set({code: 'SK-2026-9999'}).where('id', '=', c).execute()), 'keep_code');
  const d = await t.draft(a, u); assert.equal(await t.code(t.portal.updateTable('cases').set({code: 'SK-GIA'}).where('id', '=', d).execute()), '23514');
  for (const q of [sql`UPDATE problems SET erasing = false`, sql`UPDATE problems SET proposer_id = NULL`, sql`UPDATE problems SET code = 'BT-2026-0001'`]) assert.equal(await t.code(q.execute(t.staff)), '42501'); assert.equal(await t.code(sql`UPDATE portal_accounts SET status = 'active'`.execute(t.portal)), '42501');
});
test('hồ sơ đã xóa nội dung không nhận tệp, thành viên hay thông tin mới; đang ghi thì việc xóa phải đợi', async () => {
  const {u, coord} = await people(), a = await t.author(), c = await t.draft(a, u), m = await t.join(c, null, t.mail('moi')); await t.submit(c, a);
  /* Trong lúc một dòng đang được thêm, dòng hồ sơ bị giữ: không ai chuyển sang "đang xóa" được. */
  const k = await session(t.url.portal), x = await session(t.url.owner); await k.query('BEGIN'); await k.query(`INSERT INTO case_members (case_id, email, name, role, state) VALUES ($1, 'dangghi@example.test', 'x', 'member', 'invited')`, [c]);
  assert.equal(await t.code(x.query('SELECT 1 FROM cases WHERE id = $1 FOR NO KEY UPDATE NOWAIT', [c])), '55P03'); await k.query('ROLLBACK'); await x.query('SELECT 1 FROM cases WHERE id = $1 FOR NO KEY UPDATE NOWAIT', [c]);
  const p = await t.problem(a, u); await x.query('BEGIN'); await x.query('SELECT 1 FROM cases WHERE id = $1 FOR UPDATE', [c]); await x.query('ROLLBACK'); await k.end();
  await t.inTx(t.staff, async tx => { await audit(tx, t.actor('staff', coord), {action: 'thu.chot', subject: ['problem', p.id], problemId: p.id}, {ask: 'x'}); assert.equal(await t.code(x.query('SELECT 1 FROM problems WHERE id = $1 FOR NO KEY UPDATE NOWAIT', [p.id])), '55P03'); }); await x.end();
  await erase(a); assert.equal(await by(t.file(t.portal, c, await t.author())), 'not_erased'); assert.equal(await by(t.join(c, null, t.mail('muon'))), 'not_erased'); assert.equal(await by(t.portal.updateTable('case_members').set({name: 'Ghi lại'}).where('id', '=', m).execute()), 'not_erased'); assert.equal(await by(t.portal.updateTable('case_members').set({state: 'removed'}).where('id', '=', m).execute()), 'ok');
});
test('dọn tệp thì tên tệp mất theo', async () => {
  const {u} = await people(), a = await t.author(), c = await t.draft(a, u), f = await t.file(t.portal, c, a, true, 'don-nha-ong-an.pdf'); await sql`UPDATE files SET created_at = now() - interval '3 days' WHERE id = ${f}`.execute(t.owner); await sweep(t.staff, {remove: async () => { /* không có tệp thật */ }} as never);
  const x = await t.owner.selectFrom('files').select(['name', 'removed_at']).where('id', '=', f).executeTakeFirstOrThrow(); assert.deepEqual([x.name, !!x.removed_at], [null, true]); assert.deepEqual(await columnsWith('don-nha-ong-an'), []);
});
test('đang xóa thì mọi bảng chứa nội dung đều từ chối, thêm lẫn sửa', async () => {
  const {u, coord} = await people(), a = await t.author(), c = await t.draft(a, u), f = await t.file(t.portal, c, a), v = await t.submit(c, a), r = await t.round(c, coord, [await t.expert()]), s = r.assignments[0]!, p = await t.problem(a, u);
  await t.staff.insertInto('case_classes').values({case_id: c, sector: 'x', area: 'x', beneficiary: 'x', solution: 'x', maturity: 'x', purpose: 'x', updated_by: coord}).execute(); await t.staff.insertInto('review_drafts').values({assignment_id: s, sheet: '{}'}).execute();
  /* Chỉ cần cột trỏ tới dòng cha: trigger chạy trước khi kiểm các cột bắt buộc. */
  const add: Record<string, [string, string]> = {case_texts: ['case_id', c], case_version_content: ['version_id', v], case_version_members: ['version_id', v], case_members: ['case_id', c], files: ['case_id', c], case_drafts: ['case_id', c], case_classes: ['case_id', c], review_drafts: ['assignment_id', s], problem_texts: ['problem_id', p.id], problem_content: ['revision_id', p.revision], problem_contacts: ['revision_id', p.revision]};
  const {rows} = await sql<{t: string}>`SELECT tgrelid::regclass::text t FROM pg_trigger WHERE tgname = 'not_erased'`.execute(t.owner); assert.deepEqual(rows.map(x => x.t).sort(), [...Object.keys(add), 'case_draft_files'].sort());
  const locked = (q: RawBuilder<unknown>) => by(t.inTx(t.owner, async tx => { await sql`UPDATE cases SET erasing = true WHERE id = ${c}`.execute(tx); await sql`UPDATE problems SET erasing = true WHERE id = ${p.id}`.execute(tx); await q.execute(tx); }));
  for (const [name, [col, id]] of Object.entries(add)) assert.equal(await locked(sql`INSERT INTO ${sql.table(name)} (${sql.ref(col)}) VALUES (${id})`), 'not_erased', name);
  assert.equal(await locked(sql`INSERT INTO case_draft_files (case_id, file_id) VALUES (${c}, ${f})`), 'not_erased'); for (const name of ['case_drafts', 'case_classes', 'review_drafts']) { const [col, id] = add[name]!; assert.equal(await locked(sql`UPDATE ${sql.table(name)} SET ${sql.ref(col)} = ${sql.ref(col)} WHERE ${sql.ref(col)} = ${id}`), 'not_erased', 'sửa ' + name); }
});
test('tệp mới luôn ở trạng thái chưa quét, dù người thêm khai gì', async () => {
  const {u} = await people(), a = await t.author(), c = await t.draft(a, u); const {rows: [f]} = await sql<{ok: boolean}>`INSERT INTO files (storage_key, name, mime, size_bytes, sha256, case_id, uploaded_by_portal, scan_state, scanned_at, removed_at, deleted_at) VALUES ('khai-gian', 'a.pdf', 'application/pdf', 1, ${'a'.repeat(64)}, ${c}, ${a}, 'clean', now(), NULL, NULL) RETURNING scan_state = 'pending' AND scanned_at IS NULL ok`.execute(t.owner); assert.equal(f!.ok, true);
});
