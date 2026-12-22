import {sql, type RawBuilder} from 'kysely';
import type {Tx} from '../db/client.ts';
import type {Actor} from './actor.ts';
/* Hồ sơ của mình: người bên làm việc trùng với bất kỳ ai từng đứng tên hoặc là thành viên, theo email hoặc theo staff_portal_links.
   Mọi nơi hỏi "có phải người trong hồ sơ không" đều dùng hai hàm này. Nhận biểu thức SQL để dùng được cả trong danh sách. */
type Ref = RawBuilder<unknown> | string | null;
export type Person = {staff?: Ref; expert?: Ref};
const val = (x: Ref | undefined) => x === undefined || x === null ? sql`NULL::uuid` : typeof x === 'string' ? sql`${x}::uuid` : x;
/* Mọi tài khoản làm việc, hồ sơ chuyên gia của người đó: chuyên gia chưa có tài khoản vẫn kiểm được. */
const emails = (p: Person) => sql`(SELECT email FROM staff_accounts WHERE id = ${val(p.staff)} OR id = (SELECT account_id FROM experts WHERE id = ${val(p.expert)}) UNION SELECT email FROM experts WHERE (id = ${val(p.expert)} OR account_id = ${val(p.staff)}) AND email IS NOT NULL)`;
const links = (p: Person) => sql`(SELECT portal_account_id FROM staff_portal_links WHERE staff_account_id = ${val(p.staff)} OR expert_id = ${val(p.expert)} OR staff_account_id = (SELECT account_id FROM experts WHERE id = ${val(p.expert)}) OR expert_id = (SELECT id FROM experts WHERE account_id = ${val(p.staff)}))`;
export const isOwnCase = (p: Person, caseId: Ref) => sql<boolean>`(EXISTS (SELECT 1 FROM case_members om LEFT JOIN portal_accounts op ON op.id = om.portal_account_id WHERE om.case_id = ${val(caseId)} AND (om.email IN ${emails(p)} OR op.email IN ${emails(p)} OR om.portal_account_id IN ${links(p)}))
  OR EXISTS (SELECT 1 FROM case_version_members ov JOIN case_versions oc ON oc.id = ov.version_id WHERE oc.case_id = ${val(caseId)} AND ov.email IN ${emails(p)}))`;
export const isOwnProblem = (p: Person, proposerId: Ref) => sql<boolean>`EXISTS (SELECT 1 FROM portal_accounts op WHERE op.id = ${val(proposerId)} AND (op.email IN ${emails(p)} OR op.id IN ${links(p)}))`;
export const self = (a: Actor): Person => ({staff: a.accountId, expert: a.expertId ?? null});
export const ownsCase = async (tx: Tx, p: Person, caseId: string) => (await sql<{own: boolean}>`SELECT ${isOwnCase(p, caseId)} AS own`.execute(tx)).rows[0]!.own;

/* Còn ai quyết định được hồ sơ này nếu `minutesBy` lập biên bản: người có thẩm quyền đang hoạt động, xem được hồ sơ, chưa từng lập biên bản cho nó và không phải người trong hồ sơ.
   Lập biên bản mà danh sách này rỗng thì hồ sơ kẹt, nên minutes.create phải hỏi trước. Gọi khi đang giữ khóa dòng hồ sơ. */
export async function deciders(tx: Tx, caseId: string, minutesBy: string): Promise<string[]> {
  const {rows} = await sql<{id: string}>`SELECT a.id FROM cases c JOIN staff_accounts a ON a.status = 'active' AND a.id <> ${minutesBy}::uuid JOIN staff_roles r ON r.account_id = a.id AND r.role = 'authority' JOIN org_units u ON u.id = a.org_unit_id
    WHERE c.id = ${caseId}::uuid AND (u.sees_all OR u.id = c.org_unit_id) AND NOT ${isOwnCase({staff: sql`a.id`}, sql`c.id`)}
      AND NOT EXISTS (SELECT 1 FROM minutes m JOIN review_rounds x ON x.id = m.round_id WHERE x.case_id = c.id AND m.created_by = a.id) ORDER BY a.id`.execute(tx);
  return rows.map(r => r.id);
}
