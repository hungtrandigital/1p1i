import {sql, type RawBuilder, type Selectable} from 'kysely';
import {PERMISSIONS, widest, type Action, type Scope} from '../contracts/permissions.ts';
import {ERASED_CASE_ACTIONS} from '../contracts/states.ts';
import type {Tx} from '../db/client.ts';
import type {AssignmentsTable, CasesTable, FilesTable, ProblemsTable, ReviewRoundsTable} from '../db/types.ts';
import type {Actor} from './actor.ts';
import {Problem} from './errors.ts';
import {isOwnCase, isOwnProblem, self} from './own.ts';

/* Ai thấy bản ghi nào: chỗ duy nhất dịch phạm vi trong permissions.ts thành điều kiện SQL. Đổi quy tắc xem hồ sơ là sửa ở đây.
   Danh sách dùng `casesIn`, `problemsIn`; mở một bản ghi dùng `openCase`, `openProblem`, `openRound`, `openAssignment`. */
type Who = {actor: Actor | null; scope: Scope | null}; type Cond = RawBuilder<boolean>;
const bad = (scope: Scope | null): never => { throw new Error('Phạm vi không dùng cho bản ghi này: ' + scope); };
const byUnit = (a: Actor, col: RawBuilder<unknown>): Cond => a.unit?.seesAll ? sql<boolean>`true` : sql<boolean>`${col} = ${a.unit?.id ?? null}::uuid`;
const seat = (a: Actor, lead: boolean): Cond => sql<boolean>`EXISTS (SELECT 1 FROM case_members sm WHERE sm.case_id = c.id AND sm.portal_account_id = ${a.accountId}::uuid AND sm.state = 'active' AND (sm.role = 'lead' OR ${!lead}))`;
/* Bảng cases phải có tên tắt là c, problems là p. Bản nháp không bao giờ hiện ở bên cán bộ. */
export function casesIn({actor, scope}: Who): Cond {
  const a = actor ?? bad(scope);
  switch (scope) {
    case 'team': return seat(a, false); case 'lead': return seat(a, true);
    case 'unit': case 'unit_after_minutes': return sql<boolean>`(c.status <> 'draft' AND ${byUnit(a, sql`c.org_unit_id`)})`;
    default: return bad(scope);
  }
}
export function problemsIn({actor, scope}: Who): Cond {
  switch (scope) {
    case 'published_to_me': return sql<boolean>`(p.status IN ('published', 'testing') AND (${!!actor} OR EXISTS (SELECT 1 FROM problem_revisions sr WHERE sr.id = p.published_revision_id AND sr.audience = 'public')))`;
    case 'proposer': return sql<boolean>`p.proposer_id = ${actor!.accountId}::uuid`;
    case 'unit': return byUnit(actor!, sql`p.org_unit_id`);
    default: return bad(scope);
  }
}
/* Danh sách bên cán bộ bỏ qua hồ sơ, bài toán của chính người xem. */
export const notOwnCase = (a: Actor): Cond => sql<boolean>`NOT ${isOwnCase(self(a), sql`c.id`)}`;
export const notOwnProblem = (a: Actor): Cond => sql<boolean>`NOT ${isOwnProblem(self(a), sql`p.proposer_id`)}`;

