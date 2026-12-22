/* Vòng thẩm định, phiếu, biên bản, quyết định. */
import {randomUUID} from 'node:crypto';
import type {ROUNDS} from '../../contracts/staff/rounds.ts';
import * as S from '../../contracts/states.ts';
import {sameVersion, step} from '../../core/allowed.ts';
import {fails, Problem} from '../../core/errors.ts';
import type {Handlers} from '../../core/server.ts';
import type {Case, Round} from '../data.ts';
import {now, type Kit} from './kit.ts';

export const rounds = ({db, by, get, who, log, findCase, fresh, move, counted, live, roundView, reviewView, findRound, reviewsOf, onRound, barredDecider, otherDecider, barred, end, stats, ready}: Kit): Handlers<typeof ROUNDS, null> => ({
  listRounds: async c => { const x = findCase(c, c.params.id); return {items: x.rounds.toReversed().map(r => roundView(c, x, r))}; },
  assignExperts: async c => {
    const x = findCase(c, c.params.id), b = c.body; fresh(x, b.version); step(S.CASE_TRANSITIONS, 'assignment.create', x.status); const rules = db.rules.at(-1)!, old = x.status === 'evaluating' ? x.rounds.at(-1)! : null;
    if (old) { sameVersion(b.roundVersion ?? 0, old.version); if (old.state !== 'open') throw new Problem('state_conflict'); }
    const no = barred(x), bad = b.expertIds.findIndex(id => by(db.experts, id)?.status !== 'active' || no.has(id) || !!old && live(old).some(a => a.expertId === id)); if (bad >= 0) throw fails('body/expertIds/' + bad, 'not_available');
    if ((old ? live(old).length : 0) + b.expertIds.length < (old?.rules ?? rules).minReviews) throw fails('body/expertIds', 'too_few');
    const r: Round = old ?? {id: randomUUID(), n: x.rounds.length + 1, state: 'open', caseVersion: x.versions.length, rules, openedAt: now(), closedAt: null, assignments: [], minutes: [], decision: null, version: 0};
    if (!old) { x.rounds.push(r); move(c, x, 'assignment.create'); } else log(c, 'assignment.create', 'case', x);
    for (const id of b.expertIds) r.assignments.push({id: randomUUID(), expertId: id, state: 'pending', at: now(), endedAt: null, review: null, draft: null, version: 1}); r.version++; return roundView(c, x, r);
  },
  withdrawAssignment: async c => onRound(c, r => !!by(r.assignments, c.params.id), c.body.version, 'assignment.withdraw', null, (_, r) => { const a = get(r.assignments, c.params.id); step(S.ASSIGNMENT_TRANSITIONS, 'assignment.withdraw', a.state); end(a, 'withdrawn'); }),
  attachPaper: async c => onRound(c, r => !!by(r.assignments, c.params.id), c.body.version, 'assignment.attach_paper', null, (x, r) => { const a = get(r.assignments, c.params.id); step(S.ASSIGNMENT_TRANSITIONS, 'assignment.attach_paper', a.state); if (!by(x.scans, c.body.fileId) || x.rounds.some(y => y.assignments.some(z => z.review?.fileId === c.body.fileId))) throw fails('body/fileId', 'not_found'); end(a, 'submitted'); a.review = {id: randomUUID(), at: now(), channel: 'paper', fileId: c.body.fileId, scores: [], recommend: c.body.recommend, comment: '', signedIn: null, excluded: null}; }),
  listReviews: async c => { const {r} = reviewsOf(c, y => y.id === c.params.id); return {items: r.assignments.filter(a => a.review).map(a => reviewView(r, a)), ...stats(r)}; },
  downloadPaper: async c => { const {r} = reviewsOf(c, y => y.assignments.some(a => a.review?.id === c.params.id)); if (r.assignments.find(a => a.review?.id === c.params.id)!.review!.channel !== 'paper') throw new Problem('not_found'); return {body: Buffer.from('Bản quét mẫu'), name: 'phieu-giay.pdf', mime: 'application/pdf'}; },
  excludeReview: async c => onRound(c, r => r.assignments.some(a => a.review?.id === c.params.id), c.body.version, 'review.exclude', S.ROUND_TRANSITIONS, (_, r) => { const v = r.assignments.find(a => a.review?.id === c.params.id)!.review!; if (v.excluded) throw new Problem('duplicate'); v.excluded = {reason: c.body.reason, by: c.actor!.accountId, at: now()}; }),
  listMinutes: async c => { const {r} = findRound(c, y => y.id === c.params.id); return {items: r.minutes.toReversed().map(m => ({...m, by: who(m.by), returned: m.returned && {...m.returned, by: who(m.returned.by)}}))}; },
  createMinutes: async c => onRound(c, r => r.id === c.params.id, c.body.version, 'minutes.create', S.ROUND_TRANSITIONS, (x, r) => { const n = counted(r); if (!ready(r)) throw fails('reviews', 'too_few'); if (r.rules.separateMinutesDecision && !otherDecider(c, x, r)) throw fails('actor', 'no_decider_left'); r.minutes.push({id: randomUUID(), summary: c.body.summary, recommend: c.body.recommend, ...stats(r), reviewCount: n.length, paperCount: n.filter(a => a.review!.channel === 'paper').length, by: c.actor!.accountId, at: now(), returned: null}); }),
  returnMinutes: async c => onRound(c, r => r.id === c.params.id, c.body.version, 'minutes.return', S.ROUND_TRANSITIONS, (_, r) => { r.minutes.at(-1)!.returned = {reason: c.body.reason, by: c.actor!.accountId, at: now()}; }),
  decideCase: async c => { let hit: Case | undefined; const v = onRound(c, r => r.id === c.params.id, c.body.version, 'decision.create', S.ROUND_TRANSITIONS, (x, r) => { if (barredDecider(c, r)) throw fails('actor', 'same_person'); const {version: _, ...b} = c.body; r.decision = {...b, by: c.actor!.accountId, at: now(), corrected: false, samePerson: r.minutes.at(-1)!.by === c.actor!.accountId}; r.closedAt = now(); hit = x; }); move(c, hit!, 'decision.create'); if (hit!.rounds.at(-1)!.decision!.samePerson) db.log[0]!.fields = ['same_person']; return {...v, ...roundView(c, hit!, hit!.rounds.at(-1)!)}; },
  correctDecision: async c => onRound(c, r => r.id === c.params.id, c.body.version, 'decision.correct', null, (x, r) => { step(S.CASE_TRANSITIONS, 'decision.correct', x.status); if (!r.decision || r !== x.rounds.at(-1)) throw new Problem('state_conflict'); if (barredDecider(c, r)) throw fails('actor', 'same_person'); const {version: _, ...b} = c.body; r.decision = {...r.decision, ...b, by: c.actor!.accountId, at: now(), corrected: true, samePerson: r.minutes.at(-1)!.by === c.actor!.accountId}; }),
});
