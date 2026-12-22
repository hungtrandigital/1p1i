import {chmod, mkdir, readdir, rename, rm, stat, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
/* Mọi loại thư máy chủ gửi, và id đi kèm là id của gì. Hàng đợi chỉ mang {kind, id}: địa chỉ, tên và mã dùng một lần đọc hoặc sinh lúc gửi. */
export const MAILS = {
  'portal.verify_email': 'tài khoản cổng', 'portal.already_registered': 'tài khoản cổng', 'portal.reset_password': 'tài khoản cổng', 'portal.member_invite': 'thành viên hồ sơ', 'portal.notice': 'thông báo bên cổng',
  'staff.invite': 'tài khoản làm việc', 'staff.reset_password': 'tài khoản làm việc', 'staff.expert_invite': 'chuyên gia', 'staff.notice': 'thông báo bên cán bộ',
} as const;
export type MailKind = keyof typeof MAILS;
export type Letter = {to: string; subject: string; text: string};
/* Nơi thư đi ra. id là id của việc trong hàng đợi, giữ nguyên khi thử lại: dùng làm Message-ID hay tên tệp để nhận ra thư gửi lặp. */
export type Mailer = {send(letter: Letter, id: string): Promise<void>; tidy?(): Promise<number>};

const KEEP = 7 * 864e5;
/* Hộp thư thử: mỗi thư một tệp, thay cho gửi thật. Chỉ mở được ở môi trường thử, xem core/config.ts. Thư có mã dùng một lần nên chỉ chủ tiến trình đọc được. */
export async function outbox(dir: string): Promise<Mailer> {
  const root = resolve(dir); await mkdir(root, {recursive: true, mode: 0o700}); await chmod(root, 0o700);
  return {
    async send({to, subject, text}, id) {
      if (!/^[\w-]{1,64}$/.test(id)) throw new Error('ID thư sai dạng'); const path = join(root, id + '.txt'), line = (x: string) => x.replace(/[\r\n]+/g, ' ');
      await rm(path + '.part', {force: true}); await writeFile(path + '.part', `Tới: ${line(to)}\nTiêu đề: ${line(subject)}\nLúc: ${new Date().toISOString()}\n\n${text}\n`, {flag: 'wx', mode: 0o600}); await rename(path + '.part', path);
    },
    async tidy() { let n = 0; for (const f of await readdir(root)) if (/^[\w-]+\.txt(\.part)?$/.test(f)) { const at = await stat(join(root, f)).catch(() => null); if (at && at.mtimeMs < Date.now() - KEEP) { await rm(join(root, f), {force: true}); n++; } } return n; },
  };
}
