import {api, session} from '../app.ts';
import type {ReactNode} from 'react';
import {ApiError, type Schemas} from '../api/client.ts';
import {day} from '../rules/format.ts';
import {unsure} from '../rules/submit.ts';
import {FOLLOW_TYPES, RECORD_TYPES} from '../../../backend/contracts/catalog.ts';
import {DIMS, OUTCOME, type CaseDetail, type Round} from '../rules/cases.ts';
import type {Command, Field, Option} from '../ui/form.tsx';
import {contentFields, contentOf} from './new-case.tsx';

type Outcome = Schemas['Minutes']['recommend']; type Classes = Schemas['Classes'];
export type Wiring = {changed(c: CaseDetail): Promise<unknown>; reload(): Promise<boolean>};
export const choices = (x: Record<string, string>): Option[] => Object.entries(x).map(([value, label]) => ({value, label}));
const words = {required: true, min: 10}, outcomes = choices(OUTCOME);
const area = (name: string, label: string, hint?: string): Field => ({name, label, kind: 'area', rule: words, hint});
/* null: chưa tải được, lệnh cần danh sách đó chưa cho gửi. */
export type Lookup = {handlers: Option[] | null; units: Option[] | null; handlersNote?: ReactNode; unitsNote?: ReactNode};

/* Mọi lệnh trên một hồ sơ. Lệnh nào hiện là do `actions` của máy chủ, không suy từ vai trò. */
export function caseCommands(c: CaseDetail, w: Wiring, look: Lookup) {
  const at = {id: c.id}, base = (action: string, title: string, submit: string) => ({id: c.id + ':' + action, scope: c.id, action, title, submit, version: c.version, done: w.changed, stale: w.reload});
  const x = {
    startReview: {...base('case.start_review', 'Bắt đầu rà soát', 'Bắt đầu rà soát'), said: 'Đã chuyển sang rà soát.', send: (_, {version, key}) => api.post('/cases/{id}/start-review', {params: at, body: {version}, key})},
    markEligible: {...base('case.mark_eligible', 'Xác nhận đủ điều kiện', 'Xác nhận đủ điều kiện'), said: 'Hồ sơ đủ điều kiện đánh giá.', send: (_, {version, key}) => api.post('/cases/{id}/mark-eligible', {params: at, body: {version}, key})},
    classify: {...base('case.classify', 'Phân loại', c.classes ? 'Cập nhật phân loại' : 'Xác nhận phân loại'), said: 'Đã lưu phân loại.', initial: c.classes ?? {},
      fields: Object.entries(DIMS).map(([name, d]) => ({name, label: d.label, kind: 'select' as const, blank: 'Chọn', options: choices(d.items), rule: {required: true}})), send: (v, {version, key}) => api.post('/cases/{id}/classify', {params: at, body: {version, classes: v as Classes}, key})},
    setHandler: {...base('case.set_handler', 'Giao cán bộ phụ trách', 'Lưu'), said: 'Đã cập nhật người phụ trách.', blocked: !look.handlers, note: look.handlersNote, initial: {handlerId: c.handler?.id ?? '', urgent: c.urgent ? 'yes' : ''},
      fields: [{name: 'handlerId', label: 'Cán bộ phụ trách', kind: 'select', blank: 'Chưa giao', options: [...(look.handlers ?? []), ...(c.handler && !look.handlers?.some(h => h.value === c.handler!.id) ? [{value: c.handler.id, label: c.handler.name}] : [])]}, {name: 'urgent', label: 'Mức ưu tiên', kind: 'select', blank: 'Bình thường', options: [{value: 'yes', label: 'Ưu tiên'}]}], send: (v, {version, key}) => api.post('/cases/{id}/set-handler', {params: at, body: {version, handlerId: v.handlerId || null, urgent: v.urgent === 'yes'}, key})},
    extendDue: {...base('case.extend_due', 'Gia hạn bước hiện tại', 'Gia hạn'), said: 'Đã gia hạn.', seen: {value: c.dueAt, note: c.dueAt ? `Hạn của bước này vừa đổi thành ${day(c.dueAt)}, người khác có thể đã gia hạn.` : 'Bước này không còn đặt hạn.'}, initial: {days: '3'}, fields: [{name: 'days', label: 'Thêm số ngày', kind: 'number', rule: {required: true, int: [1, 30]}}, area('reason', 'Lý do')], send: (v, {version, key}) => api.post('/cases/{id}/extend-due', {params: at, body: {version, days: Number(v.days), reason: v.reason!}, key})},
    requestSupplement: {...base('case.request_supplement', 'Yêu cầu bổ sung', 'Gửi yêu cầu'), said: 'Đã gửi yêu cầu bổ sung.', fields: [area('message', 'Nội dung tác giả cần bổ sung', (c.status === 'evaluating' ? 'Vòng thẩm định hiện tại sẽ dừng; hồ sơ được phân công lại sau khi bổ sung. ' : '') + (c.source === 'direct' ? 'Hồ sơ nộp trực tiếp: hãy tự báo cho tác giả.' : 'Tác giả sẽ thấy nội dung này trên cổng.'))], send: (v, {version, key}) => api.post('/cases/{id}/request-supplement', {params: at, body: {version, message: v.message!}, key})},
    addVersion: {...base('case.add_direct_version', 'Nhập bản bổ sung', 'Lưu bản bổ sung'), said: 'Đã lưu bản bổ sung.', initial: c.content ?? {}, fields: contentFields(), send: (v, {version, key}) => api.post('/cases/{id}/versions', {params: at, body: {version, content: contentOf(v)}, key})},
    close: {...base('case.close', 'Kết thúc hồ sơ', 'Kết thúc hồ sơ'), said: 'Đã kết thúc hồ sơ.', note: c.erased ? 'Nội dung hồ sơ đã được xóa nên không ghi thêm lý do.' : undefined, fields: c.erased ? [] : [area('reason', 'Lý do', c.status === 'evaluating' ? 'Phân công chưa nộp phiếu sẽ bị thu hồi.' : undefined)], send: (v, {version, key}) => api.post('/cases/{id}/close', {params: at, body: {version, reason: v.reason ?? null}, key})},
    reopen: {...base('case.reopen', 'Mở lại hồ sơ', 'Mở lại'), said: 'Đã mở lại hồ sơ để rà soát.', fields: [area('reason', 'Lý do')], send: (v, {version, key}) => api.post('/cases/{id}/reopen', {params: at, body: {version, reason: v.reason!}, key})},
    startFollow: {...base('follow.start', 'Chuyển theo dõi', 'Chuyển theo dõi'), said: 'Đã chuyển sang theo dõi.', fields: [area('plan', 'Kế hoạch theo dõi, hỗ trợ')], send: (v, {version, key}) => api.post('/cases/{id}/start-followup', {params: at, body: {version, plan: v.plan!}, key})},
    addFollow: {...base('follow.add', 'Cập nhật theo dõi', 'Lưu cập nhật'), said: 'Đã lưu cập nhật.', fields: [{name: 'type', label: 'Kết quả', kind: 'select', blank: 'Chọn', options: choices(FOLLOW_TYPES), rule: {required: true}}, area('note', 'Nội dung')], send: (v, {version, key}) => api.post('/cases/{id}/followups', {params: at, body: {version, type: v.type as keyof typeof FOLLOW_TYPES, note: v.note!}, key})},
    addRecord: {...base('record.add', 'Thêm bản ghi liên quan', 'Lưu bản ghi'), said: 'Đã lưu bản ghi.', fields: [{name: 'type', label: 'Loại', kind: 'select', blank: 'Chọn loại', options: choices(RECORD_TYPES), rule: {required: true}}, ...recordFields], send: (v, {version, key}) => api.post('/cases/{id}/records', {params: at, body: {version, type: v.type as keyof typeof RECORD_TYPES, ref: v.ref!, date: v.date!, note: v.note ?? '', replacesId: null}, key})},
    addRecognition: {...base('record.add_recognition', 'Ghi quyết định công nhận', 'Lưu quyết định công nhận'), said: 'Đã lưu quyết định công nhận.', fields: recordFields, send: (v, {version, key}) => api.post('/cases/{id}/recognition', {params: at, body: {version, ref: v.ref!, date: v.date!, note: v.note ?? '', replacesId: null}, key})},
  } satisfies Record<string, Command<CaseDetail>>;
  /* Người chuyển có thể không còn xem được hồ sơ, nên máy chủ chỉ trả mã và trang phải tải lại mới biết. */
  const transferUnit: Command<{id: string}> = {...base('case.transfer_unit', 'Chuyển đơn vị quản lý', 'Chuyển đơn vị'), said: 'Đã chuyển đơn vị quản lý.', blocked: !look.units, note: look.unitsNote, fields: [{name: 'unitId', label: 'Đơn vị nhận', kind: 'select', blank: 'Chọn đơn vị', options: look.units?.filter(u => u.value !== c.unit.id), rule: {required: true}, hint: 'Sau khi chuyển, bạn có thể không còn xem được hồ sơ này.'}, area('reason', 'Lý do')], send: (v, {version, key}) => api.post('/cases/{id}/transfer-unit', {params: at, body: {version, unitId: v.unitId!, reason: v.reason!}, key}), done: w.reload};
  return {...x as Record<keyof typeof x, Command<CaseDetail>>, transferUnit};
}
const recordFields: Field[] = [{name: 'ref', label: 'Số hoặc mã đối chiếu', rule: {required: true, max: 100}}, {name: 'date', label: 'Ngày văn bản', kind: 'date', rule: {required: true}}, {name: 'note', label: 'Ghi chú, liên kết chứng cứ', kind: 'area'}];

