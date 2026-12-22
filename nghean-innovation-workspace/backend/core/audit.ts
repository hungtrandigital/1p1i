import type {Tx} from '../db/client.ts';
import type {Actor} from './actor.ts';
/* Một dòng nhật ký cho mỗi lệnh, cùng giao dịch. Không nhận chữ tự do: chữ đi vào `texts`, gắn với chính dòng này. */
type Line = {action: string; subject: [kind: string, id: string | null]; caseId?: string; problemId?: string; from?: string | null; to?: string | null; fields?: string[]};
export async function audit(tx: Tx, by: {actor: Actor | null; requestId: string | null}, x: Line, texts: Record<string, string | null | undefined> = {}): Promise<string> {
  const a = by.actor;
  /* Cổng ghi được mà không đọc được nhật ký, nên ID tự đặt chứ không dùng RETURNING. */
  const id = uuidv7(); await tx.insertInto('audit_log').values({id, actor_kind: a?.app ?? 'system', portal_account_id: a?.app === 'portal' ? a.accountId : null, staff_account_id: a?.app === 'staff' ? a.accountId : null, action: x.action, case_id: x.caseId ?? null, problem_id: x.problemId ?? null, subject_kind: x.subject[0], subject_id: x.subject[1], from_state: x.from ?? null, to_state: x.to ?? null, fields: x.fields ?? [], request_id: by.requestId}).execute();
  const rows = Object.entries(texts).filter((t): t is [string, string] => !!t[1]);
  if (rows.length && x.caseId) await tx.insertInto('case_texts').values(rows.map(([kind, body]) => ({audit_id: id, kind, case_id: x.caseId!, body}))).execute();
  else if (rows.length && x.problemId) await tx.insertInto('problem_texts').values(rows.map(([kind, body]) => ({audit_id: id, kind, problem_id: x.problemId!, body}))).execute();
  else if (rows.length) throw new Error('Chữ phải gắn với hồ sơ hoặc bài toán');
  return id;
}
/* UUID v7 để dòng mới nằm cuối chỉ mục, như uuidv7() của PostgreSQL. */
export function uuidv7(): string {
  const b = crypto.getRandomValues(new Uint8Array(16)), t = Date.now(); for (let i = 0; i < 6; i++) b[i] = Math.floor(t / 2 ** (8 * (5 - i))) & 255;
  b[6] = (b[6]! & 15) | 112; b[8] = (b[8]! & 63) | 128; const h = Buffer.from(b).toString('hex'); return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}
