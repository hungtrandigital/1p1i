import type {ApiError, ErrorCode} from '../api/client.ts';
import {plain, same, type Pending, type Seen, type Values} from './drafts.ts';

/* Mã lỗi mà lệnh có thể đã chạy xong hoặc đang chạy: giữ nguyên lần gửi để thử lại. Mọi mã khác nghĩa là lệnh chắc chắn chưa chạy. */
const UNSURE: ErrorCode[] = ['offline', 'internal', 'unavailable', 'idempotency_in_progress', 'too_many', 'unauthenticated', 'mfa_required', 'account_changed'];
export const unsure = (code: ErrorCode) => UNSURE.includes(code);
/* Bấm lại mà không sửa gì thì gửi đúng khóa và version cũ; đã sửa chữ thì là lần gửi mới. */
/* Chữ gõ lúc phần cần đọc chưa hiện thì lấy phần đang hiện. Đã đọc bản nào rồi thì giữ đúng bản đó, để máy chủ báo nếu đã đổi. */
export const signOn = (typed: Seen | undefined, shown: Seen): Seen => !typed ? shown : typed.basis?.length ? typed : {...typed, basis: shown.basis};
export const prepare = (last: Pending | null, values: Values, at: Seen, newKey: () => string): Pending =>
  last && same(last.values, values) ? last : {key: newKey(), values: {...values}, at: {...at}};

