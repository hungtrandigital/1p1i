/* Dựng và gửi thư từ {kind, id}. Địa chỉ đọc lúc gửi; mã dùng một lần sinh lúc gửi, cơ sở dữ liệu chỉ giữ băm.
   Thư không có mã hồ sơ, tên bài toán hay nội dung: người nhận có thể đang có xung đột với chính hồ sơ đó, và hộp thư không thuộc quyền kiểm soát của trung tâm.
   Thư của cổng không chào bằng tên: tên do người đăng ký hay người mời tự gõ, có thể là lời dụ gửi tới email của người khác. Thư của trang làm việc không dùng đại từ. */
import {sql} from 'kysely';
import {LINKS} from '../contracts/links.ts';
import {hashToken, newToken} from '../core/cookies.ts';
import type {Letter, Mailer, MailKind} from '../core/mail.ts';
import type {Work} from '../core/worker.ts';
import type {Db} from '../db/client.ts';

/* Mã còn dùng được bao nhiêu giờ. */
const HOURS = {verify: 24, reset: 1, invite: 7 * 24} as const, until = (h: number) => sql<Date>`now() + make_interval(hours => ${h})`;
export type Origins = {portal: string; staff: string};
type Made = Letter | string;
export function letters(db: Db, origins: Origins): Record<MailKind, (id: string) => Promise<Made>> {
  const page = {portal: (p: keyof typeof LINKS.portal, code = '') => origins.portal + LINKS.portal[p] + code, staff: (p: keyof typeof LINKS.staff, code = '') => origins.staff + LINKS.staff[p] + code};
  const write = (to: string, name: string | null, subject: string, ...lines: string[]): Letter => ({to, subject, text: [name ? `Chào ${name},` : 'Xin chào,', ...lines, 'InnovationWorks – Nghệ An'].join('\n\n')});
  const portalAccount = (id: string) => db.selectFrom('portal_accounts').select(['email', 'email_verified_at']).where('id', '=', id).where('status', '=', 'active').executeTakeFirst();
  const staffAccount = (id: string, status: 'active' | 'invited') => db.selectFrom('staff_accounts').select(['email', 'name']).where('id', '=', id).where('status', '=', status).executeTakeFirst();
  const portalToken = async (x: {kind: 'verify_email' | 'reset_password'; account_id: string} | {kind: 'member_invite'; member_id: string}, hours: number) => { const code = newToken(); await db.insertInto('portal_tokens').values({...x, token_hash: hashToken(code), expires_at: until(hours)}).execute(); return code; };
  /* Lệnh mời đã ghi một dòng với mã không ai biết. Dòng đó bị thu hồi, đã dùng hay hết hạn thì không gửi nữa. Khóa dòng để lệnh thu hồi chạy cùng lúc phải chờ, rồi thu hồi luôn mã mới. */
  const inviteToken = (kind: 'invite_staff' | 'invite_expert', column: 'account_id' | 'expert_id', id: string) => db.transaction().execute(async tx => {
    if (!await tx.selectFrom('staff_tokens').select('id').where('kind', '=', kind).where(column, '=', id).where('used_at', 'is', null).where('revoked_at', 'is', null).where('expires_at', '>', sql<Date>`now()`).orderBy('id').limit(1).forUpdate().executeTakeFirst()) return null;
    const code = newToken(); await tx.insertInto('staff_tokens').values({kind, [column]: id, token_hash: hashToken(code), expires_at: until(HOURS.invite)}).execute(); return code;
  });
  const NOT_YOU = 'Nếu bạn không yêu cầu, hãy bỏ qua thư này.';
  return {
    'portal.verify_email': async id => { const a = await portalAccount(id); if (!a?.email) return 'không còn tài khoản'; if (a.email_verified_at) return 'đã xác minh';
      return write(a.email, null, 'Xác minh email', 'Mở liên kết sau để xác minh email của bạn. Liên kết dùng được trong 24 giờ.', page.portal('verifyEmail', await portalToken({kind: 'verify_email', account_id: id}, HOURS.verify)), 'Nếu bạn không đăng ký tài khoản, hãy bỏ qua thư này.'); },
    'portal.already_registered': async id => { const a = await portalAccount(id); if (!a?.email) return 'không còn tài khoản';
      return write(a.email, null, 'Email này đã có tài khoản', 'Vừa có người đăng ký bằng email này, nhưng email đã có tài khoản. Nếu là bạn, hãy đăng nhập; quên mật khẩu thì đặt lại ở trang đăng nhập.', page.portal('login'), NOT_YOU); },
    'portal.reset_password': async id => { const a = await portalAccount(id); if (!a?.email) return 'không còn tài khoản';
      return write(a.email, null, 'Đặt lại mật khẩu', 'Mở liên kết sau để đặt mật khẩu mới. Liên kết dùng được trong 1 giờ.', page.portal('resetPassword', await portalToken({kind: 'reset_password', account_id: id}, HOURS.reset)), NOT_YOU); },
    'portal.member_invite': async id => { const m = await db.selectFrom('case_members').select('email').where('id', '=', id).where('state', '=', 'invited').executeTakeFirst(); if (!m?.email) return 'lời mời không còn';
      return write(m.email, null, 'Lời mời tham gia nhóm', 'Bạn được mời vào nhóm của một hồ sơ trên InnovationWorks. Mở liên kết sau, đăng nhập hoặc đăng ký rồi nhận lời mời. Liên kết dùng được trong 7 ngày.', page.portal('memberInvite', await portalToken({kind: 'member_invite', member_id: id}, HOURS.invite)), 'Nếu bạn không quen người mời, hãy bỏ qua thư này.'); },
    'portal.notice': async id => { const n = await db.selectFrom('portal_notifications').select('account_id').where('id', '=', id).executeTakeFirst(), a = n && await portalAccount(n.account_id); if (!a?.email) return 'không còn thông báo'; if (!a.email_verified_at) return 'email chưa xác minh';
      return write(a.email, null, 'Bạn có thông báo mới', 'Đăng nhập để xem thông báo mới.', page.portal('notices')); },
    'staff.invite': async id => { const a = await staffAccount(id, 'invited'), code = a?.email ? await inviteToken('invite_staff', 'account_id', id) : null; if (!code) return 'lời mời không còn';
      return write(a!.email!, a!.name, 'Lời mời vào trang làm việc', 'Trung tâm mời tham gia trang làm việc của InnovationWorks. Mở liên kết sau để đặt mật khẩu. Liên kết dùng được trong 7 ngày.', page.staff('invite', code)); },
    'staff.reset_password': async id => { const a = await staffAccount(id, 'active'); if (!a?.email) return 'không còn tài khoản hoặc không có email'; const code = newToken(); await db.insertInto('staff_tokens').values({kind: 'reset_password', account_id: id, token_hash: hashToken(code), expires_at: until(HOURS.reset)}).execute();
      return write(a.email, a.name, 'Đặt lại mật khẩu trang làm việc', 'Mở liên kết sau để đặt mật khẩu mới. Liên kết dùng được trong 1 giờ.', page.staff('resetPassword', code), 'Nếu không yêu cầu đặt lại, hãy bỏ qua thư này.'); },
    'staff.expert_invite': async id => { const e = await db.selectFrom('experts').select(['email', 'name']).where('id', '=', id).where('account_id', 'is', null).executeTakeFirst(), code = e?.email ? await inviteToken('invite_expert', 'expert_id', id) : null; if (!code) return 'lời mời không còn';
      return write(e!.email!, e!.name, 'Lời mời tham gia thẩm định', 'Trung tâm mời tham gia thẩm định hồ sơ trên InnovationWorks với vai trò chuyên gia. Mở liên kết sau để đặt mật khẩu. Liên kết dùng được trong 7 ngày.', page.staff('invite', code)); },
    'staff.notice': async id => { const n = await db.selectFrom('staff_notifications').select('account_id').where('id', '=', id).executeTakeFirst(), a = n && await staffAccount(n.account_id, 'active'); if (!a?.email) return 'không còn thông báo hoặc không có email';
      return write(a.email, a.name, 'Có thông báo mới', 'Đăng nhập trang làm việc để xem thông báo mới.', page.staff('notices')); },
  };
}
/* Không gửi được vì bản ghi đã đổi là kết quả bình thường, không thử lại. Lỗi khi gửi thì hàng đợi thử lại với một mã mới; mã cũ chưa tới tay ai và tự hết hạn. */
export const mailJob = (db: Db, mailer: Mailer, origins: Origins): NonNullable<Work['mail.send']> => { const make = letters(db, origins);
  return async ({kind, id}, job) => { if (!Object.hasOwn(make, kind)) throw new Error('Không có loại thư này'); const x = await make[kind](id); if (typeof x === 'string') return {kind, sent: false, why: x}; await mailer.send(x, job); return {kind, sent: true}; };
};
