/* Đăng nhập ở địa chỉ quản trị riêng. Chỉ có mặt khi máy chủ đặt STAFF_URL. */
const $ = s => document.querySelector(s), form = $('#login'), error = $('#error');
/* Người bị đưa tới đây từ admin.html#case/... thì trình duyệt giữ phần sau dấu #, nên vào lại đúng trang đó. */
const enter = () => location.replace('admin.html' + (/^#[\w/-]+$/.test(location.hash) ? location.hash : ''));
const TEXT = {
  login: 'Email hoặc mật khẩu chưa đúng.', no_access: 'Tài khoản này không có quyền vào trang quản trị. Chuyên gia hãy liên hệ điều phối viên, cán bộ hãy nhờ người vận hành cấp quyền.',
  offline: 'Chưa kết nối được máy chủ. Hãy thử lại.', busy: 'Máy chủ đang bận. Hãy thử lại sau vài giây.', empty: 'Hãy nhập email và mật khẩu.'
};
async function api(method, path, body) {
  let r; try { r = await fetch('/api' + path, {method, cache: 'no-store', ...(body && {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})}); } catch (e) { throw {code: 'offline'}; }
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw {code: data?.error || 'server', wait: Math.max(1, Math.ceil(Number(r.headers.get('Retry-After') || 900) / 60))};
  return data;
}
function show(code, wait) {
  error.hidden = !code; error.textContent = code === 'too_many' ? `Bạn đã thử quá nhiều lần. Hãy đợi khoảng ${wait} phút rồi thử lại.` : code ? TEXT[code] || 'Có lỗi ở máy chủ. Hãy thử lại sau ít phút.' : '';
  for (const n of ['email', 'password']) form.elements[n].setAttribute('aria-invalid', ['login', 'empty'].includes(code));
}
form.addEventListener('submit', async e => {
  e.preventDefault(); show();
  const button = form.querySelector('[type=submit]'), email = form.elements.email.value.trim(), password = form.elements.password.value;
  if (!email || !password) { show('empty'); (email ? form.elements.password : form.elements.email).focus(); return; }
  button.disabled = true;
  try { await api('POST', '/login', {email, password}); try { localStorage.setItem('iw-apart', '1'); } catch (e) { } enter(); } // admin.js đọc khi chưa hỏi được /me
  catch (x) { button.disabled = false; show(x.code || 'server', x.wait); form.elements.password.focus(); }
});
$('#show').onclick = e => { const p = form.elements.password, on = p.type === 'password'; p.type = on ? 'text' : 'password'; e.target.setAttribute('aria-pressed', on); e.target.textContent = on ? 'Ẩn' : 'Hiện'; };
async function check() {
  try { const me = await api('GET', '/me'); if (me.user) return enter(); $('#ended').hidden = me.ended !== 'removed'; } catch (e) { show(e.code); }
}
check(); addEventListener('pageshow', e => { if (e.persisted) { form.reset(); form.querySelector('[type=submit]').disabled = false; check(); } });
/* Máy chủ chỉ trả tài khoản xem thử khi được bật. */
api('GET', '/demo-login').then(d => {
  if (!d.email || !d.password) return;
  $('#demo-email').textContent = d.email; $('#demo-password').textContent = d.password; $('#demo').hidden = false;
  $('#fill').onclick = () => { form.elements.email.value = d.email; form.elements.password.value = d.password; show(); form.querySelector('[type=submit]').focus(); };
}).catch(() => {});
