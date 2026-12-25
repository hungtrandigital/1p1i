import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {test} from 'node:test';
import {sql} from 'kysely';
import type {Scope} from '../contracts/permissions.ts';
import type {Actor} from '../core/actor.ts';
import {audit} from '../core/audit.ts';
import {deciders, isOwnCase, ownsCase, self} from '../core/own.ts';
import {casesIn, notOwnCase, openAssignment, openCase, openProblem, openRound, problemsIn} from '../core/scope.ts';
import {eraseAccount, sweep} from '../core/worker.ts';
import {Problem} from '../core/errors.ts';
import type {Tx} from '../db/client.ts';
import * as t from './pg.ts';

const store = {put: async (_: Readable) => { throw new Error(); }, open: async () => { throw new Error(); }, removed: [] as string[], async remove(k: string) { this.removed.push(k); }};
const erase = async (a: string) => { const {rows: [r]} = await sql<{id: string}>`SELECT request_erasure(${a}::uuid) id`.execute(t.portal); assert.equal(await eraseAccount(t.staff, r!.id), true); return r!.id; };
const caseOf = (id: string) => t.staff.selectFrom('cases').selectAll().where('id', '=', id).executeTakeFirstOrThrow();
const live = (f: string) => t.staff.selectFrom('files').select(['deleted_at', 'removed_at', 'name']).where('id', '=', f).executeTakeFirstOrThrow();
const drop = (f: string) => t.code(t.staff.updateTable('files').set({deleted_at: sql`now()`}).where('id', '=', f).execute());
const who = (kind: 'officer' | 'expert', id: string, scope: Scope, extra: Partial<Actor> = {}) => ({scope, actor: {app: 'staff' as const, accountId: id, sessionId: id, roles: kind === 'expert' ? ['expert' as const] : ['coordinator' as const], verified: true, ...extra}});
const err = (p: Promise<unknown>) => p.then(() => 'ok', e => { if (e instanceof Problem) return e.code; throw e; });
const read = <T>(f: (tx: Tx) => Promise<T>) => t.inTx(t.staff, f);

test('1. bỏ tệp khi soạn bản 2 không làm mất tệp đã nộp ở bản 1', async () => {
  const u = await t.unit(true), a = await t.author(), c = await t.draft(a, u), f1 = await t.file(t.portal, c, a), f2 = await t.file(t.portal, c, a), dirty = await t.file(t.portal, c, a, false), other = await t.file(t.portal, await t.draft(a, u), a);
  const add = (f: string) => t.portal.insertInto('case_draft_files').values({case_id: c, file_id: f}).execute();
  await add(f1); await add(f2); assert.equal(await t.code(add(other)), 'IW001', 'tệp của hồ sơ khác');
  await add(dirty); assert.equal(await t.code(t.submit(c, a)), 'IW001', 'tệp chưa quét'); await t.portal.deleteFrom('case_draft_files').where('file_id', '=', dirty).execute();
  await t.submit(c, a);
  for (const f of [f1, f2]) await t.portal.deleteFrom('case_draft_files').where('file_id', '=', f).execute();
  await sql`UPDATE files SET created_at = now() - interval '3 days'`.execute(t.owner); await sweep(t.staff, store);
  for (const f of [f1, f2]) assert.equal((await live(f)).deleted_at, null, 'tệp đã nộp còn nguyên'); assert.ok((await live(dirty)).removed_at, 'tệp bỏ hẳn thì được dọn');
  assert.equal(await drop(f1), 'IW001'); assert.equal(await t.code(sql`UPDATE files SET deleted_at = now() WHERE id = ${f1}`.execute(t.portal)), '42501', 'cổng không đánh dấu xóa được');
  assert.equal(await t.code(add(dirty)), 'IW001', 'tệp đã xóa không dùng lại được'); assert.equal(await t.code(sql`UPDATE files SET deleted_at = NULL WHERE id = ${dirty}`.execute(t.staff)), 'IW001');
  /* Tệp phiếu giấy. */
  const o = await t.person('officer', ['coordinator'], u), e = await t.expert(), r = await t.round(c, o, [e]), p = await t.file(t.staff, c, o), ff = await t.staff.selectFrom('files').selectAll().where('id', '=', p).executeTakeFirstOrThrow();
  await t.inTx(t.staff, async tx => { const audit_id = await audit(tx, t.actor('staff', o), {action: 'assignment.attach_paper', subject: ['assignment', r.assignments[0]!], caseId: c}); await tx.insertInto('reviews').values({assignment_id: r.assignments[0]!, channel: 'paper', submitted_by: o, audit_id, paper_file_id: p, paper_sha256: ff.sha256, paper_size: ff.size_bytes}).execute(); });
  assert.equal(await drop(p), 'IW001'); await erase(a); assert.ok((await live(f1)).deleted_at && (await live(p)).deleted_at, 'xóa nội dung thì tệp đã nộp cũng đi'); assert.equal((await live(f1)).name, null);
});
test('1b. việc dọn và việc gắn tệp chạy cùng lúc: không bao giờ còn dòng trỏ tới tệp đã xóa', async () => {
  const u = await t.unit(), a = await t.author(), c = await t.draft(a, u);
  for (let i = 0; i < 12; i++) { const f = await t.file(t.portal, c, a), [x, y] = await Promise.all([t.code(t.portal.insertInto('case_draft_files').values({case_id: c, file_id: f}).execute()), drop(f)]); assert.ok((x === 'ok') !== (y === 'ok'), `${x} ${y}`); }
});

