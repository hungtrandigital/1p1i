/* Dữ liệu trong bộ nhớ và các hàm dùng chung của API giả bên cổng. */
import {randomUUID} from 'node:crypto';
import {CASE_FIELDS} from '../../contracts/catalog.ts';
import {keys} from '../../contracts/models.ts';
import {scopeOf, type Action} from '../../contracts/permissions.ts';
import * as S from '../../contracts/states.ts';
import type {Actor} from '../../core/actor.ts';
import {allowed, sameVersion, step} from '../../core/allowed.ts';
import {fails, Problem} from '../../core/errors.ts';
import {phone} from '../../core/identity.ts';
import {memoryStore} from '../base.ts';
import {seed as staffSeed, uid, type Content, type File, type Outcome, type ProblemRow} from '../data.ts';

export const TOKENS = {verify: 'xac-minh-email-mau', reset: 'dat-lai-mat-khau-mau', member: 'loi-moi-vao-nhom-mau'} as const;
export type Account = {id: string; email: string; name: string; org: string; phone: string | null; emailVerified: boolean; version: number};
export type Member = {id: string; accountId: string | null; name: string; email: string; role: 'lead' | 'member'; state: 'invited' | 'active'; leadOffered: boolean};
export type OwnFile = File & {bytes: Buffer; readyAt: number};
export type Case = {id: string; code: string | null; status: S.CaseState; statusAt: string; dueAt: string | null; problemId: string | null; members: Member[]; versions: {n: number; submittedAt: string; content: Content; files: OwnFile[]}[]; draft: {content: Content; files: OwnFile[]; version: number; savedAt: string};
  supplement: {message: string; at: string} | null; result: {outcome: Outcome; note: string | null; ref: string | null; at: string} | null; records: {type: 'recognition' | 'onep' | 'ip' | 'support'; at: string}[]; followups: {type: 'note' | 'prototype' | 'verified' | 'adopted' | 'transferred'; at: string}[]; minuted: boolean; busy?: boolean; version: number};
export type Row = ProblemRow & {proposer: string | null};
export type Note = {id: string; to: string; event: string; caseId: string | null; problemId: string | null; code: string | null; at: string; readAt: string | null};
export type Ctx = {actor: Actor | null};
export const now = () => new Date().toISOString(), days = (n: number) => new Date(Date.now() + n * 864e5).toISOString(), blank = () => Object.fromEntries(keys(CASE_FIELDS).map(k => [k, ''])) as Content;
export const MIME: Record<string, string> = {pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg'};
export const EDITABLE = S.CASE_TRANSITIONS['case.edit_draft'].from as readonly S.CaseState[];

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

export type Kit = ReturnType<typeof makeKit>;
export function makeKit(db = portalSeed(), scanMs = 3000) {
  const store = memoryStore(), sessions = new Map<string, string>(), me = (c: Ctx) => db.accounts.find(a => a.id === c.actor!.accountId)!, year = new Date().getFullYear();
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
  return {db, store, sessions, scanMs, me, year, say, wrong, leave, needEmail, required, phoneOf, open, shown, pcard, proposal, mineProposal, seat, file, card, view, find, lock, enter};
}