/* Tệp đã lên máy chủ rồi thì lần gửi lại dùng tiếp, không tải lên bản thứ hai. */
const sentFiles = new WeakMap<File, Schemas['FileInfo'] & {caseId: string}>();
/* Hủy rồi chọn lại đúng tệp đó thì dùng khóa cũ: nếu máy chủ đã kịp nhận thì trả lại tệp cũ, không thành hai bản. */
const uploadKeys = new Map<string, string>();
async function sendFile(caseId: string, file: File, on: string, signal: AbortSignal) {
  const old = sentFiles.get(file); if (old?.caseId === caseId) return old;
  const id = [session.account, on, file.name, file.size, file.lastModified].join('|'), key = uploadKeys.get(id) ?? crypto.randomUUID(); uploadKeys.set(id, key);
  try { const f = {...await api.upload(caseId, file, key, signal), caseId}; sentFiles.set(file, f); return f; }
  catch (e) { if (e instanceof ApiError && !unsure(e.code)) uploadKeys.delete(id); throw e; }
}
/* Lệnh của vòng thẩm định dùng version của vòng, nên ghi chú hay đổi người phụ trách không làm hỏng việc đang gõ. */
export function roundCommands(c: CaseDetail, r: Round, w: {reload(): Promise<boolean>}, who = '', /* Biên bản và các phiếu đang hiện trên trang; null là chưa tải được đúng bản của vòng này, nên chưa cho ký. */ seen: {minutes: string | null; reviews: string[] | null} = {minutes: null, reviews: null}) {
  /* Mỗi bước tự xác nhận bằng tên mình, kể cả khi một người làm cả hai bước. */
  const sign = (what: string): Field => ({name: 'signed', label: `Tôi, ${who}, xác nhận ${what}`, kind: 'agree', rule: {required: true}});
  const at = {id: r.id}, base = (action: string, title: string, submit: string, on = r.id) => ({id: on + ':' + action, scope: c.id, action, title, submit, version: r.version, done: w.reload, stale: w.reload});
  const onMinutes = {blocked: !seen.minutes, basis: seen.minutes ? [seen.minutes] : []};
  return {
    minutes: {...base('minutes.create', 'Lập biên bản thẩm định', 'Lập biên bản, trình quyết định'), said: 'Đã lập biên bản.', blocked: !seen.reviews, basis: seen.reviews ?? [], staleNote: 'Xem lại các phiếu đánh giá trước khi lập biên bản, vì phiếu có thể đã đổi.', fields: [area('summary', 'Tổng hợp ý kiến', 'Điểm thống nhất, điểm còn khác nhau và điều kiện kèm theo.'), {name: 'recommend', label: 'Đề xuất kết quả', kind: 'select', blank: 'Chọn đề xuất', options: outcomes, rule: {required: true}}, sign('biên bản này')], send: (v, {version, basis, key}) => api.post('/rounds/{id}/minutes', {params: at, body: {version, reviewIds: basis, summary: v.summary!, recommend: v.recommend as Outcome}, key})} as Command<Round>,
    returnMinutes: {...base('minutes.return', 'Trả lại biên bản', 'Trả lại'), said: 'Đã trả lại biên bản.', ...onMinutes, staleNote: 'Xem lại biên bản trước khi trả lại, vì biên bản có thể đã đổi.', fields: [area('reason', 'Lý do trả lại')], send: (v, {version, basis, key}) => api.post('/rounds/{id}/return-minutes', {params: at, body: {version, minutesId: basis[0]!, reason: v.reason!}, key})} as Command<Round>,
    decide: {...base('decision.create', 'Quyết định kết quả thẩm định', 'Ghi nhận kết quả'), said: 'Đã ghi nhận kết quả.', ...onMinutes, staleNote: 'Xem lại biên bản trước khi quyết định, vì biên bản có thể đã đổi.', fields: [{name: 'outcome', label: 'Kết quả', kind: 'select', blank: 'Chọn kết quả', options: outcomes, rule: {required: true}}, area('reason', 'Căn cứ quyết định', 'Chỉ cán bộ thấy.'), {name: 'ref', label: 'Số văn bản', rule: {max: 100}}, {name: 'authorNote', label: 'Lời nhắn cho tác giả', kind: 'area', hint: 'Tác giả thấy lời nhắn này cùng kết quả ngay sau khi ghi nhận.'}, sign('quyết định này')], send: (v, {version, basis, key}) => api.post('/rounds/{id}/decision', {params: at, body: {version, minutesId: basis[0]!, outcome: v.outcome as Outcome, reason: v.reason!, ref: v.ref ?? '', authorNote: v.authorNote ?? ''}, key})} as Command<Round>,
    correct: {...base('decision.correct', 'Đính chính quyết định', 'Lưu đính chính'), said: 'Đã lưu đính chính.', initial: {ref: r.decision?.ref ?? '', reason: r.decision?.reason ?? '', authorNote: r.decision?.authorNote ?? ''}, fields: [{name: 'ref', label: 'Số văn bản', rule: {max: 100}}, area('reason', 'Căn cứ quyết định', 'Kết quả giữ nguyên. Muốn đổi kết quả thì mở lại hồ sơ.'), {name: 'authorNote', label: 'Lời nhắn cho tác giả', kind: 'area'}], send: (v, {version, key}) => api.post('/rounds/{id}/correct-decision', {params: at, body: {version, ref: v.ref ?? '', reason: v.reason!, authorNote: v.authorNote ?? ''}, key})} as Command<Round>,
    withdraw: (id: string, name: string): Command<Round> => ({...base('assignment.withdraw', 'Thu hồi phân công', 'Thu hồi', id), said: 'Đã thu hồi phân công.', fields: [area('reason', 'Lý do thu hồi: ' + name)], send: (v, {version, key}) => api.post('/assignments/{id}/withdraw', {params: {id}, body: {version, reason: v.reason!}, key})}),
    exclude: (id: string, name: string): Command<Round> => ({...base('review.exclude', 'Loại phiếu vì xung đột lợi ích', 'Loại phiếu', id), said: 'Đã loại phiếu.', fields: [area('reason', 'Lý do loại phiếu của ' + name, 'Phiếu vẫn được lưu nhưng không tính vào kết quả. Người này không được phân công lại cho hồ sơ.')], send: (v, {version, key}) => api.post('/reviews/{id}/exclude', {params: {id}, body: {version, reason: v.reason!}, key})}),
    /* Hai lệnh, mỗi lệnh một khóa cùng gốc: đứt mạng giữa chừng rồi gửi lại thì tệp không bị tải lên hai lần. */
    paper: (id: string, name: string): Command<Round> => ({...base('assignment.attach_paper', 'Đính kèm phiếu giấy', 'Lưu phiếu giấy', id), said: 'Đã lưu phiếu giấy.', file: {label: 'Bản quét phiếu của ' + name, accept: '.pdf,.jpg,.jpeg,.png', hint: 'PDF hoặc ảnh, tối đa 20 MB. Phiếu giấy tính vào số phiếu tối thiểu, không tính vào điểm trung bình.'},
      fields: [{name: 'recommend', label: 'Khuyến nghị trên phiếu', kind: 'select', blank: 'Không ghi rõ', options: outcomes}, {name: 'signed', label: 'Phiếu có chữ ký và cam kết không xung đột lợi ích', kind: 'agree', rule: {required: true}}],
      send: async (v, {version, key, file, signal, stoppable}) => { stoppable(true); const f = await sendFile(c.id, file!, id, signal); signal.throwIfAborted(); stoppable(false); return api.post('/assignments/{id}/paper-review', {params: {id}, body: {version, fileId: f.id, recommend: (v.recommend || null) as Outcome | null, conflictStatementSigned: true}, key: key + '-phieu'}); }}),
  };
}
export function assignCommand(c: CaseDetail, r: Round | null, experts: Option[], w: {reload(): Promise<boolean>}): Command<Round> {
  return {id: c.id + ':assignment.create', scope: c.id, action: 'assignment.create', title: 'Phân công chuyên gia', submit: 'Phân công', said: 'Đã phân công.', version: c.version, round: r?.version ?? null,
    fields: [{name: 'expertIds', label: r ? 'Phân công thêm' : 'Chọn chuyên gia', kind: 'checks', options: experts, rule: {required: true}, empty: 'Không còn chuyên gia nào phân công được cho hồ sơ này.', hint: 'Người đúng lĩnh vực và đang ít việc được xếp trước. Chuyên gia chấm độc lập, không thấy phiếu của nhau.'}],
    send: (v, {version, round, key}) => api.post('/cases/{id}/assignments', {params: {id: c.id}, body: {version, roundVersion: round, expertIds: v.expertIds!.split(',')}, key}), done: w.reload, stale: w.reload};
}
