import {Type} from 'typebox';
/* Mã lỗi và HTTP tương ứng. Giao diện rẽ nhánh theo mã; câu chữ ở đây là câu mặc định. */
export const ERRORS = {
  invalid_request: [400, 'Dữ liệu gửi lên chưa đúng.'],
  cursor_invalid: [400, 'Vị trí trang không còn dùng được. Tải lại danh sách từ đầu.'],
  idempotency_required: [400, 'Thiếu Idempotency-Key.'],
  token_invalid: [400, 'Liên kết không đúng hoặc đã hết hạn.'],
  unauthenticated: [401, 'Bạn cần đăng nhập.'],
  /* Chỉ trả cho người đang giữ phiên của tài khoản đó hoặc vừa nhập đúng mật khẩu. */
  account_suspended: [401, 'Tài khoản này đang bị khóa. Liên hệ cán bộ phụ trách.'],
  forbidden: [403, 'Tài khoản này không có quyền thực hiện thao tác.'],
  mfa_required: [403, 'Bạn cần xác nhận đăng nhập hai lớp.'],
  origin_refused: [403, 'Yêu cầu không đến từ trang này.'],
  own_case: [403, 'Hồ sơ này của bạn hoặc của nhóm bạn nên người khác phải xử lý.'],
  not_found: [404, 'Không tìm thấy.'],
  account_changed: [409, 'Trình duyệt đã chuyển sang tài khoản khác. Tải lại trang rồi làm tiếp.'],
  version_conflict: [409, 'Mục này vừa được người khác thay đổi. Xem bản mới rồi làm lại.'],
  state_conflict: [409, 'Mục này không còn ở bước phù hợp với thao tác.'],
  duplicate: [409, 'Đã có mục trùng.'],
  idempotency_in_progress: [409, 'Yêu cầu trước đang được xử lý.'],
  too_large: [413, 'Nội dung gửi lên quá lớn.'],
  unsupported_type: [415, 'Không nhận loại nội dung này.'],
  wrong_host: [421, 'Địa chỉ này không được phục vụ.'],
  rule_failed: [422, 'Chưa đủ điều kiện để thực hiện.'],
  idempotency_mismatch: [422, 'Idempotency-Key đã dùng cho một yêu cầu khác.'],
  too_many: [429, 'Thao tác quá nhanh. Thử lại sau.'],
  internal: [500, 'Máy chủ gặp lỗi.'],
  not_implemented: [501, 'Chức năng này chưa có.'],
  unavailable: [503, 'Máy chủ tạm thời chưa sẵn sàng.'],
} as const satisfies Record<string, readonly [number, string]>;
export type ErrorCode = keyof typeof ERRORS;

export const FieldError = Type.Object({path: Type.String(), code: Type.String()}, {additionalProperties: false});
export const ErrorBody = Type.Object({
  code: Type.Enum(Object.keys(ERRORS) as ErrorCode[]), message: Type.String(), requestId: Type.String(),
  fields: Type.Optional(Type.Array(FieldError)), currentVersion: Type.Optional(Type.Integer()),
}, {additionalProperties: false});
