/* Đăng nhập, tài khoản của tôi, thông báo, danh mục. */
import {catalogView} from '../../contracts/models.ts';
import type {ME} from '../../contracts/staff/me.ts';
import {clearToken, newToken, setToken} from '../../core/cookies.ts';
import {Problem} from '../../core/errors.ts';
import {sameVersion} from '../../core/allowed.ts';
import {loginName} from '../../core/identity.ts';
import type {Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import {now, type Kit} from './kit.ts';

export const me = ({db, sessions, by, me, seen, log, isOwn, phoneOf, mine, staffMe}: Kit): Handlers<typeof ME, null> => ({
  getSupport: async () => db.support,
  updateSupport: async c => { const {version, ...b} = c.body, tel = phoneOf(b.phone, 'body/phone'); sameVersion(version, db.support.version); db.support = {...b, phone: tel, version: version + 1}; log(c, 'support.update', 'setting', null, null, null, Object.keys(b)); return db.support; },
  login: async c => { const l = loginName(c.body.login)?.value, p = db.people.find(x => l && (x.login === l || x.email === l) && x.status !== 'invited'); if (!p || !c.body.password || c.body.password === 'sai') throw new Problem('unauthenticated'); if (p.status === 'suspended') throw new Problem('account_suspended'); const t = newToken(); sessions.set(t, {person: p.id, mfa: false, at: now()}); p.lastSeenAt = now(); c.setCookie(setToken('staff', t, 43200)); return staffMe(p, false); },
  startMfa: async () => ({secret: 'GIA-LAP-GIA-LAP', uri: 'otpauth://totp/mau?secret=GIALAP'}),
  confirmMfa: async c => { sessions.get(c.actor!.sessionId)!.mfa = true; const p = me(c); p.mfa = true; return staffMe(p, true); },
  logout: async c => { sessions.delete(c.actor!.sessionId); c.setCookie(clearToken('staff')); return null; },
  acceptInvite: async () => null, forgotPassword: async () => null, resetPassword: async () => null, changePassword: async c => { me(c).password = {how: 'self', by: c.actor!.accountId, at: now()}; return null; },
  getMe: async c => staffMe(me(c), sessions.get(c.actor!.sessionId)!.mfa),
  listNotifications: async c => list(db.log.filter(l => l.kind === 'case' && by(db.cases, l.subjectId) && (c.actor!.expertId ? mine(c).some(m => m.c.id === l.subjectId) : c.actor!.unit && seen(c, by(db.cases, l.subjectId)!.unitId) && !isOwn(c, by(db.cases, l.subjectId)!))).slice(0, 20), c.query, l => l.at, l => ({id: l.id, event: l.action, caseId: c.actor!.expertId ? null : l.subjectId, problemId: null, code: isOwn(c, by(db.cases, l.subjectId)!) ? null : l.code, at: l.at, readAt: null})),
  readNotifications: async () => null,
  getCatalog: async () => catalogView(),
});