export type CaseRow = Selectable<CasesTable>; export type ProblemRow = Selectable<ProblemsTable>; export type RoundRow = Selectable<ReviewRoundsTable>; export type AssignmentRow = Selectable<AssignmentsTable>;
/* write: khóa dòng để ghi, và từ chối khi nội dung đang hoặc đã bị xóa. */
type Mode = 'read' | 'write';
const refuseOwn = (action: Action) => PERMISSIONS[action].app === 'staff' && PERMISSIONS[action].own === 'refuse';
export async function openCase(tx: Tx, who: Who, action: Action, id: string, mode: Mode): Promise<CaseRow> {
  const {rows: [row]} = await sql<CaseRow>`SELECT c.* FROM cases c WHERE c.id = ${id}::uuid AND ${casesIn(who)} ${mode === 'write' ? sql`FOR UPDATE OF c` : sql``}`.execute(tx);
  if (!row) throw new Problem('not_found');
  return guard(tx, who, action, row, mode);
}
async function guard(tx: Tx, who: Who, action: Action, row: CaseRow, mode: Mode): Promise<CaseRow> {
  if (refuseOwn(action) && (await sql<{own: boolean}>`SELECT ${isOwnCase(self(who.actor!), row.id)} AS own`.execute(tx)).rows[0]!.own) throw new Problem('own_case');
  if (mode === 'write' && (row.erasing || (row.content_erased_at && !ERASED_CASE_ACTIONS.includes(action)))) throw new Problem('state_conflict');
  return row;
}
export async function openProblem(tx: Tx, who: Who, action: Action, id: string, mode: Mode): Promise<ProblemRow> {
  const {rows: [row]} = await sql<ProblemRow & {own: boolean}>`SELECT p.*, ${refuseOwn(action) ? isOwnProblem(self(who.actor!), sql`p.proposer_id`) : sql<boolean>`false`} AS own FROM problems p WHERE p.id = ${id}::uuid AND ${problemsIn(who)} ${mode === 'write' ? sql`FOR UPDATE OF p` : sql``}`.execute(tx);
  if (!row) throw new Problem('not_found'); if (row.own) throw new Problem('own_case'); if (mode === 'write' && row.erasing) throw new Problem('state_conflict');
  const {own: _, ...problem} = row; return problem;
}
/* Thứ tự khóa luôn là hồ sơ, vòng, phân công. Vòng và phân công mang theo hồ sơ của nó. */
export async function openRound(tx: Tx, who: Who, action: Action, id: string, mode: Mode): Promise<{case: CaseRow; round: RoundRow}> {
  const at = await tx.selectFrom('review_rounds').select('case_id').where('id', '=', id).executeTakeFirst(); if (!at) throw new Problem('not_found');
  const c = await openCase(tx, who, action, at.case_id, mode), q = tx.selectFrom('review_rounds').selectAll().where('id', '=', id), round = await (mode === 'write' ? q.forUpdate() : q).executeTakeFirstOrThrow();
  if (who.scope === 'unit_after_minutes' && !['minuted', 'decided'].includes(round.state)) throw new Problem('not_found');
  return {case: c, round};
}
/* Tệp của một hồ sơ. Bản quét phiếu giấy (cán bộ tải lên, không thuộc bản nộp nào) theo quyền xem phiếu: người có thẩm quyền chỉ mở được khi vòng dùng bản quét đó đã có biên bản, tác giả thì không bao giờ. */
export const isScan = sql<boolean>`(f.uploaded_by_staff IS NOT NULL AND NOT EXISTS (SELECT 1 FROM case_version_files fv WHERE fv.file_id = f.id))`;
export async function openFile(tx: Tx, who: Who, action: Action, id: string): Promise<Selectable<FilesTable>> {
  const {rows: [row]} = await sql<Selectable<FilesTable> & {scan: boolean; round: string | null}>`SELECT f.*, ${isScan} AS scan, (SELECT a.round_id FROM reviews v JOIN assignments a ON a.id = v.assignment_id WHERE v.paper_file_id = f.id LIMIT 1) AS round FROM files f WHERE f.id = ${id}::uuid AND f.deleted_at IS NULL AND f.case_id IS NOT NULL`.execute(tx);
  if (!row) throw new Problem('not_found'); await openCase(tx, who, action, row.case_id!, 'read'); const {scan, round, ...file} = row;
  if (scan) { const scope = widest(who.actor!, 'review.read'); if (!scope || (scope === 'unit_after_minutes' && !round)) throw new Problem('not_found'); if (round) await openRound(tx, {...who, scope}, 'review.read', round, 'read'); }
  if (file.scan_state !== 'clean') throw new Problem('state_conflict'); return file;
}
/* Phân công của chính chuyên gia. live: vòng còn mở, còn xem được nội dung; hết thì chỉ còn phiếu của mình. Đã khai xung đột hay bị thu hồi thì không còn thấy. */
export async function openAssignment(tx: Tx, who: Who, action: Action, id: string, mode: Mode): Promise<{case: CaseRow; round: RoundRow; assignment: AssignmentRow; live: boolean}> {
  if (who.scope !== 'assigned') bad(who.scope);
  const at = await tx.selectFrom('assignments as a').innerJoin('review_rounds as r', 'r.id', 'a.round_id').select(['r.case_id', 'r.id']).where('a.id', '=', id).where('a.expert_id', '=', who.actor!.expertId ?? null!).executeTakeFirst(); if (!at) throw new Problem('not_found');
  const cq = tx.selectFrom('cases').selectAll().where('id', '=', at.case_id), row = await (mode === 'write' ? cq.forUpdate() : cq).executeTakeFirstOrThrow();
  const rq = tx.selectFrom('review_rounds').selectAll().where('id', '=', at.id), round = await (mode === 'write' ? rq.forUpdate() : rq).executeTakeFirstOrThrow();
  const aq = tx.selectFrom('assignments').selectAll().where('id', '=', id), assignment = await (mode === 'write' ? aq.forUpdate() : aq).executeTakeFirstOrThrow();
  if (['recused', 'withdrawn'].includes(assignment.state)) throw new Problem('not_found');
  await guard(tx, who, action, row, mode);
  const live = ['open', 'minuted'].includes(round.state) && !row.erasing && !row.content_erased_at; if (mode === 'write' && !live) throw new Problem('state_conflict');
  return {case: row, round, assignment, live};
}
