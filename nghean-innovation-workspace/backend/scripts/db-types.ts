/* Sinh db/types.ts từ cơ sở dữ liệu đã migration: npm run db-types. Test báo lỗi khi tệp cũ. */
import {writeFileSync} from 'node:fs';
import {Pool} from 'pg';
const TS: Record<string, string> = {uuid: 'string', text: 'string', bool: 'boolean', int4: 'number', int8: 'string', numeric: 'string', timestamptz: 'Date', date: 'string', bytea: 'Buffer', jsonb: 'Json', _text: 'string[]', xid8: 'string'};
export async function dbTypes(url: string): Promise<string> {
  const pool = new Pool({connectionString: url, max: 1});
  try {
    const {rows} = await pool.query<{t: string; c: string; ty: string; nullable: boolean; def: boolean; view: boolean}>(`SELECT c.relname t, a.attname c, y.typname ty, NOT a.attnotnull AND c.relkind = 'r' nullable, a.atthasdef def, c.relkind = 'v' view
      FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid JOIN pg_type y ON y.oid = a.atttypid WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v') AND a.attnum > 0 AND NOT a.attisdropped ORDER BY 1, a.attnum`);
    const tables = Map.groupBy(rows, r => r.t), name = (t: string) => t.split('_').map(x => x[0]!.toUpperCase() + x.slice(1)).join('') + 'Table';
    const type = (r: typeof rows[number]) => { const t = TS[r.ty]; if (!t) throw new Error(`Chưa có kiểu cho ${r.t}.${r.c}: ${r.ty}`); const full = t + (r.nullable || r.view ? ' | null' : ''); return t === 'Json' ? `ColumnType<Json, string, string>` : r.def ? `Generated<${full}>` : full; };
    return ['/* Sinh bởi npm run db-types, không sửa tay. */', "import type {ColumnType, Generated} from 'kysely';", '/* Đọc ra là giá trị đã phân tích; ghi vào là chuỗi JSON.stringify. */', 'export type Json = unknown;',
      ...[...tables].map(([t, cs]) => `export type ${name(t)} = {${cs.map(c => `${c.c}: ${type(c)}`).join('; ')}};`), `export type DB = {${[...tables.keys()].map(t => `${t}: ${name(t)}`).join('; ')}};`, ''].join('\n');
  } finally { await pool.end(); }
}
if (import.meta.main) writeFileSync(new URL('../db/types.ts', import.meta.url), await dbTypes(process.env.OWNER_DATABASE_URL!));
