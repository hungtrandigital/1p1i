import type {Schemas} from '../api/client.ts';
import {CASE_FIELDS, DIMENSIONS, OUTCOMES} from '../../../backend/contracts/catalog.ts';
import {PERMISSIONS} from '../../../backend/contracts/permissions.ts';
import {ASSIGNMENT_STATES, CASE_STATES, ROUND_STATES} from '../../../backend/contracts/states.ts';

export type CaseDetail = Schemas['CaseDetail']; export type CaseCard = Schemas['CaseCard']; export type Round = Schemas['Round'];
export type Status = CaseDetail['status'];
export type Tone = 'blue' | 'amber' | 'violet' | 'green' | 'red' | 'gray';
export const STATUS = CASE_STATES, ROUND = ROUND_STATES, OUTCOME = OUTCOMES, FIELDS = CASE_FIELDS, DIMS = DIMENSIONS;
export const TONE: Record<Status, Tone> = {draft: 'gray', received: 'blue', review: 'blue', supplement: 'amber', eligible: 'blue', evaluating: 'violet', decided: 'green', followup: 'green', closed: 'gray'};
export const OUTCOME_TONE: Record<keyof typeof OUTCOMES, Tone> = {approved: 'green', improve: 'amber', rejected: 'red'};
export const ASSIGNED: Record<keyof typeof ASSIGNMENT_STATES, [string, Tone]> = {pending: [ASSIGNMENT_STATES.pending, 'amber'], accepted: [ASSIGNMENT_STATES.accepted, 'blue'], submitted: [ASSIGNMENT_STATES.submitted, 'green'], recused: [ASSIGNMENT_STATES.recused, 'gray'], withdrawn: [ASSIGNMENT_STATES.withdrawn, 'gray']};
export const LISTED = (Object.keys(CASE_STATES) as Status[]).filter((s): s is Exclude<Status, 'draft'> => s !== 'draft');
/* Bước đang được xử lý, để đếm "Đang xử lý". */
export const OPEN: Status[] = ['received', 'review', 'supplement', 'eligible', 'evaluating'];
export const label = (id: string) => (FIELDS as Record<string, {label: string}>)[id]?.label ?? id;
export const FIELD_LABELS = Object.fromEntries(Object.entries(FIELDS).map(([k, f]) => [k, f.label as string]));
export const actionLabel = (code: string) => (PERMISSIONS as Record<string, {label: string}>)[code]?.label ?? code;

export type Step = {key: Status; label: string; state: 'done' | 'now' | 'next' | 'skipped'};
export function steps(c: Pick<CaseDetail, 'status' | 'classes' | 'round' | 'decision'>): Step[] {
  const order: Status[] = ['received', 'review', 'eligible', 'evaluating', 'decided', 'followup', 'closed'], at = order.indexOf(c.status === 'supplement' ? 'review' : c.status);
  /* Hồ sơ có thể kết thúc giữa chừng: chỉ đánh dấu bước còn dấu vết trong dữ liệu. */
  const passed: Partial<Record<Status, boolean>> = {received: true, review: !!c.classes, eligible: !!c.round, evaluating: !!c.round, decided: !!c.decision};
  return order.map((key, i) => ({key, label: key === 'review' && c.status === 'supplement' ? STATUS.supplement : STATUS[key], state: i === at ? 'now' : i > at ? 'next' : c.status !== 'closed' || passed[key] ? 'done' : 'skipped'}));
}

/* Việc tiếp theo của người đang xem ở một dòng danh sách. "Đang thẩm định" chưa biết được đã có biên bản hay chưa, vì danh sách của máy chủ chưa có thông tin đó. */
export function todo(status: Status, can: (action: string) => boolean, source?: CaseCard['source']): string {
  if (status === 'supplement') return source === 'direct' && can('case.add_direct_version') ? 'Nhập bản bổ sung' : '';
  if (status === 'evaluating') return can('minutes.create') ? can('decision.create') ? 'Theo dõi phiếu, lập biên bản, quyết định' : 'Theo dõi phiếu, lập biên bản' : can('decision.create') ? 'Quyết định khi có biên bản' : '';
  const next: Partial<Record<Status, [string, string]>> = {received: ['case.start_review', 'Bắt đầu rà soát'], review: ['case.mark_eligible', 'Rà soát, phân loại'], eligible: ['assignment.create', 'Phân công chuyên gia'], decided: ['follow.start', 'Chuyển bước sau kết quả']};
  const [action, text] = next[status] ?? ['', '']; return action && can(action) ? text : '';
}

