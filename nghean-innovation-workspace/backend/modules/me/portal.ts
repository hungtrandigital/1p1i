import {catalogView} from '../../contracts/models.ts';
import type {PORTAL} from '../../contracts/portal.ts';
import {clearToken} from '../../core/cookies.ts';
import type {Handlers} from '../../core/server.ts';
import {closeSession} from '../../core/session.ts';
import type {Tx} from '../../db/client.ts';
/* Phần tối thiểu để tiến trình cổng chạy thật từ đầu tới cuối. Đăng ký, đăng nhập thuộc gói tài khoản. */
export const mePortal: Handlers<typeof PORTAL, Tx> = {
  getCatalog: async () => catalogView(),
  getMe: async ({tx, actor}) => { const a = await tx.selectFrom('portal_accounts').select(['id', 'email', 'name', 'org', 'phone', 'email_verified_at', 'version']).where('id', '=', actor!.accountId).executeTakeFirstOrThrow(); return {id: a.id, email: a.email!, name: a.name!, org: a.org ?? '', phone: a.phone, emailVerified: !!a.email_verified_at, version: a.version}; },
  logout: async ({tx, actor, setCookie}) => { await closeSession(tx, 'portal', actor!.sessionId); setCookie(clearToken('portal')); return null; },
};
