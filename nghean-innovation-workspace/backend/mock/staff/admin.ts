/* Tài khoản cán bộ, đơn vị, nhật ký hệ thống. */
import {randomUUID} from 'node:crypto';
import type {ADMIN} from '../../contracts/staff/admin.ts';
import {sameVersion} from '../../core/allowed.ts';
import {Problem} from '../../core/errors.ts';
import type {Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import type {Person} from '../data.ts';
import type {Kit} from './kit.ts';

export const admin = ({db, sessions, get, log, kick, account, checkRoles, onAccount, auditView, day}: Kit): Handlers<typeof ADMIN, null> => ({
  listStaff: async c => { const q = c.query; return list(db.people.filter(p => (!q.q || (p.name + ' ' + p.login + ' ' + p.email).toLowerCase().includes(q.q.toLowerCase())) && (!q.role || (p.roles as string[]).includes(q.role)) && (!q.status || p.status === q.status)), q, p => p.name, account, false); },
  inviteStaff: async c => { const b = c.body; if (db.people.some(p => p.email === b.email.toLowerCase())) throw new Problem('duplicate'); checkRoles(b.kind, b.roles, b.unitId); const p: Person = {id: randomUUID(), login: b.email.toLowerCase(), password: null, email: b.email.toLowerCase(), name: b.name, kind: b.kind, roles: b.roles, unitId: b.unitId, status: 'invited', mfa: false, lastSeenAt: null, expertId: null, version: 1}; db.people.push(p); log(c, 'staff.manage', 'staff', p); return account(p); },
  setStaffRoles: onAccount('staff.manage', (p, b: {roles: Person['roles']; unitId: string | null}) => { checkRoles(p.kind, b.roles, b.unitId); p.roles = b.roles; p.unitId = b.unitId; }), suspendStaff: onAccount('staff.manage', p => { p.status = 'suspended'; }), restoreStaff: onAccount('staff.manage', p => { kick(p.id); p.status = 'active'; }), resetStaffMfa: onAccount('staff.manage', p => { p.mfa = false; for (const s of sessions.values()) if (s.person === p.id) s.mfa = false; }),
  listOrgUnits: async c => list(db.units, c.query, u => u.name, u => u, false), createOrgUnit: async c => { const u = {id: randomUUID(), ...c.body, seesAll: false, active: true, version: 1}; db.units.push(u); log(c, 'unit.manage', 'unit', u); return u; },
  updateOrgUnit: async c => { const u = get(db.units, c.params.id), {version, ...b} = c.body; sameVersion(version, u.version); Object.assign(u, b, {version: u.version + 1}); log(c, 'unit.manage', 'unit', u); return u; },
  listAudit: async c => { const q = c.query; return list(db.log.filter(l => (!q.action || l.action === q.action) && (!q.actorId || l.by === q.actorId) && (!q.code || l.code === q.code) && day(l.at, q.from, q.to)), q, l => l.at, auditView); },
});
