/* API giả cho giao diện cán bộ và chuyên gia. Chạy trên đúng khung và hợp đồng của máy chủ thật, dữ liệu nằm trong bộ nhớ và mất khi tắt.
   Có thật: quyền, phạm vi, bước, version, Idempotency-Key, phân trang. Không có: cơ sở dữ liệu, email, quét tệp, kiểm mật khẩu. */
import {randomUUID} from 'node:crypto';
import {buffer} from 'node:stream/consumers';
import {CASE_FIELDS, PROBLEM_FIELDS, type FOLLOW_TYPES} from '../contracts/catalog.ts';
import {catalogView, keys} from '../contracts/models.ts';
import {permissionsOf, STAFF_KINDS, widest, type Action, type Scope} from '../contracts/permissions.ts';
import {STAFF} from '../contracts/staff.ts';
import * as S from '../contracts/states.ts';
import type {Actor} from '../core/actor.ts';
import {allowed, expertActions, sameVersion, step} from '../core/allowed.ts';
import type {Config} from '../core/config.ts';
import {clearToken, newToken, readToken, setToken} from '../core/cookies.ts';
import {fails, Problem} from '../core/errors.ts';
import {loginName, phone} from '../core/identity.ts';
import {newPassword} from '../core/password.ts';
import {createServer, type Call, type Handlers} from '../core/server.ts';
import {list, mockRun} from './base.ts';
import {seed, type Assignment, type Case, type Expert, type Issue, type Person, type ProblemRow, type Review, type Round} from './data.ts';

type Ctx = {actor: Actor | null; scope: Scope | null; requestId: string};
const now = () => new Date().toISOString(), days = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
const DECISION = ['decision.correct'];
const missing = (value: Record<string, string>, fields: Record<string, {required: boolean}>) => Object.keys(fields).filter(k => fields[k]!.required && !value[k]?.trim());

