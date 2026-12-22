import {sql, type RawBuilder} from 'kysely';
import type {Tx} from '../db/client.ts';
import type {Actor} from './actor.ts';
/* Hồ sơ của mình: người bên làm việc trùng với bất kỳ ai từng đứng tên hoặc là thành viên, theo email, số điện thoại hoặc staff_portal_links. Bên làm việc so bằng mọi email, số, tên từng dùng (staff_identities).
   Mọi nơi hỏi "có phải người trong hồ sơ không" đều dùng hai hàm này. Nhận biểu thức SQL để dùng được cả trong danh sách. */
type Ref = RawBuilder<unknown> | string | null;
export type Person = {staff?: Ref; expert?: Ref};
const val = (x: Ref | undefined) => x === undefined || x === null ? sql`NULL::uuid` : typeof x === 'string' ? sql`${x}::uuid` : x;
/* Mọi dòng của người đó, dù ghi theo tài khoản hay theo hồ sơ chuyên gia: chuyên gia chưa có tài khoản vẫn kiểm được. */
const rowsOf = (p: Person) => sql`(staff_account_id = ${val(p.staff)} OR expert_id = ${val(p.expert)} OR staff_account_id = (SELECT account_id FROM experts WHERE id = ${val(p.expert)}) OR expert_id = (SELECT id FROM experts WHERE account_id = ${val(p.staff)}))`;
const ids = (p: Person) => sql`(SELECT value FROM staff_identities WHERE ${rowsOf(p)})`;
const links = (p: Person) => sql`(SELECT portal_account_id FROM staff_portal_links WHERE portal_account_id IS NOT NULL AND ${rowsOf(p)})`, seats = (p: Person) => sql`(SELECT member_id FROM staff_portal_links WHERE member_id IS NOT NULL AND ${rowsOf(p)})`;
export const isOwnCase = (p: Person, caseId: Ref) => sql<boolean>`(EXISTS (SELECT 1 FROM case_members om LEFT JOIN portal_accounts op ON op.id = om.portal_account_id WHERE om.case_id = ${val(caseId)} AND (om.email IN ${ids(p)} OR om.phone IN ${ids(p)} OR op.email IN ${ids(p)} OR op.phone IN ${ids(p)} OR om.portal_account_id IN ${links(p)} OR om.id IN ${seats(p)}))
  OR EXISTS (SELECT 1 FROM case_version_members ov JOIN case_versions oc ON oc.id = ov.version_id WHERE oc.case_id = ${val(caseId)} AND ov.email IN ${ids(p)}))`;
export const isOwnProblem = (p: Person, proposerId: Ref) => sql<boolean>`EXISTS (SELECT 1 FROM portal_accounts op WHERE op.id = ${val(proposerId)} AND (op.email IN ${ids(p)} OR op.phone IN ${ids(p)} OR op.id IN ${links(p)}))`;
export const self = (a: Actor): Person => ({staff: a.accountId, expert: a.expertId ?? null});
/* Ai còn quyết định được một vòng mà bộ quy tắc bật separate_minutes_decision, nếu `minutesBy` lập biên bản. Không còn ai thì từ chối ngay lúc lập biên bản: rule_failed, actor, no_decider_left.
   Cài đặt tắt thì không gọi hàm này, vì chính người lập biên bản cũng quyết định được. */
export const deciders = async (tx: Tx, roundId: string, minutesBy: string): Promise<string[]> => (await sql<{id: string}>`SELECT a.id FROM review_rounds v JOIN cases c ON c.id = v.case_id JOIN staff_accounts a ON a.status = 'active' AND a.id <> ${minutesBy}::uuid JOIN staff_roles r ON r.account_id = a.id AND r.role = 'authority' JOIN org_units u ON u.id = a.org_unit_id
  WHERE v.id = ${roundId}::uuid AND (u.sees_all OR u.id = c.org_unit_id) AND NOT ${isOwnCase({staff: sql`a.id`}, sql`c.id`)} AND NOT EXISTS (SELECT 1 FROM minutes m WHERE m.round_id = v.id AND m.created_by = a.id) ORDER BY a.id`.execute(tx)).rows.map(r => r.id);
export const ownsCase = async (tx: Tx, p: Person, caseId: string) => (await sql<{own: boolean}>`SELECT ${isOwnCase(p, caseId)} AS own`.execute(tx)).rows[0]!.own;