test('2. thành viên xóa tài khoản thì chuyên gia cùng email vẫn bị chặn', async () => {
  const u = await t.unit(true), lead = await t.author(), email = t.mail('haivai'), old = t.mail('emailcu'), m = await t.author(email), c = await t.draft(lead, u); await t.join(c, m, old);
  const acc = await t.person('expert', ['expert'], null, email), withAcc = await t.expert(acc), noAcc = await t.expert(null, email), byOld = await t.expert(null, old), stranger = await t.expert(null, t.mail('nguoila')), officer = await t.person('officer', ['authority'], u, t.mail('canbo'));
  await t.submit(c, lead); const own = (p: object) => read(tx => ownsCase(tx, p, c));
  const check = async (when: string) => { for (const [n, p, want] of [['có tài khoản', {expert: withAcc}, true], ['chưa có tài khoản', {expert: noAcc}, true], ['trùng email được mời', {expert: byOld}, true], ['tài khoản', {staff: acc}, true], ['người lạ', {expert: stranger}, false], ['cán bộ lạ', {staff: officer}, false]] as const) assert.equal(await own(p), want, when + ': ' + n); };
  await check('trước'); await erase(m); await check('sau');
  assert.equal(JSON.stringify(await sql`SELECT * FROM case_members`.execute(t.owner)).includes(email), false); assert.equal(JSON.stringify(await sql`SELECT * FROM case_version_members`.execute(t.owner)).includes(old), false);
  /* Đổi email bên làm việc cũng không gỡ được dấu. */
  const m2 = await t.author(), e2 = (await t.staff.selectFrom('portal_accounts').select('email').where('id', '=', m2).executeTakeFirstOrThrow()).email!, x = await t.expert(null, e2); await t.join(c, m2, e2); assert.equal(await own({expert: x}), true);
  await t.staff.updateTable('experts').set({email: t.mail('moi')}).where('id', '=', x).execute(); assert.equal(await own({expert: x}), true);
  /* Người đã bị gỡ khỏi nhóm vẫn tính là người trong hồ sơ. */
  const m3 = await t.author(), e3 = (await t.staff.selectFrom('portal_accounts').select('email').where('id', '=', m3).executeTakeFirstOrThrow()).email!; await t.join(c, m3, e3); await t.portal.updateTable('case_members').set({state: 'removed'}).where('portal_account_id', '=', m3).execute(); assert.equal(await own({expert: await t.expert(null, e3)}), true);
});

