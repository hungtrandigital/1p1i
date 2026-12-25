/* Bản thử nghiệm v3: mở trang là đăng nhập rồi trò chuyện với trợ lý (assistant.js). Phần cảnh cuộn và tấm lật lấy từ v2, bỏ bốn cánh hoa. */
(() => {
'use strict';
const root = document.documentElement, motion = root.classList.contains('dong'), $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, span = (p, a, b) => clamp((p - a) / (b - a));
const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const NGHE = '#f6b92c', CHAM = '#1b2150', LA = '#17694f', NON = '#b8e6cb', KIEN = '#c63d3f', TRANG = '#fff';

/* ---------- Một vòng vẽ chung: chỉ chạy khi có cảnh đang nằm trong màn hình và tab đang mở ---------- */
// Vị trí các cảnh được đo sẵn, mỗi khung hình chỉ đọc scrollY một lần nên trình duyệt không phải tính lại bố cục.
const scenes = []; let raf = 0, last = 0, Y = scrollY, VH = innerHeight, snap = false;
const spots = new Map(), top = el => spots.get(el).y - Y, tall = el => spots.get(el).h, watch = el => { spots.set(el, {y: 0, h: 1}); locate(el); };
function locate(el) { const r = el.getBoundingClientRect(), s = spots.get(el); s.y = r.top + scrollY; s.h = r.height; }
// Đuổi theo giá trị đích cho mượt: lăn chuột từng nấc vẫn thành một chuyển động liền. Lúc cảnh vừa vào khung thì vào thẳng đích.
const glide = (rate = 10) => { let v = null; return (to, dt) => v = v === null || snap || Math.abs(to - v) < 1e-4 ? to : lerp(v, to, 1 - Math.exp(-dt * rate)); };
function tick(now) {
  const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; raf = 0; Y = scrollY; VH = innerHeight;
  for (const s of scenes) if (s.on) { snap = s.fresh; s.fresh = false; s.draw(now / 1000, dt); }
  if (motion && !document.hidden && scenes.some(s => s.on)) raf = requestAnimationFrame(tick);
}
const wake = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(tick); };
const seen = new IntersectionObserver(es => { for (const e of es) { const s = scenes.find(s => s.el === e.target); if (e.isIntersecting && !s.on) s.fresh = true; s.on = e.isIntersecting; } wake(); }, {rootMargin: '10%'});
function scene(el, draw, size) { const s = {el, draw, size, on: false}; scenes.push(s); size?.(); seen.observe(el); return s; }
document.addEventListener('visibilitychange', wake);
let resizing; addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(remeasure, 120); });
function remeasure() { for (const s of scenes) s.size?.(); for (const el of spots.keys()) locate(el); wake(); }
new ResizeObserver(() => { for (const el of spots.keys()) locate(el); }).observe(document.body);
function fit(canvas) { // khớp điểm ảnh, giới hạn 2x để nhẹ máy
  const r = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight, W = Math.round(w * r), H = Math.round(h * r), ctx = canvas.getContext('2d');
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  ctx.setTransform(r, 0, 0, r, 0, 0); return {ctx, w, h};
}
const through = el => clamp(-top(el) / Math.max(1, tall(el) - VH)); // 0 → 1 khi cuộn hết một mục ghim

/* ---------- Hoa văn: hình thoi bậc thang, đối xứng bốn phía, sinh từ một con số ---------- */
function motif(seed, colors) {
  const r = random(seed), len = 5 + Math.floor(r() * 4), rings = Array.from({length: len}, (_, k) => k % 2 ? 0 : 1 + Math.floor(r() * (colors.length - 1))), cross = 1 + Math.floor(r() * (colors.length - 1)), step = 3 + Math.floor(r() * 3);
  return (x, y) => { x = Math.abs(x); y = Math.abs(y); if (x === y && x % step === step - 1) return colors[cross]; return colors[rings[(x + y) % len]]; };
}

/* ---------- Mở trang: dải thổ cẩm ở chân màn hình, mũi chỉ nhấc lên theo con trỏ ---------- */
{
  const canvas = $('.mo-vai'), hero = $('.mo'), ROWS = 9, TILE = 21, BANDS = [[CHAM, NGHE, KIEN, TRANG], [LA, NGHE, NON, TRANG], [CHAM, NON, NGHE, KIEN], [LA, TRANG, NGHE, CHAM]], picks = BANDS.map((p, k) => motif(5 + k * 8, p));
  let g, c = 12, cols = 0, heat = new Float32Array(0); const mouse = {x: -1e4, y: -1e4};
  const size = () => { g = fit(canvas); c = g.h / ROWS; cols = Math.ceil(g.w / c) + 1; if (heat.length !== cols * ROWS) heat = new Float32Array(cols * ROWS); };
  hero.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; wake(); });
  hero.addEventListener('pointerleave', () => { mouse.x = -1e4; });
  scene(canvas, t => {
    const R = c * 5; g.ctx.clearRect(0, 0, g.w, g.h);
    for (let i = 0; i < cols; i++) {
      const band = Math.floor(i / TILE) % BANDS.length, x = i % TILE - (TILE - 1) / 2;
      g.ctx.fillStyle = BANDS[band][0]; g.ctx.fillRect(i * c, 0, c + 1, g.h);
      for (let j = 0; j < ROWS; j++) {
        const q = j * cols + i, d = Math.hypot((i + .5) * c - mouse.x, (j + .5) * c - mouse.y), h = heat[q] = Math.max(heat[q] * .94, d < R ? 1 - d / R : 0);
        const k = c * (.9 + (motion ? .05 * Math.sin(t * 1.6 + (i + j) * .45) : 0) - .5 * h), o = (c - k) / 2;
        g.ctx.fillStyle = picks[band](x, j - (ROWS - 1) / 2); g.ctx.fillRect(i * c + o, j * c + o - h * c * .45, k, k);
      }
    }
  }, size);
}

