/* Hồ sơ. */
import {randomUUID} from 'node:crypto';
import {CASE_FIELDS} from '../../contracts/catalog.ts';
import {keys} from '../../contracts/models.ts';
import type {CASES} from '../../contracts/staff/cases.ts';
import * as S from '../../contracts/states.ts';
import {fails, Problem} from '../../core/errors.ts';
import type {Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import type {Case} from '../data.ts';
import {now, days, missing, type Kit} from './kit.ts';

export const cases = ({db, by, get, who, unit, log, phoneOf, overdue, card, detail, findCase, fresh, move, onCase, stopRound, filterCases, findProblem}: Kit): Handlers<typeof CASES, null> => ({
  listCases: async c => { const {sort = '-changed', ...q} = c.query, key = sort.replace('-', ''), desc = sort[0] === '-'; return list(filterCases(c, q), c.query, x => key === 'due' ? x.dueAt ?? (desc ? '0' : '9') : key === 'received' ? x.receivedAt : x.statusAt, card, desc); },
  countCases: async c => { const rows = filterCases(c, c.query); return {total: rows.length, overdue: rows.filter(x => overdue(x.dueAt)).length, byStatus: keys(S.CASE_STATES).filter(s => s !== 'draft').map(status => { const r = rows.filter(x => x.status === status); return {status, count: r.length, overdue: r.filter(x => overdue(x.dueAt)).length}; })}; },
  createCase: async c => { const b = c.body, contact = phoneOf(b.author.phone, 'body/author/phone'); if (!b.content.title.trim()) throw fails('body/content/title', 'required'); if (b.problemId && !['published', 'testing'].includes(findProblem(c, b.problemId).status)) throw fails('body/problemId', 'closed'); const at = now(), x: Case = {id: randomUUID(), code: 'SK-2026-' + String(db.cases.length + 1).padStart(4, '0'), status: 'received', statusAt: at, dueAt: days(db.rules.at(-1)!.sla.received), receivedAt: at, source: 'direct', urgent: false, unitId: c.actor!.unit!.id, handlerId: null, author: {...b.author, phone: contact}, problemId: b.problemId, versions: [{n: 1, submittedAt: at, content: b.content}], classes: null, supplement: null, supplementCount: 0, rounds: [], closing: null, notes: [], records: [], follows: [], files: [], scans: [], version: 1}; db.cases.push(x); log(c, 'case.create_direct', 'case', x, null, 'received'); return detail(c, x); },
  getCase: async c => detail(c, findCase(c, c.params.id)),
  getCaseVersion: async c => { const x = findCase(c, c.params.id), v = x.versions.find(y => y.n === c.params.n); if (!v) throw new Problem('not_found'); return {...v, files: v.n === x.versions.length ? x.files : []}; },
  addCaseVersion: onCase('case.add_direct_version', (c, b: {content: Case['versions'][number]['content']}) => { if (c.source !== 'direct') throw new Problem('state_conflict'); if (JSON.stringify(b.content) === JSON.stringify(c.versions.at(-1)!.content)) throw fails('body/content', 'unchanged'); c.versions.push({n: c.versions.length + 1, submittedAt: now(), content: b.content}); c.supplement = null; }),
  startReview: onCase('case.start_review'), classifyCase: onCase('case.classify', (c, b: {classes: Case['classes']}) => { c.classes = b.classes; }),
  setHandler: onCase('case.set_handler', (c, b: {handlerId: string | null; urgent: boolean}) => { if (b.handlerId && !by(db.people, b.handlerId)?.roles.includes('coordinator')) throw fails('body/handlerId', 'not_available'); c.handlerId = b.handlerId; c.urgent = b.urgent; }),
  extendDue: onCase('case.extend_due', (c, b: {days: number}) => { if (c.dueAt) c.dueAt = new Date(Date.parse(c.dueAt) + b.days * 864e5).toISOString(); }),
  transferUnit: async c => { const x = findCase(c, c.params.id); fresh(x, c.body.version); get(db.units, c.body.unitId); move(c, x, 'case.transfer_unit', () => { x.unitId = c.body.unitId; }); return {id: x.id}; },
  requestSupplement: onCase('case.request_supplement', (c, b: {message: string}) => { if (c.rounds.at(-1)?.state === 'minuted') throw new Problem('state_conflict'); stopRound(c); c.supplement = {message: b.message, at: now()}; c.supplementCount++; }),
  markEligible: onCase('case.mark_eligible', c => { const m = missing(c.versions.at(-1)!.content, CASE_FIELDS).map(k => ({path: 'content/' + k, code: 'required'})); if (!c.classes) m.push({path: 'classes', code: 'required'}); if (m.length) throw new Problem('rule_failed', {fields: m}); }),
  closeCase: onCase('case.close', (c, b: {reason: string | null}) => { if (!b.reason) throw fails('body/reason', 'required'); stopRound(c); c.supplement = null; c.closing = {kind: 'done', reason: b.reason!, at: now()}; }),
  reopenCase: onCase('case.reopen', c => { if (c.records.some(r => r.type === 'recognition')) throw fails('records', 'recognized'); c.closing = null; for (const p of db.problems) if (p.testCaseId === c.id && p.status === 'testing') Object.assign(p, {status: 'published', statusAt: now(), testCaseId: null, version: p.version + 1}); }),
  listHandlers: async c => ({items: db.people.filter(p => p.status === 'active' && p.roles.includes('coordinator') && (c.actor!.unit!.seesAll || p.unitId === c.actor!.unit!.id)).map(p => who(p.id))}),
  listUnits: async c => ({items: db.units.filter(u => u.active && (c.actor!.unit!.seesAll || u.id === c.actor!.unit!.id || u.seesAll)).map(u => unit(u.id))}),
});
