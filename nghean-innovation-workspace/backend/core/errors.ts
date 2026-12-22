import {ERRORS, type ErrorCode} from '../contracts/errors.ts';
type Extra = {fields?: {path: string; code: string}[]; currentVersion?: number};
export const fails = (path: string, code: string) => new Problem('rule_failed', {fields: [{path, code}]});
/* Lỗi có chủ ý, trả nguyên cho người gọi. Mọi lỗi khác thành `internal` và chỉ chi tiết trong log. */
export class Problem extends Error {
  readonly code: ErrorCode; readonly extra: Extra;
  /* true: vẫn ghi những gì đã làm trong giao dịch rồi mới trả lỗi, ví dụ đếm lần đăng nhập sai. */
  keep = false;
  constructor(code: ErrorCode, extra: Extra = {}) { super(code); this.code = code; this.extra = extra; }
  get status(): number { return ERRORS[this.code][0]; }
  body(requestId: string) { return {code: this.code, message: ERRORS[this.code][1] as string, requestId, ...this.extra}; }
}
