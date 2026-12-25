/* Đăng ký, đăng nhập, tài khoản của tôi, danh mục. */
import {randomUUID} from 'node:crypto';
import {catalogView} from '../../contracts/models.ts';
import type {ME} from '../../contracts/portal/me.ts';
import {sameVersion} from '../../core/allowed.ts';
import {clearToken, newToken, setToken} from '../../core/cookies.ts';
import {fails, Problem} from '../../core/errors.ts';
import {type Handlers} from '../../core/server.ts';
import {TOKENS, type Kit} from './kit.ts';

export const me = ({db, sessions, me, wrong, leave, phoneOf}: Kit): Handlers<typeof ME, null> => ({
  /* Email đã có tài khoản cũng trả 202, để không lộ ai đã đăng ký. */
  register: async c => { const b = c.body, email = b.email.toLowerCase(), tel = phoneOf(b.phone); if (!db.accounts.some(a => a.email === email)) db.accounts.push({id: randomUUID(), email, name: b.name.trim(), org: b.org.trim(), phone: tel, emailVerified: false, version: 1}); return null; },
  verifyEmail: async c => { const a = db.accounts.findLast(a => !a.emailVerified); if (!a || !c.body.token.startsWith(TOKENS.verify)) throw new Problem('token_invalid'); a.emailVerified = true; a.version++; return null; },
  login: async c => { const a = db.accounts.find(a => a.email === c.body.email.toLowerCase()); if (!a || wrong(c.body.password)) throw new Problem('unauthenticated'); const t = newToken(); sessions.set(t, a.id); c.setCookie(setToken('portal', t, 2592000)); return a; },
  logout: async c => { sessions.delete(c.actor!.sessionId); c.setCookie(clearToken('portal')); return null; },
  forgotPassword: async () => null,
  resetPassword: async c => { if (!c.body.token.startsWith(TOKENS.reset)) throw new Problem('token_invalid'); return null; },
  getMe: async c => me(c),
  updateMe: async c => { const a = me(c), b = c.body; sameVersion(b.version, a.version); return Object.assign(a, {phone: phoneOf(b.phone), name: b.name.trim(), org: b.org.trim(), version: a.version + 1}); },
  changePassword: async c => { if (wrong(c.body.current)) throw fails('body/current', 'wrong'); leave(c.actor!.accountId, c.actor!.sessionId); return null; },
  eraseMe: async c => { if (wrong(c.body.password)) throw fails('body/password', 'wrong'); const id = c.actor!.accountId; leave(id); c.setCookie(clearToken('portal')); db.cases = db.cases.filter(x => !x.members.some(m => m.accountId === id && m.role === 'lead')); for (const x of db.cases) x.members = x.members.filter(m => m.accountId !== id); db.problems = db.problems.filter(p => p.proposer !== id || p.publishedAt); db.notes = db.notes.filter(n => n.to !== id); db.accounts = db.accounts.filter(a => a.id !== id); return null; },
  getCatalog: async () => catalogView(),
});
