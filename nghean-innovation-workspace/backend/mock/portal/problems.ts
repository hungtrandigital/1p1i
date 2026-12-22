/* Bài toán đã công bố và bài toán tôi đề xuất. */
import {randomUUID} from 'node:crypto';
import {PROBLEM_FIELDS} from '../../contracts/catalog.ts';
import type {PROBLEMS} from '../../contracts/portal/problems.ts';
import * as S from '../../contracts/states.ts';
import {sameVersion, step} from '../../core/allowed.ts';
import {Problem} from '../../core/errors.ts';
import {type Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import {uid} from '../data.ts';
import {now, type Row, type Kit} from './kit.ts';

export const problems = ({db, year, needEmail, required, open, shown, pcard, proposal, mineProposal}: Kit): Handlers<typeof PROBLEMS, null> => ({
  listProblems: async c => { const q = c.query, text = q.q?.toLowerCase(); return list(db.problems.filter(p => shown(c, p) && (!text || [p.code, p.content.title, p.org].join(' ').toLowerCase().includes(text)) && (!q.kind || p.kind === q.kind) && (!q.sector || p.sector === q.sector) && (!q.area || p.area === q.area) && (q.open === undefined || open(p) === q.open)), q, p => p.publishedAt!, pcard); },
  getProblem: async c => { const p = db.problems.find(p => p.id === c.params.id); if (!p || !shown(c, p)) throw new Problem('not_found'); return {...pcard(p), content: p.content, open: open(p)}; },
  listProposals: async c => list(db.problems.filter(p => p.proposer === c.actor!.accountId), c.query, p => p.statusAt, proposal),
  createProposal: async c => { needEmail(c); required(c.body.content, {title: PROBLEM_FIELDS.title, summary: PROBLEM_FIELDS.summary}); const n = db.problems.length + 1, p: Row = {id: randomUUID(), code: `BT-${year}-${String(n).padStart(3, '0')}`, kind: 'government', source: 'portal', ...c.body, unitId: uid('unit', 1), status: 'proposed', statusAt: now(), audience: 'public', closesAt: null, publishedAt: null, message: null, responses: [], testCaseId: null, version: 1, proposer: c.actor!.accountId}; db.problems.push(p); return proposal(p); },
  getProposal: async c => proposal(mineProposal(c, c.params.id)),
  answerProposal: async c => { const p = mineProposal(c, c.params.id), {version, ...b} = c.body; sameVersion(version, p.version); const to = step(S.PROBLEM_TRANSITIONS, 'proposal.answer', p.status); required(b.content, {title: PROBLEM_FIELDS.title, summary: PROBLEM_FIELDS.summary}); return proposal(Object.assign(p, b, {status: to, statusAt: now(), message: null, version: p.version + 1})); },
});