export type Rule = {required?: boolean; min?: number; max?: number; int?: [number, number]; like?: 'email' | 'phone'};
const MESSAGE: Record<string, string> = {
  required: 'Hãy điền mục này.', minLength: 'Cần viết rõ hơn, ít nhất 10 ký tự.', maxLength: 'Nội dung quá dài.', format: 'Chưa đúng định dạng.', enum: 'Hãy chọn một mục.', pattern: 'Hãy điền mục này, có ít nhất một chữ hoặc số.', unchanged: 'Nội dung chưa có thay đổi nào.',
  too_few: 'Chưa đủ số lượng tối thiểu.', not_available: 'Lựa chọn này không còn dùng được. Hãy chọn lại.', closed: 'Bài toán này không còn nhận hồ sơ.', empty: 'Tệp trống.', not_found: 'Không tìm thấy mục đã chọn.', minimum: 'Số quá nhỏ.', maximum: 'Số quá lớn.',
};
/* Ô một dòng: chữ dán từ bảng tính hay Word hay kèm tab, xuống dòng và ký tự vô hình mà máy chủ không nhận. Tab và xuống dòng thành dấu cách ngay khi dán. */
export const oneLine = (v: string) => v.replace(/[\p{Cc}\u2028\u2029]+/gu, ' ');
/* Ký tự vô hình thì bỏ hẳn, để không tách đôi một chữ. Chỉ bỏ lúc gửi: có bộ gõ tiếng Việt chèn tạm ký tự này khi đang gõ, bỏ sớm là mất chữ. */
export const visible = (v: string) => oneLine(v).replace(/\u2800/g, ' ').replace(/[\p{Cs}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, '').normalize('NFC');
/* Tên tệp được giữ biểu tượng ghép; chỉ bỏ ký tự đảo chiều, thứ làm .exe trông như .pdf. */
export const fileName = (v: string) => oneLine(v).replace(/[\p{Cs}\u202a-\u202e\u2066-\u2069]/gu, '').normalize('NFC');
export function check(rule: Rule, value: string): string | null {
  const v = plain(value);
  if (!v) return rule.required ? MESSAGE.required! : null;
  if (rule.min && v.length < rule.min) return `Cần viết rõ hơn, ít nhất ${rule.min} ký tự.`;
  if (rule.max && v.length > rule.max) return `Viết ngắn hơn, tối đa ${rule.max} ký tự.`;
  if (rule.int) { const [a, b] = rule.int, n = Number(v); if (!Number.isInteger(n) || n < a || n > b) return `Hãy nhập số từ ${a} đến ${b}.`; }
  if (rule.like === 'email' && !/^\S+@\S+\.\S+$/.test(v)) return 'Email chưa đúng, ví dụ ten@coquan.vn.';
  if (rule.like === 'phone' && (!/^[+\d][\d\s.()-]*$/.test(v) || v.replace(/\D/g, '').length < 8)) return 'Số điện thoại chưa đúng, ví dụ 0912 345 678.';
  return null;
}
/* Lỗi có nghĩa riêng, nói theo việc người dùng làm được tiếp theo. */
const GENERAL: Record<string, string> = {
  'actor:same_person': 'Quy tắc đang áp dụng không cho người lập biên bản quyết định cùng hồ sơ. Hãy nhờ cán bộ khác có quyền làm bước này.',
  'account:duplicate': 'Chuyên gia này đã có tài khoản. Chưa có mật khẩu để gửi thì hãy cấp lại mật khẩu.', 'email:duplicate': 'Email này đang thuộc một tài khoản khác.', 'email:required': 'Cần có email của chuyên gia trước.',
  'reviews:too_few': 'Chưa đủ phiếu đánh giá, hoặc còn chuyên gia chưa nộp phiếu.', 'classes:required': 'Hồ sơ chưa được phân loại.', 'content:unchanged': 'Nội dung chưa có thay đổi nào so với phiên bản trước.',
  'decision:not_approved': 'Chỉ ghi được khi kết quả là chấp thuận.', 'decision:rejected': 'Hồ sơ không được chấp thuận nên không chuyển theo dõi.', 'records:recognized': 'Hồ sơ đã có quyết định công nhận nên không mở lại được.',
};
/* Lỗi của một ô cần lời riêng. */
const FIELD: Record<string, string> = {'login:duplicate': 'Tên này đã có người dùng. Hãy chọn tên khác.', 'login:format': 'Dùng số điện thoại, email, hoặc tên ngắn không dấu, bắt đầu bằng chữ, từ 3 đến 30 ký tự.', 'login:minLength': 'Tên đăng nhập cần ít nhất 3 ký tự.', 'name:duplicate': 'Đã có chuyên gia trùng tên và đơn vị. Nếu là người khác, đánh dấu ô xác nhận ở cuối.'};
/* Tách lỗi máy chủ thành lỗi của từng ô và một câu chung. `names` là các ô đang hiện, `labels` để gọi tên mục hồ sơ. */
export function explain(e: ApiError, names: readonly string[] = [], labels: Record<string, string> = {}) {
  const fields: Record<string, string> = {}, rest: string[] = [];
  for (const f of e.fields) {
    const parts = f.path.split('/').filter(p => p && p !== 'body'), last = parts.at(-1) ?? '';
    /* Tìm từ cuối đường dẫn: body/author/email là ô email, không phải ô tác giả. Lỗi của cả thân yêu cầu tải lên là lỗi của tệp. */
    const name = parts.length ? parts.findLast(p => names.includes(p)) : names.includes('file') ? 'file' : undefined, special = GENERAL[parts[0] + ':' + f.code];
    if (special && !name) rest.push(special);
    else if (name) fields[name] ??= FIELD[name + ':' + f.code] ?? special ?? MESSAGE[f.code] ?? 'Mục này chưa hợp lệ.';
    else if (labels[last]) rest.push(`${labels[last]}: ${f.code === 'required' ? 'còn thiếu' : 'chưa hợp lệ'}.`);
  }
  const general = e.code === 'idempotency_mismatch' ? 'Lần gửi trước có thể đã được ghi nhận.' : rest.length ? [...new Set(rest)].join(' ') : Object.keys(fields).length ? 'Hãy xem lại các mục được đánh dấu.' : e.message;
  return {fields, general: general + (e.code === 'internal' && e.requestId ? ` Mã để báo lỗi: ${e.requestId}` : '')};
}