test('3. xóa tài khoản không khóa mãi hồ sơ của nhóm, bài toán đã công bố, hồ sơ đã có kết quả', async () => {
  const u = await t.unit(true), coord = await t.person('officer', ['coordinator'], u), auth = await t.person('officer', ['authority'], u), a = await t.author(), lead = await t.author();
  const mine = await t.draft(a, u), theirs = await t.draft(lead, u), open = await t.draft(a, u), unsent = await t.draft(a, u); await t.join(theirs, a, t.mail('tv')); await t.submit(mine, a); await t.submit(theirs, lead); await t.submit(open, a);
  const e = await t.expert(), r = await t.round(mine, coord, [e]), ex = await t.person('expert', ['expert']); await t.review(mine, r.assignments[0]!, ex); const m = await t.minutes(mine, r.id, coord); await t.decide(mine, r.id, m, auth); const r2 = await t.round(open, coord, [e]);
  const pub = await t.problem(a, u), prop = await t.problem(a, u); await t.staff.updateTable('problems').set({status: 'published', published_revision_id: pub.revision, published_at: sql`now()`}).where('id', '=', pub.id).execute();
  const {rows: [q]} = await sql<{id: string}>`SELECT request_erasure(${a}::uuid) id`.execute(t.portal), note = (c: string) => t.inTx(t.staff, tx => audit(tx, t.actor('staff', coord), {action: 'note.add', subject: ['case', c], caseId: c}, {note: 'Ghi chú'}));
  assert.equal((await caseOf(theirs)).erasing, false, 'hồ sơ chỉ là thành viên không bị khóa'); await note(theirs); assert.equal((await caseOf(mine)).erasing, true); assert.equal(await t.code(note(mine)), 'IW001');
  const w = who('officer', coord, 'unit', {unit: {id: u, seesAll: true}}); assert.equal(await err(read(tx => openCase(tx, w, 'case.close', mine, 'write'))), 'state_conflict');
  assert.equal((await sql<{id: string}>`SELECT request_erasure(${a}::uuid) id`.execute(t.portal)).rows[0]!.id, q!.id, 'gọi lại nhận đúng yêu cầu cũ');
  assert.equal(await eraseAccount(t.staff, q!.id), true); assert.equal(await eraseAccount(t.staff, q!.id), false, 'chạy lại không làm gì'); assert.equal(await eraseAccount(t.staff, u), false, 'yêu cầu không có thật');
  const done = await caseOf(mine); assert.deepEqual([done.status, done.erasing, !!done.content_erased_at], ['decided', false, true]); assert.equal((await t.staff.selectFrom('review_scores').selectAll().execute()).length > 0, true);
  const res = (await t.portal.selectFrom('author_results').selectAll().where('case_id', '=', mine).executeTakeFirstOrThrow()); assert.deepEqual([res.outcome, res.ref, res.note], ['approved', 'QD-MAU-01', null]);
  /* Đóng hồ sơ đã quyết định sau khi xóa: chỉ lệnh case.close, không kèm chữ. */
  assert.equal(await t.code(note(mine)), 'IW001'); assert.equal(await err(read(tx => openCase(tx, w, 'follow.start', mine, 'write'))), 'state_conflict');
  await t.inTx(t.staff, async tx => { const c = await openCase(tx, w, 'case.close', mine, 'write'); await audit(tx, w as never, {action: 'case.close', subject: ['case', c.id], caseId: c.id, from: c.status, to: 'closed'}); await tx.updateTable('cases').set({status: 'closed', closing_kind: 'done', status_at: sql`now()`, version: c.version + 1}).where('id', '=', c.id).execute(); });
  const left = await caseOf(open); assert.deepEqual([left.status, left.closing_kind, !!left.code], ['closed', 'author_left', true]); assert.equal((await t.staff.selectFrom('review_rounds').select('state').where('id', '=', r2.id).executeTakeFirstOrThrow()).state, 'void'); assert.equal((await t.staff.selectFrom('assignments').select('state').where('round_id', '=', r2.id).executeTakeFirstOrThrow()).state, 'withdrawn');
  assert.equal(await t.staff.selectFrom('cases').select('id').where('id', '=', unsent).executeTakeFirst(), undefined);
  /* Bài toán đã công bố được nhả: vẫn công khai, vẫn đóng được với lý do. */
  const ps = await t.staff.selectFrom('problems').selectAll().where('id', 'in', [pub.id, prop.id]).execute(), P = ps.find(x => x.id === pub.id)!, Q = ps.find(x => x.id === prop.id)!; assert.deepEqual([P.status, P.erasing, Q.status, Q.erasing], ['published', false, 'closed', false]);
  assert.equal((await t.staff.selectFrom('problem_content').selectAll().where('revision_id', 'in', [pub.revision, prop.revision]).execute()).length, 1); assert.equal((await t.staff.selectFrom('problem_contacts').selectAll().where('revision_id', '=', pub.revision).execute()).length, 0);
  await t.inTx(t.staff, async tx => { const p = await openProblem(tx, w, 'problem.close', pub.id, 'write'); await audit(tx, w as never, {action: 'problem.close', subject: ['problem', p.id], problemId: p.id, from: p.status, to: 'closed'}, {close: 'Đã có giải pháp được tiếp nhận.'}); await tx.updateTable('problems').set({status: 'closed'}).where('id', '=', p.id).execute(); });
  /* Hồ sơ của nhóm: tên người đã xóa mất, nội dung còn, trưởng nhóm gửi tiếp được. */
  assert.deepEqual((await t.staff.selectFrom('case_members').select(['name', 'email', 'state']).where('case_id', '=', theirs).where('portal_account_id', '=', a).executeTakeFirstOrThrow()), {name: null, email: null, state: 'removed'}); await t.submit(theirs, lead);
});

