/* API giả cho cổng tác giả. Chạy trên đúng khung và hợp đồng của máy chủ thật; dữ liệu nằm trong bộ nhớ, mất khi tắt, và tách khỏi API giả bên cán bộ.
   Không có: cơ sở dữ liệu, email (mã trong thư là mã cố định ở TOKENS), quét tệp, kiểm mật khẩu (trừ chữ `sai`, để thử màn hình báo lỗi). */
import {PORTAL} from '../contracts/portal.ts';
import type {Config} from '../core/config.ts';
import {readToken} from '../core/cookies.ts';
import {Problem} from '../core/errors.ts';
import {createServer, type Handlers} from '../core/server.ts';
import {mockRun} from './base.ts';
import {makeKit, type Ctx, type portalSeed} from './portal/kit.ts';
import {me} from './portal/me.ts';
import {problems} from './portal/problems.ts';
import {cases} from './portal/cases.ts';
import {members} from './portal/members.ts';
import {files} from './portal/files.ts';
import {notifications} from './portal/notifications.ts';
export {TOKENS} from './portal/kit.ts';

export function createPortalMock(config: Config, data?: ReturnType<typeof portalSeed>, scanMs = 3000) {
  const kit = makeKit(data, scanMs), {db, store, sessions, proposal, mineProposal, seat, file, view, find} = kit;
  const handlers: Handlers<typeof PORTAL, null> = {...me(kit), ...problems(kit), ...cases(kit), ...members(kit), ...files(kit), ...notifications(kit)};
  const REREAD = new Map<unknown, (c: Ctx, id: string) => unknown>([[PORTAL.getCase.response, (c, id) => view(c, find(c, id))], [PORTAL.getProposal.response, (c, id) => proposal(mineProposal(c, id))],
    [PORTAL.uploadFile.response, (c, id) => { const f = db.cases.filter(x => seat(c, x)).flatMap(x => [...x.draft.files, ...x.versions.flatMap(v => v.files)]).find(y => y.id === id); if (!f) throw new Problem('not_found'); return file(f); }]]);
  const run = mockRun(PORTAL, (call, first) => call.route.minimal ? undefined : REREAD.get(call.route.response)?.(call, (first as {id: string}).id)), app = createServer<typeof PORTAL, null>({
    config, store, healthy: async () => true, run,
    authenticate: async cookie => { const t = readToken('portal', cookie), id = t && sessions.get(t); return t && id ? {app: 'portal', accountId: id, sessionId: t, roles: ['author'], verified: true} : null; },
  }, PORTAL, handlers);
  return {app, db, handlers};
}
