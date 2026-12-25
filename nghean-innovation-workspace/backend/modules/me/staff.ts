import {catalogView} from '../../contracts/models.ts';
import type {STAFF} from '../../contracts/staff.ts';
import {sameVersion} from '../../core/allowed.ts';
import {audit} from '../../core/audit.ts';
import {clearToken} from '../../core/cookies.ts';
import {fails} from '../../core/errors.ts';
import {phone} from '../../core/identity.ts';
import type {Handlers} from '../../core/server.ts';
import {closeSession} from '../../core/session.ts';
import type {Tx} from '../../db/client.ts';
import {staffMe} from './view.ts';
/* Phần tối thiểu để tiến trình cán bộ chạy thật từ đầu tới cuối. Đăng nhập và tài khoản chuyên gia ở modules/accounts. */
const support = async (tx: Tx) => { const {one: _, ...x} = await tx.selectFrom('support_contact').selectAll().executeTakeFirstOrThrow(); return x; };
export const meStaff: Handlers<typeof STAFF, Tx> = {
  getSupport: async ({tx}) => support(tx),
  updateSupport: async ({tx, actor, requestId, body: {version, ...b}}) => {
    const now = await tx.selectFrom('support_contact').selectAll().forUpdate().executeTakeFirstOrThrow(), tel = b.phone && phone(b.phone); if (b.phone && !tel) throw fails('body/phone', 'format'); sameVersion(version, now.version);
    const next = {name: b.name, phone: tel || null, email: b.email?.toLowerCase() ?? null}, fields = (['name', 'phone', 'email'] as const).filter(k => next[k] !== now[k]);
    if (fields.length) { await audit(tx, {actor, requestId}, {action: 'support.update', subject: ['setting', null], fields: [...fields]}); await tx.updateTable('support_contact').set({...next, version: now.version + 1}).execute(); } return support(tx);
  },
  getCatalog: async () => catalogView(),
  getMe: async ({tx, actor}) => staffMe(tx, actor!.accountId, actor!.verified),
  logout: async ({tx, actor, setCookie}) => { await closeSession(tx, 'staff', actor!.sessionId); setCookie(clearToken('staff')); return null; },
};
