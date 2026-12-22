/* API giả cho cổng tác giả. Chạy trên đúng khung và hợp đồng của máy chủ thật; dữ liệu nằm trong bộ nhớ, mất khi tắt, và tách khỏi API giả bên cán bộ.
   Không có: cơ sở dữ liệu, email (mã trong thư là mã cố định ở TOKENS), quét tệp, kiểm mật khẩu (trừ chữ `sai`, để thử màn hình báo lỗi). */
import {randomUUID} from 'node:crypto';
import {buffer} from 'node:stream/consumers';
import {CASE_FIELDS, PROBLEM_FIELDS} from '../contracts/catalog.ts';
import {catalogView, keys} from '../contracts/models.ts';
import {scopeOf, type Action} from '../contracts/permissions.ts';
import {PORTAL} from '../contracts/portal.ts';
import * as S from '../contracts/states.ts';
import type {Actor} from '../core/actor.ts';
import {allowed, sameVersion, step} from '../core/allowed.ts';
import type {Config} from '../core/config.ts';
import {clearToken, newToken, readToken, setToken} from '../core/cookies.ts';
import {fails, Problem} from '../core/errors.ts';
import {phone} from '../core/identity.ts';
import {createServer, type Handlers} from '../core/server.ts';
import {list, mockRun} from './base.ts';
import {seed as staffSeed, uid, type Content, type File, type Outcome, type ProblemRow} from './data.ts';

export const TOKENS = {verify: 'xac-minh-email-mau', reset: 'dat-lai-mat-khau-mau', member: 'loi-moi-vao-nhom-mau'} as const;
type Account = {id: string; email: string; name: string; org: string; phone: string | null; emailVerified: boolean; version: number};
type Member = {id: string; accountId: string | null; name: string; email: string; role: 'lead' | 'member'; state: 'invited' | 'active'; leadOffered: boolean};
type OwnFile = File & {bytes: Buffer; readyAt: number};
type Case = {id: string; code: string | null; status: S.CaseState; statusAt: string; dueAt: string | null; problemId: string | null; members: Member[]; versions: {n: number; submittedAt: string; content: Content; files: OwnFile[]}[]; draft: {content: Content; files: OwnFile[]; version: number; savedAt: string};
  supplement: {message: string; at: string} | null; result: {outcome: Outcome; note: string | null; ref: string | null; at: string} | null; records: {type: 'recognition' | 'onep' | 'ip' | 'support'; at: string}[]; followups: {type: 'note' | 'prototype' | 'verified' | 'adopted' | 'transferred'; at: string}[]; minuted: boolean; busy?: boolean; version: number};
