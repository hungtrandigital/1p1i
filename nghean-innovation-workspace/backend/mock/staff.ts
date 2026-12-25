/* API giả cho giao diện cán bộ và chuyên gia. Chạy trên đúng khung và hợp đồng của máy chủ thật, dữ liệu nằm trong bộ nhớ và mất khi tắt.
   Có thật: quyền, phạm vi, bước, version, Idempotency-Key, phân trang. Không có: cơ sở dữ liệu, email, quét tệp, kiểm mật khẩu. */
import {STAFF} from '../contracts/staff.ts';
import type {Config} from '../core/config.ts';
import {readToken} from '../core/cookies.ts';
import {Problem} from '../core/errors.ts';
import {createServer, type Call, type Handlers} from '../core/server.ts';
import {memoryStore, mockRun} from './base.ts';
import {seed} from './data.ts';
import {makeKit, type Ctx} from './staff/kit.ts';
import {me} from './staff/me.ts';
import {problems} from './staff/problems.ts';
import {cases} from './staff/cases.ts';
import {records} from './staff/records.ts';
import {rounds} from './staff/rounds.ts';
import {my} from './staff/my.ts';
import {experts} from './staff/experts.ts';
import {rules} from './staff/rules.ts';
import {admin} from './staff/admin.ts';
import {files} from './staff/files.ts';
import {notifications} from './staff/notifications.ts';

export function createMock(config: Config, db = seed()) {
  const kit = makeKit(db), {sessions, by, get, detail, findCase, pdetail, findProblem, roundView, findRound, myView, findMine, expertView, staffMe, account} = kit;
  const handlers: Handlers<typeof STAFF, null> = {...me(kit), ...problems(kit), ...cases(kit), ...records(kit), ...rounds(kit), ...my(kit), ...experts(kit), ...rules(kit), ...admin(kit), ...files(kit), ...notifications(kit)};

  /* Đọc lại bản ghi theo loại phản hồi của route. Ghi chú, tệp, bộ quy tắc không sửa được nên phản hồi cũ vẫn đúng. */
  const REREAD = new Map<unknown, (x: Ctx, id: string) => unknown>([
    [STAFF.getCase.response, (x, id) => detail(x, findCase(x, id))], [STAFF.getProblem.response, (x, id) => pdetail(x, findProblem(x, id))], [STAFF.createMinutes.response, (x, id) => { const {c, r} = findRound(x, y => y.id === id); return roundView(x, c, r); }],
    [STAFF.getExpert.response, expertView], [STAFF.createExpertAccount.response, (x, id) => { const expert = expertView(x, id); if (!expert.login) throw new Problem('not_found'); return {id, login: expert.login, password: null, expert}; }], [STAFF.suspendStaff.response, (_, id) => account(get(db.people, id))],
    [STAFF.getMyAssignment.response, (x, id) => myView(findMine(x, id))], [STAFF.createOrgUnit.response, (_, id) => get(db.units, id)]]);
  const replay = (call: Call, first: unknown) => call.route.minimal ? undefined : REREAD.get(call.route.response)?.(call, (first as {id: string}).id);
  const app = createServer<typeof STAFF, null>({
    config, store: memoryStore(), healthy: async () => true,
    authenticate: async cookie => {
      const t = readToken('staff', cookie), s = t && sessions.get(t), p = s && by(db.people, s.person); if (!t || !s || !p) return null; if (p.status === 'suspended') throw new Problem('account_suspended');
      const u = by(db.units, p.unitId); return {app: 'staff', accountId: p.id, sessionId: t, roles: p.roles, ...(u && {unit: {id: u.id, seesAll: u.seesAll}}), ...(p.expertId && {expertId: p.expertId}), verified: staffMe(p, s.mfa).mfa === 'ok'};
    },
    run: mockRun(STAFF, replay),
  }, STAFF, handlers);
  return {app, db, handlers};
}
