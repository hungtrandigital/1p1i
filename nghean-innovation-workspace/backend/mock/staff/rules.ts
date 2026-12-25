/* Bộ quy tắc, báo cáo. */
import {randomUUID} from 'node:crypto';
import type {RULES} from '../../contracts/staff/rules.ts';
import {fails, Problem} from '../../core/errors.ts';
import type {Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import type {Case, Rules} from '../data.ts';
import {now, type Ctx, type Kit} from './kit.ts';

/* Chuyên gia cần tiêu chí và trọng số, không cần biết cán bộ nào ban hành. */
const view = (c: Ctx, r: Rules): Rules => c.actor!.expertId ? {...r, by: null} : r;
export const rules = ({db, who, seen, log, overdue, day}: Kit): Handlers<typeof RULES, null> => ({
  getRules: async c => view(c, db.rules.at(-1)!), listRules: async c => list(db.rules, c.query, r => r.publishedAt, r => view(c, r)),
  publishRules: async c => { const {basedOn, ...b} = c.body, last = db.rules.at(-1)!; if (basedOn !== last.n) throw new Problem('version_conflict', {currentVersion: last.n}); if (b.criteria.reduce((s, k) => s + k.weight, 0) !== 100) throw fails('body/criteria', 'weight_total'); if (new Set(b.criteria.map(k => k.id)).size !== b.criteria.length) throw fails('body/criteria', 'duplicate'); const r = {id: randomUUID(), n: last.n + 1, ...b, publishedAt: now(), by: who(c.actor!.accountId)}; db.rules.push(r); log(c, 'rules.publish', 'rules', r); return r; },
  getSummary: async c => { const {from, to, unitId} = c.query, rows = db.cases.filter(x => seen(c, x.unitId) && (!unitId || x.unitId === unitId) && day(x.receivedAt, from, to)), n = (f: (x: Case) => boolean) => rows.filter(f).length, row = (id: string, group: string, label: string, value: number | null, base: number | null = null) => ({id, group, label, value, base, unit: ''}); const decided = n(x => x.rounds.some(r => r.decision)); return {from: from ?? null, to: to ?? null, indicators: [row('received', 'Sáng kiến', 'Hồ sơ tiếp nhận', rows.length), row('open', 'Sáng kiến', 'Đang xử lý', n(x => !['decided', 'followup', 'closed'].includes(x.status)), rows.length), row('decided', 'Sáng kiến', 'Đã có kết quả thẩm định', decided, rows.length), row('recognized', 'Sáng kiến', 'Được công nhận', n(x => x.records.some(r => r.type === 'recognition')), decided), row('overdue', 'Tiến độ', 'Quá hạn bước hiện tại', n(x => overdue(x.dueAt)), rows.length), row('supplemented', 'Tiến độ', 'Từng phải bổ sung', n(x => x.supplementCount > 0), rows.length), row('published', 'Bài toán', 'Đang công bố', db.problems.filter(p => seen(c, p.unitId) && ['published', 'testing'].includes(p.status)).length)]}; },
});
