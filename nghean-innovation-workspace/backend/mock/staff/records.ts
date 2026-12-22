/* Ghi chú, bản ghi liên quan, theo dõi, tệp và nhật ký của hồ sơ. */
import {randomUUID} from 'node:crypto';
import type {FOLLOW_TYPES} from '../../contracts/catalog.ts';
import {widest} from '../../contracts/permissions.ts';
import type {RECORDS} from '../../contracts/staff/records.ts';
import {fails, Problem} from '../../core/errors.ts';
import type {Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import type {Case} from '../data.ts';
import {now, type Kit} from './kit.ts';

export const records = ({db, who, seen, log, isOwn, findCase, onCase, findProblem, auditView}: Kit): Handlers<typeof RECORDS, null> => ({
  listNotes: async c => list(findCase(c, c.params.id).notes, c.query, n => n.at, n => ({...n, by: who(n.by)})),
  addNote: async c => { const x = findCase(c, c.params.id), n = {id: randomUUID(), text: c.body.text, by: c.actor!.accountId, at: now()}; x.notes.push(n); log(c, 'note.add', 'case', x); return {...n, by: who(n.by)}; },
  listRecords: async c => list(findCase(c, c.params.id).records, c.query, n => n.at, n => ({...n, by: who(n.by)})),
  addRecord: onCase('record.add', (c, {version: _, ...b}: Case['records'][number] & {version: number}, x) => { c.records.push({...b, id: randomUUID(), by: x.actor!.accountId, at: now()}); }),
  addRecognition: onCase('record.add_recognition', (c, {version: _, ...b}: Case['records'][number] & {version: number}, x) => { if (c.rounds.at(-1)?.decision?.outcome !== 'approved') throw fails('decision', 'not_approved'); if (c.records.some(r => r.type === 'recognition') && !b.replacesId) throw new Problem('duplicate'); c.records.push({...b, type: 'recognition', id: randomUUID(), by: x.actor!.accountId, at: now()}); }),
  listFollowups: async c => list(findCase(c, c.params.id).follows, c.query, n => n.at, n => ({...n, by: who(n.by)})),
  startFollowup: onCase('follow.start', (c, b: {plan: string}, x) => { if (c.rounds.at(-1)?.decision?.outcome === 'rejected') throw fails('decision', 'rejected'); c.follows.push({id: randomUUID(), type: 'note', note: b.plan, by: x.actor!.accountId, at: now()}); }),
  addFollowup: onCase('follow.add', (c, b: {type: keyof typeof FOLLOW_TYPES; note: string}, x) => { c.follows.push({id: randomUUID(), type: b.type, note: b.note, by: x.actor!.accountId, at: now()}); }),
  uploadCaseFile: async c => { const x = findCase(c, c.params.id), f = {id: randomUUID(), name: c.query.name, mime: 'application/pdf', size: c.body.size, scan: 'clean' as const, createdAt: now()}; x.scans.push(f); return f; },
  downloadFile: async c => { const scope = widest(c.actor!, 'review.read'), may = (x: Case, id: string) => { const r = x.rounds.find(y => y.assignments.some(a => a.review?.fileId === id)); return scope === 'unit' || scope === 'unit_after_minutes' && !!r && ['minuted', 'decided'].includes(r.state); };
    const f = db.cases.filter(x => seen(c, x.unitId) && !isOwn(c, x)).flatMap(x => [...x.files, ...x.scans.filter(s => may(x, s.id))]).find(y => y.id === c.params.id); if (!f) throw new Problem('not_found'); return {body: Buffer.from('Nội dung mẫu'), name: f.name, mime: f.mime}; },
  listCaseAudit: async c => { const x = findCase(c, c.params.id); return list(db.log.filter(l => l.subjectId === x.id), c.query, l => l.at, auditView); },
  listProblemAudit: async c => { const x = findProblem(c, c.params.id); return list(db.log.filter(l => l.subjectId === x.id), c.query, l => l.at, auditView); },
});
