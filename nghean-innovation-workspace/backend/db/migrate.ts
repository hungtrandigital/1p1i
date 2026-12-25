/* Đưa cơ sở dữ liệu lên bản mới nhất: bảng, hàng đợi, rồi cấp lại toàn bộ quyền. Chạy lại bao nhiêu lần cũng được.
   Chạy bằng OWNER_DATABASE_URL, tài khoản mà hai tiến trình không biết mật khẩu. */
import {readdir, readFile} from 'node:fs/promises';
import {Kysely, PostgresDialect, sql} from 'kysely';
import {Migrator} from 'kysely/migration';
import {Pool} from 'pg';
import {PgBoss} from 'pg-boss';
import {QUEUES} from '../core/queue.ts';
import {FUNCTIONS, PGBOSS, PGBOSS_FUNCTIONS, TABLES, VIEWS, type Grant} from './grants.ts';

const DIR = new URL('./migrations/', import.meta.url), ROLES = ['iw_portal', 'iw_staff'] as const;
export async function migrate(url: string, dir = DIR): Promise<string[]> {
  const db = new Kysely<unknown>({dialect: new PostgresDialect({pool: new Pool({connectionString: url, max: 2, options: '-c lock_timeout=30s'})})});
  try {
    const provider = {getMigrations: async () => Object.fromEntries(await Promise.all((await readdir(dir)).filter(f => /^\d{4}_\w+\.sql$/.test(f)).sort().map(async f => { const text = await readFile(new URL(f, dir), 'utf8'); return [f.slice(0, -4), {up: async (x: Kysely<unknown>) => { await sql.raw(text).execute(x); }}] as const; })))};
    const {error, results} = await new Migrator({db, provider, migrationTableSchema: 'iw_meta', /* Mỗi gói một dải số nên số thấp có thể tới sau. */ allowUnorderedMigrations: true}).migrateToLatest();
    if (error) throw error;
    const boss = new PgBoss({connectionString: url, schema: 'pgboss', max: 2, supervise: false, schedule: false}); boss.on('error', () => { /* start() tự báo lỗi */ });
    await boss.start();
    try { for (const [name, options] of Object.entries(QUEUES)) if (await boss.getQueue(name)) await boss.updateQueue(name, options); else await boss.createQueue(name, options); } finally { await boss.stop({graceful: false}); }
    await db.transaction().execute(async trx => { await sql`SELECT pg_advisory_xact_lock(hashtext('iw_grants'))`.execute(trx); await sql.raw(grantSql()).execute(trx); });
    return (results ?? []).map(r => r.migrationName);
  } finally { await db.destroy(); }
}
/* Thu hết rồi cấp lại theo ma trận, nên bỏ một quyền khỏi grants.ts là quyền đó mất ở lần chạy sau. */
function grantSql(): string {
  const out = ['public', 'pgboss'].flatMap(s => ['TABLES', 'SEQUENCES', 'ROUTINES'].map(k => `REVOKE ALL ON ALL ${k} IN SCHEMA ${s} FROM PUBLIC, ${ROLES.join(', ')};`)); out.push(`GRANT USAGE ON SCHEMA public, pgboss TO ${ROLES.join(', ')};`, 'REVOKE ALL ON SCHEMA iw_meta FROM PUBLIC;');
  /* REVOKE trên bảng không thu quyền theo cột trong mọi trường hợp: thu riêng từng cột. */
  out.push(`DO $$ DECLARE c record; BEGIN FOR c IN SELECT table_schema s, table_name t, column_name n, grantee g, privilege_type p FROM information_schema.column_privileges WHERE grantee IN ('iw_portal', 'iw_staff') AND table_schema IN ('public', 'pgboss') LOOP EXECUTE format('REVOKE %s (%I) ON %I.%I FROM %I', c.p, c.n, c.s, c.t, c.g); END LOOP; END $$;`);
  const give = (table: string, role: string, g: Grant | null) => { for (const [verb, x] of [['SELECT', g?.r], ['INSERT', g?.i], ['UPDATE', g?.u], ['DELETE', g?.d]] as const) if (x) out.push(`GRANT ${verb}${x === true ? '' : ' (' + x.join(', ') + ')'} ON ${table} TO ${role};`); };
  for (const [t, x] of Object.entries(TABLES)) { give('public.' + t, 'iw_portal', x.portal); give('public.' + t, 'iw_staff', x.staff); }
  for (const [t, x] of Object.entries(PGBOSS)) { give('pgboss.' + t, 'iw_portal', x.portal); give('pgboss.' + t, 'iw_staff', x.staff); }
  for (const [n, x] of Object.entries(VIEWS)) for (const app of ['portal', 'staff'] as const) if (x[app]) out.push(`GRANT SELECT ON public.${n} TO iw_${app};`);
  for (const [schema, list] of [['public', FUNCTIONS], ['pgboss', PGBOSS_FUNCTIONS]] as const) for (const [n, x] of Object.entries(list)) for (const app of ['portal', 'staff'] as const) if (x[app]) out.push(`GRANT EXECUTE ON FUNCTION ${schema}.${n} TO iw_${app};`);
  return out.join('\n');
}
if (import.meta.main) {
  const url = process.env.OWNER_DATABASE_URL; if (!url) throw new Error('Thiếu biến OWNER_DATABASE_URL');
  const done = await migrate(url); console.log(done.length ? 'Đã chạy: ' + done.join(', ') : 'Không có migration mới.'); console.log('Đã cấp lại quyền và hàng đợi.');
}
