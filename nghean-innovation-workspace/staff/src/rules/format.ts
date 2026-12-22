const DAY = 864e5, zone = 'Asia/Ho_Chi_Minh';
export const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', {timeZone: zone});
export const moment = (iso: string) => new Date(iso).toLocaleString('vi-VN', {timeZone: zone, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
export const num = (n: number, digits = 1) => n.toLocaleString('vi-VN', {maximumFractionDigits: digits});
export const size = (bytes: number) => bytes < 1024 * 1024 ? num(Math.max(1, bytes / 1024), 0) + ' KB' : num(bytes / 1024 / 1024) + ' MB';
/* overdue do máy chủ tính; ở đây chỉ đếm ngày để hiện chữ. */
export function due(at: string | null, overdue: boolean, now = Date.now()) {
  if (!at) return null;
  const left = (Date.parse(at) - now) / DAY;
  return overdue ? {late: true, text: `Quá hạn ${Math.max(1, Math.floor(-left))} ngày`} : {late: false, text: left < 1 ? 'Còn dưới 1 ngày' : `Còn ${Math.floor(left)} ngày`};
}
