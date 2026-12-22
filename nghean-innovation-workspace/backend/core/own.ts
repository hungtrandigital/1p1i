import {sql, type RawBuilder} from 'kysely';
import type {Tx} from '../db/client.ts';
import type {Actor} from './actor.ts';
/* Hồ sơ của mình: người bên làm việc trùng với bất kỳ ai từng đứng tên hoặc là thành viên, theo email, số điện thoại hoặc staff_portal_links.
   Mọi nơi hỏi "có phải người trong hồ sơ không" đều dùng hai hàm này. Nhận biểu thức SQL để dùng được cả trong danh sách. */
type Ref = RawBuilder<unknown> | string | null;
export type Person = {staff?: Ref; expert?: Ref};
const val = (x: Ref | undefined) => x === undefined || x === null ? sql`NULL::uuid` : typeof x === 'string' ? sql`${x}::uuid` : x;
/* Mọi tài khoản làm việc, hồ sơ chuyên gia của người đó: chuyên gia chưa có tài khoản vẫn kiểm được. */
const ids = (p: Person) => sql`(SELECT x FROM (SELECT unnest(ARRAY[email, login]) x FROM staff_accounts WHERE id = ${val(p.staff)} OR id = (SELECT account_id FROM experts WHERE id = ${val(p.expert)}) UNION SELECT unnest(ARRAY[email, phone]) FROM experts WHERE id = ${val(p.expert)} OR account_id = ${val(p.staff)}) k WHERE x IS NOT NULL)`;
const links = (p: Person) => sql`(SELECT portal_account_id FROM staff_portal_links WHERE staff_account_id = ${val(p.staff)} OR expert_id = ${val(p.expert)} OR staff_account_id = (SELECT account_id FROM experts WHERE id = ${val(p.expert)}) OR expert_id = (SELECT id FROM experts WHERE account_id = ${val(p.staff)}))`;
export const isOwnCase = (p: Person, caseId: Ref) => sql<boolean>`(EXISTS (SELECT 1 FROM case_members om LEFT JOIN portal_accounts op ON op.id = om.portal_account_id WHERE om.case_id = ${val(caseId)} AND (om.email IN ${ids(p)} OR om.phone IN ${ids(p)} OR op.email IN ${ids(p)} OR op.phone IN ${ids(p)} OR om.portal_account_id IN ${links(p)}))
  OR EXISTS (SELECT 1 FROM case_version_members ov JOIN case_versions oc ON oc.id = ov.version_id WHERE oc.case_id = ${val(caseId)} AND ov.email IN ${ids(p)}))`;
export const isOwnProblem = (p: Person, proposerId: Ref) => sql<boolean>`EXISTS (SELECT 1 FROM portal_accounts op WHERE op.id = ${val(proposerId)} AND (op.email IN ${ids(p)} OR op.phone IN ${ids(p)} OR op.id IN ${links(p)}))`;
export const self = (a: Actor): Person => ({staff: a.accountId, expert: a.expertId ?? null});
export const ownsCase = async (tx: Tx, p: Person, caseId: string) => (await sql<{own: boolean}>`SELECT ${isOwnCase(p, caseId)} AS own`.execute(tx)).rows[0]!.own;