/* Các bước mà tài khoản này có phần việc, không phải danh sách việc đang chờ đúng người đó: danh sách của máy chủ chưa đủ thông tin để nói chắc. */
export const mine = (can: (action: string) => boolean): Status[] => LISTED.filter(s => todo(s, can));

/* Phân công còn hiệu lực, và còn thiếu bao nhiêu phiếu. */
export const active = (r: Round) => r.assignments.filter(a => !['recused', 'withdrawn'].includes(a.state) && !a.excluded);
export const submitted = (r: Round) => active(r).filter(a => a.state === 'submitted');
export const ready = (r: Round) => submitted(r).length >= r.minReviews && submitted(r).length === active(r).length;

export function message(c: CaseDetail, round: Round | null, lastReturn: string | null = null): string {
  switch (c.status) {
    case 'received': return 'Hồ sơ đã được ghi nhận, chờ rà soát. Tiếp nhận không đồng nghĩa với được công nhận.';
    case 'review': return c.missing.length ? 'Thiếu thông tin bắt buộc: ' + c.missing.map(label).join(', ') + '.' : c.classes ? 'Hồ sơ đủ thông tin và đã phân loại.' : 'Hồ sơ đủ thông tin bắt buộc. Cần phân loại trước khi xác nhận đủ điều kiện.';
    case 'supplement': return 'Đang chờ tác giả bổ sung' + (c.supplement?.message ? ': ' + c.supplement.message : '.');
    case 'eligible': return 'Hồ sơ đủ điều kiện. Bước tiếp theo là chọn chuyên gia ở mục Thẩm định.';
    case 'evaluating':
      if (c.round?.state === 'minuted') return 'Đã có biên bản, chờ người có thẩm quyền quyết định.';
      if (!round) return 'Hồ sơ đang được chuyên gia chấm.';
      if (lastReturn) return 'Biên bản bị trả lại: ' + lastReturn;
      return ready(round) ? 'Đã đủ phiếu đánh giá, có thể lập biên bản.' : `Đã nhận ${submitted(round).length}/${Math.max(active(round).length, round.minReviews)} phiếu đánh giá.` + (active(round).length < round.minReviews ? ` Cần phân công thêm để đủ ${round.minReviews} chuyên gia.` : '');
    case 'decided': return c.decision ? 'Kết quả thẩm định: ' + OUTCOME[c.decision.outcome] + '.' : 'Hồ sơ đã có kết quả.';
    case 'followup': return 'Theo dõi hỗ trợ, thử nghiệm và chuyển giao.';
    case 'closed': return c.closing ? {done: 'Đã kết thúc', withdrawn: 'Tác giả rút hồ sơ', author_left: 'Tác giả đã xóa tài khoản, nội dung hồ sơ không còn'}[c.closing.kind] + (c.closing.reason ? ': ' + c.closing.reason : '.') : 'Hồ sơ đã kết thúc.';
    default: return '';
  }
}
/* Chỗ cần làm ở bước hiện tại, để ô hướng dẫn dẫn thẳng tới. Chỉ dựa vào lệnh máy chủ cho phép. */
export function goal(c: CaseDetail, r: Round | null): {tab: Tab; id: string; label: string} | null {
  if (c.status === 'review' && !c.missing.length && !c.classes && c.actions.includes('case.classify')) return {tab: 'classify', id: 'do-classify', label: 'Đến phần phân loại'};
  if (r?.actions.includes('decision.create')) return {tab: 'evaluate', id: 'do-decide', label: 'Đến phần quyết định'};
  if (r?.actions.includes('minutes.create') && ready(r)) return {tab: 'evaluate', id: 'do-minutes', label: 'Đến phần lập biên bản'};
  if (c.actions.includes('assignment.create') && (c.status === 'eligible' || (r?.actions.includes('assignment.create') && active(r).length < r.minReviews))) return {tab: 'evaluate', id: 'do-assign', label: 'Đến phần phân công'};
  return null;
}
export type Tab = 'dossier' | 'classify' | 'evaluate' | 'result' | 'history';
export const firstTab = (c: CaseDetail): Tab => c.status === 'review' ? c.missing.length ? 'dossier' : 'classify' : c.status === 'eligible' || c.status === 'evaluating' ? 'evaluate' : ['decided', 'followup'].includes(c.status) || c.decision ? 'result' : 'dossier';
