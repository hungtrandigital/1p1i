/* Bộ quy tắc, báo cáo. */
import {Type} from 'typebox';
import {obj, pageOf, paging, routes, Time, Uuid} from '../route.ts';
import {Count, Criterion, Ref, get, make, opt, orNull} from './common.ts';

export const Rules = obj({id: Uuid, n: Type.Integer({minimum: 1}), criteria: Type.Array(Criterion), minReviews: Type.Integer({minimum: 1, maximum: 10}), sla: obj({received: Count, review: Count, supplement: Count, eligible: Count, evaluating: Count}), separateMinutesDecision: Type.Boolean({description: 'Bật thì người lập biên bản không quyết định được trong cùng vòng. Mặc định tắt'}), publishedAt: Time, by: Type.Union([Ref, Type.Null()], {description: 'Người ban hành. Chuyên gia luôn nhận null'})});

export const RULES = routes({
  getRules: {...get, path: '/rules', summary: 'Bộ quy tắc đang dùng', access: 'rules.read', response: Rules},
  listRules: {...get, path: '/rules/history', summary: 'Các bộ quy tắc đã ban hành', access: 'rules.read', query: obj(paging), response: pageOf(Rules)},
  publishRules: {...make, path: '/rules', summary: 'Ban hành bộ mới; tổng trọng số phải bằng 100', access: 'rules.publish', body: obj({basedOn: Type.Integer({minimum: 1, description: 'Số của bộ đang xem; đã có bộ mới hơn thì 409'}), criteria: Type.Array(Criterion, {minItems: 1, maxItems: 20}), minReviews: Type.Integer({minimum: 1, maximum: 10}), separateMinutesDecision: Type.Boolean(), sla: Rules.properties.sla}), response: Rules},
  getSummary: {...get, path: '/reports/summary', summary: 'Chỉ số điều hành theo kỳ', access: 'report.read', query: obj({from: opt(Type.String({format: 'date'})), to: opt(Type.String({format: 'date'})), unitId: opt(Uuid)}), response: obj({from: orNull(Type.String()), to: orNull(Type.String()), indicators: Type.Array(obj({id: Type.String(), group: Type.String(), label: Type.String(), value: orNull(Type.Number()), base: orNull(Type.Number()), unit: Type.String()}))})},
});