/* ---------- Xuôi dòng Lam: màn rộng là năm cảnh ghim nối nhau, điện thoại vuốt bằng tay ---------- */
{
  const river = $('.dong-song'), stage = $('.dong-ghim'), lands = $$('.vung'), images = lands.map(l => $('img', l)), clouds = $$('.may i'), left = $('.la-trai'), right = $('.la-phai'), night = $('.dem'), svg = $('.song'), base = $('.song-nen'), line = $('.song-ve'); let wide = false, len = 1;
  if (motion) {
    // lớp trong đi ngược lớp ngoài, nên cảnh mới lộ ra như kéo rèm mà ảnh đứng yên
    const inner = lands.map(l => { const d = document.createElement('div'); d.className = 'vung-trong'; d.append(...l.childNodes); l.append(d); return d; });
    const size = () => {
      wide = innerWidth >= 900; if (!wide) { for (const e of [...lands, ...inner, ...images, ...clouds, left, right]) e.style.transform = ''; return; }
      const w = svg.clientWidth, h = svg.clientHeight, n = 10; let d = `M0 ${h * .5}`; for (let k = 0; k < n; k++) { const x = w * k / n, s = w / n, y = k % 2 ? h * .78 : h * .28; d += `Q${x + s / 2} ${y} ${x + s} ${h * .5}`; }
      base.setAttribute('d', d); line.setAttribute('d', d); len = line.getTotalLength(); line.style.strokeDasharray = len;
    };
    const follow = glide(); watch(river);
    const s = scene(river, (t, dt) => {
      if (!wide) {
        const all = stage.scrollWidth - stage.clientWidth, x = stage.scrollLeft;
        lands.forEach((l, k) => { const p = clamp((l.offsetLeft + l.offsetWidth - x) / (innerWidth + l.offsetWidth)); images[k].style.transform = `translate3d(${-13.8 * p}%,0,0)`; if (k === 3) night.style.opacity = .85 * clamp((p - .5) * 3); });
        return;
      }
      const p = follow(through(river), dt), q = p * 5; line.style.strokeDashoffset = len * (1 - p);
      lands.forEach((l, k) => {
        const inn = k ? ease(span(q, k - .28, k + .12)) : 1, life = clamp((q - k + .28) / 1.4), hidden = q < k - .3 || q > k + 1.2; l.style.visibility = hidden ? 'hidden' : 'visible'; if (hidden) return;
        l.style.transform = `translate3d(${(1 - inn) * 100}%,0,0)`; inner[k].style.transform = `translate3d(${-(1 - inn) * 82}%,0,0)`; images[k].style.transform = `scale(${1.16 - .14 * life})`;
      });
      const a = clamp(q); clouds[0].style.transform = `translate3d(${-a * 70}%,${a * 20}%,0) scale(1.3)`; clouds[1].style.transform = `translate3d(${a * 75}%,${a * 26}%,0) scale(1.4)`; clouds[2].style.transform = `translate3d(${a * 40}%,${-a * 60}%,0)`;
      const f = ease(span(q, .85, 1.7)); left.style.transform = `translate3d(${-f * 62}%,0,0) scale(${1.25 + f * .5})`; right.style.transform = `translate3d(${f * 62}%,0,0) scale(${-1.25 - f * .5},${1.25 + f * .5})`;
      night.style.opacity = .86 * (1 - span(q, 3.05, 3.65));
    }, size);
    addEventListener('load', remeasure);
    // Tab bằng bàn phím tới liên kết của cảnh đang ẩn: cuộn trang tới đúng cảnh
    stage.addEventListener('focusin', e => { const k = lands.indexOf(e.target.closest('.vung')); if (wide && k >= 0 && e.target.matches(':focus-visible')) scrollTo({top: river.getBoundingClientRect().top + scrollY + (k + .4) / 5 * (river.offsetHeight - innerHeight), behavior: 'instant'}); });
  }
}

/* ---------- Dấu ấn: tấm vải nghiêng theo con trỏ, lật để đọc ---------- */
$$('.tam canvas').forEach((canvas, k) => {
  const P = [[CHAM, NGHE, KIEN, TRANG], [LA, NGHE, NON, TRANG], [KIEN, NGHE, CHAM, TRANG], [NGHE, CHAM, LA, TRANG]][(k + (k >> 2)) % 4], pick = motif(+canvas.dataset.hoa * 97, P);
  const paint = () => { const {ctx, w, h} = fit(canvas), c = Math.max(8, w / 32), nx = Math.ceil(w / c / 2), ny = Math.ceil(h / c / 2); ctx.fillStyle = P[0]; ctx.fillRect(0, 0, w, h); for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) { ctx.fillStyle = pick(i, j); ctx.fillRect(w / 2 + (i - .45) * c, h / 2 + (j - .45) * c, c * .9, c * .9); } };
  scenes.push({el: canvas, on: false, draw() {}, size: paint}); paint();
});
const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
$$('.tam').forEach(card => {
  const body = $('.tam-than', card), back = $('.tam-sau', card), front = $('.tam-truoc', card), open = $('.tam-mo', card), shut = $('.tam-dong', card);
  const flip = (on, focus = true) => { card.classList.toggle('mo-ra', on); back.inert = !on; front.inert = on; open.setAttribute('aria-expanded', on); if (focus) (on ? shut : open).focus({preventScroll: true}); };
  flip(false, false); open.addEventListener('click', () => flip(true)); shut.addEventListener('click', () => flip(false));
  card.addEventListener('keydown', e => { if (e.key === 'Escape' && !back.inert) flip(false); });
  if (fine && motion) {
    card.addEventListener('pointermove', e => { const r = card.getBoundingClientRect(); body.classList.add('re'); body.style.setProperty('--doc', ((e.clientX - r.left) / r.width - .5) * 12 + 'deg'); body.style.setProperty('--ngang', (.5 - (e.clientY - r.top) / r.height) * 9 + 'deg'); });
    card.addEventListener('pointerleave', () => { body.classList.remove('re'); body.style.removeProperty('--doc'); body.style.removeProperty('--ngang'); });
  }
});

/* ---------- Chồng vải trải ra thành từng tấm ---------- */
if (motion) {
  const list = $('.cac-tam'), cards = $$('.tam'); let from = [], spread = false;
  const size = () => { spread = innerWidth >= 1200; cards.forEach(c => c.style.transform = ''); const w = list.clientWidth, y0 = cards[0].offsetTop; from = cards.map((c, k) => [w / 2 - c.offsetLeft + list.offsetLeft - c.offsetWidth / 2, y0 + 40 - c.offsetTop, (k - 3.5) * 3.2]); cards.forEach((c, k) => { c.style.position = 'relative'; c.style.zIndex = cards.length - k; }); };
  const near = glide(); watch(list);
  scene(list, (_, dt) => { if (!spread) return; const p = near(clamp((VH - top(list)) / VH), dt); cards.forEach((c, k) => { const t = 1 - ease(span(p, .12 + k * .015, .42 + k * .015)); c.style.transform = t ? `translate(${from[k][0] * t}px,${from[k][1] * t}px) rotate(${from[k][2] * t}deg)` : ''; }); }, size);
}