test('4. cán bộ dọn được phiên, mã, thông báo, khóa đã hết hạn mà không đọc được mã băm', async () => {
  const u = await t.unit(true), a = await t.author(), o = await t.person('officer', [], u); const old = sql<Date>`now() - interval '400 days'`, soon = sql<Date>`now() + interval '1 hour'`;
  for (const [i, when] of [old, soon].entries()) {
    await t.owner.insertInto('portal_sessions').values({token_hash: Buffer.from('p' + i), account_id: a, expires_at: when}).execute(); await t.owner.insertInto('staff_sessions').values({token_hash: Buffer.from('s' + i), account_id: o, expires_at: when}).execute();
    await t.owner.insertInto('portal_tokens').values({kind: 'verify_email', account_id: a, token_hash: Buffer.from('p' + i), expires_at: when}).execute(); await t.owner.insertInto('staff_tokens').values({kind: 'reset_password', account_id: o, token_hash: Buffer.from('s' + i), expires_at: when}).execute();
    await t.owner.insertInto('portal_notifications').values({account_id: a, event: 'case.submit', created_at: when}).execute(); await t.owner.insertInto('staff_notifications').values({account_id: o, event: 'case.submit', created_at: when}).execute();
    await t.owner.insertInto('portal_idempotency').values({account_id: a, key: 'k' + i, route: 'x', input_hash: Buffer.from('x'), created_at: when}).execute(); await t.owner.insertInto('staff_idempotency').values({account_id: o, key: 'k' + i, route: 'x', input_hash: Buffer.from('x'), created_at: when}).execute();
  }
  await sweep(t.staff, store);
  for (const name of ['portal_sessions', 'staff_sessions', 'portal_tokens', 'staff_tokens', 'portal_notifications', 'staff_notifications', 'portal_idempotency', 'staff_idempotency'] as const) assert.equal((await t.owner.selectFrom(name).selectAll().where('account_id', 'in', [a, o]).execute()).length, 1, name);
  for (const q of [sql`SELECT password_hash FROM portal_accounts`, sql`SELECT * FROM portal_accounts`, sql`SELECT token_hash FROM portal_sessions`, sql`SELECT token_hash FROM portal_tokens`, sql`SELECT input_hash FROM portal_idempotency`]) assert.equal(await t.code(q.execute(t.staff)), '42501');
  for (const q of [sql`SELECT password_hash FROM staff_accounts`, sql`SELECT * FROM reviews`, sql`SELECT * FROM case_texts`, sql`SELECT * FROM audit_log`, sql`SELECT * FROM experts`]) assert.equal(await t.code(q.execute(t.portal)), '42501');
});

test('5. đơn vị đề xuất thấy câu cần trả lời, không thấy trao đổi nội bộ', async () => {
  const u = await t.unit(true), o = await t.person('officer', ['coordinator'], u), a = await t.author(), p = await t.problem(a, u);
  const say = (kind: string, body: string) => t.inTx(t.staff, tx => audit(tx, t.actor('staff', o), {action: 'problem.' + kind, subject: ['problem', p.id], problemId: p.id}, {[kind]: body}));
  await say('ask', 'Bổ sung chỉ tiêu đo lường.'); await say('return', 'Nội bộ: chưa đạt.');
  assert.deepEqual((await t.portal.selectFrom('proposer_texts').select(['kind', 'body']).where('problem_id', '=', p.id).execute()), [{kind: 'ask', body: 'Bổ sung chỉ tiêu đo lường.'}]); assert.equal(await t.code(sql`SELECT body FROM problem_texts`.execute(t.portal)), '42501');
  const c = await t.draft(a, u); await t.submit(c, a); await t.inTx(t.staff, tx => audit(tx, t.actor('staff', o), {action: 'case.request_supplement', subject: ['case', c], caseId: c}, {supplement: 'Bổ sung mục tiêu.', note: 'Nội bộ'}));
  assert.deepEqual((await t.portal.selectFrom('author_texts').select(['kind', 'body']).where('case_id', '=', c).execute()), [{kind: 'supplement', body: 'Bổ sung mục tiêu.'}]);
});

