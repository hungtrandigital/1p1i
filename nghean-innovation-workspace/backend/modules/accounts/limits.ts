import {createHash} from 'node:crypto';
import {sql} from 'kysely';
import {Problem} from '../../core/errors.ts';
import type {Db, Tx} from '../../db/client.ts';
/* Số lần sai cho phép trong 15 phút. Tên có tài khoản thì đếm theo tài khoản (`account`), để người có cả email và số điện thoại không được gấp đôi số lượt; tên không có tài khoản thì đếm theo tên đã gõ (`login`). Theo địa chỉ thì rộng hơn, vì cả một cơ quan có thể chung một địa chỉ. */
const MAX = {account: 10, login: 10, ip: 60, current: 10} as const, MINUTES = 15;
export type Limit = {kind: keyof typeof MAX; key: Buffer};
export const limit = (kind: keyof typeof MAX, value: string): Limit => ({kind, key: createHash('sha256').update(kind + ' ' + value).digest()});
export async function checkLimits(tx: Db | Tx, limits: Limit[]) {
  const rows = await tx.selectFrom('staff_login_limits').select(['key', 'fails']).where('key', 'in', limits.map(x => x.key)).where('reset_at', '>', sql<Date>`now()`).execute();
  if (limits.some(x => rows.some(r => r.key.equals(x.key) && r.fails >= MAX[x.kind]))) throw new Problem('too_many');
}
/* Đếm một lần sai rồi trả lỗi; số đếm được giữ dù lệnh bị từ chối. Ghi theo thứ tự khóa để hai yêu cầu không kẹt nhau. */
export async function failed(tx: Tx, limits: Limit[], problem: Problem): Promise<never> {
  for (const {key} of limits.toSorted((a, b) => a.key.compare(b.key))) await sql`INSERT INTO staff_login_limits AS l (key, fails, reset_at) VALUES (${key}, 1, now() + make_interval(mins => ${MINUTES})) ON CONFLICT (key) DO UPDATE SET fails = CASE WHEN l.reset_at > now() THEN l.fails + 1 ELSE 1 END, reset_at = CASE WHEN l.reset_at > now() THEN l.reset_at ELSE excluded.reset_at END`.execute(tx);
  problem.keep = true; throw problem;
}
export const clearLimits = (tx: Tx, limits: Limit[]) => tx.deleteFrom('staff_login_limits').where('key', 'in', limits.map(x => x.key)).execute();
