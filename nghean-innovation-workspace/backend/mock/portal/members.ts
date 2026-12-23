/* Thành viên và người đứng tên hồ sơ. */
import {randomUUID} from 'node:crypto';
import type {MEMBERS} from '../../contracts/portal/members.ts';
import {fails, Problem} from '../../core/errors.ts';
import {type Handlers} from '../../core/server.ts';
import {TOKENS, type Kit} from './kit.ts';

export const members = ({db, me, say, needEmail, seat, view, lock}: Kit): Handlers<typeof MEMBERS, null> => ({
  inviteMember: async c => { const x = lock(c, c.params.id, 'member.manage', c.body.version), email = c.body.email.toLowerCase(); needEmail(c); if (x.members.some(m => m.email === email)) throw new Problem('duplicate', {fields: [{path: 'body/email', code: 'duplicate'}]}); x.members.push({id: randomUUID(), accountId: null, name: c.body.name.trim(), email, role: 'member', state: 'invited', leadOffered: false}); x.version++; return view(c, x); },
  removeMember: async c => { const x = lock(c, c.params.id, 'member.manage', c.query.version), m = x.members.find(m => m.id === c.params.memberId); if (!m) throw new Problem('not_found'); if (m.role === 'lead') throw fails('params/memberId', 'lead'); x.members.splice(x.members.indexOf(m), 1); x.version++; return view(c, x); },
  offerLead: async c => { const x = lock(c, c.params.id, 'member.offer_lead', c.body.version), m = x.members.find(m => m.id === c.body.memberId); if (!m) throw fails('body/memberId', 'not_found'); if (m.role === 'lead' || m.state !== 'active') throw fails('body/memberId', m.role === 'lead' ? 'lead' : 'not_active'); for (const y of x.members) y.leadOffered = y === m; x.version++; say(m.accountId, 'member.offer_lead', x); return view(c, x); },
  acceptLead: async c => { const x = lock(c, c.params.id, 'member.accept_lead', c.body.version), m = seat(c, x)!; if (!m.leadOffered) throw new Problem('state_conflict'); const old = x.members.find(y => y.role === 'lead')!; old.role = 'member'; Object.assign(m, {role: 'lead', leadOffered: false}); x.version++; say(old.accountId, 'member.accept_lead', x); return view(c, x); },
  /* Một mã dùng cho mọi lời mời: nhận lời mời cũ nhất gửi tới email của người gọi, không có thì lời mời cũ nhất chưa ai nhận. */
  acceptMemberInvite: async c => { needEmail(c); const a = me(c), waiting = c.body.token.startsWith(TOKENS.member) ? db.cases.filter(x => !seat(c, x)).flatMap(x => x.members.filter(m => m.state === 'invited').map(m => ({x, m}))) : [], hit = waiting.find(w => w.m.email === a.email) ?? waiting[0]; if (!hit) throw new Problem('token_invalid'); Object.assign(hit.m, {accountId: a.id, name: a.name, email: a.email, state: 'active'}); hit.x.version++; say(hit.x.members.find(m => m.role === 'lead')!.accountId, 'member.accept_invite', hit.x); return view(c, hit.x); },
});
