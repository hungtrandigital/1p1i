/* Địa chỉ trang mà thư dẫn tới; giao diện phải mở được đúng các địa chỉ này. Mã nằm sau dấu # nên trình duyệt không gửi nó cho máy chủ, proxy hay trang khác. */
export const LINKS = {
  portal: {login: '/#login', notices: '/#notifications', verifyEmail: '/#verify-email/', resetPassword: '/#reset-password/', memberInvite: '/#member-invite/'},
  staff: {login: '/#login', notices: '/#notifications', invite: '/#invite/', resetPassword: '/#reset-password/'},
} as const;