test('một người lập biên bản rồi quyết định được, nhật ký ghi rõ; bật cài đặt tách người thì không', async () => {
  const u = await t.unit(true), both = await t.person('officer', ['coordinator', 'authority'], u), auth = await t.person('officer', ['authority'], u), a = await t.author(), ex = await t.person('expert', ['expert']), e = await t.expert(ex);
  const ready = async () => { const c = await t.draft(a, u); await t.submit(c, a); const r = await t.round(c, both, [e]); await t.review(c, r.assignments[0]!, ex); return {c, r: r.id, m: await t.minutes(c, r.id, both)}; };
  const x = await ready(); assert.equal((await t.staff.selectFrom('rule_sets').select('separate_minutes_decision').where('n', '=', 1).executeTakeFirstOrThrow()).separate_minutes_decision, false, 'mặc định tắt');
  assert.equal(await t.code(t.decide(x.c, x.r, x.m, both, 'Quyết định', false)), 'IW001', 'quên ghi same_person thì cơ sở dữ liệu từ chối'); await t.decide(x.c, x.r, x.m, both);
  const row = await t.staff.selectFrom('decisions as d').innerJoin('minutes as m', 'm.id', 'd.minutes_id').innerJoin('audit_log as l', 'l.id', 'd.audit_id').select(['d.decided_by', 'm.created_by', 'l.fields', 'l.staff_account_id']).where('d.round_id', '=', x.r).executeTakeFirstOrThrow(); assert.deepEqual(row, {decided_by: both, created_by: both, fields: ['same_person'], staff_account_id: both});
  /* Vòng đang chạy giữ bộ quy tắc của nó; bộ mới chỉ áp dụng cho hồ sơ gửi sau. */
  const old = await ready(), base = await t.staff.selectFrom('rule_sets').selectAll().where('n', '=', 1).executeTakeFirstOrThrow(); await t.staff.insertInto('rule_sets').values({n: 2, criteria: JSON.stringify(base.criteria), sla: JSON.stringify(base.sla), min_reviews: 1, separate_minutes_decision: true}).execute();
  await t.decide(old.c, old.r, old.m, both); const y = await ready(); assert.equal(await t.code(t.decide(y.c, y.r, y.m, both)), 'IW001'); await t.decide(y.c, y.r, y.m, auth);
  /* Còn ai quyết định được nếu người này lập biên bản: không tính người khác đơn vị, người bị khóa, người trong hồ sơ, người đã lập biên bản của chính vòng này. */
  const v = await t.unit(), [near, far, off] = [await t.person('officer', ['authority'], v), await t.person('officer', ['authority'], await t.unit()), await t.person('officer', ['authority'], v)], d = await t.draft(a, v); await t.staff.updateTable('staff_accounts').set({status: 'suspended'}).where('id', '=', off).execute(); await t.submit(d, a); const q = await t.round(d, both, [e]), left = async (by: string) => new Set((await read(tx => deciders(tx, q.id, by))).filter(x => [near, far, off, both, auth].includes(x)));
  assert.deepEqual(await left(both), new Set([auth, near])); assert.deepEqual(await left(near), new Set([auth, both])); assert.ok(!(await left(both)).has(far)); const mine = (await t.staff.selectFrom('staff_accounts').select('email').where('id', '=', near).executeTakeFirstOrThrow()).email!; await t.join(d, null, mine); assert.deepEqual(await left(both), new Set([auth])); await t.review(d, q.assignments[0]!, ex); await t.minutes(d, q.id, auth); assert.deepEqual(await left(both), new Set());
  await t.staff.insertInto('rule_sets').values({n: 3, criteria: JSON.stringify(base.criteria), sla: JSON.stringify(base.sla), min_reviews: 1}).execute();
});

test('trùng số điện thoại cũng là người trong hồ sơ, kể cả sau khi một bên đổi số hoặc xóa tài khoản', async () => {
  const u = await t.unit(true), a = await t.author(), b = await t.author(), c = await t.draft(a, u), d = await t.draft(b, u); await t.portal.updateTable('portal_accounts').set({phone: '0912345678'}).where('id', '=', a).execute(); await t.submit(c, a); await t.submit(d, b);
  const add = async (phone: string | null, login: string | null) => { const id = await t.expert(null); await t.staff.updateTable('experts').set({phone}).where('id', '=', id).execute(); if (login) { const acc = (await t.staff.insertInto('staff_accounts').values({kind: 'expert', login, name: 'Chuyên gia', status: 'active'}).returning('id').executeTakeFirstOrThrow()).id; await t.staff.updateTable('experts').set({account_id: acc}).where('id', '=', id).execute(); } return id; };
  const byPhone = await add('0912345678', null), byLogin = await add(null, '0912345678'), other = await add('0912345679', 'nguoikhac'), blank = await add(null, 'khongso'), own = (expert: string, id = c) => read(tx => ownsCase(tx, {expert}, id));
  const check = async (when: string) => assert.deepEqual(await Promise.all([byPhone, byLogin, other, blank].map(x => own(x))), [true, true, false, false], when); await check('trước'); assert.deepEqual(await Promise.all([byPhone, byLogin, other, blank].map(x => own(x, d))), [false, false, false, false], 'người không khai số không bị coi là trùng');
  await t.portal.updateTable('portal_accounts').set({phone: '0987654321'}).where('id', '=', a).execute(); await check('tác giả đổi số'); await t.staff.updateTable('experts').set({phone: null}).where('id', '=', byPhone).execute(); await check('chuyên gia xóa số'); await erase(a); await check('tác giả xóa tài khoản');
  await t.staff.updateTable('experts').set({phone: '0911111111'}).where('id', '=', byPhone).execute(); await t.portal.updateTable('case_members').set({phone: '0911111111'}).where('case_id', '=', d).execute(); assert.equal(await own(byPhone, d), true, 'số ghi trong hồ sơ nộp trực tiếp');
});

