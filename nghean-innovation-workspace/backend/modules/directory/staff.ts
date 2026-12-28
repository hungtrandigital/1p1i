/* Các route đọc của cán bộ: bộ quy tắc, đơn vị, chuyên gia. Chỉ đọc; lệnh ghi nằm ở module khác. */
import {sql} from 'kysely';
import type {STAFF} from '../../contracts/staff.ts';
import type {Actor} from '../../core/actor.ts';
import {decodeCursor, page} from '../../core/cursor.ts';
import {Problem} from '../../core/errors.ts';
import type {Handlers} from '../../core/server.ts';
import type {Tx} from '../../db/client.ts';
import {expertView} from '../accounts/staff.ts';

/* Ký tự đặc biệt của LIKE được coi là chữ thường, không phải ký tự đại diện. */
const likeOf = (q: string) => '%' + q.replace(/[\\%_]/g, m => '\\' + m) + '%';
/* Con trỏ mang khóa sắp xếp của dòng cuối; khóa là dữ liệu từ người gọi nên được kiểm lại trước khi dùng trong SQL. */
const cursorKey = (cursor: string | undefined, filter: unknown) => {
  const key = decodeCursor(cursor, filter); return key;
};

/* ---- Bộ quy tắc ---- */
type RuleRow = {id: string; n: number; criteria: unknown; sla: Record<string, number>; min_reviews: number; separate_minutes_decision: boolean; published_at: Date; by_id: string | null; by_name: string | null};
const ruleQuery = (tx: Tx) => tx.selectFrom('rule_sets as r').leftJoin('staff_accounts as a', 'a.id', 'r.published_by')
  .select(['r.id', 'r.n', 'r.criteria', 'r.sla', 'r.min_reviews', 'r.separate_minutes_decision', 'r.published_at', 'a.id as by_id', 'a.name as by_name']);
/* Người xem là chuyên gia không thấy người ban hành (cùng quy tắc với mô hình thử). */
const ruleView = (actor: Actor, r: RuleRow) => ({
  id: r.id, n: r.n, criteria: r.criteria as never, minReviews: r.min_reviews,
  sla: {received: r.sla.received!, review: r.sla.review!, supplement: r.sla.supplement!, eligible: r.sla.eligible!, evaluating: r.sla.evaluating!},
  separateMinutesDecision: r.separate_minutes_decision, publishedAt: r.published_at.toISOString(),
  by: actor.expertId || !r.by_id ? null : {id: r.by_id, name: r.by_name ?? ''},
});

/* ---- Đơn vị ---- */
const unitView = (u: {id: string; name: string; kind: string; sees_all: boolean; active: boolean; version: number}) => ({id: u.id, name: u.name, kind: u.kind as 'centre', seesAll: u.sees_all, active: u.active, version: u.version});

export const directoryStaff: Handlers<typeof STAFF, Tx> = {
  getRules: async ({tx, actor}) => {
    const r = await ruleQuery(tx).orderBy('r.n', 'desc').limit(1).executeTakeFirst();
    if (!r) throw new Problem('not_found');
    return ruleView(actor!, r as RuleRow);
  },

  listRules: async ({tx, actor, query}) => {
    const filter = {}, limit = query.limit ?? 25, key = cursorKey(query.cursor, filter);
    let q = ruleQuery(tx);
    if (key) { const n = Number(key[0]); if (!Number.isInteger(n) || n < 1) throw new Problem('cursor_invalid'); q = q.where(eb => eb.or([eb('r.n', '<', n), eb.and([eb('r.n', '=', n), eb('r.id', '<', key[1])])])); }
    const rows = (await q.orderBy('r.n', 'desc').orderBy('r.id', 'desc').limit(limit + 1).execute()) as RuleRow[];
    const {items, nextCursor} = page(rows, limit, r => [String(r.n), r.id], filter);
    return {items: items.map(r => ruleView(actor!, r)), nextCursor};
  },

  listOrgUnits: async ({tx, query}) => {
    const filter = {}, limit = query.limit ?? 25, key = cursorKey(query.cursor, filter);
    let q = tx.selectFrom('org_units').selectAll();
    if (key) q = q.where(eb => eb.or([eb('name', '>', key[0]), eb.and([eb('name', '=', key[0]), eb('id', '>', key[1])])]));
    const rows = await q.orderBy('name').orderBy('id').limit(limit + 1).execute();
    const {items, nextCursor} = page(rows, limit, u => [u.name, u.id], filter);
    return {items: items.map(unitView), nextCursor};
  },

  listUnits: async ({tx, actor}) => {
    /* Đơn vị người gọi được chọn khi chuyển hồ sơ: đơn vị của mình, các đơn vị xem được mọi hồ sơ, và toàn bộ nếu mình thuộc trung tâm xem hết. */
    let q = tx.selectFrom('org_units').select(['id', 'name']).where('active', '=', true);
    if (!actor!.unit?.seesAll) q = q.where(eb => eb.or([eb('id', '=', actor!.unit?.id ?? null), eb('sees_all', '=', true)]));
    return {items: (await q.orderBy('name').orderBy('id').execute()).map(u => ({id: u.id, name: u.name}))};
  },

  /* ---- Chuyên gia ---- */
  listExperts: async ({tx, actor, query}) => {
    /* Lọc theo hồ sơ cần xếp phân công (đúng lĩnh vực, ít việc trước) chưa làm; trả 501 thay vì bỏ qua lặng lẽ. */
    if (query.forCase) throw new Problem('not_implemented');
    const filter = {q: query.q ?? null, sector: query.sector ?? null, status: query.status ?? null}, limit = query.limit ?? 25, key = cursorKey(query.cursor, filter);
    let q = tx.selectFrom('experts as e').select(['e.id', 'e.name']);
    if (query.q) { const like = likeOf(query.q); q = q.where(eb => eb.or([eb('e.name', 'ilike', like), eb('e.org', 'ilike', like), eb('e.field', 'ilike', like)])); }
    if (query.sector) q = q.where(sql<boolean>`${query.sector} = ANY(e.sectors)`);
    if (query.status) q = q.where('e.status', '=', query.status);
    if (key) q = q.where(eb => eb.or([eb('e.name', '>', key[0]), eb.and([eb('e.name', '=', key[0]), eb('e.id', '>', key[1])])]));
    const rows = await q.orderBy('e.name').orderBy('e.id').limit(limit + 1).execute();
    const {items, nextCursor} = page(rows, limit, e => [e.name, e.id], filter);
    const out = [];
    for (const e of items) out.push(await expertView(tx, actor!, e.id));
    return {items: out, nextCursor};
  },

  getExpert: async ({tx, actor, params}) => expertView(tx, actor!, params.id),
};