type Row = ProblemRow & {proposer: string | null};
type Note = {id: string; to: string; event: string; caseId: string | null; problemId: string | null; code: string | null; at: string; readAt: string | null};
type Ctx = {actor: Actor | null};
const now = () => new Date().toISOString(), days = (n: number) => new Date(Date.now() + n * 864e5).toISOString(), blank = () => Object.fromEntries(keys(CASE_FIELDS).map(k => [k, ''])) as Content;
const MIME: Record<string, string> = {pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg'};
const EDITABLE = S.CASE_TRANSITIONS['case.edit_draft'].from as readonly S.CaseState[];

/* tacgia1 đứng tên hồ sơ ở mọi bước, tacgia2 là thành viên của chúng. Hồ sơ 13 của tacgia2 đang mời tacgia1 đứng tên. */
export function portalSeed() {
  const s = staffSeed(), id = (n: number) => `019b0000-000a-7000-8000-${String(n).padStart(12, '0')}`, mid = (n: number) => `019b0000-000b-7000-8000-${String(n).padStart(12, '0')}`; let m = 0;
  const account = (n: number, login: string, name: string, org: string, emailVerified = true): Account => ({id: id(n), email: login + '@example.test', name, org, phone: null, emailVerified, version: 1});
  const accounts = [account(1, 'tacgia1', 'Trần Gia Hưng', 'Câu lạc bộ Sinh viên Công nghệ Sông Cả'), account(2, 'tacgia2', 'Lê Thảo Vy', 'Câu lạc bộ Dữ liệu trẻ Tân Lam'), account(3, 'tacgia3', 'Phan Thị Thu Hiên', 'Tổ dân phố Tân Lam 3'), account(4, 'chuaxacminh', 'Hồ Đăng Khôi', '', false)];
  const member = (a: Account, role: Member['role'], leadOffered = false): Member => ({id: mid(++m), accountId: a.id, name: a.name, email: a.email, role, state: 'active', leadOffered}), [a1, a2] = accounts as [Account, Account];
  const cases: Case[] = s.cases.slice(0, 11).map(c => { const r = c.rounds.at(-1), d = r?.decision, content = c.versions[0]!.content; return {id: c.id, code: c.code, status: c.status, statusAt: c.statusAt, dueAt: c.dueAt, problemId: c.problemId, members: [member(a1, 'lead'), member(a2, 'member')], versions: [{...c.versions[0]!, files: []}], draft: {content: {...content}, files: [], version: 1, savedAt: c.receivedAt},
    supplement: c.supplement, result: d ? {outcome: d.outcome, note: d.authorNote, ref: d.ref, at: d.at} : null, records: c.records.map(({type, at}) => ({type, at})), followups: c.follows.map(({type, at}) => ({type, at})), minuted: r?.state === 'minuted', version: c.version}; });
  const draft = (n: number, title: string, members: Member[], extra: Partial<Case> = {}): Case => ({id: uid('case', n), code: null, status: 'draft', statusAt: days(-1), dueAt: null, problemId: null, members, versions: [], draft: {content: {...blank(), title}, files: [], version: 1, savedAt: days(-1)}, supplement: null, result: null, records: [], followups: [], minuted: false, version: 1, ...extra});
  cases.push(draft(12, 'Bản đồ điểm ngập trong mùa mưa', [member(a1, 'lead'), {id: mid(++m), accountId: null, name: 'Phan Thị Thu Hiên', email: 'tacgia3@example.test', role: 'member', state: 'invited', leadOffered: false}], {problemId: uid('problem', 1), busy: true}), draft(13, 'Tủ sách dùng chung ở nhà văn hóa', [member(a2, 'lead'), member(a1, 'member', true)]));
  const problems: Row[] = s.problems.map(p => ({...p, proposer: p.source === 'portal' ? a1.id : null})); problems[0]!.closesAt = days(20); problems[1]!.closesAt = days(-1); problems[2]!.audience = 'signed_in';
  const note = (n: number, event: string, d: number, x: Partial<Note>): Note => ({id: `019b0000-000c-7000-8000-${String(n).padStart(12, '0')}`, to: a1.id, event, caseId: null, problemId: null, code: null, at: days(-d), readAt: null, ...x});
  const notes = [note(1, 'case.request_supplement', 5, {caseId: uid('case', 4), code: 'SK-2026-0004'}), note(2, 'decision.create', 3, {caseId: uid('case', 9), code: 'SK-2026-0009'}), note(3, 'problem.ask_proposer', 14, {problemId: uid('problem', 6), code: 'BT-2026-006', readAt: days(-13)}), note(4, 'member.offer_lead', 1, {caseId: uid('case', 13)})];
  return {accounts, cases, problems, notes, sla: s.rules[0]!.sla as Record<string, number>};
}

export function createPortalMock(config: Config, db = portalSeed(), scanMs = 3000) {
  const sessions = new Map<string, string>(), me = (c: Ctx) => db.accounts.find(a => a.id === c.actor!.accountId)!, year = new Date().getFullYear();
  const say = (to: string | null, event: string, c: Case) => { if (to) db.notes.push({id: randomUUID(), to, event, caseId: c.id, problemId: null, code: c.code, at: now(), readAt: null}); };
  const wrong = (password: string) => !password || password === 'sai', leave = (id: string, but?: string) => { for (const [t, a] of sessions) if (a === id && t !== but) sessions.delete(t); };
  const needEmail = (c: Ctx) => { if (!me(c).emailVerified) throw fails('account/email', 'unverified'); };
  const required = (value: Record<string, string>, fields: Record<string, {required: boolean}>) => { const m = Object.keys(fields).filter(k => fields[k]!.required && !value[k]?.trim()); if (m.length) throw new Problem('rule_failed', {fields: m.map(k => ({path: 'content/' + k, code: 'required'}))}); };
  const phoneOf = (text: string | null) => { const p = text && phone(text); if (text && !p) throw fails('body/phone', 'format'); return p || null; };

  /* ---------- Bài toán ---------- */
  const open = (p: Row) => p.status === 'published' && p.kind !== 'inspiration' && (!p.closesAt || p.closesAt > now()), shown = (c: Ctx, p: Row) => ['published', 'testing'].includes(p.status) && (p.audience === 'public' || !!c.actor);
  const pcard = (p: Row) => ({id: p.id, code: p.code, kind: p.kind, title: p.content.title, org: p.org, sector: p.sector, area: p.area, status: p.status as 'published', publishedAt: p.publishedAt!, closesAt: p.closesAt});
  const proposal = (p: Row) => ({id: p.id, code: p.code, status: p.status, statusAt: p.statusAt, title: p.content.title, content: p.content, request: p.status === 'needinfo' ? p.message : null, version: p.version});
  const mineProposal = (c: Ctx, id: string) => { const p = db.problems.find(x => x.id === id && x.proposer === c.actor!.accountId); if (!p) throw new Problem('not_found'); return p; };

  /* ---------- Hồ sơ ---------- */
  const seat = (c: Ctx, x: Case) => x.members.find(m => m.accountId === c.actor!.accountId && m.state === 'active');
  const file = (f: OwnFile) => { if (f.scan === 'pending' && Date.now() >= f.readyAt) f.scan = /virus/i.test(f.name) ? 'infected' : 'clean'; const {id, name, mime, size, scan, createdAt} = f; return {id, name, mime, size, scan, createdAt}; };
  const card = (c: Ctx, x: Case) => { const p = db.problems.find(p => p.id === x.problemId); return {id: x.id, code: x.code, title: (EDITABLE.includes(x.status) ? x.draft.content : x.versions.at(-1)!.content).title, status: x.status, statusAt: x.statusAt, dueAt: x.dueAt, problem: p ? {id: p.id, code: p.code, title: p.content.title} : null, role: seat(c, x)!.role, version: x.version}; };
  const view = (c: Ctx, x: Case) => {
    const s = seat(c, x)!, can = allowed('portal', {roles: ['author']}, S.CASE_TRANSITIONS, x.status).filter(a => scopeOf('author', a as Action) !== 'lead' || s.role === 'lead').filter(a => a !== 'member.accept_lead' || s.leadOffered).filter(a => a !== 'member.offer_lead' || x.members.some(m => m.role === 'member' && m.state === 'active')).filter(a => a !== 'case.withdraw' || !x.minuted);
    return {...card(c, x), members: x.members.map(({accountId: _, ...m}) => m), versions: x.versions.map(({n, submittedAt}) => ({n, submittedAt})), draft: EDITABLE.includes(x.status) ? {...x.draft, files: x.draft.files.map(file)} : null, supplement: x.status === 'supplement' ? x.supplement : null, result: x.result, records: x.records, followups: x.followups, actions: can};
  };
  const find = (c: Ctx, id: string, action?: Action) => { const x = db.cases.find(x => x.id === id), s = x && seat(c, x); if (!x || !s) throw new Problem('not_found'); if (action) { if (scopeOf('author', action) === 'lead' && s.role !== 'lead') throw new Problem('not_found'); step(S.CASE_TRANSITIONS, action, x.status); } return x; };
  /* Quyền và phạm vi trước, rồi version, rồi bước: cùng thứ tự với máy chủ thật. */
  const lock = (c: Ctx, id: string, action: Action, version: number) => { const x = db.cases.find(x => x.id === id), s = x && seat(c, x); if (!x || !s || (scopeOf('author', action) === 'lead' && s.role !== 'lead')) throw new Problem('not_found'); sameVersion(version, x.version); step(S.CASE_TRANSITIONS, action, x.status); return x; };
  const enter = (x: Case, to: S.CaseState) => { if (to !== x.status) { x.status = to; x.statusAt = now(); const d = db.sla[to]; x.dueAt = d ? days(d) : null; } x.version++; };

  const handlers: Handlers<typeof PORTAL, null> = {
    getCatalog: async () => catalogView(),
    listProblems: async c => { const q = c.query, text = q.q?.toLowerCase(); return list(db.problems.filter(p => shown(c, p) && (!text || [p.code, p.content.title, p.org].join(' ').toLowerCase().includes(text)) && (!q.kind || p.kind === q.kind) && (!q.sector || p.sector === q.sector) && (!q.area || p.area === q.area) && (q.open === undefined || open(p) === q.open)), q, p => p.publishedAt!, pcard); },
    getProblem: async c => { const p = db.problems.find(p => p.id === c.params.id); if (!p || !shown(c, p)) throw new Problem('not_found'); return {...pcard(p), content: p.content, open: open(p)}; },

    /* Email đã có tài khoản cũng trả 202, để không lộ ai đã đăng ký. */
    register: async c => { const b = c.body, email = b.email.toLowerCase(), tel = phoneOf(b.phone); if (!db.accounts.some(a => a.email === email)) db.accounts.push({id: randomUUID(), email, name: b.name.trim(), org: b.org.trim(), phone: tel, emailVerified: false, version: 1}); return null; },
    verifyEmail: async c => { const a = db.accounts.findLast(a => !a.emailVerified); if (!a || !c.body.token.startsWith(TOKENS.verify)) throw new Problem('token_invalid'); a.emailVerified = true; a.version++; return null; },
    login: async c => { const a = db.accounts.find(a => a.email === c.body.email.toLowerCase()); if (!a || wrong(c.body.password)) throw new Problem('unauthenticated'); const t = newToken(); sessions.set(t, a.id); c.setCookie(setToken('portal', t, 2592000)); return a; },
    logout: async c => { sessions.delete(c.actor!.sessionId); c.setCookie(clearToken('portal')); return null; },
    forgotPassword: async () => null, resetPassword: async c => { if (!c.body.token.startsWith(TOKENS.reset)) throw new Problem('token_invalid'); return null; },
    getMe: async c => me(c),
    updateMe: async c => { const a = me(c), b = c.body; sameVersion(b.version, a.version); return Object.assign(a, {phone: phoneOf(b.phone), name: b.name.trim(), org: b.org.trim(), version: a.version + 1}); },
    changePassword: async c => { if (wrong(c.body.current)) throw fails('body/current', 'wrong'); leave(c.actor!.accountId, c.actor!.sessionId); return null; },
    eraseMe: async c => { if (wrong(c.body.password)) throw fails('body/password', 'wrong'); const id = c.actor!.accountId; leave(id); c.setCookie(clearToken('portal')); db.cases = db.cases.filter(x => !x.members.some(m => m.accountId === id && m.role === 'lead')); for (const x of db.cases) x.members = x.members.filter(m => m.accountId !== id); db.problems = db.problems.filter(p => p.proposer !== id || p.publishedAt); db.notes = db.notes.filter(n => n.to !== id); db.accounts = db.accounts.filter(a => a.id !== id); return null; },

    listNotifications: async c => list(db.notes.filter(n => n.to === c.actor!.accountId && (c.query.unread === undefined || (n.readAt === null) === c.query.unread)), c.query, n => n.at, ({to: _, ...n}) => n),
    readNotifications: async c => { for (const n of db.notes) if (n.to === c.actor!.accountId && c.body.ids.includes(n.id)) n.readAt ??= now(); return null; },

    listProposals: async c => list(db.problems.filter(p => p.proposer === c.actor!.accountId), c.query, p => p.statusAt, proposal), getProposal: async c => proposal(mineProposal(c, c.params.id)),
    createProposal: async c => { needEmail(c); required(c.body.content, {title: PROBLEM_FIELDS.title, summary: PROBLEM_FIELDS.summary}); const n = db.problems.length + 1, p: Row = {id: randomUUID(), code: `BT-${year}-${String(n).padStart(3, '0')}`, kind: 'government', source: 'portal', ...c.body, unitId: uid('unit', 1), status: 'proposed', statusAt: now(), audience: 'public', closesAt: null, publishedAt: null, message: null, responses: [], testCaseId: null, version: 1, proposer: c.actor!.accountId}; db.problems.push(p); return proposal(p); },
    answerProposal: async c => { const p = mineProposal(c, c.params.id), {version, ...b} = c.body; sameVersion(version, p.version); const to = step(S.PROBLEM_TRANSITIONS, 'proposal.answer', p.status); required(b.content, {title: PROBLEM_FIELDS.title, summary: PROBLEM_FIELDS.summary}); return proposal(Object.assign(p, b, {status: to, statusAt: now(), message: null, version: p.version + 1})); },

    listCases: async c => list(db.cases.filter(x => seat(c, x) && (!c.query.status || x.status === c.query.status)), c.query, x => x.statusAt, x => card(c, x)), getCase: async c => view(c, find(c, c.params.id)),
    createCase: async c => { const a = me(c), {problemId, title} = c.body, p = db.problems.find(p => p.id === problemId); if (problemId && (!p || !shown(c, p))) throw fails('body/problemId', 'not_found'); if (p && !open(p)) throw fails('body/problemId', 'closed'); const x: Case = {id: randomUUID(), code: null, status: 'draft', statusAt: now(), dueAt: null, problemId, members: [{id: randomUUID(), accountId: a.id, name: a.name, email: a.email, role: 'lead', state: 'active', leadOffered: false}], versions: [], draft: {content: {...blank(), title}, files: [], version: 1, savedAt: now()}, supplement: null, result: null, records: [], followups: [], minuted: false, version: 1}; db.cases.push(x); return view(c, x); },
    discardCase: async c => { const x = lock(c, c.params.id, 'case.discard_draft', c.query.version); db.cases.splice(db.cases.indexOf(x), 1); return null; },
    saveDraft: async c => { const x = find(c, c.params.id, 'case.edit_draft'); if (x.busy) { x.busy = false; x.draft.version++; } sameVersion(c.body.version, x.draft.version); Object.assign(x.draft, {content: c.body.content, version: x.draft.version + 1, savedAt: now()}); return view(c, x); },
    submitCase: async c => {
      const x = lock(c, c.params.id, 'case.submit', c.body.version), d = x.draft, first = !x.versions.length, p = db.problems.find(p => p.id === x.problemId); sameVersion(c.body.draftVersion, d.version); needEmail(c); required(d.content, CASE_FIELDS);
      const bad = d.files.map(file).filter(f => f.scan !== 'clean'); if (bad.length) throw new Problem('rule_failed', {fields: bad.map(f => ({path: 'files/' + f.id, code: 'scan_' + f.scan}))}); if (first && x.problemId && !(p && open(p))) throw fails('problem', 'closed');
      x.versions.push({n: x.versions.length + 1, submittedAt: now(), content: structuredClone(d.content), files: [...d.files]}); if (first) x.code = `SK-${year}-${String(Math.max(...db.cases.map(y => Number(y.code?.slice(-4) ?? 0))) + 1).padStart(4, '0')}`; enter(x, S.SUBMIT_TO[x.status]!); return view(c, x);
    },
    withdrawCase: async c => { const x = lock(c, c.params.id, 'case.withdraw', c.body.version); if (x.minuted) throw new Problem('state_conflict'); enter(x, 'closed'); return view(c, x); },
    getCaseVersion: async c => { const v = find(c, c.params.id).versions.find(v => v.n === c.params.n); if (!v) throw new Problem('not_found'); return {...v, files: v.files.map(file)}; },

    inviteMember: async c => { const x = lock(c, c.params.id, 'member.manage', c.body.version), email = c.body.email.toLowerCase(); needEmail(c); if (x.members.some(m => m.email === email)) throw new Problem('duplicate', {fields: [{path: 'body/email', code: 'duplicate'}]}); x.members.push({id: randomUUID(), accountId: null, name: c.body.name.trim(), email, role: 'member', state: 'invited', leadOffered: false}); x.version++; return view(c, x); },
    removeMember: async c => { const x = lock(c, c.params.id, 'member.manage', c.query.version), m = x.members.find(m => m.id === c.params.memberId); if (!m) throw new Problem('not_found'); if (m.role === 'lead') throw fails('params/memberId', 'lead'); x.members.splice(x.members.indexOf(m), 1); x.version++; return view(c, x); },
    offerLead: async c => { const x = lock(c, c.params.id, 'member.offer_lead', c.body.version), m = x.members.find(m => m.id === c.body.memberId); if (!m) throw fails('body/memberId', 'not_found'); if (m.role === 'lead' || m.state !== 'active') throw fails('body/memberId', m.role === 'lead' ? 'lead' : 'not_active'); for (const y of x.members) y.leadOffered = y === m; x.version++; say(m.accountId, 'member.offer_lead', x); return view(c, x); },
    acceptLead: async c => { const x = lock(c, c.params.id, 'member.accept_lead', c.body.version), m = seat(c, x)!; if (!m.leadOffered) throw new Problem('state_conflict'); const old = x.members.find(y => y.role === 'lead')!; old.role = 'member'; Object.assign(m, {role: 'lead', leadOffered: false}); x.version++; say(old.accountId, 'member.accept_lead', x); return view(c, x); },
    /* Một mã dùng cho mọi lời mời: nhận lời mời cũ nhất gửi tới email của người gọi, không có thì lời mời cũ nhất chưa ai nhận. */
    acceptMemberInvite: async c => { needEmail(c); const a = me(c), waiting = c.body.token.startsWith(TOKENS.member) ? db.cases.filter(x => !seat(c, x)).flatMap(x => x.members.filter(m => m.state === 'invited').map(m => ({x, m}))) : [], hit = waiting.find(w => w.m.email === a.email) ?? waiting[0]; if (!hit) throw new Problem('token_invalid'); Object.assign(hit.m, {accountId: a.id, name: a.name, email: a.email, state: 'active'}); hit.x.version++; say(hit.x.members.find(m => m.role === 'lead')!.accountId, 'member.accept_invite', hit.x); return view(c, hit.x); },

    uploadFile: async c => { const x = find(c, c.params.id, 'case.edit_draft'), mime = MIME[/\.([a-z]+)$/i.exec(c.query.name)?.[1]?.toLowerCase() ?? '']; if (!mime) throw new Problem('unsupported_type'); const bytes = await buffer(c.body); if (!bytes.length) throw new Problem('invalid_request', {fields: [{path: 'body', code: 'empty'}]}); const f: OwnFile = {id: randomUUID(), name: c.query.name, mime, size: bytes.length, scan: 'pending', createdAt: now(), bytes, readyAt: Date.now() + scanMs}; x.draft.files.push(f); const {bytes: _, readyAt: __, ...info} = f; return info; },
    removeFile: async c => { const x = find(c, c.params.id, 'case.edit_draft'), i = x.draft.files.findIndex(f => f.id === c.params.fileId); if (i < 0) throw new Problem('not_found'); x.draft.files.splice(i, 1); return null; },
    downloadFile: async c => { const f = db.cases.filter(x => seat(c, x)).flatMap(x => [...x.draft.files, ...x.versions.flatMap(v => v.files)]).find(f => f.id === c.params.id); if (!f) throw new Problem('not_found'); if (file(f).scan !== 'clean') throw new Problem('state_conflict'); return {body: f.bytes, name: f.name, mime: f.mime}; },
  };
  const REREAD = new Map<unknown, (c: Ctx, id: string) => unknown>([[PORTAL.getCase.response, (c, id) => view(c, find(c, id))], [PORTAL.getProposal.response, (c, id) => proposal(mineProposal(c, id))],
    [PORTAL.uploadFile.response, (c, id) => { const f = db.cases.filter(x => seat(c, x)).flatMap(x => [...x.draft.files, ...x.versions.flatMap(v => v.files)]).find(y => y.id === id); if (!f) throw new Problem('not_found'); return file(f); }]]);
  const run = mockRun(PORTAL, (call, first) => call.route.minimal ? undefined : REREAD.get(call.route.response)?.(call, (first as {id: string}).id)), app = createServer<typeof PORTAL, null>({
    config, healthy: async () => true, run,
    authenticate: async cookie => { const t = readToken('portal', cookie), id = t && sessions.get(t); return t && id ? {app: 'portal', accountId: id, sessionId: t, roles: ['author'], verified: true} : null; },
  }, PORTAL, handlers);
  return {app, db, handlers};
}