test('phạm vi: từng ô đơn vị, đội, đứng tên, đề xuất, công bố', async () => {
  const centre = await t.unit(true), u1 = await t.unit(), u2 = await t.unit(), a = await t.author(), b = await t.author(), z = await t.author(), c1 = await t.draft(a, u1), c2 = await t.draft(a, u2), d = await t.draft(a, u1); await t.join(c1, b, t.mail('tv')); await t.submit(c1, a); await t.submit(c2, a);
  const seen = async (w: Parameters<typeof casesIn>[0]) => (await sql<{id: string}>`SELECT c.id FROM cases c WHERE c.id = ANY (${[c1, c2, d]}::uuid[]) AND ${casesIn(w)}`.execute(t.staff)).rows.map(x => x.id).sort(), eq = async (w: Parameters<typeof casesIn>[0], ...want: string[]) => assert.deepEqual(await seen(w), want.sort());
  const o = (id: string, seesAll: boolean) => who('officer', centre, 'unit', {unit: {id, seesAll}}), p = (id: string, scope: Scope) => ({scope, actor: {app: 'portal' as const, accountId: id, sessionId: id, roles: ['author' as const], verified: true}});
  await eq(o(centre, true), c1, c2); await eq(o(u1, false), c1); await eq(o(u2, false), c2); await eq(p(a, 'team'), c1, c2, d); await eq(p(b, 'team'), c1); await eq(p(b, 'lead')); await eq(p(z, 'team')); await eq(p(a, 'lead'), c1, c2, d); await eq({scope: 'unit', actor: who('officer', centre, 'unit').actor});
  assert.equal(await err(read(tx => openCase(tx, o(u2, false), 'case.read', c1, 'read'))), 'not_found'); assert.equal(await err(read(tx => openCase(tx, o(u1, false), 'case.read', c1, 'read'))), 'ok'); assert.equal(await err(read(tx => openCase(tx, o(centre, true), 'case.read', d, 'read'))), 'not_found', 'bản nháp');
  const pr = await t.problem(a, u1), ps = async (w: Parameters<typeof problemsIn>[0]) => (await sql`SELECT 1 FROM problems p WHERE p.id = ${pr.id} AND ${problemsIn(w)}`.execute(t.staff)).rows.length, guest = {scope: 'published_to_me' as const, actor: null};
  assert.deepEqual([await ps(p(a, 'proposer')), await ps(p(b, 'proposer')), await ps(o(u1, false)), await ps(o(u2, false)), await ps(guest)], [1, 0, 1, 0, 0]);
  const rev = await t.inTx(t.staff, async tx => { const r = await tx.insertInto('problem_revisions').values({problem_id: pr.id, n: 2, sector: 'urban', area: 'urban', audience: 'signed_in'}).returning('id').executeTakeFirstOrThrow(); await tx.insertInto('problem_content').values({revision_id: r.id, content: '{}'}).execute(); return r.id; });
  const publish = (r: string) => t.staff.updateTable('problems').set({status: 'published', published_revision_id: r}).where('id', '=', pr.id).execute(); await publish(pr.revision); assert.equal(await ps(guest), 1); await publish(rev); assert.deepEqual([await ps(guest), await ps(p(z, 'published_to_me'))], [0, 1], 'bài chỉ dành cho người đã đăng nhập');
});

