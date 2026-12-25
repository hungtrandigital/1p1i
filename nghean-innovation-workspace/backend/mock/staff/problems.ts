/* Bài toán. */
import {randomUUID} from 'node:crypto';
import {PROBLEM_FIELDS} from '../../contracts/catalog.ts';
import type {PROBLEMS} from '../../contracts/staff/problems.ts';
import {fails, Problem} from '../../core/errors.ts';
import type {Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import type {ProblemRow} from '../data.ts';
import {now, missing, type Kit} from './kit.ts';

export const problems = ({db, seen, log, findCase, pcard, pdetail, findProblem, onProblem}: Kit): Handlers<typeof PROBLEMS, null> => ({
  listProblems: async c => { const q = c.query; return list(db.problems.filter(p => seen(c, p.unitId) && (!q.status || q.status.includes(p.status)) && (!q.kind || p.kind === q.kind) && (!q.sector || p.sector === q.sector) && (!q.unitId || p.unitId === q.unitId) && (!q.q || (p.code + ' ' + p.content.title + ' ' + p.org).toLowerCase().includes(q.q.toLowerCase()))), q, p => p.statusAt, pcard, q.sort !== 'changed'); },
  createProblem: async c => { const {kind, ...b} = c.body; if (!b.content.title.trim()) throw fails('body/content/title', 'required'); const p: ProblemRow = {id: randomUUID(), code: 'BT-2026-' + String(db.problems.length + 1).padStart(3, '0'), kind, source: 'direct', ...b, unitId: c.actor!.unit!.id, status: 'proposed', statusAt: now(), publishedAt: null, message: null, responses: [], testCaseId: null, version: 1}; db.problems.push(p); log(c, 'problem.create', 'problem', p, null, 'proposed'); return pdetail(c, p); },
  getProblem: async c => pdetail(c, findProblem(c, c.params.id)),
  editProblem: onProblem('problem.edit', (p, {version: _, ...b}: ProblemRow) => Object.assign(p, b)), askProposer: onProblem('problem.ask_proposer', (p, b: {message: string}) => { p.message = b.message; }),
  submitPublication: onProblem('problem.submit_publication', p => { const m = missing(p.content, PROBLEM_FIELDS); if (m.length) throw new Problem('rule_failed', {fields: m.map(k => ({path: 'content/' + k, code: 'required'}))}); p.message = null; }),
  publishProblem: onProblem('problem.publish', p => { p.publishedAt = now(); }), returnPublication: onProblem('problem.return_publication', (p, b: {reason: string}) => { p.message = b.reason; }),
  recordResponse: onProblem('problem.record_response', (p, b: {text: string}, x) => { p.responses.unshift({text: b.text, by: x.actor!.accountId, at: now()}); }),
  startTest: onProblem('problem.start_test', (p, b: {caseId: string}, x) => { const c = findCase(x, b.caseId); if (c.problemId !== p.id || !['decided', 'followup'].includes(c.status) || c.rounds.at(-1)?.decision?.outcome !== 'approved') throw fails('body/caseId', 'not_approved'); p.testCaseId = c.id; }),
  closeProblem: onProblem('problem.close', (p, b: {reason: string}) => { p.message = b.reason; }), reopenProblem: onProblem('problem.reopen', p => { p.message = null; p.testCaseId = null; }),
});
