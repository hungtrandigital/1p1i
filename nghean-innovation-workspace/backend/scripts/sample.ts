/* Dữ liệu mẫu hư cấu cho môi trường thử: npm run sample -- load | clear. Dùng chung nguồn với API giả (mock/data.ts).
   Chỉ chạy khi APP_ENV=dev và STAFF_URL là địa chỉ thử; thiếu một trong hai thì từ chối, nên bản chính thức không cần cấu hình gì.
   Mọi bản ghi gốc mang ID theo một mẫu cố định, nhờ vậy lệnh xóa biết đâu là dữ liệu mẫu. */
import {mkdir, writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {sql, type RawBuilder} from 'kysely';
import {isTrial} from '../core/config.ts';
import {diskStore} from '../core/files.ts';
import {hashPassword, newPassword} from '../core/password.ts';
import {connect, type Db, type Tx} from '../db/client.ts';
import {seed, uid} from '../mock/data.ts';

export function allowed(env: NodeJS.ProcessEnv): void {
  if (!isTrial(env, env.STAFF_URL)) throw new Error('Từ chối: dữ liệu mẫu chỉ dùng khi APP_ENV=dev và STAFF_URL là localhost hoặc bắt đầu bằng dev-');
}
const PATTERN = '^019b0000-000[0-9a-f]-7000-8000-0{6}[0-9]{6}$', portalId = (n: number) => `019b0000-000a-7000-8000-${String(n).padStart(12, '0')}`;
export type Login = {login: string; password: string; what: string};

export async function load(db: Db, save: (logins: Login[]) => Promise<void> = async () => { /* test không cần tệp */ }): Promise<{cases: number; problems: number; experts: number}> {
  const s = seed(), logins: Login[] = [], secrets = new Map<string, string>();
  for (const p of s.people) { const password = newPassword(); logins.push({login: p.login!, password, what: 'cán bộ, chuyên gia: ' + p.roles.join(', ')}); secrets.set(p.id, await hashPassword(password)); }
  return db.transaction().execute(async tx => {
    await sql`SELECT pg_advisory_xact_lock(hashtext('iw_sample'))`.execute(tx);
    if ((await sql`SELECT 1 FROM org_units WHERE id::text ~ ${PATTERN}`.execute(tx)).rows.length) throw new Error('Đã có dữ liệu mẫu. Chạy clear trước nếu muốn nạp lại.');
    const rule = await tx.selectFrom('rule_sets').selectAll().orderBy('n').limit(1).executeTakeFirstOrThrow();
    /* Một dòng nhật ký kèm chữ, với giờ trong quá khứ. */
    const note = async (at: string, by: {staff?: string; portal?: string}, action: string, x: {caseId?: string; problemId?: string; subject?: [string, string]; from?: string; to?: string}, texts: Record<string, string | null> = {}) => {
      const subject = x.subject ?? (x.caseId ? ['case', x.caseId] : ['problem', x.problemId!]), {id} = await tx.insertInto('audit_log').values({at: new Date(at) as never, actor_kind: by.staff ? 'staff' : 'portal', staff_account_id: by.staff ?? null, portal_account_id: by.portal ?? null, action, case_id: x.caseId ?? null, problem_id: x.problemId ?? null, subject_kind: subject[0]!, subject_id: subject[1]!, from_state: x.from ?? null, to_state: x.to ?? null}).returning('id').executeTakeFirstOrThrow();
      const rows = Object.entries(texts).filter((t): t is [string, string] => !!t[1]);
      if (rows.length) await (x.caseId ? tx.insertInto('case_texts').values(rows.map(([kind, body]) => ({audit_id: id, kind, case_id: x.caseId!, body}))) : tx.insertInto('problem_texts').values(rows.map(([kind, body]) => ({audit_id: id, kind, problem_id: x.problemId!, body})))).execute(); return id;
    };
    const when = (x: string) => new Date(x) as never, COORD = s.people[0]!.id, long = new Date(Date.now() - 90 * 864e5).toISOString();

    await tx.insertInto('org_units').values(s.units.map(u => ({id: u.id, name: u.name, kind: u.kind, sees_all: u.seesAll}))).execute();
    await tx.insertInto('staff_accounts').values(s.people.map(p => ({id: p.id, kind: p.kind, login: p.login, email: p.email, name: p.name, org_unit_id: p.unitId, password_hash: secrets.get(p.id)!, status: p.status}))).execute();
    await tx.insertInto('staff_roles').values(s.people.flatMap(p => p.roles.map(role => ({account_id: p.id, kind: p.kind, role})))).execute();
    await tx.insertInto('experts').values(s.experts.map(e => ({id: e.id, account_id: s.people.find(p => p.expertId === e.id)?.id ?? null, name: e.name, title: e.title, org: e.org, field: e.field, sectors: e.sectors, email: e.email, phone: e.phone, status: e.status, paused_by: e.pausedBy, pause_reason: e.pauseReason}))).execute();
    for (const p of s.people) { const by = p.expertId ? COORD : p.id, audit_id = await note(long, {staff: by}, p.expertId ? 'expert.account_create' : 'staff.invite_accept', {subject: p.expertId ? ['expert', p.expertId] : ['staff', p.id]}); await tx.insertInto('password_issues').values({account_id: p.id, how: p.expertId ? 'issued' : 'invite', issued_by: by, issued_at: when(long), audit_id}).execute(); }
    const portal = async (n: number, name: string, org: string, email = `tacgia${n}@example.test`) => { const id = portalId(n); await tx.insertInto('portal_accounts').values({id, email, name, org, email_verified_at: when(long)}).execute(); return id; };

    for (const p of s.problems) {
      const proposer = p.source === 'portal' ? await portal(100 + Number(p.code.slice(-3)), p.contact, p.org) : null, at = new Date(Date.parse(p.statusAt) - 3 * 864e5).toISOString();
      await tx.insertInto('problems').values({id: p.id, code: sql<string>`next_code('BT')`, org_unit_id: p.unitId, source: p.source, kind: p.kind, proposer_id: proposer, status: 'proposed', status_at: when(p.statusAt), created_at: when(at)}).execute();
      const r = await tx.insertInto('problem_revisions').values({problem_id: p.id, n: 1, sector: p.sector, area: p.area, audience: p.audience, closes_at: p.closesAt ? when(p.closesAt) : null, created_by_staff: proposer ? null : COORD, created_at: when(at)}).returning('id').executeTakeFirstOrThrow();
      await tx.insertInto('problem_content').values({revision_id: r.id, content: JSON.stringify(p.content)}).execute(); await tx.insertInto('problem_contacts').values({revision_id: r.id, org: p.org, contact: p.contact}).execute();
      if (p.publishedAt) await tx.updateTable('problems').set({published_revision_id: r.id, published_at: when(p.publishedAt)}).where('id', '=', p.id).execute(); await tx.updateTable('problems').set({status: p.status}).where('id', '=', p.id).execute();
      await note(at, proposer ? {portal: proposer} : {staff: COORD}, proposer ? 'proposal.create' : 'problem.create', {problemId: p.id, to: 'proposed'}); if (p.message) await note(p.statusAt, {staff: COORD}, 'problem.ask_proposer', {problemId: p.id, from: 'standardizing', to: 'needinfo'}, {ask: p.message});
      for (const x of p.responses) await note(x.at, {staff: x.by}, 'problem.record_response', {problemId: p.id}, {response: x.text});
    }

    for (const [i, c] of s.cases.entries()) {
      /* Hồ sơ 4 cùng email với cán bộ haivaitro, hồ sơ 6 có chuyengia4 trong nhóm: hai người đó bị chặn đúng như thật. */
      const lead = await portal(i + 1, c.author.name, c.author.org, i === 3 ? 'haivaitro@example.test' : c.author.email!), v = c.versions[0]!, live = c.rounds.at(-1);
      await tx.insertInto('cases').values({id: c.id, source: 'portal', problem_id: c.problemId, org_unit_id: c.unitId, status: 'draft', urgent: c.urgent, handler_id: c.handlerId, created_at: when(c.receivedAt)}).execute();
      const m = await tx.insertInto('case_members').values({case_id: c.id, portal_account_id: lead, email: i === 3 ? 'haivaitro@example.test' : c.author.email, name: c.author.name, org: c.author.org, role: 'lead', state: 'active'}).returningAll().executeTakeFirstOrThrow(), team = [m];
      if (i === 5) { const e = s.people.find(p => p.login === 'chuyengia4@example.test')!, id = await portal(200, e.name, c.author.org, e.email!); team.push(await tx.insertInto('case_members').values({case_id: c.id, portal_account_id: id, email: e.email, name: e.name, org: c.author.org, role: 'member', state: 'active'}).returningAll().executeTakeFirstOrThrow()); }
      await tx.insertInto('case_drafts').values({case_id: c.id, content: JSON.stringify(v.content), saved_by: lead}).execute();
      const ver = await tx.insertInto('case_versions').values({case_id: c.id, n: 1, submitted_at: when(v.submittedAt), submitted_by_portal: lead, rule_set_id: rule.id}).returning('id').executeTakeFirstOrThrow();
      await tx.insertInto('case_version_content').values({version_id: ver.id, content: JSON.stringify(v.content)}).execute(); await tx.insertInto('case_version_members').values(team.map(x => ({version_id: ver.id, member_id: x.id, role: x.role, name: x.name, org: x.org, email: x.email}))).execute();
      await tx.updateTable('cases').set({code: sql<string>`next_code('SK')`, received_at: when(c.receivedAt), current_version_id: ver.id, status: c.status, status_at: when(c.statusAt), due_at: c.dueAt ? when(c.dueAt) : null, first_response_at: c.status === 'received' ? null : when(c.statusAt), closing_kind: c.closing?.kind ?? null}).where('id', '=', c.id).execute();
      await note(c.receivedAt, {portal: lead}, 'case.submit', {caseId: c.id, from: 'draft', to: 'received'}); if (c.closing) await note(c.closing.at, {portal: lead}, 'case.withdraw', {caseId: c.id, from: 'review', to: 'closed'}, {withdraw: c.closing.reason});
      if (c.classes) { await tx.insertInto('case_classes').values({case_id: c.id, ...c.classes, updated_by: COORD}).execute(); await note(live?.openedAt ?? c.statusAt, {staff: COORD}, 'case.classify', {caseId: c.id}); }
      if (c.supplement) { const audit_id = await note(c.supplement.at, {staff: COORD}, 'case.request_supplement', {caseId: c.id, from: 'review', to: 'supplement'}, {supplement: c.supplement.message}); await tx.insertInto('supplement_requests').values({case_id: c.id, n: 1, requested_by: COORD, requested_at: when(c.supplement.at), audit_id}).execute(); }
      for (const r of c.rounds) {
        await tx.insertInto('review_rounds').values({id: r.id, case_id: c.id, n: r.n, case_version_id: ver.id, rule_set_id: rule.id, state: r.state, opened_at: when(r.openedAt), closed_at: r.closedAt ? when(r.closedAt) : null}).execute(); await tx.updateTable('cases').set({current_round_id: r.id}).where('id', '=', c.id).execute(); await note(r.openedAt, {staff: COORD}, 'assignment.create', {caseId: c.id, from: 'eligible', to: 'evaluating'});
        for (const a of r.assignments) {
          await tx.insertInto('assignments').values({id: a.id, round_id: r.id, expert_id: a.expertId, state: a.state, assigned_by: COORD, assigned_at: when(a.at), accepted_at: a.state === 'accepted' ? when(a.at) : null, ended_at: a.endedAt ? when(a.endedAt) : null}).execute();
          if (a.draft) { const {savedAt, ...sheet} = a.draft; await tx.insertInto('review_drafts').values({assignment_id: a.id, sheet: JSON.stringify(sheet), saved_at: when(savedAt)}).execute(); } const x = a.review; if (!x) continue;
          const by = s.people.find(p => p.expertId === a.expertId)!.id, session = await tx.insertInto('staff_sessions').values({account_id: by, token_hash: Buffer.from('mau ' + x.id), created_at: when(x.signedIn!.at), last_seen_at: when(x.at), expires_at: when(x.at)}).returning('id').executeTakeFirstOrThrow();
          const audit_id = await note(x.at, {staff: by}, 'review.submit', {caseId: c.id, subject: ['assignment', a.id]}, {comment: x.comment, ...Object.fromEntries(x.scores.map(k => ['score:' + k.criterion, k.reason]))}), total = r.rules.criteria.reduce((n, k) => n + x.scores.find(y => y.criterion === k.id)!.score * k.weight, 0) / 5;
          await tx.insertInto('reviews').values({id: x.id, assignment_id: a.id, channel: 'account', recommend: x.recommend, total: String(total), submitted_by: by, submitted_at: when(x.at), session_id: session.id, audit_id}).execute(); await tx.insertInto('review_scores').values(x.scores.map(k => ({review_id: x.id, criterion: k.criterion, score: k.score}))).execute();
        }
        let minutesId = ''; for (const [n, x] of r.minutes.entries()) { const audit_id = await note(x.at, {staff: x.by}, 'minutes.create', {caseId: c.id, subject: ['round', r.id], from: 'open', to: 'minuted'}, {minutes: x.summary}); minutesId = (await tx.insertInto('minutes').values({round_id: r.id, seq: n + 1, recommend: x.recommend, average: String(x.average), spread: String(x.spread), review_count: x.reviewCount, paper_count: x.paperCount, created_by: x.by, created_at: when(x.at), audit_id}).returning('id').executeTakeFirstOrThrow()).id; }
        if (r.decision) { const d = r.decision, audit_id = await note(d.at, {staff: d.by}, 'decision.create', {caseId: c.id, subject: ['round', r.id], from: 'evaluating', to: 'decided'}, {decision: d.reason, author_note: d.authorNote}); await tx.insertInto('decisions').values({round_id: r.id, seq: 1, minutes_id: minutesId, outcome: d.outcome, ref: d.ref, decided_by: d.by, decided_at: when(d.at), audit_id}).execute(); }
      }
      for (const x of c.records) { const audit_id = await note(x.at, {staff: x.by}, 'record.add_recognition', {caseId: c.id}, {record: x.note}); await tx.insertInto('case_records').values({case_id: c.id, type: x.type, ref: x.ref, date: x.date, created_by: x.by, created_at: when(x.at), audit_id}).execute(); }
      for (const x of c.follows) { const audit_id = await note(x.at, {staff: x.by}, 'follow.add', {caseId: c.id}, {followup: x.note}); await tx.insertInto('case_followups').values({case_id: c.id, type: x.type, created_by: x.by, created_at: when(x.at), audit_id}).execute(); }
    }
    for (const p of s.problems) if (p.testCaseId) await tx.updateTable('problems').set({test_case_id: p.testCaseId}).where('id', '=', p.id).execute();
    /* Một bản nháp chưa gửi, chỉ tác giả thấy. */
    const draft = uid('case', s.cases.length + 1), a1 = portalId(1); await tx.insertInto('cases').values({id: draft, source: 'portal', org_unit_id: s.units[0]!.id, status: 'draft'}).execute(); await tx.insertInto('case_members').values({case_id: draft, portal_account_id: a1, email: 'tacgia1@example.test', name: s.cases[0]!.author.name, org: s.cases[0]!.author.org, role: 'lead', state: 'active'}).execute(); await tx.insertInto('case_drafts').values({case_id: draft, content: JSON.stringify({...s.cases[0]!.versions[0]!.content, title: 'Bản nháp: bản đồ điểm ngập trong mùa mưa'}), saved_by: a1}).execute();
    await save(logins); return {cases: s.cases.length + 1, problems: s.problems.length, experts: s.experts.length};
  });
}

export class InUse extends Error {}
/* Xóa dữ liệu mẫu cùng mọi thứ người dùng thử đã làm trên đó, trong một giao dịch. Bản ghi thật còn trỏ tới dữ liệu mẫu thì khóa ngoại chặn và không xóa gì. Trả khóa của các tệp cần xóa trong kho. */
export async function clear(db: Db): Promise<{cases: number; problems: number; files: string[]}> {
  return db.transaction().execute(async (tx: Tx) => {
    await sql`SELECT pg_advisory_xact_lock(hashtext('iw_sample'))`.execute(tx); const mine = (col: string) => sql<boolean>`${sql.ref(col)}::text ~ ${PATTERN}`, run = async (q: RawBuilder<unknown>) => Number((await q.execute(tx)).numAffectedRows ?? 0);
    await sql`CREATE TEMP TABLE sample_cases ON COMMIT DROP AS SELECT c.id FROM cases c WHERE ${mine('c.id')} OR EXISTS (SELECT 1 FROM case_members m WHERE m.case_id = c.id AND m.role = 'lead' AND ${mine('m.portal_account_id')}) OR (c.source = 'direct' AND EXISTS (SELECT 1 FROM case_versions v WHERE v.case_id = c.id AND ${mine('v.submitted_by_staff')}))`.execute(tx);
    await sql`CREATE TEMP TABLE sample_problems ON COMMIT DROP AS SELECT p.id FROM problems p WHERE ${mine('p.id')} OR ${mine('p.proposer_id')} OR (p.source = 'direct' AND EXISTS (SELECT 1 FROM problem_revisions r WHERE r.problem_id = p.id AND r.n = 1 AND ${mine('r.created_by_staff')}))`.execute(tx);
    const C = sql`(SELECT id FROM sample_cases)`, P = sql`(SELECT id FROM sample_problems)`, V = sql`(SELECT id FROM case_versions WHERE case_id IN ${C})`, R = sql`(SELECT id FROM review_rounds WHERE case_id IN ${C})`, A = sql`(SELECT id FROM assignments WHERE round_id IN ${R})`, W = sql`(SELECT id FROM reviews WHERE assignment_id IN ${A})`, B = sql`(SELECT id FROM problem_revisions WHERE problem_id IN ${P})`;
    /* Người mẫu đã làm việc trên bản ghi thật: xóa dòng nhật ký đó là mất dấu của bản ghi thật, giữ thì không xóa được người. Dừng và nói rõ. */
    const {rows: real} = await sql<{what: string}>`WITH a AS (SELECT * FROM audit_log WHERE ${mine('staff_account_id')} OR ${mine('portal_account_id')} OR ${mine('subject_id')})
      SELECT DISTINCT 'hồ sơ ' || coalesce(c.code, c.id::text) AS what FROM a JOIN cases c ON c.id = a.case_id WHERE c.id NOT IN ${C} UNION SELECT 'bài toán ' || coalesce(p.code, p.id::text) FROM a JOIN problems p ON p.id = a.problem_id WHERE p.id NOT IN ${P}
      UNION SELECT 'chuyên gia ' || e.id FROM a JOIN experts e ON e.id = a.subject_id WHERE NOT ${mine('e.id')} UNION SELECT 'tài khoản làm việc ' || s.id FROM a JOIN staff_accounts s ON s.id = a.subject_id WHERE NOT ${mine('s.id')} UNION SELECT 'đơn vị ' || u.id FROM a JOIN org_units u ON u.id = a.subject_id WHERE NOT ${mine('u.id')} ORDER BY 1`.execute(tx);
    if (real.length) throw new InUse(`Không xóa gì: người trong dữ liệu mẫu đã xử lý bản ghi thật, nhật ký của chúng phải còn. ${real.slice(0, 20).map(x => x.what).join('; ')}${real.length > 20 ? ` và ${real.length - 20} bản ghi khác` : ''}`);
    await sql`UPDATE problems SET test_case_id = NULL WHERE id IN ${P}`.execute(tx); await sql`UPDATE cases SET current_round_id = NULL WHERE id IN ${C}`.execute(tx);
    for (const q of [sql`case_texts WHERE case_id IN ${C}`, sql`review_scores WHERE review_id IN ${W}`, sql`review_exclusions WHERE review_id IN ${W}`, sql`decisions WHERE round_id IN ${R}`, sql`minutes_returns WHERE minutes_id IN (SELECT id FROM minutes WHERE round_id IN ${R})`, sql`minutes WHERE round_id IN ${R}`, sql`reviews WHERE assignment_id IN ${A}`, sql`review_drafts WHERE assignment_id IN ${A}`, sql`assignments WHERE round_id IN ${R}`, sql`review_rounds WHERE case_id IN ${C}`,
      sql`supplement_requests WHERE case_id IN ${C}`, sql`case_records WHERE case_id IN ${C}`, sql`case_followups WHERE case_id IN ${C}`, sql`case_classes WHERE case_id IN ${C}`, sql`case_version_files WHERE version_id IN ${V}`, sql`case_version_members WHERE version_id IN ${V}`, sql`case_version_content WHERE version_id IN ${V}`, sql`case_draft_files WHERE case_id IN ${C}`]) await run(sql`DELETE FROM ${q}`);
    const files = (await sql<{storage_key: string}>`DELETE FROM files WHERE case_id IN ${C} RETURNING storage_key`.execute(tx)).rows.map(f => f.storage_key);
    for (const q of [sql`portal_tokens WHERE member_id IN (SELECT id FROM case_members WHERE case_id IN ${C})`, sql`staff_portal_links WHERE member_id IN (SELECT id FROM case_members WHERE case_id IN ${C})`, sql`case_members WHERE case_id IN ${C}`, sql`case_drafts WHERE case_id IN ${C}`, sql`case_versions WHERE case_id IN ${C}`, sql`portal_notifications WHERE case_id IN ${C} OR problem_id IN ${P}`, sql`staff_notifications WHERE case_id IN ${C} OR problem_id IN ${P}`]) await run(sql`DELETE FROM ${q}`);
    /* Hồ sơ mẫu có thể gắn với bài toán mẫu, nên hồ sơ đi trước. */
    const cases = await run(sql`DELETE FROM cases WHERE id IN ${C}`); await sql`UPDATE problems SET status = 'closed', published_revision_id = NULL WHERE id IN ${P}`.execute(tx);
    for (const q of [sql`problem_texts WHERE problem_id IN ${P}`, sql`problem_contacts WHERE revision_id IN ${B}`, sql`problem_content WHERE revision_id IN ${B}`, sql`problem_revisions WHERE problem_id IN ${P}`]) await run(sql`DELETE FROM ${q}`); const problems = await run(sql`DELETE FROM problems WHERE id IN ${P}`);
    for (const t of ['staff_sessions', 'staff_tokens', 'staff_notifications', 'staff_idempotency', 'staff_totp', 'staff_roles', 'password_issues', 'portal_sessions', 'portal_tokens', 'portal_notifications', 'portal_idempotency']) await run(sql`DELETE FROM ${sql.table(t)} WHERE ${mine('account_id')}`);
    for (const q of [sql`staff_tokens WHERE ${mine('expert_id')}`, sql`staff_portal_links WHERE ${mine('staff_account_id')} OR ${mine('expert_id')} OR ${mine('portal_account_id')}`, sql`erasure_log WHERE request_id IN (SELECT id FROM erasure_requests WHERE ${mine('portal_account_id')})`, sql`erasure_requests WHERE ${mine('portal_account_id')}`,
      sql`audit_log WHERE case_id IN ${C} OR problem_id IN ${P} OR ${mine('staff_account_id')} OR ${mine('portal_account_id')} OR ${mine('subject_id')}`, sql`staff_identities WHERE ${mine('staff_account_id')} OR ${mine('expert_id')}`, sql`experts WHERE ${mine('id')}`, sql`staff_accounts WHERE ${mine('id')}`, sql`portal_accounts WHERE ${mine('id')}`, sql`org_units WHERE ${mine('id')}`]) await run(sql`DELETE FROM ${q}`);
    return {cases, problems, files};
  });
}

if (import.meta.main) {
  const env = process.env, what = process.argv[2]; allowed(env); if (what !== 'load' && what !== 'clear') throw new Error('Dùng: npm run sample -- load hoặc npm run sample -- clear'); if (!env.OWNER_DATABASE_URL) throw new Error('Thiếu biến OWNER_DATABASE_URL');
  const db = connect(env.OWNER_DATABASE_URL, 'iw-sample', () => { /* lệnh chạy một lần */ }, 1), file = env.SAMPLE_ACCOUNTS_FILE || 'var/sample-accounts.txt';
  try {
    if (what === 'load') {
      const n = await load(db, async logins => { await mkdir(dirname(file), {recursive: true}); await writeFile(file, logins.map(l => [l.login, l.password, l.what].join('\t')).join('\n') + '\n', {mode: 0o600}); });
      console.log(`Đã nạp ${n.cases} hồ sơ, ${n.problems} bài toán, ${n.experts} chuyên gia. Tên đăng nhập và mật khẩu ngẫu nhiên nằm ở ${file}`);
    } else { const {files, ...n} = await clear(db), store = diskStore(env.FILES_DIR || 'var/files'); for (const f of files) await store.remove(f); console.log(`Đã xóa ${n.cases} hồ sơ, ${n.problems} bài toán, ${files.length} tệp mẫu.`); }
  } catch (e) { if (e instanceof InUse) { console.error(e.message); process.exitCode = 1; } else { const x = e as {code?: string; constraint?: string; table?: string}; if (x.code !== '23503') throw e; console.error(`Không xóa gì: còn dữ liệu thật ở bảng ${x.table} trỏ tới dữ liệu mẫu (${x.constraint}).`); process.exitCode = 1; } } finally { await db.destroy(); }
}