/* ---------- Nút hút nhẹ theo con trỏ ---------- */
if (fine && motion) $$('.hut').forEach(b => {
  b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.translate = (e.clientX - r.left - r.width / 2) * .18 + 'px ' + (e.clientY - r.top - r.height / 2) * .28 + 'px'; });
  b.addEventListener('pointerleave', () => { b.animate([{translate: b.style.translate}, {translate: '0 0'}], {duration: 350, easing: 'cubic-bezier(.2,1.6,.4,1)'}); b.style.translate = ''; });
});

/* ---------- Khung trợ lý: đăng ký hoặc đăng nhập rồi trò chuyện, không rời trang ---------- 
   Kho các chuyện ở store.js (V3Store), lượt hỏi ở luot.js (V3Allowance); cả hai là bản minh họa, lưu trên máy này theo từng tài khoản. */
{
  const assistant = V3Assistant; // nơi duy nhất biết trợ lý là kịch bản hay mô hình thật
  const HANDOFF_KEY = 'iw-handoff', OLD_CHAT_KEY = 'iw-v3-chat', MAX = 300, ROUTES = ['/#brainstorm', '/#research', '/#plan', '/#production'], EMPTY = 'Để sau, chưa trả lời'; // cổng (app.js) nhận bản nháp bằng khóa này, một lần rồi xóa
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const waiting = $('#cho'), signup = $('#ky'), reg = $('#ky-form'), regFail = $('#ky-loi'), login = $('#vao'), shell = $('#ung'), form = $('#vao-form'), fail = $('#vao-loi'), log = $('#loi'), chips = $('#goi-y'), ask = $('#tro-form'), box = $('#tro-o');
  const pause = ms => new Promise(done => setTimeout(done, motion ? ms : 0));
  async function api(method, path, body) {
    let r; try { r = await fetch('/api' + path, {method, headers: body ? {'Content-Type': 'application/json'} : {}, body: body && JSON.stringify(body)}); } catch (e) { throw {code: 'offline'}; }
    const data = await r.json().catch(() => null);
    if (!data) throw {code: 'offline'};
    if (!r.ok) { const wait = Number(r.headers.get('Retry-After')); throw {code: data.error || 'server', minutes: wait > 0 ? Math.ceil(wait / 60) : 0}; }
    return data;
  }
  // Cùng lời báo với trang đăng nhập của cổng (errorText trong account.js).
  const errorText = e => e.code === 'too_many' ? (e.minutes ? `Bạn đã thử quá nhiều lần. Hãy đợi khoảng ${e.minutes} phút rồi thử lại.` : 'Bạn đã thử quá nhiều lần. Hãy đợi ít phút rồi thử lại.') : ({login: 'Email hoặc mật khẩu chưa đúng.', email: 'Email chưa đúng định dạng, ví dụ ten@truong.edu.vn.', email_taken: 'Email này đã có tài khoản. Bạn hãy đăng nhập hoặc đặt lại mật khẩu.', name: 'Hãy nhập họ và tên, từ 2 ký tự.', password_length: 'Mật khẩu cần từ 8 ký tự.', password_weak: 'Mật khẩu này quá dễ đoán. Hãy chọn một cụm từ dài hơn, chỉ bạn biết.', consent: 'Cần đồng ý để chúng tôi tạo và lưu tài khoản của bạn.', demo_moved: 'Tài khoản xem thử đăng nhập ở trang quản trị.', offline: 'Chưa kết nối được máy chủ. Nội dung bạn nhập vẫn còn, hãy thử lại.', busy: 'Máy chủ đang bận. Hãy thử lại sau vài giây.'})[e.code] || 'Có lỗi ở máy chủ. Hãy thử lại sau ít phút.';

  /* Sau khi đăng nhập: thanh bên giữ các chuyện đã kể và ý để dành; mỗi chuyện là một cuộc trò chuyện về một ý tưởng.
     Chữ người dùng gõ và chữ lấy từ dữ liệu đều đưa vào trang bằng textContent. */
  let conversation = [], who = '', guest = false, mineId = '', busy = false, handing = false, round = 0, carry = null, live = [], talks = null, allow = null, current = '', sent = new Set(), sentKnown = false, closed = false;
  const legs = $('#chang'), stop = $('#luu'), sub = $('#tro-phu'), heading = $('#tro-ten'), main = $('#tro'), noteChip = $('#ghi'), noteForm = $('#ghi-form'), noteBox = $('#ghi-o'), rest = $('#nghi'), done = $('#dong');
  const scroller = $('#loi-khung'), bottom = () => { scroller.scrollTop = scroller.scrollHeight; };
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; // bấm gợi ý trên điện thoại thì không gọi bàn phím lên lại
  const now = () => Date.now(), talk = () => talks && current ? talks.get(current) : null;
  // Kho ghi không được (máy đầy, chế độ ẩn danh): nói rõ một dòng, và không câu nào trên trang được bảo là "đã lưu".
  const kept = () => talks.ok() && allow.ok(), showKept = () => { $('#chua-luu').hidden = kept(); };
  const capLine = () => 'Bạn đang có ' + V3Store.TALKS + ' chuyện, mình chưa mở thêm được. Bạn cất bớt rồi xoá hẳn một chuyện đã cất, sau đó kể chuyện mới nhé.';
  const STATUS = ['Đang kể', 'Đang tìm hiểu thêm', 'Đang lên kế hoạch', 'Đang làm thử', 'Sắp gửi được'];
  const statusOf = t => t.ideaId ? sent.has(t.ideaId) ? 'Đã gửi' : 'Đã mở trong hồ sơ' : STATUS[t.at];
  const tell = text => { const item = el('li', 'may-noi'); item.append(el('p', '', text)); log.append(item); bottom(); }; // lời của trang, không phải một lượt của kịch bản
  function offer(choices) { chips.replaceChildren(...choices.map(c => { const b = el('button', c === assistant.SKIP ? 'sau' : '', c); b.type = 'button'; b.addEventListener('click', () => say(c, true)); return b; })); }

  /* ----- Lượt hỏi (bản minh họa, luot.js): mỗi câu gửi cho trợ lý tốn một lượt; ghi ý, đổi chuyện, mở hồ sơ thì không. ----- */
  let wake = null;
  function showAllowance() {
    const s = allow.look(now()), text = V3Allowance.line(s), short = 'Còn ' + s.left + ' lượt'; $('#ben-luot').textContent = text;
    $('#luot').replaceChildren(el('span', '', short), el('span', 'luot-gio', text.slice(short.length))); $('#luot').setAttribute('aria-label', text + '. Thêm lượt'); // màn hẹp chỉ hiện số lượt, giờ có lại nằm ở thanh bên
    // Hết lượt: không chặn bằng hộp thoại. Ô nhập nhường chỗ cho một thẻ nói rõ mấy giờ có lại và hai lối đi tiếp.
    const out = s.left === 0 && !closed && !busy; rest.hidden = !out;
    if (out) $('#nghi-loi').textContent = 'Mình nghỉ đến ' + V3Allowance.clock(s.back) + ' rồi giúp tiếp, lúc đó bạn quay lại kể tiếp ở đây. Muốn viết ngay thì mở hồ sơ ra tự viết; khi đó chuyện này dừng ở đây, mình không hỏi tiếp nữa.';
    showKept();
    ask.hidden = chips.hidden = out || closed; noteChip.hidden = out || closed || !current || !noteForm.hidden;
    if (wake) clearTimeout(wake); wake = null;
    if (s.back) { wake = setTimeout(showAllowance, Math.min(Math.max(s.back - now(), 0) + 1000, 2 ** 31 - 1)); if (wake && wake.unref) wake.unref(); }
    return s;
  }
  /* Thêm lượt: ba mức, bấm là có ngay. Không có bước trả tiền nào, và tờ này nói rõ như vậy. */
  const sheet = $('#to'), veil = $('#man'); let sheetFrom = null;
  $('#to-muc').replaceChildren(...V3Allowance.TIERS.map((t, k) => { const li = el('li'), b = el('button', '', t.price + ' · thêm ' + t.turns + ' lượt'); b.type = 'button'; b.addEventListener('click', () => { const n = allow.topUp(k); showAllowance(); closeSheet(); if (n) tell('Đã thêm ' + n + ' lượt. Mình giúp tiếp nhé.'); }); li.append(b); return li; }));
  // Tờ đóng lại: con trỏ về nút đã mở nó nếu nút đó còn thấy và còn bấm được, không thì về ô nhập hoặc dòng lượt.
  const usable = e => e && !e.hidden && !(e.closest && e.closest('[hidden],[inert]'));
  function openSheet(from) { closeSide(false); sheetFrom = from; sheet.hidden = veil.hidden = false; main.inert = side.inert = true; $('#to-dong').focus(); }
  function closeSheet() { if (sheet.hidden) return; sheet.hidden = true; main.inert = false; side.inert = !!(narrow && narrow.matches); veil.hidden = true; const back = [sheetFrom, box, $('#luot')].find(usable); if (back) back.focus(); sheetFrom = null; }
  for (const id of ['#luot', '#ben-luot', '#nghi-them']) $(id).addEventListener('click', () => openSheet($(id)));
  $('#to-dong').addEventListener('click', closeSheet);
  // Tờ đang mở thì phím Tab đi vòng trong tờ, không lọt xuống phần bị che.
  sheet.addEventListener('keydown', e => { if (e.key !== 'Tab') return; const stops = [...sheet.querySelectorAll('button')], first = stops[0], last = stops[stops.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } });

  /* ----- Chuyển sang cổng. Mỗi chuyện có một mã ý tưởng riêng: lần đầu cổng tạo ý tưởng với mã đó, những lần sau chỉ mở lại đúng ý tưởng ấy. ----- */
  const firstDraft = t => ({title: t.title.replace(/…$/, ''), problem: t.said[0], stage: 0}); // chưa tới thẻ bản nháp mà đã muốn tự viết: mang theo câu đầu
  async function handOff(payload, button) {
    const t = talk(); if (!t || handing) return;
    handing = true; if (button) button.disabled = true;
    try {
      // Tab này có thể đã bị tab khác đăng nhập sang tài khoản khác: hỏi lại máy chủ, sai người thì tải lại chứ không đưa chuyện của người này cho người kia. Mất mạng thì cứ đi tiếp, cổng tự kiểm lần nữa.
      let me; try { me = await api('GET', '/me'); } catch (e) { me = undefined; }
      if (me && (me.user?.id ?? '') !== mineId) return location.reload();
      const id = t.ideaId || V3Store.newId(), sending = {...payload, id};
      try { sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(sending)); } catch (e) { if (button) button.disabled = false; return tell('Trình duyệt đang chặn lưu tạm nên chưa mở được hồ sơ. Chuyện này vẫn mở, bạn kể tiếp được; muốn mở hồ sơ thì thử lại bằng trình duyệt khác nhé.'); }
      if (!t.ideaId) talks.setIdea(t.id, id); // chỉ ghi nhớ mã khi bản chuyển đã nằm trong kho tạm
      location.href = ROUTES[sending.stage] || ROUTES[0];
    } finally { handing = false; }
  }
  function draftCard(d) {
    const card = el('div', 'nhap'), list = el('dl'), actions = el('div', 'nhap-viec'), keep = el('button', 'chinh', 'Mở bản nháp để viết tiếp'), other = el('p', 'nhap-khac', 'Bạn đã có sẵn tài liệu viết về sáng kiến, không cần bản nháp này? '), send = el('a', '', 'Nộp hồ sơ có sẵn');
    if (d.fresh) card.append(el('p', 'nhap-moi', 'Chuyện do chính bạn nêu'));
    card.append(el('h3', '', d.title));
    for (const [name, value] of d.rows || [['Chuyện gì đang xảy ra', d.problem], ['Ai hay gặp', d.users], ['Bạn muốn thử gì', d.solution], ['Gắn với bài toán', d.challengeTitle || 'Ý tưởng tự do']]) list.append(el('dt', '', name), el('dd', '', value));
    keep.type = 'button'; send.href = '/#submit';
    // Khi đã sang các chặng sau, nút này mang theo mọi thứ đã có và mở đúng bước đang làm, không bỏ rơi câu trả lời nào.
    keep.addEventListener('click', () => busy ? undefined : handOff(carry && carry.stage > 0 ? carry : {title: d.title, problem: d.problem, users: d.users, solution: d.solution, challenge: d.challenge, stage: 0}, keep));
    other.append(send); actions.append(keep); card.append(list, actions, other); return card;
  }
  const rowsInto = (list, rows) => { for (const [name, value] of rows) { const dd = el('dd', value ? '' : 'trong', value || EMPTY); list.append(el('dt', '', name), dd); } };
  function summaryCard(s) { const card = el('div', 'tom'), list = el('dl'); rowsInto(list, s.rows); card.append(el('h3', '', s.title), list); return card; }
  /* Thẻ hồ sơ cuối: mọi ô, mục cổng cần mà còn thiếu, và một nút mở hồ sơ ở bước có nút Gửi hồ sơ. Trang này không gửi gì cả. */
  function dossierCard(d, payload) {
    for (const b of live) b.disabled = true; // thẻ hồ sơ cũ giữ bản chụp cũ: chỉ thẻ mới nhất còn bấm được
    const card = el('div', 'nhap ho-so'), list = el('dl'), actions = el('div', 'nhap-viec'), open = el('button', 'chinh', typeof d.open === 'string' ? d.open : 'Mở hồ sơ để xem lại và gửi');
    if (d.fresh) card.append(el('p', 'nhap-moi', 'Chuyện do chính bạn nêu'));
    card.append(el('h3', '', d.title)); rowsInto(list, d.rows.slice(1));
    const check = d.missing.length ? el('p', 'nhap-thieu', 'Để gửi được thì còn thiếu: ' + d.missing.join(', ') + '.') : el('p', 'nhap-thieu nhap-du', 'Đã đủ các mục cần để gửi.');
    open.type = 'button'; open.addEventListener('click', () => busy ? undefined : handOff(payload, open));
    live = [open]; actions.append(open); card.append(list, check, el('p', 'nhap-chua', d.note), actions); return card;
  }
  /* Dòng tiến độ và nút dừng: carry là mọi thứ đã có tới lúc này, nên dừng ở đâu cũng mang theo đủ. */
  function mark(reply) {
    if (!reply.progress) return; // lời báo lỗi của trang không làm mất chỗ đang đứng
    carry = reply.carry && typeof reply.carry.title === 'string' && Number.isInteger(reply.carry.stage) && ROUTES[reply.carry.stage] ? reply.carry : null;
    const p = reply.progress, started = conversation.some(m => m.role === 'user'); stop.hidden = closed || !(carry && p.at > 0); legs.hidden = !started; sub.hidden = !started;
    legs.replaceChildren(...p.legs.map((name, k) => { const li = el('li', k < p.at ? 'qua' : k === p.at ? 'day' : '', name); if (k === p.at) li.setAttribute('aria-current', 'step'); if (k < p.at) li.append(el('span', 'an', ' (đã xong)')); return li; }));
    if (current && started) talks.leg(current, p.at);
  }
  stop.addEventListener('click', () => { if (carry && !busy) return handOff(carry, stop); });
  async function answer(reply, mine = round, quiet = false) {
    const item = el('li', 'may-noi'); log.append(item);
    if (reply.steps.length) {
      const steps = el('ol', 'buoc-tra'); steps.setAttribute('aria-label', 'Trợ lý vừa làm'); item.append(steps);
      for (const s of reply.steps) { const li = el('li', '', s); steps.append(li); if (!quiet) { bottom(); await pause(520); if (mine !== round) return; } li.className = 'xong'; }
    }
    if (reply.summary) item.append(summaryCard(reply.summary));
    item.append(el('p', '', reply.text));
    if (reply.sources.length) {
      const list = el('ol', 'nguon'); list.setAttribute('aria-label', 'Trợ lý đã xem ở đây');
      reply.sources.forEach((s, k) => { const li = el('li'), a = el('a'); a.href = s.href; a.append(el('b', '', String(k + 1)), el('small', '', s.type), el('strong', '', s.title), el('span', '', s.line), el('em', '', s.open)); li.append(a); list.append(li); });
      item.append(list);
    }
    if (reply.draft) item.append(draftCard(reply.draft));
    mark(reply); if (reply.dossier && carry) item.append(dossierCard(reply.dossier, carry));
    if (reply.tip) { const tip = el('p', 'doc-them', 'Nếu muốn đọc thêm trước khi viết tiếp: '), a = el('a', '', reply.tip.title); a.href = reply.tip.href; tip.append(a, el('span', '', ' trong Kho tri thức. ' + reply.tip.line)); item.append(tip); }
    offer(reply.choices); bottom(); return item;
  }
  const ready = on => { busy = !on; ask.querySelector('button').disabled = !on; };
  async function turn() {
    const mine = round; ready(false);
    let reply; try { reply = await assistant.reply(conversation, {name: who, demo: guest}); } catch (e) { reply = {steps: [], sources: [], choices: [], text: 'Trợ lý chưa trả lời được. Bạn hãy thử gửi lại.'}; }
    if (mine !== round) return;
    conversation.push({role: 'assistant', text: reply.text}); const item = await answer(reply, mine);
    if (mine !== round) return;
    // Còn ít lượt thì báo trước một câu; hết thì lượt đang dở vẫn trả lời xong rồi mới nghỉ.
    if (current && allow.look(now()).left === V3Allowance.LOW) { item.append(el('p', 'doc-them', kept() ? 'Mình sắp hết lượt giúp. Chuyện của bạn đã lưu cả rồi, không mất gì.' : 'Mình sắp hết lượt giúp.')); bottom(); }
    ready(true); showAllowance(); renderSide();
  }
  function say(text, chip) {
    text = V3Store.clean(String(text), MAX); if (!text || busy || closed) return; // dòng chỉ có ký tự lạ thì coi như chưa viết gì, không tốn lượt
    const t = talk();
    if (!t && talks.full()) return tell(capLine());
    if (t && t.said.length >= V3Store.LINES) return tell('Chuyện này dài quá rồi, mình không ghi thêm được. Bạn bấm “Dừng ở đây, viết tiếp trong hồ sơ”, hoặc mở chuyện mới nhé.');
    if (!allow.spend(now())) return showAllowance();
    if (t) talks.say(t.id, text, now()); else { current = talks.start(text, now()).id; remember(); heading.textContent = talk().title; }
    conversation.push({role: 'user', text}); log.append(el('li', 'ban', text)); main.classList.remove('chao'); chips.replaceChildren(); box.value = ''; bottom(); if (!(chip && touch)) box.focus({preventScroll: true});
    ready(false); // bận trước khi vẽ lại: lượt cuối cùng phải trả lời xong rồi thẻ nghỉ mới hiện và mới bấm được
    showAllowance(); renderSide(); return turn();
  }
  ask.addEventListener('submit', e => { e.preventDefault(); say(box.value); });

  /* ----- Mở một chuyện: chuyện mới thì chào, chuyện cũ thì dựng lại từ lời người dùng đã lưu (không tốn lượt). ----- */
  const DOING = 'iw-v3-dang'; // tab này đang mở chuyện nào, để tải lại trang là về đúng chỗ
  const remember = () => { try { if (current) sessionStorage.setItem(DOING, current); else sessionStorage.removeItem(DOING); } catch (e) { } };
  function clear() { round++; conversation = []; carry = null; live = []; closed = false; stop.disabled = false; stop.hidden = legs.hidden = sub.hidden = done.hidden = noteForm.hidden = true; log.replaceChildren(); chips.replaceChildren(); log.classList.remove('da-mo'); }
  function fresh(focus) { clear(); current = ''; remember(); heading.textContent = 'Chuyện mới'; main.classList.add('chao'); renderSide(); showAllowance(); if (focus) box.focus({preventScroll: true}); return turn(); }
  async function show(id, focus) {
    const t = talks.get(id); if (!t) return fresh(focus);
    clear(); notice.hidden = true; undo = null; const mine = round; current = id; remember(); heading.textContent = t.title; main.classList.remove('chao'); closed = !!t.ideaId; renderSide(); ready(false); showAllowance(); log.setAttribute('aria-busy', 'true'); scroller.setAttribute('aria-live', 'off'); // dựng lại chuyện cũ: không đọc lại từng lời
    try {
      for (const text of [null, ...t.said]) {
        if (text !== null) { conversation.push({role: 'user', text}); log.append(el('li', 'ban', text)); }
        const reply = await assistant.reply(conversation, {name: who, demo: guest}); if (mine !== round) return;
        conversation.push({role: 'assistant', text: reply.text}); await answer(reply, mine, true); if (mine !== round) return;
      }
    } catch (e) { if (mine === round) tell('Mình chưa dựng lại được chuyện này. Bạn tải lại trang thử nhé.'); } finally { if (mine === round) { log.setAttribute('aria-busy', 'false'); scroller.setAttribute('aria-live', 'polite'); } }
    if (mine !== round) return;
    ready(true);
    if (closed) { // đã có trong hồ sơ: chuyện vẫn còn để xem lại, viết tiếp thì ở cổng
      log.classList.add('da-mo'); done.hidden = false; chips.replaceChildren();
      $('#dong-loi').textContent = sent.has(t.ideaId) ? 'Hồ sơ của chuyện này đã gửi đi rồi. Bạn mở ra xem lại lúc nào cũng được.' : 'Chuyện này đã nằm trong hồ sơ của bạn. Bạn mở ra viết tiếp ở đó nhé; mình vẫn giữ cuộc trò chuyện ở đây để bạn xem lại.';
    }
    showAllowance(); bottom(); if (focus) (closed ? $('#dong-mo') : box).focus({preventScroll: true});
  }
  $('#dong-mo').addEventListener('click', () => { const t = talk(); if (t && !busy) return handOff(carry || firstDraft(t), $('#dong-mo')).then(() => { $('#dong-mo').disabled = false; }); });
  $('#dong-moi').addEventListener('click', () => fresh(true));
  $('#nghi-viet').addEventListener('click', () => { if (busy) return; const t = talk(); if (t) return handOff(carry || firstDraft(t), $('#nghi-viet')).then(() => { $('#nghi-viet').disabled = false; }); location.href = ROUTES[0]; });
  $('#moi').addEventListener('click', () => { closeSide(false); fresh(true); });
  // Trang được trình duyệt giữ nguyên khi bấm Quay lại từ cổng: dựng lại để chuyện vừa mở trong hồ sơ hiện đúng tình trạng.
  if (typeof addEventListener === 'function') addEventListener('pageshow', e => { if (e.persisted && talks && current) { loadSent().then(() => show(current, false)); } });

  /* ----- Ghi ý khác để dành: không tốn lượt, không làm trợ lý hỏi sang câu khác. ----- */
  noteChip.addEventListener('click', () => { noteForm.hidden = false; noteChip.hidden = true; noteBox.value = ''; noteBox.focus({preventScroll: true}); });
  const closeNote = focus => { noteForm.hidden = true; showAllowance(); if (focus) box.focus({preventScroll: true}); };
  $('#ghi-thoi').addEventListener('click', () => closeNote(true));
  noteForm.addEventListener('submit', e => {
    e.preventDefault(); const text = V3Store.clean(noteBox.value, V3Store.NOTE); if (!text) return noteBox.focus({preventScroll: true});
    const t = talk(), added = talks.addNote(text);
    const name = t ? t.title : 'đang kể';
    tell(added && kept() ? 'Ghi rồi. Mình quay lại chuyện “' + name + '” nhé.' : added ? 'Mình nhớ ý này trong lúc trang còn mở, nhưng máy này chưa lưu được. Mình quay lại chuyện “' + name + '” nhé.' : 'Bạn đã có ' + V3Store.NOTES + ' ý để dành rồi, mình chưa ghi thêm được. Bạn bấm vào một ý ở thanh bên để kể, rồi ghi ý mới nhé.');
    closeNote(true); renderSide();
  });

  /* ----- Thanh bên ----- */
  const side = $('#ben'), opener = $('#mo-ben'), notice = $('#bao'); let undo = null, noticeTimer = null;
  const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width:899px)') : null;
  function openSide() { side.classList.add('mo'); side.inert = false; main.inert = true; veil.hidden = false; opener.setAttribute('aria-expanded', 'true'); $('#moi').focus(); }
  function closeSide(focus) { if (!side.classList.contains('mo')) return; side.classList.remove('mo'); side.inert = !!(narrow && narrow.matches); main.inert = !sheet.hidden; veil.hidden = sheet.hidden; opener.setAttribute('aria-expanded', 'false'); if (focus) opener.focus(); }
  opener.addEventListener('click', () => side.classList.contains('mo') ? closeSide(true) : openSide());
  veil.addEventListener('click', () => { closeSheet(); closeSide(true); });
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!sheet.hidden) closeSheet(); else closeSide(true); });
  if (narrow) { const fit = () => { if (!narrow.matches && side.classList.contains('mo')) { side.classList.remove('mo'); main.inert = !sheet.hidden; veil.hidden = sheet.hidden; opener.setAttribute('aria-expanded', 'false'); } if (!side.classList.contains('mo') && sheet.hidden) side.inert = narrow.matches; }; fit(); narrow.addEventListener('change', fit); addEventListener('resize', fit); }
  function notify(text, back) { undo = back; $('#bao-loi').textContent = text; $('#bao-lai').hidden = !back; notice.hidden = false; if (noticeTimer) clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { notice.hidden = true; undo = null; }, 12000); if (noticeTimer && noticeTimer.unref) noticeTimer.unref(); }
  $('#bao-lai').addEventListener('click', () => { const back = undo; undo = null; notice.hidden = true; if (back) back(); });
  let parts = new Map(); // mã chuyện → các nút của dòng đó, để vẽ lại mà không làm mất chỗ con trỏ và thực đơn đang mở
  function row(t) {
    const li = el('li'), pick = el('button', 'ben-chuyen'), more = el('button', 'ben-them'), acts = el('div', 'ben-viec');
    pick.type = more.type = 'button'; pick.append(el('b', '', t.title), el('small', '', statusOf(t))); if (t.id === current) pick.setAttribute('aria-current', 'true');
    pick.addEventListener('click', () => { closeSide(false); show(t.id, true); });
    more.append(el('span', '', '⋯'), el('span', 'an', 'Việc khác với chuyện “' + t.title + '”')); more.children[0].setAttribute('aria-hidden', 'true'); more.setAttribute('aria-expanded', 'false'); acts.hidden = true;
    more.addEventListener('click', () => { acts.hidden = !acts.hidden; more.setAttribute('aria-expanded', String(!acts.hidden)); });
    const act = (label, run) => { const b = el('button', '', label); b.type = 'button'; b.addEventListener('click', run); acts.append(b); };
    if (!t.away) act('Cất đi', () => { talks.putAway(t.id, true); if (current === t.id) fresh(false); else renderSide(); notify('Đã cất “' + t.title + '”.', () => { talks.putAway(t.id, false); renderSide(); }); $('#moi').focus(); });
    else {
      act('Mở lại', () => { talks.putAway(t.id, false); closeSide(false); show(t.id, true); });
      // Chuyện có hồ sơ đã gửi thì giữ lại, chỉ cất được chứ không xoá. Chưa tra được hồ sơ nào đã gửi (mất mạng) thì mọi chuyện đã có hồ sơ đều chưa xoá được.
      if (!(t.ideaId && (!sentKnown || sent.has(t.ideaId)))) act('Xoá hẳn', () => { if (!confirm('Xoá hẳn chuyện “' + t.title + '”? Xoá rồi không lấy lại được.' + (t.ideaId ? ' Ý tưởng đã mở trong hồ sơ thì vẫn còn ở đó.' : ''))) return; if (talks.remove(t.id, !!t.ideaId && (!sentKnown || sent.has(t.ideaId)))) { if (current === t.id) fresh(false); else renderSide(); notify('Đã xoá “' + t.title + '”.', null); $('#moi').focus(); } });
    }
    li.append(pick, more, acts); parts.set(t.id, {pick, more, acts}); return li;
  }
  function renderSide() {
    if (!talks) return;
    const at = document.activeElement, was = [...parts].map(([id, p]) => ({id, open: !p.acts.hidden, focus: at && at === p.pick ? 'pick' : at && at === p.more ? 'more' : ''})); parts = new Map();
    const open = talks.list(), away = talks.away(), notes = talks.notes();
    $('#ds').replaceChildren(...open.map(row)); $('#ds-trong').hidden = open.length > 0;
    $('#cat-ds').replaceChildren(...away.map(row)); $('#cat').hidden = !away.length; $('#cat-so').textContent = away.length ? '(' + away.length + ')' : '';
    for (const w of was) { const p = parts.get(w.id); if (!p) continue; if (w.open) { p.acts.hidden = false; p.more.setAttribute('aria-expanded', 'true'); } if (w.focus) p[w.focus].focus({preventScroll: true}); }
    $('#de-danh-trong').hidden = notes.length > 0;
    $('#de-danh').replaceChildren(...notes.map((text, k) => { const li = el('li'), b = el('button', '', text); b.type = 'button'; b.append(el('span', 'an', ' (bấm để kể chuyện này)'));
      // Bấm vào một ý: mở chuyện mới với đúng dòng đó là câu đầu, rồi bỏ ý khỏi danh sách. Hết lượt hay đã đủ số chuyện thì ý vẫn nằm đó.
      b.addEventListener('click', async () => { if (busy) return; closeSide(false); const mine = round + 1; await fresh(false); if (mine !== round || allow.look(now()).left === 0) return; if (talks.full()) return tell(capLine()); const line = talks.notes()[k] === text ? talks.takeNote(k) : ''; if (line) say(line); });
      li.append(b); return li; }));
    showKept();
  }

  /* Chỉ đọc, không ghi: ý tưởng nào của tài khoản đã gửi đi, để ghi "Đã gửi" bên cạnh chuyện. Tài khoản thường: bản lưu trên máy chủ. Tài khoản xem thử dùng chung nên cổng để nháp trên máy này (STATE_KEY trong account.js). */
  async function loadSent() {
    try { const s = guest ? JSON.parse(localStorage.getItem('innovationworks-na-v1') || 'null') : (await api('GET', '/state')).state; sent = new Set((Array.isArray(s?.ideas) ? s.ideas : []).filter(i => i && typeof i === 'object' && typeof i.id === 'string' && i.submitted).map(i => i.id)); sentKnown = true; } catch (e) { sent = new Set(); sentKnown = false; }
  }
  // Quay lại tab (thường là sau khi gửi hồ sơ bên cổng): tra lại hồ sơ nào đã gửi.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && talks) loadSent().then(renderSide); });
  /* Tab khác của cùng tài khoản vừa ghi: đọc lại để thanh bên và số lượt ở hai tab giống nhau. Chuyện đang mở mà bên kia đã xoá thì về chuyện mới; có thêm lời thì dựng lại. */
  if (typeof addEventListener === 'function') addEventListener('storage', e => {
    if (!talks || guest) return;
    if (e.key === allow.key) showAllowance();
    if (e.key !== talks.key) return;
    talks.refresh(); const t = talk();
    if (current && !t) return fresh(false);
    if (t && !busy && (t.said.length !== conversation.filter(m => m.role === 'user').length || !!t.ideaId !== closed)) return show(current, false);
    renderSide();
  });
  // Bàn phím điện thoại mở ra: màn trò chuyện co theo phần còn thấy, để ô nhập không bị che. Chỉ đặt cho màn này, không đổi gì ở trang giới thiệu.
  if (typeof visualViewport === 'object' && visualViewport) { const fit = () => { if (!shell.hidden) root.style.setProperty('--cao', Math.round(visualViewport.height) + 'px'); }; visualViewport.addEventListener('resize', fit); }
  let entered = 0;
  function open(user, focus) {
    who = typeof user.name === 'string' ? user.name.trim().slice(0, 60) : ''; guest = !!user.demo;
    const id = mineId = typeof user.id === 'string' ? user.id : ''; // mỗi tài khoản một kho riêng trên máy này; không có mã thì không lưu gì
    // Tài khoản xem thử dùng chung: mỗi tab một kho riêng (mất khi đóng tab), để người trình bày sau không thấy chuyện và không dùng hết lượt của người trước.
    const place = guest ? sessionStorage : localStorage; talks = V3Store.open(place, id); allow = V3Allowance.open(place, id);
    waiting.hidden = login.hidden = signup.hidden = true; for (const part of ['#dau', '#noi-dung', '#cuoi']) $(part).hidden = true; shell.hidden = false; $('#bo-qua').href = '#tro'; root.classList.add('trong');
    $('#ben-ten').textContent = who || 'Tài khoản của tôi';
    // Bản trước giữ một cuộc trò chuyện trong sessionStorage của tab: đưa vào danh sách một lần rồi bỏ khóa cũ.
    let old = null; try { const raw = sessionStorage.getItem(OLD_CHAT_KEY); sessionStorage.removeItem(OLD_CHAT_KEY); old = JSON.parse(raw); } catch (e) { }
    const moved = talks.adopt(old, now());
    let doing = ''; try { doing = sessionStorage.getItem(DOING) || ''; } catch (e) { }
    const mine = ++entered; loadSent().then(() => { if (mine !== entered) return; const t = moved || talks.get(doing); if (t && !t.away) show(t.id, focus); else fresh(focus); });
  }
  form.addEventListener('submit', async e => {
    e.preventDefault(); const button = form.querySelector('button'), email = form.elements.email.value.trim(), password = form.elements.password.value;
    const tell = text => { fail.textContent = text; fail.hidden = !text; };
    if (!email || !password) return tell('Hãy nhập email và mật khẩu.');
    tell(''); button.disabled = true;
    try { const {user} = await api('POST', '/login', {email, password}); form.reset(); open(user, true); } catch (err) { tell(errorText(err)); } finally { button.disabled = false; }
  });
  /* Đăng ký tối giản: tên, email, mật khẩu và lời đồng ý. Máy chủ còn đòi vai trò, nên gửi giá trị mặc định mà mẫu đăng ký của cổng gửi khi người dùng không đổi gì; đơn vị để trống. Người dùng sửa được ở trang Tài khoản. */
  const DEFAULT_ROLE = 'Nhà sáng tạo';
  reg.addEventListener('submit', async e => {
    e.preventDefault(); const button = reg.querySelector('button'), f = reg.elements, name = f.name.value.trim(), email = f.email.value.trim(), password = f.password.value;
    const tell = text => { regFail.textContent = text; regFail.hidden = !text; };
    const wrong = name.length < 2 ? 'name' : !email ? 'email' : password.length < 8 ? 'password_length' : !f.consent.checked ? 'consent' : '';
    if (wrong) return tell(errorText({code: wrong}));
    tell(''); button.disabled = true;
    try { const {user} = await api('POST', '/register', {name, email, password, role: DEFAULT_ROLE, org: '', consent: true, lang: 'vi'}); reg.reset(); open(user, true); } catch (err) { tell(errorText(err)); } finally { button.disabled = false; }
  });
  function showForm(mode, focus) { signup.hidden = mode !== 'ky'; login.hidden = mode !== 'vao'; if (focus) (mode === 'ky' ? reg : form).elements[mode === 'ky' ? 'name' : 'email'].focus({preventScroll: true}); }
  $('#sang-vao').addEventListener('click', () => showForm('vao', true)); $('#sang-ky').addEventListener('click', () => showForm('ky', true));
  // Các liên kết Đăng ký, Đăng nhập trên trang đưa về khung này (href="#tro-ly") và mở đúng mẫu.
  for (const [id, mode] of [['#dau-ky', 'ky'], ['#moi-ky', 'ky'], ['#dau-vao', 'vao']]) $(id).addEventListener('click', () => { if (shell.hidden) showForm(mode, true); });
  (async () => {
    waiting.hidden = false;
    let me = null; try { me = await api('GET', '/me'); } catch (e) { }
    if (me?.user) return open(me.user, false);
    waiting.hidden = true; showForm('ky', false); // chưa đăng nhập: không đọc, không xóa kho của tài khoản nào
    // Khung tài khoản xem thử nằm ở mẫu đăng nhập: máy chủ chỉ trả khi được bật, giống trang đăng nhập của cổng.
    let shown = null; try { shown = await api('GET', '/demo-login'); } catch (e) { }
    if (!shown?.email || !shown.password) return;
    $('#thu-email').textContent = shown.email; $('#thu-mat-khau').textContent = shown.password; $('#thu').hidden = false;
    $('#thu-dien').addEventListener('click', () => { form.elements.email.value = shown.email; form.elements.password.value = shown.password; fail.hidden = true; form.querySelector('button').focus(); });
  })();
}
})();
