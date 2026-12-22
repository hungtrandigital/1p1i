import type {Transaction} from 'kysely';
import {fromKysely, PgBoss} from 'pg-boss';
import type {DB} from '../db/types.ts';
/* Việc nền. Nội dung việc chỉ có ID, không bao giờ có email, tên hay mã đăng nhập: hàng đợi không nằm trong đường xóa nội dung.
   Hàng đợi tạo lúc migration; tiến trình chỉ gửi và nhận. */
const base = {retryLimit: 5, retryDelay: 30, retryBackoff: true, expireInSeconds: 300, retentionSeconds: 14 * 86400, deleteAfterSeconds: 7 * 86400};
export const QUEUES = {
  'account.erase': base,
  /* Gói tài khoản và gói tệp sẽ viết phần xử lý. */
  'mail.send': base,
  'files.scan': base,
} as const;
export type Jobs = {'account.erase': {requestId: string}; 'mail.send': {kind: string; id: string}; 'files.scan': {fileId: string}};
export type Queue = {boss: PgBoss; send<Q extends keyof Jobs>(tx: Transaction<DB>, queue: Q, job: Jobs[Q]): Promise<void>};
/* supervise: dọn việc cũ và trả lại việc quá hạn; chỉ tiến trình cán bộ làm. Gửi trong giao dịch của lệnh: lệnh bị hủy thì việc cũng không tồn tại. */
export function openQueue(url: string, supervise: boolean, onError: (e: Error) => void, superviseIntervalSeconds = 60): Queue {
  const boss = new PgBoss({connectionString: url, schema: 'pgboss', max: 3, migrate: false, supervise, schedule: false, registerInstance: false, reindex: false, superviseIntervalSeconds}); boss.on('error', onError);
  return {boss, async send(tx, queue, job) { if (!await boss.send(queue, job, {db: fromKysely(tx)})) throw new Error('Không xếp được việc ' + queue); }};
}
