/* Phần xử lý việc nền của các module; chạy ở tiến trình cán bộ. Thêm việc là thêm một dòng ở đây, tên việc khai ở core/queue.ts.
   Việc chưa có hàm xử lý thì nằm chờ trong hàng đợi tối đa 14 ngày. */
import type {FileStore} from '../core/files.ts';
import type {Mailer} from '../core/mail.ts';
import type {Work} from '../core/worker.ts';
import type {Db} from '../db/client.ts';
import {mailJob, type Origins} from './letters.ts';
/* mail null: chưa cấu hình nơi gửi thư, khi đó không khai 'mail.send' để thư còn chờ. */
export type JobDeps = {db: Db; store: FileStore; mail: {mailer: Mailer; origins: Origins} | null};
export const staffJobs = ({db, mail}: JobDeps): Work => ({...(mail && {'mail.send': mailJob(db, mail.mailer, mail.origins)})});
