import {catalogView} from '../../contracts/models.ts';
import type {STAFF} from '../../contracts/staff.ts';
import {clearToken} from '../../core/cookies.ts';
import type {Handlers} from '../../core/server.ts';
import {closeSession} from '../../core/session.ts';
import type {Tx} from '../../db/client.ts';
import {staffMe} from './view.ts';
/* Phần tối thiểu để tiến trình cán bộ chạy thật từ đầu tới cuối. Đăng nhập và tài khoản chuyên gia ở modules/accounts. */
export const meStaff: Handlers<typeof STAFF, Tx> = {
  getCatalog: async () => catalogView(),
  getMe: async ({tx, actor}) => staffMe(tx, actor!.accountId, actor!.verified),
  logout: async ({tx, actor, setCookie}) => { await closeSession(tx, 'staff', actor!.sessionId); setCookie(clearToken('staff')); return null; },
};
