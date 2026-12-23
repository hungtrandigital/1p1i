import type {Tx} from '../db/client.ts';
import type {Config} from './config.ts';
import type {FileStore} from './files.ts';
import type {MailKind} from './mail.ts';
import type {Queue} from './queue.ts';
/* Những gì một module dùng ngoài `tx`. Module cần thì viết thành hàm nhận Services, modules/staff.ts và modules/portal.ts đưa vào. */
export type Services = {
  /* Xếp việc nền trong giao dịch của lệnh: lệnh bị hủy thì việc cũng không tồn tại. */
  send: Queue['send'];
  /* Xếp một thư, cùng luật như trên. id là id của bản ghi ghi ở MAILS, không bao giờ là địa chỉ email. */
  mail(tx: Tx, kind: MailKind, id: string): Promise<void>;
  /* Đọc tệp để tải xuống. Nhận tệp và xóa tệp do khung và việc nền lo. */
  files: Pick<FileStore, 'open'>;
  staffMfa: Config['staffMfa'];
};
export const services = (config: Pick<Config, 'staffMfa'>, queue: Pick<Queue, 'send'>, files: Pick<FileStore, 'open'>): Services =>
  ({send: queue.send, mail: (tx, kind, id) => queue.send(tx, 'mail.send', {kind, id}), files, staffMfa: config.staffMfa});
