/* Hồ sơ của tôi: soạn, gửi, rút. */
import {randomUUID} from 'node:crypto';
import {CASE_FIELDS} from '../../contracts/catalog.ts';
import type {CASES} from '../../contracts/portal/cases.ts';
import * as S from '../../contracts/states.ts';
import {sameBasis, sameVersion} from '../../core/allowed.ts';
import {fails, Problem} from '../../core/errors.ts';
import {type Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import {now, blank, type Case, type Kit} from './kit.ts';

export const cases = ({db, me, year, needEmail, required, open, shown, seat, file, card, view, find, lock, enter}: Kit): Handlers<typeof CASES, null> => ({
  listCases: async c => list(db.cases.filter(x => seat(c, x) && (!c.query.status || x.status === c.query.status)), c.query, x => x.statusAt, x => card(c, x)),
  createCase: async c => { const a = me(c), {problemId, title} = c.body, p = db.problems.find(p => p.id === problemId); if (problemId && (!p || !shown(c, p))) throw fails('body/problemId', 'not_found'); if (p && !open(p)) throw fails('body/problemId', 'closed'); const x: Case = {id: randomUUID(), code: null, status: 'draft', statusAt: now(), dueAt: null, problemId, members: [{id: randomUUID(), accountId: a.id, name: a.name, email: a.email, role: 'lead', state: 'active', leadOffered: false}], versions: [], draft: {content: {...blank(), title}, files: [], version: 1, savedAt: now()}, supplement: null, result: null, records: [], followups: [], minuted: false, version: 1}; db.cases.push(x); return view(c, x); },
  getCase: async c => view(c, find(c, c.params.id)),
  discardCase: async c => { const x = lock(c, c.params.id, 'case.discard_draft', c.query.version); db.cases.splice(db.cases.indexOf(x), 1); return null; },
  saveDraft: async c => { const x = find(c, c.params.id, 'case.edit_draft'); if (x.busy) { x.busy = false; x.draft.version++; } sameVersion(c.body.version, x.draft.version); Object.assign(x.draft, {content: c.body.content, version: x.draft.version + 1, savedAt: now()}); return view(c, x); },
  submitCase: async c => {
    const x = lock(c, c.params.id, 'case.submit', c.body.version), d = x.draft, first = !x.versions.length, p = db.problems.find(p => p.id === x.problemId); sameVersion(c.body.draftVersion, d.version); sameBasis('fileIds', c.body.fileIds, d.files.map(f => f.id), x.version); needEmail(c); required(d.content, CASE_FIELDS);
    const bad = d.files.map(file).filter(f => f.scan !== 'clean'); if (bad.length) throw new Problem('rule_failed', {fields: bad.map(f => ({path: 'files/' + f.id, code: 'scan_' + f.scan}))}); if (first && x.problemId && !(p && open(p))) throw fails('problem', 'closed');
    x.versions.push({n: x.versions.length + 1, submittedAt: now(), content: structuredClone(d.content), files: [...d.files]}); if (first) x.code = `SK-${year}-${String(Math.max(...db.cases.map(y => Number(y.code?.slice(-4) ?? 0))) + 1).padStart(4, '0')}`; enter(x, S.SUBMIT_TO[x.status]!); return view(c, x);
  },
  withdrawCase: async c => { const x = lock(c, c.params.id, 'case.withdraw', c.body.version); if (x.minuted) throw new Problem('state_conflict'); enter(x, 'closed'); return view(c, x); },
  getCaseVersion: async c => { const v = find(c, c.params.id).versions.find(v => v.n === c.params.n); if (!v) throw new Problem('not_found'); return {...v, files: v.files.map(file)}; },
});