test('hồ sơ của mình: cả đọc lẫn ghi đều bị chặn, chỉ khai xung đột được; quyền của chuyên gia theo vòng', async () => {
  const u = await t.unit(true), coord = await t.person('officer', ['coordinator'], u), auth = await t.person('officer', ['authority'], u), a = await t.author(), email = (await t.staff.selectFrom('portal_accounts').select('email').where('id', '=', a).executeTakeFirstOrThrow()).email!, c = await t.draft(a, u); await t.submit(c, a);
  const mine = await t.person('officer', ['coordinator'], u, email), w = who('officer', mine, 'unit', {unit: {id: u, seesAll: true}}); assert.equal(await err(read(tx => openCase(tx, w, 'case.read', c, 'read'))), 'own_case'); assert.equal(await err(read(tx => openCase(tx, w, 'case.classify', c, 'write'))), 'own_case');
  assert.equal((await sql`SELECT 1 FROM cases c WHERE c.id = ${c} AND ${casesIn(w)} AND ${notOwnCase(w.actor)}`.execute(t.staff)).rows.length, 0); const p = await t.problem(a, u); assert.equal(await err(read(tx => openProblem(tx, w, 'problem.read', p.id, 'read'))), 'own_case');
  const acc = await t.person('expert', ['expert']), e1 = await t.expert(acc), acc2 = await t.person('expert', ['expert']), e2 = await t.expert(acc2), r = await t.round(c, coord, [e1, e2]), [a1, a2] = r.assignments as [string, string]; await t.staff.insertInto('staff_portal_links').values({staff_account_id: acc2, portal_account_id: a, source: 'declared'}).execute();
  const x1 = who('expert', acc, 'assigned', {expertId: e1}), x2 = who('expert', acc2, 'assigned', {expertId: e2}), at = (x: typeof x1, action: Parameters<typeof openAssignment>[2], id: string, mode: 'read' | 'write') => err(read(tx => openAssignment(tx, x, action, id, mode)));
  assert.equal(await at(x2, 'assignment.read_own', a2, 'read'), 'own_case'); assert.equal(await at(x2, 'assignment.accept', a2, 'write'), 'own_case'); assert.equal(await at(x2, 'assignment.recuse', a2, 'write'), 'ok', 'vẫn khai xung đột được'); assert.equal(await at(x1, 'assignment.read_own', a2, 'read'), 'not_found', 'phân công của người khác');
  assert.equal((await sql<{own: boolean}>`SELECT ${isOwnCase(self(x2.actor), c)} own`.execute(t.staff)).rows[0]!.own, true);
  await t.review(c, a1, acc); const open = () => read(tx => openAssignment(tx, x1, 'assignment.read_own', a1, 'read')); assert.equal((await open()).live, true, 'nộp rồi mà vòng còn mở vẫn xem được bản hồ sơ');
  const early = {...who('officer', auth, 'unit_after_minutes', {unit: {id: u, seesAll: true}})}; assert.equal(await err(read(tx => openRound(tx, early, 'review.read', r.id, 'read'))), 'not_found'); const m = await t.minutes(c, r.id, coord); assert.equal(await err(read(tx => openRound(tx, early, 'review.read', r.id, 'read'))), 'ok');
  await t.decide(c, r.id, m, auth); assert.equal((await open()).live, false, 'vòng đã đóng thì chỉ còn phiếu của mình'); assert.equal(await at(x1, 'review.draft', a1, 'write'), 'state_conflict');
  await t.staff.updateTable('assignments').set({state: 'recused', ended_at: sql`now()`}).where('id', '=', a2).execute(); assert.equal(await at(x2, 'assignment.recuse', a2, 'write'), 'not_found');
});
test('tác giả rút hồ sơ: dừng vòng khi chưa có biên bản, có rồi thì không', async () => {
  const u = await t.unit(true), coord = await t.person('officer', ['coordinator'], u), a = await t.author(), c = await t.draft(a, u), ex = await t.person('expert', ['expert']); await t.submit(c, a); const r = await t.round(c, coord, [await t.expert(ex)]), stop = async (id: string) => (await sql<{ok: boolean}>`SELECT stop_round(${id}::uuid) ok`.execute(t.portal)).rows[0]!.ok;
  await t.staff.insertInto('review_drafts').values({assignment_id: r.assignments[0]!, sheet: '{}'}).execute(); assert.equal(await stop(c), true); assert.equal((await t.staff.selectFrom('review_drafts').selectAll().where('assignment_id', '=', r.assignments[0]!).execute()).length, 0);
  const d = await t.draft(a, u); await t.submit(d, a); const q = await t.round(d, coord, [await t.expert(null)]); await t.review(d, q.assignments[0]!, ex); await t.minutes(d, q.id, coord); assert.equal(await stop(d), false); assert.equal((await t.staff.selectFrom('review_rounds').select('state').where('id', '=', q.id).executeTakeFirstOrThrow()).state, 'minuted');
  assert.equal((await sql<{ok: boolean}>`SELECT discard_draft_case(${d}::uuid) ok`.execute(t.portal)).rows[0]!.ok, false, 'hồ sơ đã gửi không xóa được');
});

