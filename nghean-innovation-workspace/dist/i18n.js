/* Ngôn ngữ: tiếng Việt là bản gốc và mặc định. Bản tiếng Anh nằm trong i18n-en.js. Nội dung các bài toán chỉ có tiếng Việt.
   Trong mã, viết T('Câu tiếng Việt'). Câu chưa dịch sẽ hiện tiếng Việt; tests/i18n.test.js báo câu còn thiếu. */
const LANG_KEY = 'iw-lang';
const LANG = (() => {
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked === 'vi' || asked === 'en') { try { localStorage.setItem(LANG_KEY, asked); } catch (e) { } return asked; }
  try { return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'vi'; } catch (e) { return 'vi'; }
})();
const LOCALE = LANG === 'en' ? 'en-GB' : 'vi-VN';
const EN = {};
function T(vi, vars) {
  const text = LANG === 'en' && Object.hasOwn(EN, vi) ? EN[vi] : vi;
  return vars ? text.replace(/\{(\w+)\}/g, (m, k) => k in vars ? vars[k] : m) : text;
}
/* Đếm bài toán: tiếng Anh cần số ít, số nhiều. */
const countChallenges = n => n.toLocaleString(LOCALE) + ' ' + (LANG === 'en' ? n === 1 ? 'challenge' : 'challenges' : 'bài toán');
/* Ngày lưu trong dữ liệu theo dạng ngày/tháng/năm; tiếng Anh hiện tên tháng để khỏi nhầm. */
function showDate(v) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v || '');
  return m && LANG === 'en' ? new Date(+m[3], m[2] - 1, +m[1]).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'}) : v || '';
}
function setLang(lang) {
  try { localStorage.setItem(LANG_KEY, lang); } catch (e) { }
  const url = new URL(location.href); url.searchParams.delete('lang');
  sessionStorage.setItem('iw-scroll', String(scrollY));
  if (url.href === location.href) location.reload(); else { history.replaceState(null, '', url); location.reload(); }
}
function translatePage() {
  document.documentElement.lang = LANG;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = T(el.textContent.trim());
  for (const el of document.querySelectorAll('[data-t-attr]')) for (const a of el.dataset.tAttr.split(' ')) el.setAttribute(a, T(el.getAttribute(a)));
  for (const el of document.querySelectorAll('[data-lang]')) el.setAttribute('aria-pressed', String(el.dataset.lang === LANG));
}
if (LANG === 'en') document.write('<script src="i18n-en.js?v=20261222-18"><\/script>');