export function createMock(config: Config, db = seed()) {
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
  const card = (c: Case) => ({id: c.id, code: c.code, title: title(c), status: c.status, statusAt: c.statusAt, dueAt: c.dueAt, overdue: overdue(c.dueAt), receivedAt: c.receivedAt, source: c.source, urgent: c.urgent, unit: unit(c.unitId), handler: c.handlerId ? who(c.handlerId) : null, author: {name: c.author.name, org: c.author.org}, problem: problemRef(c.problemId), sector: c.classes?.sector ?? null, erased: false, round: ((r = current(c)) => r && {id: r.id, n: r.n, state: r.state, version: r.version})(), version: c.version});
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
  type Filter = {status?: string[]; sector?: string; unitId?: string; handlerId?: string; problemId?: string; source?: string; urgent?: boolean; overdue?: boolean; unassigned?: boolean; roundState?: string; receivedFrom?: string; receivedTo?: string; q?: string};
  const filterCases = (x: Ctx, q: Filter) => db.cases.filter(c => seen(x, c.unitId) && !isOwn(x, c) && (!q.status || q.status.includes(c.status)) && (!q.sector || c.classes?.sector === q.sector) && (!q.unitId || c.unitId === q.unitId) && (!q.handlerId || c.handlerId === q.handlerId) && (!q.problemId || c.problemId === q.problemId) && (!q.source || c.source === q.source)
    && (q.urgent === undefined || c.urgent === q.urgent) && (q.overdue === undefined || overdue(c.dueAt) === q.overdue) && (q.unassigned === undefined || !c.handlerId === q.unassigned) && (!q.roundState || (current(c)?.state ?? 'none') === q.roundState) && (!q.receivedFrom || c.receivedAt.slice(0, 10) >= q.receivedFrom) && (!q.receivedTo || c.receivedAt.slice(0, 10) <= q.receivedTo) && (!q.q || [c.code, title(c), c.author.name].join(' ').toLowerCase().includes(q.q.toLowerCase())));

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
  const myView = (m: Mine) => { const {c, r, a, live} = m, p = by(db.problems, c.problemId); return {...myCard(m), criteria: r.rules.criteria, caseVersion: r.caseVersion, author: live ? {name: c.author.name, org: c.author.org} : null, content: live ? c.versions.find(v => v.n === r.caseVersion)!.content : null, files: live ? c.files : [], problem: live && p ? {code: p.code, content: p.content} : null, draft: a.draft, review: a.review ? reviewView(r, a) : null, actions: live ? allowed('staff', {roles: ['expert']}, S.ASSIGNMENT_TRANSITIONS, a.state) : []}; };
  const findMine = (x: Ctx, id: string) => { const m = mine(x).find(y => y.id === id); if (!m) throw new Problem('not_found'); return m; };
  function act(x: Ctx, id: string, version: number, action: Action, change: (m: Mine) => void) { const m = findMine(x, id); if (own(m) && action !== 'assignment.recuse') throw new Problem('own_case'); sameVersion(version, m.a.version); if (!m.live) throw new Problem('state_conflict'); step(S.ASSIGNMENT_TRANSITIONS, action, m.a.state); change(m); m.a.version++; if (action !== 'review.draft') { m.r.version++; log(x, action, 'case', m.c); } return m; }
  const expertView = (x: Ctx, id: string) => { const {invited, ...e} = get(db.experts, id), p = db.people.find(y => y.expertId === id && y.login), account = p ? p.status === 'suspended' ? 'suspended' as const : 'linked' as const : invited ? 'invited' as const : 'none' as const; return {...e, account, actions: expertActions(x.actor!, {status: e.status, account, email: e.email}), login: p?.login ?? null, password: issueView(p?.password ?? null), openAssignments: db.cases.filter(c => seen(x, c.unitId) || x.actor!.expertId === id).flatMap(c => c.status === 'evaluating' ? c.rounds.at(-1)!.assignments : []).filter(a => a.expertId === id && ['pending', 'accepted'].includes(a.state)).length}; };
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

  const handlers: Handlers<typeof STAFF, null> = {
    getSupport: async () => ({phone: '02380000000', email: 'hotro@example.test'}),
    login: async c => { const l = loginName(c.body.login)?.value, p = db.people.find(x => l && (x.login === l || x.email === l) && x.status !== 'invited'); if (!p || !c.body.password || c.body.password === 'sai') throw new Problem('unauthenticated'); if (p.status === 'suspended') throw new Problem('account_suspended'); const t = newToken(); sessions.set(t, {person: p.id, mfa: false, at: now()}); p.lastSeenAt = now(); c.setCookie(setToken('staff', t, 43200)); return staffMe(p, false); },
    startMfa: async () => ({secret: 'GIA-LAP-GIA-LAP', uri: 'otpauth://totp/mau?secret=GIALAP'}),
    confirmMfa: async c => { sessions.get(c.actor!.sessionId)!.mfa = true; const p = me(c); p.mfa = true; return staffMe(p, true); },
    logout: async c => { sessions.delete(c.actor!.sessionId); c.setCookie(clearToken('staff')); return null; },
    acceptInvite: async () => null, forgotPassword: async () => null, resetPassword: async () => null, changePassword: async c => { me(c).password = {how: 'self', by: c.actor!.accountId, at: now()}; return null; },
    getMe: async c => staffMe(me(c), sessions.get(c.actor!.sessionId)!.mfa),
    listNotifications: async c => list(db.log.filter(l => l.kind === 'case' && by(db.cases, l.subjectId) && (c.actor!.expertId ? mine(c).some(m => m.c.id === l.subjectId) : c.actor!.unit && seen(c, by(db.cases, l.subjectId)!.unitId) && !isOwn(c, by(db.cases, l.subjectId)!))).slice(0, 20), c.query, l => l.at, l => ({id: l.id, event: l.action, caseId: c.actor!.expertId ? null : l.subjectId, problemId: null, code: isOwn(c, by(db.cases, l.subjectId)!) ? null : l.code, at: l.at, readAt: null})),
    readNotifications: async () => null,
    getCatalog: async () => catalogView(),

    listProblems: async c => { const q = c.query; return list(db.problems.filter(p => seen(c, p.unitId) && (!q.status || q.status.includes(p.status)) && (!q.kind || p.kind === q.kind) && (!q.sector || p.sector === q.sector) && (!q.unitId || p.unitId === q.unitId) && (!q.q || (p.code + ' ' + p.content.title + ' ' + p.org).toLowerCase().includes(q.q.toLowerCase()))), q, p => p.statusAt, pcard, q.sort !== 'changed'); },
    createProblem: async c => { const {kind, ...b} = c.body; if (!b.content.title.trim()) throw fails('body/content/title', 'required'); const p: ProblemRow = {id: randomUUID(), code: 'BT-2026-' + String(db.problems.length + 1).padStart(3, '0'), kind, source: 'direct', ...b, unitId: c.actor!.unit!.id, status: 'proposed', statusAt: now(), publishedAt: null, message: null, responses: [], testCaseId: null, version: 1}; db.problems.push(p); log(c, 'problem.create', 'problem', p, null, 'proposed'); return pdetail(c, p); },
    getProblem: async c => pdetail(c, findProblem(c, c.params.id)),
    editProblem: onProblem('problem.edit', (p, {version: _, ...b}: ProblemRow) => Object.assign(p, b)), askProposer: onProblem('problem.ask_proposer', (p, b: {message: string}) => { p.message = b.message; }),
    submitPublication: onProblem('problem.submit_publication', p => { const m = missing(p.content, PROBLEM_FIELDS); if (m.length) throw new Problem('rule_failed', {fields: m.map(k => ({path: 'content/' + k, code: 'required'}))}); p.message = null; }),
    publishProblem: onProblem('problem.publish', p => { p.publishedAt = now(); }), returnPublication: onProblem('problem.return_publication', (p, b: {reason: string}) => { p.message = b.reason; }),
    recordResponse: onProblem('problem.record_response', (p, b: {text: string}, x) => { p.responses.unshift({text: b.text, by: x.actor!.accountId, at: now()}); }),
    startTest: onProblem('problem.start_test', (p, b: {caseId: string}, x) => { const c = findCase(x, b.caseId); if (c.problemId !== p.id || !['decided', 'followup'].includes(c.status) || c.rounds.at(-1)?.decision?.outcome !== 'approved') throw fails('body/caseId', 'not_approved'); p.testCaseId = c.id; }),
    closeProblem: onProblem('problem.close', (p, b: {reason: string}) => { p.message = b.reason; }), reopenProblem: onProblem('problem.reopen', p => { p.message = null; p.testCaseId = null; }),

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

    listNotes: async c => list(findCase(c, c.params.id).notes, c.query, n => n.at, n => ({...n, by: who(n.by)})),
    addNote: async c => { const x = findCase(c, c.params.id), n = {id: randomUUID(), text: c.body.text, by: c.actor!.accountId, at: now()}; x.notes.push(n); log(c, 'note.add', 'case', x); return {...n, by: who(n.by)}; },
    listRecords: async c => list(findCase(c, c.params.id).records, c.query, n => n.at, n => ({...n, by: who(n.by)})),
    addRecord: onCase('record.add', (c, {version: _, ...b}: Case['records'][number] & {version: number}, x) => { c.records.push({...b, id: randomUUID(), by: x.actor!.accountId, at: now()}); }),
    addRecognition: onCase('record.add_recognition', (c, {version: _, ...b}: Case['records'][number] & {version: number}, x) => { if (c.rounds.at(-1)?.decision?.outcome !== 'approved') throw fails('decision', 'not_approved'); if (c.records.some(r => r.type === 'recognition') && !b.replacesId) throw new Problem('duplicate'); c.records.push({...b, type: 'recognition', id: randomUUID(), by: x.actor!.accountId, at: now()}); }),
    listFollowups: async c => list(findCase(c, c.params.id).follows, c.query, n => n.at, n => ({...n, by: who(n.by)})),
    startFollowup: onCase('follow.start', (c, b: {plan: string}, x) => { if (c.rounds.at(-1)?.decision?.outcome === 'rejected') throw fails('decision', 'rejected'); c.follows.push({id: randomUUID(), type: 'note', note: b.plan, by: x.actor!.accountId, at: now()}); }),
    addFollowup: onCase('follow.add', (c, b: {type: keyof typeof FOLLOW_TYPES; note: string}, x) => { c.follows.push({id: randomUUID(), type: b.type, note: b.note, by: x.actor!.accountId, at: now()}); }),
    uploadCaseFile: async c => { const x = findCase(c, c.params.id), data = await buffer(c.body); if (!data.length) throw new Problem('invalid_request', {fields: [{path: 'body', code: 'empty'}]}); const f = {id: randomUUID(), name: c.query.name, mime: 'application/pdf', size: data.length, scan: 'clean' as const, createdAt: now()}; x.scans.push(f); return f; },
    downloadFile: async c => { const scope = widest(c.actor!, 'review.read'), may = (x: Case, id: string) => { const r = x.rounds.find(y => y.assignments.some(a => a.review?.fileId === id)); return scope === 'unit' || scope === 'unit_after_minutes' && !!r && ['minuted', 'decided'].includes(r.state); };
      const f = db.cases.filter(x => seen(c, x.unitId) && !isOwn(c, x)).flatMap(x => [...x.files, ...x.scans.filter(s => may(x, s.id))]).find(y => y.id === c.params.id); if (!f) throw new Problem('not_found'); return {body: Buffer.from('Nội dung mẫu'), name: f.name, mime: f.mime}; },
    listCaseAudit: async c => { const x = findCase(c, c.params.id); return list(db.log.filter(l => l.subjectId === x.id), c.query, l => l.at, auditView); },
    listProblemAudit: async c => { const x = findProblem(c, c.params.id); return list(db.log.filter(l => l.subjectId === x.id), c.query, l => l.at, auditView); },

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
    createMinutes: async c => onRound(c, r => r.id === c.params.id, c.body.version, 'minutes.create', S.ROUND_TRANSITIONS, (x, r) => { const n = counted(r); if (n.length < r.rules.minReviews || live(r).some(a => a.state !== 'submitted')) throw fails('reviews', 'too_few'); if (r.rules.separateMinutesDecision && !otherDecider(c, x, r)) throw fails('actor', 'no_decider_left'); r.minutes.push({id: randomUUID(), summary: c.body.summary, recommend: c.body.recommend, ...stats(r), reviewCount: n.length, paperCount: n.filter(a => a.review!.channel === 'paper').length, by: c.actor!.accountId, at: now(), returned: null}); }),
    returnMinutes: async c => onRound(c, r => r.id === c.params.id, c.body.version, 'minutes.return', S.ROUND_TRANSITIONS, (_, r) => { r.minutes.at(-1)!.returned = {reason: c.body.reason, by: c.actor!.accountId, at: now()}; }),
    decideCase: async c => { let hit: Case | undefined; const v = onRound(c, r => r.id === c.params.id, c.body.version, 'decision.create', S.ROUND_TRANSITIONS, (x, r) => { if (barredDecider(c, r)) throw fails('actor', 'same_person'); const {version: _, ...b} = c.body; r.decision = {...b, by: c.actor!.accountId, at: now(), corrected: false, samePerson: r.minutes.at(-1)!.by === c.actor!.accountId}; r.closedAt = now(); hit = x; }); move(c, hit!, 'decision.create'); if (hit!.rounds.at(-1)!.decision!.samePerson) db.log[0]!.fields = ['same_person']; return {...v, ...roundView(c, hit!, hit!.rounds.at(-1)!)}; },
    correctDecision: async c => onRound(c, r => r.id === c.params.id, c.body.version, 'decision.correct', null, (x, r) => { step(S.CASE_TRANSITIONS, 'decision.correct', x.status); if (!r.decision || r !== x.rounds.at(-1)) throw new Problem('state_conflict'); if (barredDecider(c, r)) throw fails('actor', 'same_person'); const {version: _, ...b} = c.body; r.decision = {...r.decision, ...b, by: c.actor!.accountId, at: now(), corrected: true, samePerson: r.minutes.at(-1)!.by === c.actor!.accountId}; }),

    listMyAssignments: async c => list(mine(c).filter(m => c.query.live === undefined || m.live === c.query.live), c.query, m => m.a.at, myCard),
    getMyAssignment: async c => { const m = findMine(c, c.params.id); if (own(m)) throw new Problem('own_case'); return myView(m); },
    acceptAssignment: async c => myView(act(c, c.params.id, c.body.version, 'assignment.accept', m => { m.a.state = 'accepted'; })),
    recuseAssignment: async c => { act(c, c.params.id, c.body.version, 'assignment.recuse', m => end(m.a, 'recused')); return {id: c.params.id}; },
    saveMyDraft: async c => myView(act(c, c.params.id, c.body.version, 'review.draft', m => { const {version: _, ...b} = c.body; m.a.draft = {...b, savedAt: now()}; })),
    submitMyReview: async c => myView(act(c, c.params.id, c.body.version, 'review.submit', m => { const want = m.r.rules.criteria.map(k => k.id), got = c.body.scores.map(s => s.criterion); if (want.length !== got.length || want.some(k => !got.includes(k))) throw fails('body/scores', 'criteria'); end(m.a, 'submitted'); m.a.review = {id: randomUUID(), at: now(), channel: 'account', scores: c.body.scores, recommend: c.body.recommend, comment: c.body.comment, signedIn: {at: sessions.get(c.actor!.sessionId)!.at, password: me(c).password}, excluded: null}; })),
    downloadMyFile: async c => { const f = mine(c).filter(m => m.live).flatMap(m => m.c.files).find(y => y.id === c.params.id); if (!f) throw new Problem('not_found'); return {body: Buffer.from('Nội dung mẫu'), name: f.name, mime: f.mime}; },
    getMyAvailability: async c => expertView(c, c.actor!.expertId!),
    setMyAvailability: async c => { const e = get(db.experts, c.actor!.expertId!); sameVersion(c.body.version, e.version); if (e.pausedBy === 'staff') throw new Problem('state_conflict'); if (c.body.status === 'paused' && c.body.reason.trim().length < 10) throw fails('body/reason', 'minLength'); Object.assign(e, c.body.status === 'paused' ? {status: 'paused', pausedBy: 'self', pauseReason: c.body.reason} : {status: 'active', pausedBy: null, pauseReason: null}, {version: e.version + 1}); return expertView(c, e.id); },

    listExperts: async c => { const q = c.query, x = q.forCase ? findCase(c, q.forCase) : null, no = x ? barred(x) : new Set<string>(), r = x && x.status === 'evaluating' ? x.rounds.at(-1)! : null, busy = (id: string) => expertView(c, id).openAssignments;
      const rows = db.experts.filter(e => (!q.q || (e.name + ' ' + e.org + ' ' + e.field).toLowerCase().includes(q.q.toLowerCase())) && (!q.sector || e.sectors.includes(q.sector)) && (!q.status || e.status === q.status) && (!x || e.status === 'active' && !no.has(e.id) && !(r && live(r).some(a => a.expertId === e.id))));
      return list(rows, q, e => x ? (x.classes && e.sectors.includes(x.classes.sector) ? '0' : '1') + String(busy(e.id)).padStart(4, '0') : e.name, e => expertView(c, e.id), false); },
    createExpert: async c => { const {allowDuplicate, ...input} = c.body, b = {...input, phone: phoneOf(input.phone, 'body/phone')}; if (!allowDuplicate && db.experts.some(e => e.name.toLowerCase() === b.name.toLowerCase() && e.org.toLowerCase() === b.org.toLowerCase())) throw new Problem('duplicate', {fields: [{path: 'body/name', code: 'duplicate'}]}); const e = {id: randomUUID(), ...b, status: 'active' as const, pausedBy: null, pauseReason: null, invited: false, version: 1}; db.experts.push(e); log(c, 'expert.manage', 'expert', e); return expertView(c, e.id); },
    getExpert: async c => expertView(c, c.params.id),
    updateExpert: onExpert('expert.manage', (e, {version: _, ...b}: {version: number; phone: string | null}) => { Object.assign(e, b, {phone: phoneOf(b.phone, 'body/phone')}); }), pauseExpert: onExpert('expert.manage', (e, b: {reason: string}) => { Object.assign(e, {status: 'paused', pausedBy: 'staff', pauseReason: b.reason}); }), resumeExpert: onExpert('expert.manage', e => { Object.assign(e, {status: 'active', pausedBy: null, pauseReason: null}); }),
    createExpertAccount: async c => { const l = freeLogin(c.body.login), password = newPassword(); const expert = await onExpert('expert.account_create', (e, _, x) => {
      if (personOf(e)) throw new Problem('duplicate', {fields: [{path: 'account', code: 'duplicate'}]}); const email = l.kind === 'email' ? l.value : e.email; if (email && db.people.some(p => p.email === email)) throw new Problem('duplicate', {fields: [{path: 'email', code: 'duplicate'}]});
      db.people.push({id: randomUUID(), login: l.value, password: {how: 'issued', by: x.actor!.accountId, at: now()}, email, name: e.name, kind: 'expert', roles: ['expert'], unitId: null, status: 'active', mfa: false, lastSeenAt: null, expertId: e.id, version: 1}); e.invited = false; })(c); return {id: expert.id, login: l.value, password, expert}; },
    reissueExpertPassword: async c => { const password = newPassword(); const expert = await onExpert('expert.password_reissue', (e, _, x) => { const p = personOf(e); if (!p) throw new Problem('state_conflict'); if (c.body.login !== null) { const l = freeLogin(c.body.login, p); p.login = l.value; if (l.kind === 'email') p.email = l.value; } p.password = {how: 'reissued', by: x.actor!.accountId, at: now()}; kick(p.id); })(c); return {id: expert.id, login: expert.login!, password, expert}; },
    suspendExpertAccount: onExpert('expert.account_suspend', e => { const p = personOf(e); if (p?.status !== 'active') throw new Problem('state_conflict'); p.status = 'suspended'; }), restoreExpertAccount: onExpert('expert.account_restore', e => { const p = personOf(e); if (p?.status !== 'suspended') throw new Problem('state_conflict'); kick(p.id); p.status = 'active'; }),
    inviteExpert: onExpert('expert.invite', e => { if (personOf(e)) throw new Problem('duplicate'); if (!e.email) throw fails('email', 'required'); e.invited = true; }), revokeExpertInvite: onExpert('expert.invite', e => { e.invited = false; }), unlinkExpert: onExpert('expert.invite', e => { const p = personOf(e); if (!p) throw new Problem('state_conflict'); kick(p.id); Object.assign(p, {status: 'suspended', login: null, email: null}); }),

    getRules: async () => db.rules.at(-1)!, listRules: async c => list(db.rules, c.query, r => r.publishedAt, r => r),
    publishRules: async c => { const {basedOn, ...b} = c.body, last = db.rules.at(-1)!; if (basedOn !== last.n) throw new Problem('version_conflict', {currentVersion: last.n}); if (b.criteria.reduce((s, k) => s + k.weight, 0) !== 100) throw fails('body/criteria', 'weight_total'); if (new Set(b.criteria.map(k => k.id)).size !== b.criteria.length) throw fails('body/criteria', 'duplicate'); const r = {id: randomUUID(), n: last.n + 1, ...b, publishedAt: now(), by: who(c.actor!.accountId)}; db.rules.push(r); log(c, 'rules.publish', 'rules', r); return r; },
    getSummary: async c => { const {from, to, unitId} = c.query, rows = db.cases.filter(x => seen(c, x.unitId) && (!unitId || x.unitId === unitId) && day(x.receivedAt, from, to)), n = (f: (x: Case) => boolean) => rows.filter(f).length, row = (id: string, group: string, label: string, value: number | null, base: number | null = null) => ({id, group, label, value, base, unit: ''}); const decided = n(x => x.rounds.some(r => r.decision)); return {from: from ?? null, to: to ?? null, indicators: [row('received', 'Sáng kiến', 'Hồ sơ tiếp nhận', rows.length), row('open', 'Sáng kiến', 'Đang xử lý', n(x => !['decided', 'followup', 'closed'].includes(x.status)), rows.length), row('decided', 'Sáng kiến', 'Đã có kết quả thẩm định', decided, rows.length), row('recognized', 'Sáng kiến', 'Được công nhận', n(x => x.records.some(r => r.type === 'recognition')), decided), row('overdue', 'Tiến độ', 'Quá hạn bước hiện tại', n(x => overdue(x.dueAt)), rows.length), row('supplemented', 'Tiến độ', 'Từng phải bổ sung', n(x => x.supplementCount > 0), rows.length), row('published', 'Bài toán', 'Đang công bố', db.problems.filter(p => seen(c, p.unitId) && ['published', 'testing'].includes(p.status)).length)]}; },

    listStaff: async c => { const q = c.query; return list(db.people.filter(p => (!q.q || (p.name + ' ' + p.login + ' ' + p.email).toLowerCase().includes(q.q.toLowerCase())) && (!q.role || (p.roles as string[]).includes(q.role)) && (!q.status || p.status === q.status)), q, p => p.name, account, false); },
    inviteStaff: async c => { const b = c.body; if (db.people.some(p => p.email === b.email.toLowerCase())) throw new Problem('duplicate'); checkRoles(b.kind, b.roles, b.unitId); const p: Person = {id: randomUUID(), login: b.email.toLowerCase(), password: null, email: b.email.toLowerCase(), name: b.name, kind: b.kind, roles: b.roles, unitId: b.unitId, status: 'invited', mfa: false, lastSeenAt: null, expertId: null, version: 1}; db.people.push(p); log(c, 'staff.manage', 'staff', p); return account(p); },
    setStaffRoles: onAccount('staff.manage', (p, b: {roles: Person['roles']; unitId: string | null}) => { checkRoles(p.kind, b.roles, b.unitId); p.roles = b.roles; p.unitId = b.unitId; }), suspendStaff: onAccount('staff.manage', p => { p.status = 'suspended'; }), restoreStaff: onAccount('staff.manage', p => { kick(p.id); p.status = 'active'; }), resetStaffMfa: onAccount('staff.manage', p => { p.mfa = false; for (const s of sessions.values()) if (s.person === p.id) s.mfa = false; }),
    listOrgUnits: async c => list(db.units, c.query, u => u.name, u => u, false), createOrgUnit: async c => { const u = {id: randomUUID(), ...c.body, seesAll: false, active: true, version: 1}; db.units.push(u); log(c, 'unit.manage', 'unit', u); return u; },
    updateOrgUnit: async c => { const u = get(db.units, c.params.id), {version, ...b} = c.body; sameVersion(version, u.version); Object.assign(u, b, {version: u.version + 1}); log(c, 'unit.manage', 'unit', u); return u; },
    listAudit: async c => { const q = c.query; return list(db.log.filter(l => (!q.action || l.action === q.action) && (!q.actorId || l.by === q.actorId) && (!q.code || l.code === q.code) && day(l.at, q.from, q.to)), q, l => l.at, auditView); },
  };

  /* Đọc lại bản ghi theo loại phản hồi của route. Ghi chú, tệp, bộ quy tắc không sửa được nên phản hồi cũ vẫn đúng. */
  const REREAD = new Map<unknown, (x: Ctx, id: string) => unknown>([
    [STAFF.getCase.response, (x, id) => detail(x, findCase(x, id))], [STAFF.getProblem.response, (x, id) => pdetail(x, findProblem(x, id))], [STAFF.createMinutes.response, (x, id) => { const {c, r} = findRound(x, y => y.id === id); return roundView(x, c, r); }],
    [STAFF.getExpert.response, expertView], [STAFF.createExpertAccount.response, (x, id) => { const expert = expertView(x, id); if (!expert.login) throw new Problem('not_found'); return {id, login: expert.login, password: null, expert}; }], [STAFF.suspendStaff.response, (_, id) => account(get(db.people, id))],
    [STAFF.getMyAssignment.response, (x, id) => myView(findMine(x, id))], [STAFF.createOrgUnit.response, (_, id) => get(db.units, id)]]);
  const replay = (call: Call, first: unknown) => call.route.minimal ? undefined : REREAD.get(call.route.response)?.(call, (first as {id: string}).id);
  const app = createServer<typeof STAFF, null>({
    config, healthy: async () => true,
    authenticate: async cookie => {
      const t = readToken('staff', cookie), s = t && sessions.get(t), p = s && by(db.people, s.person); if (!t || !s || !p) return null; if (p.status === 'suspended') throw new Problem('account_suspended');
      const u = by(db.units, p.unitId); return {app: 'staff', accountId: p.id, sessionId: t, roles: p.roles, ...(u && {unit: {id: u.id, seesAll: u.seesAll}}), ...(p.expertId && {expertId: p.expertId}), verified: staffMe(p, s.mfa).mfa === 'ok'};
    },
    run: mockRun(STAFF, replay),
  }, STAFF, handlers);
  return {app, db, handlers};
}
