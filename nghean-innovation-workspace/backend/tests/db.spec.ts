import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {sql} from 'kysely';
import * as C from '../contracts/catalog.ts';
import * as S from '../contracts/states.ts';
import {COLUMNS, PGBOSS_TABLES} from '../db/columns.ts';
import {FUNCTIONS, TABLES, VIEWS} from '../db/grants.ts';
import {migrate} from '../db/migrate.ts';
import {dbTypes} from '../scripts/db-types.ts';
import * as t from './pg.ts';
const rows = async <T>(q: ReturnType<typeof sql<T>>) => (await q.execute(t.owner)).rows;

test('migration chạy từ trống, chạy lại không đổi gì', async () => {
  assert.deepEqual(t.firstRun, ['0001_tables', '0002_guards']); assert.deepEqual(await migrate(t.url.owner), []); assert.deepEqual(await migrate(t.url.owner), []);
});
test('db/types.ts khớp với cơ sở dữ liệu', async () => { assert.ok(readFileSync(new URL('../db/types.ts', import.meta.url), 'utf8') === await dbTypes(t.url.owner), 'chạy npm run db-types'); });
test('trạng thái và danh mục trong CHECK khớp với hợp đồng', async () => {
  const defs = await rows(sql<{t: string; d: string}>`SELECT conrelid::regclass::text t, pg_get_constraintdef(oid) d FROM pg_constraint WHERE contype = 'c' AND connamespace = 'public'::regnamespace`);
  const has = (table: string, column: string, keys: object) => { const want = Object.keys(keys).sort().join(); assert.ok(defs.some(x => x.t === table && x.d.startsWith(`CHECK ((${column} = ANY`) && [...x.d.matchAll(/'([^']+)'::text/g)].map(m => m[1]).sort().join() === want), table + '.' + column); };
  has('cases', 'status', S.CASE_STATES); has('problems', 'status', S.PROBLEM_STATES); has('review_rounds', 'state', S.ROUND_STATES); has('assignments', 'state', S.ASSIGNMENT_STATES); has('case_members', 'state', S.MEMBER_STATES);
  has('decisions', 'outcome', C.OUTCOMES); has('minutes', 'recommend', C.OUTCOMES); has('case_followups', 'type', C.FOLLOW_TYPES); has('case_records', 'type', {recognition: 1, ...C.RECORD_TYPES}); has('problems', 'kind', C.PROBLEM_KINDS); has('problem_revisions', 'audience', C.AUDIENCES);
});
test('quyền thật của từng tài khoản đúng từng ô, từng cột của ma trận', async () => {
  const cols = await rows(sql<{t: string; c: string}>`SELECT table_name t, column_name c FROM information_schema.columns WHERE table_schema = 'public'`), tables = new Set(cols.map(x => x.t));
  assert.deepEqual([...tables].sort(), [...Object.keys(TABLES), ...Object.keys(VIEWS)].sort(), 'bảng nào cũng phải có trong grants.ts');
  const real = new Set((await rows(sql<{x: string}>`SELECT r || ' ' || p || ' ' || c.table_name || '.' || c.column_name x FROM information_schema.columns c, unnest(ARRAY['iw_portal', 'iw_staff']) r, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) p WHERE c.table_schema = 'public' AND has_column_privilege(r, ('public.' || c.table_name)::regclass, c.column_name, p)
    UNION ALL SELECT r || ' ' || p || ' ' || c.relname FROM pg_class c, unnest(ARRAY['iw_portal', 'iw_staff']) r, unnest(ARRAY['DELETE', 'TRUNCATE', 'TRIGGER', 'MAINTAIN']) p WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v') AND has_table_privilege(r, c.oid, p)`)).map(x => x.x));
  const want = new Set<string>();
  for (const [app, role] of [['portal', 'iw_portal'], ['staff', 'iw_staff']] as const) {
    for (const [name, rule] of Object.entries(TABLES)) { const g = rule[app]; for (const [p, x] of [['SELECT', g?.r], ['INSERT', g?.i], ['UPDATE', g?.u]] as const) for (const c of !x ? [] : x === true ? cols.filter(y => y.t === name).map(y => y.c) : x) want.add(`${role} ${p} ${name}.${c}`); if (g?.d) want.add(`${role} DELETE ${name}`); }
    for (const [name, v] of Object.entries(VIEWS)) if (v[app]) for (const c of cols.filter(y => y.t === name)) want.add(`${role} SELECT ${name}.${c.c}`);
  }
  assert.deepEqual([...real].filter(x => !want.has(x)), [], 'thừa'); assert.deepEqual([...want].filter(x => !real.has(x)), [], 'thiếu');
  const fn = await rows(sql<{f: string; r: string}>`SELECT p.oid::regprocedure::text f, r FROM pg_proc p, unnest(ARRAY['iw_portal', 'iw_staff', 'public']) r WHERE p.pronamespace = 'public'::regnamespace AND has_function_privilege(r, p.oid, 'EXECUTE')`);
  assert.deepEqual(fn.map(x => x.r + ' ' + x.f).sort(), Object.entries(FUNCTIONS).flatMap(([f, x]) => [x.portal && 'iw_portal ' + f, x.staff && 'iw_staff ' + f]).filter(Boolean).sort());
  assert.deepEqual(await rows(sql`SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prosecdef AND NOT coalesce(proconfig::text LIKE '%search_path%', false)`), [], 'hàm của chủ bảng phải cố định search_path');
  assert.deepEqual(await rows(sql`SELECT rolname FROM pg_roles WHERE rolname LIKE 'iw_%' AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication)`), []);
  assert.deepEqual(await rows(sql`SELECT r FROM unnest(ARRAY['iw_portal', 'iw_staff']) r WHERE has_schema_privilege(r, 'public', 'CREATE') OR has_schema_privilege(r, 'pgboss', 'CREATE') OR has_database_privilege(r, current_database(), 'CREATE') OR has_schema_privilege(r, 'iw_meta', 'USAGE')`), []);
  assert.deepEqual(await rows(sql`SELECT conname FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace AND (confdeltype <> 'a' OR confupdtype <> 'a')`), [], 'khóa ngoại không được CASCADE hay SET NULL');
});
test('cột nào cũng đã xếp loại xóa', async () => {
  const real = await rows(sql<{x: string}>`SELECT table_name || '.' || column_name x FROM information_schema.columns JOIN information_schema.tables USING (table_schema, table_name) WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND (data_type IN ('text', 'jsonb', 'json', 'bytea', 'character varying') OR (data_type = 'ARRAY'))`);
  const listed = Object.values(COLUMNS).flatMap(g => Object.entries(g).flatMap(([name, cs]) => cs.split(' ').map(c => name + '.' + c))); assert.equal(new Set(listed).size, listed.length); assert.deepEqual(real.map(x => x.x).sort(), listed.sort());
  assert.deepEqual((await rows(sql<{t: string}>`SELECT relname t FROM pg_class WHERE relnamespace = 'pgboss'::regnamespace AND relkind IN ('r', 'p') AND relname !~ '^queue_stats_[0-9]+$' ORDER BY 1`)).map(x => x.t), PGBOSS_TABLES);
});

test('phiếu, biên bản, quyết định, phiên bản, nhật ký: tài khoản ứng dụng không sửa, không xóa được', async () => {
  const u = await t.unit(true), coord = await t.person('officer', ['coordinator'], u), auth = await t.person('officer', ['authority'], u), ex = await t.person('expert', ['expert']), e = await t.expert(ex), a = await t.author(), c = await t.draft(a, u);
  const v = await t.submit(c, a), r = await t.round(c, coord, [e]), rv = await t.review(c, r.assignments[0]!, ex), m = await t.minutes(c, r.id, coord); await t.decide(c, r.id, m, auth);
  for (const db of [t.staff, t.portal]) {
    assert.equal(await t.code(sql`UPDATE reviews SET recommend = 'rejected' WHERE id = ${rv}`.execute(db)), '42501'); assert.equal(await t.code(sql`UPDATE review_scores SET score = 0 WHERE review_id = ${rv}`.execute(db)), '42501'); assert.equal(await t.code(sql`DELETE FROM reviews WHERE id = ${rv}`.execute(db)), '42501');
    for (const [name, rule] of Object.entries(TABLES)) if (rule.kind !== 'S') {
      const [col] = (await rows(sql<{c: string}>`SELECT column_name c FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ${name} LIMIT 1`)).map(x => x.c), at = sql.table(name), f = sql.ref(col!);
      assert.equal(await t.code(sql`UPDATE ${at} SET ${f} = ${f}`.execute(db)), '42501', 'UPDATE ' + name); assert.equal(await t.code(sql`DELETE FROM ${at}`.execute(db)), '42501', 'DELETE ' + name); assert.equal(await t.code(sql`TRUNCATE ${at}`.execute(db)), '42501', 'TRUNCATE ' + name);
    }
    assert.equal(await t.code(sql`ALTER TABLE reviews DISABLE TRIGGER ALL`.execute(db)), '42501'); assert.equal(await t.code(sql`SET session_replication_role = replica`.execute(db)), '42501');
  }
  assert.equal((await t.staff.selectFrom('review_scores').select('score').where('review_id', '=', rv).executeTakeFirstOrThrow()).score, 4);
  /* Thêm dòng con vào bản đã ghi xong cũng bị từ chối, kể cả khi tự khai mã giao dịch. */
  const old = await t.staff.selectFrom('reviews').selectAll().where('id', '=', rv).executeTakeFirstOrThrow(), late = 'IW001';
  assert.equal(await t.code(t.staff.insertInto('review_scores').values({review_id: rv, criterion: 'novelty', score: 5}).execute()), late);
  assert.equal(await t.code(t.staff.insertInto('case_texts').values({audit_id: old.audit_id, kind: 'score:novelty', case_id: c, body: 'Thêm sau'}).execute()), late);
  assert.equal(await t.code(t.portal.insertInto('case_texts').values({audit_id: old.audit_id, kind: 'score:novelty', case_id: c, body: 'Thêm sau'}).execute()), late, 'cổng không đọc được nhật ký nhưng trigger vẫn kiểm được');
  const f = await t.file(t.portal, c, a), ff = await t.staff.selectFrom('files').selectAll().where('id', '=', f).executeTakeFirstOrThrow();
  assert.equal(await t.code(t.portal.insertInto('case_version_files').values({version_id: v, file_id: f, sha256: ff.sha256, size_bytes: ff.size_bytes}).execute()), late);
  assert.equal(await t.code(t.staff.insertInto('reviews').values({assignment_id: r.assignments[0]!, channel: 'account', recommend: 'approved', total: '1', submitted_by: ex, audit_id: old.audit_id}).execute()), late);
  const forged = await t.inTx(t.staff, async tx => { const id = (await tx.insertInto('audit_log').values({actor_kind: 'system', action: 'test.forge', subject_kind: 'case', case_id: c, created_tx: '99999999'}).returning('id').executeTakeFirstOrThrow()).id; return tx.selectFrom('audit_log').select(sql<boolean>`created_tx = pg_current_xact_id()`.as('ok')).where('id', '=', id).executeTakeFirstOrThrow(); }); assert.equal(forged.ok, true);
});
test('một vòng sống, một phân công sống, một người đứng tên; mã liền dãy kể cả khi hủy', async () => {
  const u = await t.unit(true), coord = await t.person('officer', ['coordinator'], u), a = await t.author(), c = await t.draft(a, u), e = await t.expert(); await t.submit(c, a); const r = await t.round(c, coord, [e]);
  assert.equal(await t.code(t.round(c, coord, [e])), '23505'); assert.equal(await t.code(t.staff.insertInto('assignments').values({round_id: r.id, expert_id: e, assigned_by: coord}).execute()), '23505');
  assert.equal(await t.code(t.staff.insertInto('staff_roles').values({account_id: coord, kind: 'officer', role: 'expert'}).execute()), '23514'); assert.equal(await t.code(t.staff.insertInto('staff_roles').values({account_id: coord, kind: 'expert', role: 'expert'}).execute()), '23503'); assert.equal(await t.code(sql`UPDATE staff_accounts SET kind = 'tech' WHERE id = ${coord}`.execute(t.staff)), '42501');
  const next = () => sql<{c: string}>`SELECT next_code('SK') c`.execute(t.portal).then(x => Number(x.rows[0]!.c.slice(-4))), first = await next();
  await assert.rejects(t.inTx(t.portal, async tx => { await sql`SELECT next_code('SK')`.execute(tx); throw new Error('hủy'); })); const many = await Promise.all(Array.from({length: 8}, next)); assert.deepEqual(many.sort((x, y) => x - y), Array.from({length: 8}, (_, i) => first + 1 + i));
});
