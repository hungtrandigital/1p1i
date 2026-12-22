/* Phần chung của API giả bên cán bộ: tìm bản ghi, phạm vi, dựng phản hồi, chuyển bước. */
import {randomUUID} from 'node:crypto';
import {CASE_FIELDS, PROBLEM_FIELDS} from '../../contracts/catalog.ts';
import {permissionsOf, STAFF_KINDS, widest, type Action, type Scope} from '../../contracts/permissions.ts';
import * as S from '../../contracts/states.ts';
import type {Actor} from '../../core/actor.ts';
import {allowed, expertActions, sameVersion, step, waitsForMe} from '../../core/allowed.ts';
import {fails, Problem} from '../../core/errors.ts';
import {loginName, phone} from '../../core/identity.ts';
import {seed, type Assignment, type Case, type Expert, type Issue, type Person, type ProblemRow, type Review, type Round} from '../data.ts';

export type Ctx = {actor: Actor | null; scope: Scope | null; requestId: string};
export const now = () => new Date().toISOString(), days = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
export const DECISION = ['decision.correct'];
export const missing = (value: Record<string, string>, fields: Record<string, {required: boolean}>) => Object.keys(fields).filter(k => fields[k]!.required && !value[k]?.trim());

export function makeKit(db: ReturnType<typeof seed>) {
  const sessions = new Map<string, {person: string; mfa: boolean; at: string}>();
  const by = <T extends {id: string}>(list: T[], id: string | null) => list.find(x => x.id === id);
  const get = <T extends {id: string}>(list: T[], id: string) => { const x = by(list, id); if (!x) throw new Problem('not_found'); return x; };
  const ref = (list: {id: string; name: string}[], id: string) => ({id, name: by(list, id)?.name ?? 'Hệ thống'}), who = (id: string) => ref(db.people, id), unit = (id: string) => ref(db.units, id);
  const me = (c: Ctx) => get(db.people, c.actor!.accountId);
  const seen = (c: Ctx, unitId: string) => c.scope === 'any' || !!c.actor?.unit?.seesAll || c.actor?.unit?.id === unitId;
  const log = (c: Ctx, action: string, kind: string, x: {id: string; code?: string} | null, from: string | null = null, to: string | null = null, fields: string[] = []) => { db.log.unshift({id: randomUUID(), at: now(), by: c.actor?.accountId ?? null, action, kind, subjectId: x?.id ?? null, code: x?.code ?? null, from, to, fields, requestId: c.requestId}); };
  const issueView = (p: Issue | null) => p && {...p, by: who(p.by)};
  const isOwn = (x: Ctx, c: Case) => !!c.ownOf?.some(id => id === x.actor!.accountId || id === x.actor!.expertId);
  const phoneOf = (text: string | null, path: string) => { const p = text && phone(text); if (text && !p) throw fails(path, 'format'); return p || null; };

  /* ---------- Hồ sơ ---------- */
  const title = (c: Case) => c.versions.at(-1)!.content.title, overdue = (at: string | null) => !!at && at < now(), current = (c: Case) => { const r = c.rounds.at(-1); return r && (r.state === 'open' || r.state === 'minuted' || (r.state === 'decided' && ['decided', 'followup', 'closed'].includes(c.status))) ? r : null; };
  const problemRef = (id: string | null) => { const p = by(db.problems, id); return p ? {id: p.id, code: p.code, title: p.content.title} : null; };
  const card = (c: Case) => ({id: c.id, code: c.code, title: title(c), status: c.status, statusAt: c.statusAt, dueAt: c.dueAt, overdue: overdue(c.dueAt), receivedAt: c.receivedAt, source: c.source, urgent: c.urgent, unit: unit(c.unitId), handler: c.handlerId ? who(c.handlerId) : null, author: {name: c.author.name, org: c.author.org}, problem: problemRef(c.problemId), sector: c.classes?.sector ?? null, erased: false, round: ((r = current(c)) => r && {id: r.id, n: r.n, state: r.state, ready: r.state === 'open' && ready(r), version: r.version})(), version: c.version});
  const decisionView = (r: Round | null) => r?.decision ? {...r.decision, by: who(r.decision.by)} : null;
  const detail = (x: Ctx, c: Case) => {
    const r = current(c), can = allowed('staff', x.actor!, S.CASE_TRANSITIONS, c.status).filter(a => a !== 'case.add_direct_version' || c.source === 'direct').filter(a => !DECISION.includes(a) || !!r?.decision && !barredDecider(x, r)).filter(a => a !== 'decision.create' || r?.state === 'minuted' && !barredDecider(x, r)).filter(a => a !== 'assignment.create' || r?.state !== 'minuted');
    return {...card(c), contactEmail: c.author.email, contactPhone: c.author.phone, members: [{name: c.author.name, role: 'lead' as const}], current: c.versions.length, versions: c.versions.map(({n, submittedAt}) => ({n, submittedAt})), content: c.versions.at(-1)!.content, files: c.files, classes: c.classes, missing: missing(c.versions.at(-1)!.content, CASE_FIELDS),
      supplement: c.supplement, supplementCount: c.supplementCount, decision: decisionView(r), closing: c.closing, actions: can};
  };
  const findCase = (x: Ctx, id: string) => { const c = get(db.cases, id); if (!seen(x, c.unitId)) throw new Problem('not_found'); if (isOwn(x, c)) throw new Problem('own_case'); return c; };
  const fresh = (c: Case, version: number) => { if (c.busy) { c.busy = false; c.version++; } sameVersion(version, c.version); };
  function move(x: Ctx, c: Case, action: Action, change?: () => void) {
    const from = c.status, to = step(S.CASE_TRANSITIONS, action, from); change?.();
    if (to !== from) { c.status = to; c.statusAt = now(); const d = (db.rules.at(-1)!.sla as Record<string, number>)[to]; c.dueAt = d ? days(d) : null; }
    c.version++; log(x, action, 'case', c, from, to); return detail(x, c);
  }
  const onCase = (action: Action, change?: (c: Case, body: never, x: Ctx) => void) => async (x: Ctx & {params: {id: string}; body: {version: number}}) => { const c = findCase(x, x.params.id); fresh(c, x.body.version); return move(x, c, action, () => change?.(c, x.body as never, x)); };
  const stopRound = (c: Case) => { const r = c.rounds.at(-1); if (!r || !['open', 'minuted'].includes(r.state)) return; r.state = 'void'; r.closedAt = now(); r.version++; for (const a of r.assignments) if (['pending', 'accepted'].includes(a.state)) Object.assign(a, {state: 'withdrawn', endedAt: now(), draft: null, version: a.version + 1}); };
  const ready = (r: Round) => counted(r).length >= r.rules.minReviews && !live(r).some(a => a.state !== 'submitted');
  const waits = (x: Ctx, c: Case) => { const r = current(c); return waitsForMe(x.actor!, {status: c.status, handlerId: c.handlerId, round: r && {state: r.state, ready: ready(r), short: live(r).length < r.rules.minReviews, barred: barredDecider(x, r)}}); };
  type Filter = {mine?: boolean; status?: string[]; sector?: string; unitId?: string; handlerId?: string; problemId?: string; source?: string; urgent?: boolean; overdue?: boolean; unassigned?: boolean; roundState?: string; receivedFrom?: string; receivedTo?: string; q?: string};
  const filterCases = (x: Ctx, q: Filter) => db.cases.filter(c => seen(x, c.unitId) && !isOwn(x, c) && (!q.status || q.status.includes(c.status)) && (!q.sector || c.classes?.sector === q.sector) && (!q.unitId || c.unitId === q.unitId) && (!q.handlerId || c.handlerId === q.handlerId) && (!q.problemId || c.problemId === q.problemId) && (!q.source || c.source === q.source)
    && (q.urgent === undefined || c.urgent === q.urgent) && (q.overdue === undefined || overdue(c.dueAt) === q.overdue) && (q.unassigned === undefined || !c.handlerId === q.unassigned) && (!q.roundState || (q.roundState === 'ready' ? !!card(c).round?.ready : (current(c)?.state ?? 'none') === q.roundState)) && (q.mine === undefined || waits(x, c) === q.mine) && (!q.receivedFrom || c.receivedAt.slice(0, 10) >= q.receivedFrom) && (!q.receivedTo || c.receivedAt.slice(0, 10) <= q.receivedTo) && (!q.q || [c.code, title(c), c.author.name].join(' ').toLowerCase().includes(q.q.toLowerCase())));

  /* ---------- Bài toán ---------- */
  const pcard = (p: ProblemRow) => ({id: p.id, code: p.code, kind: p.kind, source: p.source, title: p.content.title, org: p.org, sector: p.sector, area: p.area, unit: unit(p.unitId), status: p.status, statusAt: p.statusAt, caseCount: db.cases.filter(c => c.problemId === p.id).length, version: p.version});
  const pdetail = (x: Ctx, p: ProblemRow) => { const t = by(db.cases, p.testCaseId); return {...pcard(p), content: p.content, contact: p.contact, audience: p.audience, closesAt: p.closesAt, publishedAt: p.publishedAt, message: p.message, missing: missing(p.content, PROBLEM_FIELDS), responses: p.responses.map(r => ({...r, by: who(r.by)})), testCase: t ? {id: t.id, code: t.code} : null, actions: allowed('staff', x.actor!, S.PROBLEM_TRANSITIONS, p.status)}; };
  const findProblem = (x: Ctx, id: string) => { const p = get(db.problems, id); if (!seen(x, p.unitId)) throw new Problem('not_found'); return p; };
  const onProblem = (action: Action, change?: (p: ProblemRow, body: never, x: Ctx) => void) => async (x: Ctx & {params: {id: string}; body: {version: number}}) => {
    const p = findProblem(x, x.params.id); sameVersion(x.body.version, p.version); const from = p.status, to = step(S.PROBLEM_TRANSITIONS, action, from);
    change?.(p, x.body as never, x); if (to !== from) { p.status = to; p.statusAt = now(); } p.version++; log(x, action, 'problem', p, from, to); return pdetail(x, p);
  };

  /* ---------- Thẩm định ---------- */
  const total = (r: Round, v: Review) => v.channel === 'paper' ? null : r.rules.criteria.reduce((s, k) => s + (v.scores.find(y => y.criterion === k.id)?.score ?? 0) * k.weight, 0) / 5;
  const counted = (r: Round) => r.assignments.filter(a => a.review && !a.review.excluded), live = (r: Round) => r.assignments.filter(a => !['recused', 'withdrawn'].includes(a.state) && !a.review?.excluded);
  const stats = (r: Round) => { const t = counted(r).map(a => total(r, a.review!)).filter(v => v !== null); return t.length ? {average: t.reduce((a, b) => a + b, 0) / t.length, spread: Math.max(...t) - Math.min(...t)} : {average: null, spread: null}; };
  const roundView = (x: Ctx, c: Case, r: Round) => {
    const may = (a: Action) => widest(x.actor!, a) !== null, open = r === c.rounds.at(-1) && c.status === 'evaluating';
    const extra = !open || r.state !== 'open' ? [] : (['assignment.create', 'assignment.withdraw', 'assignment.attach_paper'] as Action[]).filter(may);
    return {id: r.id, caseId: c.id, n: r.n, state: r.state, caseVersion: r.caseVersion, criteria: r.rules.criteria, minReviews: r.rules.minReviews, separateMinutesDecision: r.rules.separateMinutesDecision, dueAt: open ? c.dueAt : null, openedAt: r.openedAt, closedAt: r.closedAt, decision: decisionView(r), version: r.version,
      assignments: r.assignments.map(a => ({id: a.id, expert: ref(db.experts, a.expertId), state: a.state, channel: a.review?.channel ?? null, excluded: !!a.review?.excluded, assignedAt: a.at, endedAt: a.endedAt})), actions: [...(open ? allowed('staff', x.actor!, S.ROUND_TRANSITIONS, r.state).filter(a => a !== 'decision.create' || !barredDecider(x, r)) : []), ...extra, ...(r === current(c) && r.decision && ['decided', 'followup'].includes(c.status) && may('decision.correct') && !barredDecider(x, r) ? DECISION : [])]};
  };
  const reviewView = (r: Round, a: Assignment) => { const v = a.review!; return {id: v.id, assignmentId: a.id, expert: ref(db.experts, a.expertId), channel: v.channel, recommend: v.recommend, total: total(r, v), scores: v.scores, comment: v.comment, hasPaper: v.channel === 'paper', submittedAt: v.at, signedIn: v.signedIn && {at: v.signedIn.at, password: issueView(v.signedIn.password)}, excluded: v.excluded && {...v.excluded, by: who(v.excluded.by)}}; };
  const findRound = (x: Ctx, hit: (r: Round) => boolean) => { for (const c of db.cases) for (const r of c.rounds) if (hit(r) && seen(x, c.unitId)) { if (isOwn(x, c)) throw new Problem('own_case'); return {c, r}; } throw new Problem('not_found'); };
  const reviewsOf = (x: Ctx, hit: (r: Round) => boolean) => { const f = findRound(x, hit); if (x.scope === 'unit_after_minutes' && !['minuted', 'decided'].includes(f.r.state)) throw new Problem('not_found'); return f; };
  /* Lệnh trên vòng: version là của vòng. */
  function onRound(x: Ctx, hit: (r: Round) => boolean, version: number, action: Action, table: typeof S.ROUND_TRANSITIONS | null, change: (c: Case, r: Round) => void) {
    const {c, r} = findRound(x, hit); sameVersion(version, r.version); if (action !== 'decision.correct' && (c.status !== 'evaluating' || r !== c.rounds.at(-1))) throw new Problem('state_conflict');
    const from = r.state, to = table ? step(table, action, from) : from; if (!table && action !== 'decision.correct' && r.state !== 'open') throw new Problem('state_conflict');
    change(c, r); r.state = to; r.version++; if (action !== 'decision.create') log(x, action, 'case', c, from, to); return roundView(x, c, r);
  }
  const barredDecider = (x: Ctx, r: Round) => r.rules.separateMinutesDecision && r.minutes.some(m => m.by === x.actor!.accountId);
  /* Chỉ hỏi khi vòng bật tách người: còn ai khác quyết định được không. */
  const otherDecider = (x: Ctx, c: Case, r: Round) => db.people.some(p => p.id !== x.actor!.accountId && p.status === 'active' && p.roles.includes('authority') && (p.unitId === c.unitId || !!by(db.units, p.unitId)?.seesAll) && !c.ownOf?.includes(p.id) && !r.minutes.some(m => m.by === p.id));
  const barred = (c: Case) => new Set(c.rounds.flatMap(r => r.assignments).filter(a => a.state === 'recused' || a.review?.excluded).map(a => a.expertId));
  const end = (a: Assignment, state: Assignment['state']) => { Object.assign(a, {state, endedAt: now(), draft: null, version: a.version + 1}); };

  /* ---------- Chuyên gia ---------- */
  const mine = (x: Ctx) => db.cases.flatMap(c => c.rounds.flatMap(r => r.assignments.filter(a => a.expertId === x.actor!.expertId && !['recused', 'withdrawn'].includes(a.state)).map(a => ({id: a.id, c, r, a, live: c.status === 'evaluating' && ['open', 'minuted'].includes(r.state)}))));
  type Mine = ReturnType<typeof mine>[number];
  const own = (m: Mine) => !!m.c.ownOf?.includes(m.a.expertId);
  const myCard = (m: Mine) => own(m) ? {id: m.a.id, own: true, code: null, title: null, state: m.a.state, live: m.live, assignedAt: m.a.at, dueAt: null, overdue: false, version: m.a.version} : fullCard(m), fullCard = ({c, a, live}: Mine) => ({id: a.id, own: false, code: c.code, title: title(c), state: a.state, live, assignedAt: a.at, dueAt: live ? c.dueAt : null, overdue: live && a.state !== 'submitted' && overdue(c.dueAt), version: a.version});
  const myReview = (r: Round, a: Assignment) => { const {id, channel, recommend, total, scores, comment, submittedAt} = reviewView(r, a); return {id, channel, recommend, total, scores, comment, submittedAt}; };
  const myAvailability = (x: Ctx) => { const {id, status, pausedBy, openAssignments, version} = expertView(x, x.actor!.expertId!); return {id, status, pausedBy, openAssignments, version}; };
  const myView = (m: Mine) => { const {c, r, a, live} = m, p = by(db.problems, c.problemId); return {...myCard(m), criteria: r.rules.criteria, caseVersion: r.caseVersion, rulesId: r.rules.id, author: live ? {name: c.author.name, org: c.author.org} : null, content: live ? c.versions.find(v => v.n === r.caseVersion)!.content : null, files: live ? c.files : [], problem: live && p ? {code: p.code, content: p.content} : null, draft: a.draft, review: a.review ? myReview(r, a) : null, actions: live ? allowed('staff', {roles: ['expert']}, S.ASSIGNMENT_TRANSITIONS, a.state) : []}; };
  const findMine = (x: Ctx, id: string) => { const m = mine(x).find(y => y.id === id); if (!m) throw new Problem('not_found'); return m; };
  function act(x: Ctx, id: string, version: number, action: Action, change: (m: Mine) => void) { const m = findMine(x, id); if (own(m) && action !== 'assignment.recuse') throw new Problem('own_case'); sameVersion(version, m.a.version); if (!m.live) throw new Problem('state_conflict'); step(S.ASSIGNMENT_TRANSITIONS, action, m.a.state); change(m); m.a.version++; if (action !== 'review.draft') { m.r.version++; log(x, action, 'case', m.c); } return m; }
  const expertView = (x: Ctx, id: string) => { const {invited, ...e} = get(db.experts, id), p = db.people.find(y => y.expertId === id && y.login), account = p ? p.status === 'suspended' ? 'suspended' as const : 'linked' as const : invited ? 'invited' as const : 'none' as const; const full = !!widest(x.actor!, 'expert.manage'); return {...e, email: full ? e.email : null, phone: full ? e.phone : null, account: full ? account : null, actions: expertActions(x.actor!, {status: e.status, account, email: e.email}), login: full ? p?.login ?? null : null, password: full ? issueView(p?.password ?? null) : null, openAssignments: db.cases.filter(c => seen(x, c.unitId) || x.actor!.expertId === id).flatMap(c => c.status === 'evaluating' ? c.rounds.at(-1)!.assignments : []).filter(a => a.expertId === id && ['pending', 'accepted'].includes(a.state)).length}; };
  const onExpert = (action: string, change: (e: Expert, body: never, x: Ctx) => void) => async (x: Ctx & {params: {id: string}; body: {version: number}}) => { const e = get(db.experts, x.params.id); sameVersion(x.body.version, e.version); change(e, x.body as never, x); e.version++; log(x, action, 'expert', e); return expertView(x, e.id); };
  const personOf = (e: Expert) => db.people.find(p => p.expertId === e.id && p.login), kick = (id: string) => { for (const [t, s] of sessions) if (s.person === id) sessions.delete(t); };
  const freeLogin = (text: string, mine?: Person) => { const l = loginName(text); if (!l) throw fails('body/login', 'format'); if (db.people.some(p => p !== mine && (p.login === l.value || p.email === l.value))) throw new Problem('duplicate', {fields: [{path: 'body/login', code: 'duplicate'}]}); return l; };

  /* ---------- Tài khoản ---------- */
  const unitOf = (p: Person) => p.unitId ? {...unit(p.unitId), seesAll: by(db.units, p.unitId)!.seesAll} : null;
  const staffMe = (p: Person, mfa: boolean) => ({id: p.id, login: p.login!, email: p.email, name: p.name, kind: p.kind, roles: p.roles, unit: unitOf(p), expertId: p.expertId, mfa: mfa || (p.kind === 'expert' && !p.mfa) ? 'ok' as const : p.mfa ? 'confirm' as const : 'enroll' as const, permissions: permissionsOf({roles: p.roles, unit: unitOf(p)})});
  const account = (p: Person) => ({id: p.id, login: p.login, email: p.email, name: p.name, kind: p.kind, roles: p.roles, unit: p.unitId ? unit(p.unitId) : null, status: p.status, mfaEnrolled: p.mfa, lastSeenAt: p.lastSeenAt, version: p.version});
  const checkRoles = (kind: Person['kind'], roles: string[], unitId: string | null) => { if (roles.some(r => !(STAFF_KINDS[kind] as readonly string[]).includes(r))) throw fails('body/roles', 'kind'); if ((kind === 'officer') !== !!unitId) throw fails('body/unitId', 'kind'); if (unitId) get(db.units, unitId); };
  const onAccount = (action: string, change: (p: Person, body: never) => void) => async (x: Ctx & {params: {id: string}; body: {version: number}}) => { const p = get(db.people, x.params.id); if (p.id === x.actor!.accountId) throw new Problem('forbidden'); sameVersion(x.body.version, p.version); change(p, x.body as never); p.version++; log(x, action, 'staff', p); return account(p); };
  const auditView = (l: typeof db.log[number]) => ({id: l.id, at: l.at, actor: {kind: l.by ? 'staff' as const : 'portal' as const, id: l.by, name: l.by ? who(l.by).name : null}, action: l.action, subject: {kind: l.kind, id: l.subjectId, code: l.code}, from: l.from, to: l.to, fields: l.fields, requestId: l.requestId});
  const day = (at: string, from?: string, to?: string) => (!from || at.slice(0, 10) >= from) && (!to || at.slice(0, 10) <= to);
  return {db, sessions, ready, by, get, ref, who, unit, me, seen, log, issueView, isOwn, phoneOf, title, overdue, current, problemRef, card, decisionView, detail, findCase, fresh, move, onCase, stopRound, filterCases, pcard, pdetail, findProblem, onProblem, total, counted, live, stats, roundView, reviewView, findRound, reviewsOf, onRound, barredDecider, otherDecider, barred, end, mine, own, myCard, fullCard, myView, myAvailability, findMine, act, expertView, onExpert, personOf, kick, freeLogin, unitOf, staffMe, account, checkRoles, onAccount, auditView, day};
}
export type Kit = ReturnType<typeof makeKit>;
