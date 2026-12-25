/* "Lượt hỏi" của trợ lý trên /version3/: bản minh họa cho cách chia lượt dùng AI, không trừ tiền thật và không gọi máy chủ.
   Tách hẳn khỏi ví "điểm" của cổng (máy chủ giữ, app.js hiển thị): hai thứ chưa nối với nhau.
   Mỗi tài khoản một khóa trong localStorage của máy này (iw-v3-luot:<mã tài khoản>): {start, used, paid}.
   Lượt miễn phí tính theo một khoảng thời gian bắt đầu từ lượt đầu tiên; hết khoảng thì có lại đủ. Lượt nạp thêm dùng sau lượt miễn phí và không mất khi sang khoảng mới. */
const V3Allowance = (() => {
'use strict';
const FREE = 20, HOURS = 5, LOW = 3, PAID_MAX = 5000;
const TIERS = [{price: '9.000đ', turns: 30}, {price: '19.000đ', turns: 70}, {price: '49.000đ', turns: 200}];
const KEY = 'iw-v3-luot:', WINDOW = HOURS * 3600 * 1000;
const whole = (n, max) => Number.isInteger(n) && n >= 0 ? Math.min(n, max) : 0;
function open(storage, account) {
  const key = typeof account === 'string' && /^[\w-]{1,80}$/.test(account) ? KEY + account : '';
  let start = 0, used = 0, paid = 0;
  if (key) {
    let d = null; try { d = JSON.parse(storage.getItem(key)); } catch (e) { d = null; }
    if (d && typeof d === 'object' && !Array.isArray(d)) { used = whole(d.used, FREE); paid = whole(d.paid, PAID_MAX); start = used && Number.isFinite(d.start) && d.start > 0 ? d.start : 0; if (!start) used = 0; }
  }
  const save = () => { if (key) try { storage.setItem(key, JSON.stringify({start, used, paid})); } catch (e) { } };
  // Khoảng thời gian đã qua (hoặc đồng hồ bị chỉnh lùi quá một khoảng) thì lượt miễn phí có lại đủ.
  const roll = now => { if (start && (now >= start + WINDOW || now < start - WINDOW)) { start = 0; used = 0; save(); } };
  return {
    /* left: tổng lượt còn dùng được; free, paid: từng loại; back: lúc lượt miễn phí có lại (0 nếu chưa dùng lượt nào trong khoảng này). */
    look(now) { roll(now); return {left: FREE - used + paid, free: FREE - used, paid, back: start ? start + WINDOW : 0, low: FREE - used + paid <= LOW}; },
    spend(now) { roll(now); if (used < FREE) { if (!start) start = now; used++; } else if (paid > 0) paid--; else return false; save(); return true; },
    topUp(k) { const t = TIERS[k]; if (!t) return 0; paid = Math.min(paid + t.turns, PAID_MAX); save(); return t.turns; }
  };
}
const clock = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
/* Một dòng cho thanh bên và thanh trên: giờ trên đồng hồ, không đếm ngược. */
const line = s => 'Còn ' + s.left + ' lượt' + (s.back ? ' · có lại lúc ' + clock(s.back) : '');
return {open, line, clock, FREE, HOURS, LOW, TIERS, KEY};
})();
