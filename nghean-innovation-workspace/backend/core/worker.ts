import {sql} from 'kysely';
import type {Db} from '../db/client.ts';
import type {FileStore} from './files.ts';
import type {Queue} from './queue.ts';
/* Việc nền, chỉ chạy ở tiến trình cán bộ. Mỗi việc chạy lại được. */
type Log = {info(o: object, m: string): void; error(o: object, m: string): void};
export const eraseAccount = async (db: Db, requestId: string) => (await sql<{done: boolean}>`SELECT erase_account(${requestId}::uuid) AS done`.execute(db)).rows[0]!.done;

/* Dọn mỗi 10 phút. Khóa tư vấn để hai bản chạy song song không làm trùng. Trả số dòng đã dọn. */
export async function sweep(db: Db, store: FileStore) {
  const n = await db.transaction().execute(async tx => {
    const {rows: [lock]} = await sql<{ok: boolean}>`SELECT pg_try_advisory_xact_lock(hashtext('iw_sweep')) AS ok`.execute(tx); if (!lock!.ok) return null;
    const now = sql<Date>`now()`, ago = (days: number) => sql<Date>`now() - make_interval(days => ${days})`, out: Record<string, number> = {};
    for (const t of ['portal_sessions', 'staff_sessions', 'portal_tokens', 'staff_tokens'] as const) out[t] = Number((await tx.deleteFrom(t).where('expires_at', '<', now).executeTakeFirst()).numDeletedRows);
    out.limits = Number((await tx.deleteFrom('staff_login_limits').where('reset_at', '<', now).executeTakeFirst()).numDeletedRows);
    for (const t of ['portal_idempotency', 'staff_idempotency'] as const) out[t] = Number((await tx.deleteFrom(t).where('created_at', '<', ago(1)).executeTakeFirst()).numDeletedRows);
    for (const t of ['portal_notifications', 'staff_notifications'] as const) out[t] = Number((await tx.deleteFrom(t).where('created_at', '<', ago(365)).executeTakeFirst()).numDeletedRows);
    /* Tệp không còn nơi nào trỏ tới sau một ngày. Trigger kiểm lại từng dòng. */
    out.files = Number((await tx.updateTable('files as f').set({deleted_at: now}).where('f.deleted_at', 'is', null).where('f.created_at', '<', ago(1))
      .where(sql<boolean>`NOT EXISTS (SELECT 1 FROM case_draft_files x WHERE x.file_id = f.id) AND NOT EXISTS (SELECT 1 FROM case_version_files x WHERE x.file_id = f.id) AND NOT EXISTS (SELECT 1 FROM reviews x WHERE x.paper_file_id = f.id)`).executeTakeFirst()).numUpdatedRows);
    return out;
  });
  /* Việc xóa tài khoản bị rơi khỏi hàng đợi vẫn được làm. */
  for (const r of await db.selectFrom('erasure_requests as q').leftJoin('erasure_log as l', 'l.request_id', 'q.id').where('l.request_id', 'is', null).select('q.id').execute()) await eraseAccount(db, r.id);
  return {...n, blobs: await removeBlobs(db, store)};
}
export async function removeBlobs(db: Db, store: FileStore): Promise<number> {
  const rows = await db.selectFrom('files').select(['id', 'storage_key']).where('deleted_at', 'is not', null).where('removed_at', 'is', null).limit(500).execute();
  for (const f of rows) { await store.remove(f.storage_key); await db.updateTable('files').set({removed_at: sql`now()`}).where('id', '=', f.id).execute(); }
  return rows.length;
}
export async function startWorker(db: Db, store: FileStore, queue: Queue, log: Log): Promise<() => Promise<void>> {
  const safe = (e: unknown) => ({name: (e as Error).name, code: (e as {code?: string}).code});
  await queue.boss.work('account.erase', async jobs => {
    for (const j of jobs) { const {requestId} = j.data as {requestId: string}; try { log.info({job: j.id, done: await eraseAccount(db, requestId)}, 'account.erase'); await removeBlobs(db, store); } catch (e) { log.error({job: j.id, err: safe(e)}, 'account.erase'); throw e; } }
  });
  let busy: Promise<unknown> = Promise.resolve();
  const tick = () => { busy = sweep(db, store).then(n => log.info({n}, 'sweep'), e => log.error({err: safe(e)}, 'sweep')); };
  tick(); const timer = setInterval(tick, 600_000);
  return async () => { clearInterval(timer); await busy; };
}
