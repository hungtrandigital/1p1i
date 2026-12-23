import {createHash} from 'node:crypto';
import {sql} from 'kysely';
import type {Output, Route, Routes} from '../contracts/route.ts';
import type {Db, Tx} from '../db/client.ts';
import type {App} from './config.ts';
import {Problem} from './errors.ts';
import type {Call, Context, Handlers} from './server.ts';

/* Gửi lại một lệnh đã xong: đọc lại bản ghi theo ID, với phạm vi hiện tại của người gọi. Route `minimal` không cần. */
export type Replays<R extends Routes, T> = {[K in keyof R]?: (c: Omit<Context<R[K], T>, 'body'>, id: string) => Promise<Output<R[K]>>};
/* Lệnh có việc chậm không cần giao dịch, như băm mật khẩu: `prepare` chạy trước khi mở giao dịch, đọc bằng `db`; `handle` mở giao dịch rồi phải đọc lại những gì đã dựa vào. */
type Before<R extends Route> = Omit<Context<R, Tx>, 'tx' | 'setCookie' | 'prepared'> & {db: Db};
export function staged<const R extends Route, P extends object>(_: R, prepare: (c: Before<R>) => Promise<P>, handle: (c: Context<R, Tx>, p: P) => Promise<Output<R>>) {
  return Object.assign(async (c: Context<R, Tx>) => { if (!c.prepared) throw new Error('Chưa chạy bước chuẩn bị'); return handle(c, c.prepared as P); }, {prepare});
}
/* Mật khẩu không vào mã băm: bảng khóa không được thành chỗ dò mật khẩu. */
const SECRET = ['password', 'current', 'next'];
const digest = (call: Call) => createHash('sha256').update(JSON.stringify([call.input.params, call.input.query, call.route.upload ? null : call.input.body], (k, v: unknown) => SECRET.includes(k) ? undefined : v)).digest();

export function createRun<R extends Routes>(db: Db, app: App, routes: R, handlers: Handlers<R, Tx>, replays: Replays<R, Tx>) {
  for (const [name, r] of Object.entries(routes)) if (r.key && !r.minimal && handlers[name] && !replays[name]) throw new Error(name + ' có Idempotency-Key nhưng chưa có cách trả lại kết quả');
  const kept = (e: unknown) => { if (e instanceof Problem && e.keep) return e; throw e; };
  const table = app === 'portal' ? 'portal_idempotency' : 'staff_idempotency';
  return async (call: Call, handle: (tx: Tx) => Promise<unknown>): Promise<unknown> => {
    const {prepare} = (handlers[call.name] ?? {}) as {prepare?: (c: object) => Promise<object>};
    if (prepare) call.prepared = await prepare({...call.input, db, actor: call.actor, scope: call.scope, requestId: call.requestId, ip: call.ip});
    const out = await db.transaction().setAccessMode(call.route.method === 'GET' ? 'read only' : 'read write').execute(async tx => {
    if (!call.key) return handle(tx).catch(kept);
    const me = call.actor!.accountId, hash = digest(call);
    /* Hai yêu cầu cùng khóa xếp hàng ở đây; yêu cầu sau chờ quá 2 giây thì nhận idempotency_in_progress. */
    await sql`SET LOCAL lock_timeout = '2s'`.execute(tx);
    try { await sql`SELECT pg_advisory_xact_lock(hashtextextended(${app + ' ' + me + ' ' + call.key}, 0))`.execute(tx); } catch (e) { if ((e as {code?: string}).code === '55P03') throw new Problem('idempotency_in_progress'); throw e; }
    await sql`SET LOCAL lock_timeout = '5s'`.execute(tx);
    const old = await tx.selectFrom(table).selectAll().where('account_id', '=', me).where('key', '=', call.key).executeTakeFirst();
    if (old) {
      if (old.route !== call.name || !hash.equals(old.input_hash)) throw new Problem('idempotency_mismatch');
      if (call.route.minimal) return old.result_id ? {id: old.result_id} : null;
      const {body: _, ...input} = call.input;
      return replays[call.name]!({...input, tx, actor: call.actor, scope: call.scope, requestId: call.requestId, ip: call.ip, setCookie: call.setCookie} as never, old.result_id!);
    }
    const out = await handle(tx) as {id?: string} | null;
    if (!call.route.minimal && !out?.id) throw new Error(call.name + ' phải trả bản ghi có id');
    await tx.insertInto(table).values({account_id: me, key: call.key, route: call.name, input_hash: hash, result_id: out?.id ?? null}).execute();
    return out;
  }); if (out instanceof Problem) throw out; return out; };
}
