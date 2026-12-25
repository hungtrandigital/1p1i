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

/* ---------- Khung trợ lý: đăng ký hoặc đăng nhập rồi trò chuyện, không rời trang ---------- */
{
  const assistant = V3Assistant; // nơi duy nhất biết trợ lý là kịch bản hay mô hình thật
  const HANDOFF_KEY = 'iw-handoff', CHAT_KEY = 'iw-v3-chat', MAX = 300, TURNS = 200, ROUTES = ['/#brainstorm', '/#research', '/#plan', '/#production'], EMPTY = 'Để sau, chưa trả lời'; // cổng (app.js) nhận bản nháp bằng khóa này, một lần rồi xóa
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const waiting = $('#cho'), signup = $('#ky'), reg = $('#ky-form'), regFail = $('#ky-loi'), login = $('#vao'), chat = $('#tro'), form = $('#vao-form'), fail = $('#vao-loi'), log = $('#loi'), chips = $('#goi-y'), ask = $('#tro-form'), box = $('#tro-o');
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

  /* Trò chuyện. Chữ người dùng gõ và chữ lấy từ dữ liệu đều đưa vào trang bằng textContent. */
  let conversation = [], who = '', owner = '', guest = false, busy = false, round = 0, carry = null, handed = false, deep = false, live = [];
  const hero = $('#mo'), legs = $('#chang'), stop = $('#luu');
  const scroller = $('#loi-khung'), bottom = () => { scroller.scrollTop = scroller.scrollHeight; };
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; // bấm gợi ý trên điện thoại thì không gọi bàn phím lên lại
  function offer(choices) { chips.replaceChildren(...choices.map(c => { const b = el('button', c === assistant.SKIP ? 'sau' : '', c); b.type = 'button'; b.addEventListener('click', () => say(c, true)); return b; })); }
  /* Chuyển sang cổng: ghi vào sessionStorage rồi mở cổng; cổng tự kiểm lại từng ô trước khi dùng. */
  function handOff(payload, href, button) {
    if (handed) return; // một trang chỉ chuyển một lần: trang được trình duyệt khôi phục khi bấm Quay lại còn nhiều nút sống, không nút nào được ghi bản thứ hai
    handed = true; button.disabled = true;
    try { sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(payload)); sessionStorage.removeItem(CHAT_KEY); } catch (e) { handed = false; button.disabled = false; return answer({steps: [], sources: [], choices: [], text: 'Trình duyệt đang chặn lưu tạm nên chưa chuyển được bản nháp. Bạn chép nội dung ở trên lại rồi thử mở bằng trình duyệt khác nhé.'}); }
    location.href = href;
  }
  function draftCard(d) {
    const card = el('div', 'nhap'), list = el('dl'), actions = el('div', 'nhap-viec'), keep = el('button', 'chinh', 'Mở bản nháp để viết tiếp'), again = el('button', '', 'Làm lại'), other = el('p', 'nhap-khac', 'Bạn đã có sẵn tài liệu viết về sáng kiến, không cần bản nháp này? '), send = el('a', '', 'Nộp hồ sơ có sẵn');
    if (d.fresh) card.append(el('p', 'nhap-moi', 'Chuyện do chính bạn nêu'));
    card.append(el('h3', '', d.title));
    for (const [name, value] of d.rows || [['Chuyện gì đang xảy ra', d.problem], ['Ai hay gặp', d.users], ['Bạn muốn thử gì', d.solution], ['Gắn với bài toán', d.challengeTitle || 'Ý tưởng tự do']]) list.append(el('dt', '', name), el('dd', '', value));
    keep.type = again.type = 'button'; send.href = '/#submit';
    // Khi đã sang các chặng sau, nút này mang theo mọi thứ đã có và mở đúng bước đang làm, không bỏ rơi câu trả lời nào.
    keep.addEventListener('click', () => { const now = carry && carry.stage > 0 ? carry : {title: d.title, problem: d.problem, users: d.users, solution: d.solution, challenge: d.challenge, stage: 0}; handOff(now, ROUTES[now.stage], keep); });
    again.addEventListener('click', restart);
    other.append(send); actions.append(keep, again); card.append(list, actions, other); return card;
  }
  const rowsInto = (list, rows) => { for (const [name, value] of rows) { const dd = el('dd', value ? '' : 'trong', value || EMPTY); list.append(el('dt', '', name), dd); } };
  function summaryCard(s) { const card = el('div', 'tom'), list = el('dl'); rowsInto(list, s.rows); card.append(el('h3', '', s.title), list); return card; }
  /* Thẻ hồ sơ cuối: mọi ô, mục cổng cần mà còn thiếu, và một nút mở hồ sơ ở bước có nút Gửi hồ sơ. Trang này không gửi gì cả. */
  function dossierCard(d, payload) {
    for (const b of live) b.disabled = true; // thẻ hồ sơ cũ giữ bản chụp cũ: chỉ thẻ mới nhất còn bấm được
    const card = el('div', 'nhap ho-so'), list = el('dl'), actions = el('div', 'nhap-viec'), open = el('button', 'chinh', typeof d.open === 'string' ? d.open : 'Mở hồ sơ để xem lại và gửi'), again = el('button', '', 'Làm lại');
    if (d.fresh) card.append(el('p', 'nhap-moi', 'Chuyện do chính bạn nêu'));
    card.append(el('h3', '', d.title)); rowsInto(list, d.rows.slice(1));
    const check = d.missing.length ? el('p', 'nhap-thieu', 'Để gửi được thì còn thiếu: ' + d.missing.join(', ') + '.') : el('p', 'nhap-thieu nhap-du', 'Đã đủ các mục cần để gửi.');
    open.type = again.type = 'button'; open.addEventListener('click', () => handOff(payload, ROUTES[payload.stage], open)); again.addEventListener('click', restart);
    live = [open, again]; actions.append(open, again); card.append(list, check, el('p', 'nhap-chua', d.note), actions); return card;
  }
  /* Dòng tiến độ và nút dừng: carry là mọi thứ đã có tới lúc này, nên dừng ở đâu cũng mang theo đủ. */
  function mark(reply) {
    if (!reply.progress) return; // lời báo lỗi của trang không làm mất chỗ đang đứng
    carry = reply.carry && typeof reply.carry.title === 'string' && Number.isInteger(reply.carry.stage) && ROUTES[reply.carry.stage] ? reply.carry : null;
    const p = reply.progress; stop.hidden = !(carry && p && p.at > 0); legs.hidden = !p; if (!p) return;
    deep = p.at > 0;
    legs.replaceChildren(...p.legs.map((name, k) => { const li = el('li', k < p.at ? 'qua' : k === p.at ? 'day' : '', name); if (k === p.at) li.setAttribute('aria-current', 'step'); if (k < p.at) li.append(el('span', 'an', ' (đã xong)')); return li; }));
  }
  stop.addEventListener('click', () => { if (carry && !busy) handOff(carry, ROUTES[carry.stage], stop); });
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
    offer(reply.choices); if (reply.link) { const a = el('a', '', reply.link.text); a.href = reply.link.href; chips.prepend(a); } bottom();
  }
  async function turn() {
    const mine = round; busy = true; ask.querySelector('button').disabled = true;
    let reply; try { reply = await assistant.reply(conversation, {name: who, ideas: saved, demo: guest}); } catch (e) { reply = {steps: [], sources: [], choices: [], text: 'Trợ lý chưa trả lời được. Bạn hãy thử gửi lại.'}; }
    if (mine !== round) return;
    conversation.push({role: 'assistant', text: reply.text}); await answer(reply, mine);
    if (mine === round) { busy = false; ask.querySelector('button').disabled = false; }
  }
  function say(text, chip) {
    text = String(text).replace(/\s+/g, ' ').trim().slice(0, MAX); if (!text || busy) return;
    conversation.push({role: 'user', text}); log.append(el('li', 'ban', text)); hero.classList.add('dang-noi'); remember(); chips.replaceChildren(); box.value = ''; bottom(); if (!(chip && touch)) box.focus({preventScroll: true}); turn();
  }
  function start() { round++; conversation = []; busy = false; carry = null; handed = deep = false; live = []; stop.disabled = false; stop.hidden = legs.hidden = true; hero.classList.remove('dang-noi'); log.replaceChildren(); chips.replaceChildren(); turn(); }
  function restart() { if (deep && !confirm('Làm lại thì cuộc trò chuyện này sẽ mất, bạn phải kể lại từ đầu. Bạn vẫn muốn làm lại chứ?')) return; forget(); start(); box.focus({preventScroll: true}); }
  /* Cuộc trò chuyện dài nên tải lại trang không được làm mất: giữ các câu người dùng đã nói trong sessionStorage của tab, gắn với mã tài khoản.
     Chỉ giữ lời người dùng; lời trợ lý được tính lại từ đó. Ai cùng nguồn cũng ghi được vào khóa này, nên khi đọc lại phải kiểm: đúng tài khoản, toàn chuỗi, có giới hạn. */
  const forget = () => { try { sessionStorage.removeItem(CHAT_KEY); } catch (e) { } };
  function remember() { if (!owner) return; try { sessionStorage.setItem(CHAT_KEY, JSON.stringify({user: owner, said: conversation.filter(m => m.role === 'user').map(m => m.text).slice(0, TURNS)})); } catch (e) { } }
  function recall() {
    let d; try { d = JSON.parse(sessionStorage.getItem(CHAT_KEY)); } catch (e) { d = null; }
    const clean = t => typeof t === 'string' ? t.replace(/\s+/g, ' ').trim() : '';
    if (!owner || !d || typeof d !== 'object' || d.user !== owner || !Array.isArray(d.said) || !d.said.length || d.said.length > TURNS || d.said.some(t => !clean(t) || clean(t).length > MAX)) { forget(); return null; }
    return d.said.map(clean);
  }
  async function resume(said) {
    const mine = ++round; conversation = []; busy = true; ask.querySelector('button').disabled = true; log.replaceChildren(); chips.replaceChildren(); hero.classList.add('dang-noi'); log.setAttribute('aria-busy', 'true');
    try {
      for (const text of [null, ...said]) {
        if (text !== null) { conversation.push({role: 'user', text}); log.append(el('li', 'ban', text)); }
        const reply = await assistant.reply(conversation, {name: who, ideas: saved, demo: guest}); if (mine !== round) return;
        conversation.push({role: 'assistant', text: reply.text}); await answer(reply, mine, true);
      }
    } catch (e) { if (mine === round) { forget(); start(); } return; } finally { log.setAttribute('aria-busy', 'false'); }
    if (mine === round) { busy = false; ask.querySelector('button').disabled = false; bottom(); }
  }
  ask.addEventListener('submit', e => { e.preventDefault(); say(box.value); });

  /* Chỉ đọc, không ghi. Tài khoản thường: bản lưu trên máy chủ. Tài khoản xem thử dùng chung nên cổng để nháp trên máy này (STATE_KEY trong account.js); ở đây cũng chỉ đếm bản trên máy. */
  let saved = 0, entered = 0;
  async function countIdeas(user) {
    try { const s = user.demo ? JSON.parse(localStorage.getItem('innovationworks-na-v1') || 'null') : (await api('GET', '/state')).state; return Array.isArray(s?.ideas) ? s.ideas.filter(i => i && typeof i === 'object').length : 0; } catch (e) { return 0; }
  }
  function open(user, focus) { who = typeof user.name === 'string' ? user.name.trim().slice(0, 60) : ''; guest = !!user.demo; owner = typeof user.id === 'string' && user.id.length <= 80 && !user.demo ? user.id : ''; /* tài khoản xem thử dùng chung nên không giữ cuộc trò chuyện */ waiting.hidden = login.hidden = signup.hidden = true; chat.hidden = false;
    $('#dau-vao').hidden = $('#dau-ky').hidden = true; $('#dau-ten').textContent = who; $('#dau-ten').hidden = !who;
    // Số ý tưởng đã lưu chỉ để nhắc trong lời chào: đọc xong mới chào, đọc không được thì coi như chưa có.
    const mine = ++entered; saved = 0; countIdeas(user).then(n => { if (mine !== entered) return; saved = n; const said = recall(); if (said) resume(said); else start(); if (focus) box.focus({preventScroll: true}); }); }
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
  function show(mode, focus) { signup.hidden = mode !== 'ky'; login.hidden = mode !== 'vao'; if (focus) (mode === 'ky' ? reg : form).elements[mode === 'ky' ? 'name' : 'email'].focus({preventScroll: true}); }
  $('#sang-vao').addEventListener('click', () => show('vao', true)); $('#sang-ky').addEventListener('click', () => show('ky', true));
  // Các liên kết Đăng ký, Đăng nhập trên trang đưa về khung này (href="#tro-ly") và mở đúng mẫu.
  for (const [id, mode] of [['#dau-ky', 'ky'], ['#moi-ky', 'ky'], ['#dau-vao', 'vao']]) $(id).addEventListener('click', () => { if (chat.hidden) show(mode, true); });
  (async () => {
    waiting.hidden = false;
    let me = null; try { me = await api('GET', '/me'); } catch (e) { }
    if (me?.user) return open(me.user, false);
    forget(); waiting.hidden = true; show('ky', false); // chưa đăng nhập: không giữ cuộc trò chuyện của ai
    // Khung tài khoản xem thử nằm ở mẫu đăng nhập: máy chủ chỉ trả khi được bật, giống trang đăng nhập của cổng.
    let shown = null; try { shown = await api('GET', '/demo-login'); } catch (e) { }
    if (!shown?.email || !shown.password) return;
    $('#thu-email').textContent = shown.email; $('#thu-mat-khau').textContent = shown.password; $('#thu').hidden = false;
    $('#thu-dien').addEventListener('click', () => { form.elements.email.value = shown.email; form.elements.password.value = shown.password; fail.hidden = true; form.querySelector('button').focus(); });
  })();
}
})();
