import {Kysely, PostgresDialect, type Transaction} from 'kysely';
import pg from 'pg';
import type {DB} from './types.ts';
export type Db = Kysely<DB>; export type Tx = Transaction<DB>;
/* Cột ngày giữ nguyên chữ YYYY-MM-DD, không đổi sang giờ của máy. */
const types = {getTypeParser: ((oid: number, format?: 'text' | 'binary') => oid === pg.types.builtins.DATE ? (v: string) => v : pg.types.getTypeParser(oid, format)) as typeof pg.types.getTypeParser};
export function connect(url: string, name: string, onError: (e: Error) => void, max = 10): Db {
  const pool = new pg.Pool({connectionString: url, max, types, application_name: name, connectionTimeoutMillis: 5000, options: '-c lock_timeout=5s -c statement_timeout=20s -c idle_in_transaction_session_timeout=60s'});
  /* Kết nối bị ngắt mà không có hàm nghe thì cả tiến trình dừng. Nghe trên từng kết nối, vì pool chỉ nghe hộ lúc kết nối đang rỗi. */
  pool.on('connect', c => { c.on('error', onError); }); pool.on('error', () => { /* đã ghi ở trên */ }); return new Kysely<DB>({dialect: new PostgresDialect({pool})});
}
