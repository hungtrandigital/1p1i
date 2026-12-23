/* Gợi ý tên đăng nhập: số điện thoại trước vì người ít dùng web nhớ được. */
export const loginFor = (e: {phone: string | null; email: string | null}) => e.phone ?? e.email ?? '';
export const inviteText = (x: {name: string; address: string; login: string; password: string; help: string | null}) => `Kính gửi ${x.name},

Ban tổ chức trân trọng gửi Quý chuyên gia tài khoản để chấm hồ sơ sáng kiến.

Trang đăng nhập: ${x.address}
Tên đăng nhập: ${x.login}
Mật khẩu: ${x.password}

Quý chuyên gia mở trang, nhập tên đăng nhập và mật khẩu ở trên là thấy hồ sơ được giao, không phải đăng ký. Dùng điện thoại hay máy tính đều được. Xin giữ riêng tin nhắn này. Nếu quên mật khẩu hoặc cần giúp, xin ${x.help ? 'liên hệ ' + x.help : 'trả lời tin nhắn này'}.

Trân trọng cảm ơn.`;
