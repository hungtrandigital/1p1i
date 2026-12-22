/* Chuyên gia và tài khoản của họ. */
import {randomUUID} from 'node:crypto';
import type {EXPERTS} from '../../contracts/staff/experts.ts';
import {fails, Problem} from '../../core/errors.ts';
import {newPassword} from '../../core/password.ts';
import type {Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import {now, type Kit} from './kit.ts';

export const experts = ({db, log, phoneOf, findCase, live, barred, expertView, onExpert, personOf, kick, freeLogin}: Kit): Handlers<typeof EXPERTS, null> => ({
  listExperts: async c => { const q = c.query, x = q.forCase ? findCase(c, q.forCase) : null, no = x ? barred(x) : new Set<string>(), r = x && x.status === 'evaluating' ? x.rounds.at(-1)! : null, busy = (id: string) => expertView(c, id).openAssignments;
    const rows = db.experts.filter(e => (!q.q || (e.name + ' ' + e.org + ' ' + e.field).toLowerCase().includes(q.q.toLowerCase())) && (!q.sector || e.sectors.includes(q.sector)) && (!q.status || e.status === q.status) && (!x || e.status === 'active' && !no.has(e.id) && !(r && live(r).some(a => a.expertId === e.id))));
    return list(rows, q, e => x ? (x.classes && e.sectors.includes(x.classes.sector) ? '0' : '1') + String(busy(e.id)).padStart(4, '0') : e.name, e => expertView(c, e.id), false); },
  createExpert: async c => { const {allowDuplicate, ...input} = c.body, b = {...input, phone: phoneOf(input.phone, 'body/phone')}; if (!allowDuplicate && db.experts.some(e => e.name.toLowerCase() === b.name.toLowerCase() && e.org.toLowerCase() === b.org.toLowerCase())) throw new Problem('duplicate', {fields: [{path: 'body/name', code: 'duplicate'}]}); const e = {id: randomUUID(), ...b, status: 'active' as const, pausedBy: null, pauseReason: null, invited: false, version: 1}; db.experts.push(e); log(c, 'expert.manage', 'expert', e); return expertView(c, e.id); },
  getExpert: async c => expertView(c, c.params.id),
  updateExpert: onExpert('expert.manage', (e, {version: _, ...b}: {version: number; phone: string | null}) => { Object.assign(e, b, {phone: phoneOf(b.phone, 'body/phone')}); }), pauseExpert: onExpert('expert.manage', (e, b: {reason: string}) => { Object.assign(e, {status: 'paused', pausedBy: 'staff', pauseReason: b.reason}); }), resumeExpert: onExpert('expert.manage', e => { Object.assign(e, {status: 'active', pausedBy: null, pauseReason: null}); }),
  createExpertAccount: async c => { const l = freeLogin(c.body.login), password = newPassword(); const expert = await onExpert('expert.account_create', (e, _, x) => {
    if (personOf(e)) throw new Problem('duplicate', {fields: [{path: 'account', code: 'duplicate'}]}); const email = l.kind === 'email' ? l.value : e.email; if (email && db.people.some(p => p.email === email)) throw new Problem('duplicate', {fields: [{path: 'email', code: 'duplicate'}]});
    db.people.push({id: randomUUID(), login: l.value, password: {how: 'issued', by: x.actor!.accountId, at: now()}, email, name: e.name, kind: 'expert', roles: ['expert'], unitId: null, status: 'active', mfa: false, lastSeenAt: null, expertId: e.id, version: 1}); e.invited = false; })(c); return {id: expert.id, login: l.value, password, expert}; },
  reissueExpertPassword: async c => { const password = newPassword(); const expert = await onExpert('expert.password_reissue', (e, _, x) => { const p = personOf(e); if (!p) throw new Problem('state_conflict'); if (c.body.login !== null) { const l = freeLogin(c.body.login, p); p.login = l.value; if (l.kind === 'email') p.email = l.value; } p.password = {how: 'reissued', by: x.actor!.accountId, at: now()}; kick(p.id); })(c); return {id: expert.id, login: expert.login!, password, expert}; },
  suspendExpertAccount: onExpert('expert.account_suspend', e => { const p = personOf(e); if (p?.status !== 'active') throw new Problem('state_conflict'); p.status = 'suspended'; }), restoreExpertAccount: onExpert('expert.account_restore', e => { const p = personOf(e); if (p?.status !== 'suspended') throw new Problem('state_conflict'); kick(p.id); p.status = 'active'; }),
  inviteExpert: onExpert('expert.invite', e => { if (personOf(e)) throw new Problem('duplicate'); if (!e.email) throw fails('email', 'required'); e.invited = true; }), revokeExpertInvite: onExpert('expert.invite', e => { e.invited = false; }), unlinkExpert: onExpert('expert.invite', e => { const p = personOf(e); if (!p) throw new Problem('state_conflict'); kick(p.id); Object.assign(p, {status: 'suspended', login: null, email: null}); }),
});
