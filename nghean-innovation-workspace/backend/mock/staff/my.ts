/* Việc của chuyên gia. */
import {randomUUID} from 'node:crypto';
import type {MY} from '../../contracts/staff/my.ts';
import {sameVersion} from '../../core/allowed.ts';
import {fails, Problem} from '../../core/errors.ts';
import type {Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import {now, type Kit} from './kit.ts';

export const my = ({db, sessions, get, me, end, mine, own, myCard, myView, findMine, act, expertView}: Kit): Handlers<typeof MY, null> => ({
  listMyAssignments: async c => list(mine(c).filter(m => c.query.live === undefined || m.live === c.query.live), c.query, m => m.a.at, myCard),
  getMyAssignment: async c => { const m = findMine(c, c.params.id); if (own(m)) throw new Problem('own_case'); return myView(m); },
  acceptAssignment: async c => myView(act(c, c.params.id, c.body.version, 'assignment.accept', m => { m.a.state = 'accepted'; })),
  recuseAssignment: async c => { act(c, c.params.id, c.body.version, 'assignment.recuse', m => end(m.a, 'recused')); return {id: c.params.id}; },
  saveMyDraft: async c => myView(act(c, c.params.id, c.body.version, 'review.draft', m => { const {version: _, ...b} = c.body; m.a.draft = {...b, savedAt: now()}; })),
  submitMyReview: async c => myView(act(c, c.params.id, c.body.version, 'review.submit', m => { const want = m.r.rules.criteria.map(k => k.id), got = c.body.scores.map(s => s.criterion); if (want.length !== got.length || want.some(k => !got.includes(k))) throw fails('body/scores', 'criteria'); end(m.a, 'submitted'); m.a.review = {id: randomUUID(), at: now(), channel: 'account', scores: c.body.scores, recommend: c.body.recommend, comment: c.body.comment, signedIn: {at: sessions.get(c.actor!.sessionId)!.at, password: me(c).password}, excluded: null}; })),
  downloadMyFile: async c => { const f = mine(c).filter(m => m.live).flatMap(m => m.c.files).find(y => y.id === c.params.id); if (!f) throw new Problem('not_found'); return {body: Buffer.from('Nội dung mẫu'), name: f.name, mime: f.mime}; },
  getMyAvailability: async c => expertView(c, c.actor!.expertId!),
  setMyAvailability: async c => { const e = get(db.experts, c.actor!.expertId!); sameVersion(c.body.version, e.version); if (e.pausedBy === 'staff') throw new Problem('state_conflict'); if (c.body.status === 'paused' && c.body.reason.trim().length < 10) throw fails('body/reason', 'minLength'); Object.assign(e, c.body.status === 'paused' ? {status: 'paused', pausedBy: 'self', pauseReason: c.body.reason} : {status: 'active', pausedBy: null, pauseReason: null}, {version: e.version + 1}); return expertView(c, e.id); },
});