test('nhận lời mời, chuyển người đứng tên khi hồ sơ đã kết thúc, rồi người cũ xóa tài khoản mà nội dung còn', async () => {
  const u = await t.unit(true), a = await t.author(), b = await t.author(), c = await t.draft(a, u), m = await t.join(c, null, t.mail('moi')); await t.submit(c, a); await t.portal.updateTable('cases').set({status: 'closed', closing_kind: 'withdrawn'}).where('id', '=', c).execute();
  await t.portal.updateTable('case_members').set({portal_account_id: b, state: 'active'}).where('id', '=', m).where('state', '=', 'invited').execute(); const set = (id: string, role: string) => (tx: Tx) => tx.updateTable('case_members').set({role}).where('case_id', '=', c).where('portal_account_id', '=', id).execute();
  assert.equal(await t.code(t.inTx(t.portal, set(b, 'lead'))), '23505', 'không bao giờ có hai người đứng tên'); await t.inTx(t.portal, async tx => { await set(a, 'member')(tx); await set(b, 'lead')(tx); });
  await erase(a); const x = await caseOf(c); assert.deepEqual([x.status, x.erasing, x.content_erased_at], ['closed', false, null]); assert.equal((await t.staff.selectFrom('case_version_content').selectAll().where('version_id', '=', x.current_version_id!).execute()).length, 1);
});

test('xóa tài khoản: chuỗi đánh dấu không còn ở bất kỳ cột nào của cơ sở dữ liệu', async () => {
  const mark = 'DAUVET' + Date.now(), u = await t.unit(true), coord = await t.person('officer', ['coordinator'], u), auth = await t.person('officer', ['authority'], u), a = await t.author(mark.toLowerCase() + '@example.test', mark), other = await t.author(), c = await t.draft(a, u, mark), group = await t.draft(other, u), unsent = await t.draft(a, u, mark);
  await t.portal.updateTable('portal_accounts').set({phone: '0900' + mark.slice(-6)}).where('id', '=', a).execute(); await t.portal.updateTable('case_members').set({phone: '0900' + mark.slice(-6)}).where('portal_account_id', '=', a).execute(); await t.join(group, a, mark.toLowerCase() + '.2@example.test', mark); await t.join(c, null, mark.toLowerCase() + '.3@example.test', mark); await t.submit(group, other); const f = await t.file(t.portal, c, a, true, mark + '.pdf'); await t.portal.insertInto('case_draft_files').values({case_id: c, file_id: f}).execute(); await t.submit(c, a); await t.file(t.portal, unsent, a, true, mark);
  for (const col of ['sector', 'area', 'beneficiary', 'solution', 'maturity', 'purpose']) assert.ok(col); await t.staff.insertInto('case_classes').values({case_id: c, sector: mark, area: mark, beneficiary: mark, solution: mark, maturity: mark, purpose: mark, updated_by: coord}).execute();
  const ex = await t.person('expert', ['expert']), r = await t.round(c, coord, [await t.expert(ex), await t.expert()]); await t.staff.insertInto('review_drafts').values({assignment_id: r.assignments[1]!, sheet: JSON.stringify({comment: mark})}).execute(); await t.review(c, r.assignments[0]!, ex, mark); const m = await t.minutes(c, r.id, coord, mark); await t.decide(c, r.id, m, auth, mark);
  const p = await t.problem(a, u, mark); await t.inTx(t.staff, tx => audit(tx, t.actor('staff', coord), {action: 'problem.ask', subject: ['problem', p.id], problemId: p.id}, {ask: mark, return: mark, response: mark, close: mark}));
  const find = async () => { const cols = (await sql<{s: string; n: string; c: string}>`SELECT table_schema s, table_name n, column_name c FROM information_schema.columns JOIN information_schema.tables USING (table_schema, table_name) WHERE table_schema IN ('public', 'pgboss', 'iw_meta') AND table_type = 'BASE TABLE'`.execute(t.owner)).rows, hit: string[] = []; for (const x of cols) if ((await sql`SELECT 1 FROM ${sql.table(x.s + '.' + x.n)} WHERE ${sql.ref(x.c)}::text ILIKE ANY (${['%' + mark + '%', '%0900' + mark.slice(-6) + '%']}::text[]) LIMIT 1`.execute(t.owner)).rows.length) hit.push(x.n + '.' + x.c); return hit.sort(); };
  const before = await find(); assert.ok(before.length >= 20, before.join()); await erase(a); assert.deepEqual(await find(), []);
});
