/* Bản thử nghiệm v2: JS thuần, không gọi máy chủ, không lưu gì trên máy người xem. */
(() => {
'use strict';
const root = document.documentElement, motion = root.classList.contains('dong'), $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, span = (p, a, b) => clamp((p - a) / (b - a));
const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const NGHE = '#f6b92c', CHAM = '#1b2150', LA = '#17694f', NON = '#b8e6cb', TUOI = '#25a279', KIEN = '#c63d3f', TRANG = '#fff';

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
function corners(ctx, x, y, s, big) { const a = s * .3, b = s * .09; ctx.beginPath(); ctx.roundRect(x, y, s, s, big ? [a, b, a, b] : [b, a, b, a]); }
/* Một cánh vải n×n mũi. woven: đã dệt tới đâu (thoi đưa qua lại từng hàng). heat: mũi nào đang bị chạm. */
function cloth(ctx, x, y, s, n, pick, {woven = 1, heat, time = 0, base, big = true, view, open = 0} = {}) {
  const c = s / n, m = (n - 1) / 2, total = n * n * woven;
  ctx.save(); corners(ctx, x, y, s, big); ctx.clip();
  if (base) { ctx.fillStyle = base; ctx.fillRect(x, y, s, s * clamp(woven * 1.02)); }
  if (view && open) view();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (j * n + (j % 2 ? n - 1 - i : i) >= total) continue;
    let h = heat ? heat[j * n + i] : 0, k = .9 + (time ? .05 * Math.sin(time * 1.6 + (i + j) * .45) : 0);
    if (open) { // mũi vải tản ra từ giữa, để lại viền; chỗ con trỏ đi qua thì dệt lại
      const edge = Math.min(i, j, n - 1 - i, n - 1 - j), gone = edge < 2 ? 0 : clamp(open * 2.2 - Math.hypot(i - m, j - m) / m); k *= Math.max(1 - gone, h * 1.1); h = gone ? 0 : h; if (k < .03) continue;
    }
    k = c * (k - .62 * h); const o = (c - k) / 2;
    ctx.fillStyle = pick(i - Math.floor(m), j - Math.floor(m)); ctx.fillRect(x + i * c + o, y + j * c + o - h * c * .5, k, k);
  }
  ctx.restore();
}

/* ---------- 1. Mở trang: logo bốn cánh dệt bằng thổ cẩm, mũi chỉ nhấc lên theo con trỏ ---------- */
const PALETTES = [[LA, NGHE, NON, TRANG], ['#d9f3e3', LA, KIEN, TUOI], [TUOI, CHAM, TRANG, NGHE], [CHAM, NGHE, KIEN, NON]];
{
  const canvas = $('.mo-vai'), N = 23, seeds = [4, 12, 21, 8]; let g, S, cx, cy, start = 0;
  const VIEWS = ['assets/ky-son-o.webp?v=1', 'assets/song-lam-o.webp?v=1', 'assets/vinh-o.webp?v=1', 'assets/cua-lo-o.webp?v=1'];
  const petals = PALETTES.map((p, k) => ({open: motion ? 0 : 1, img: Object.assign(new Image(), {onload: wake, src: VIEWS[k]}), hold: 0, pick: motif(seeds[k], p), heat: new Float32Array(N * N), woven: motion ? 0 : 1, dx: 0, dy: 0})), mouse = {x: -1e4, y: -1e4, tx: 0, ty: 0}, tilt = -10 * Math.PI / 180;
  const size = () => { g = fit(canvas); const small = g.w < 900; S = small ? Math.min(g.w * .38, innerHeight * .155) : Math.min(g.w * .226, (g.h - 136) / 2.42); cx = small ? g.w * .5 : g.w - S * 1.2; cy = small ? S * 1.15 + 84 : g.h * .5 + 30; };
  const local = e => { const r = canvas.getBoundingClientRect(), x = e.clientX - r.left - cx, y = e.clientY - r.top - cy, c = Math.cos(-tilt), s = Math.sin(-tilt); return [x * c - y * s, x * s + y * c]; };
  const place = k => { const gap = S * .045; return [k % 2 ? gap : -S - gap, k > 1 ? gap : -S - gap]; };
  $('.mo').addEventListener('pointermove', e => { [mouse.x, mouse.y] = local(e); mouse.tx = mouse.x / S; mouse.ty = mouse.y / S; });
  $('.mo').addEventListener('pointerleave', () => { mouse.x = -1e4; mouse.tx = mouse.ty = 0; });
  canvas.addEventListener('click', e => { // chạm một cánh: dệt lại bằng hoa văn mới
    const [x, y] = local(e), k = petals.findIndex((_, k) => { const [a, b] = place(k); return x > a && x < a + S && y > b && y < b + S; });
    if (k < 0) return; petals[k].pick = motif(hash('' + performance.now()), PALETTES[k]); petals[k].woven = petals[k].open = motion ? 0 : 1; petals[k].hold = 0; wake();
  });
  scene(canvas, (t, dt) => {
    start ||= t; g.ctx.clearRect(0, 0, g.w, g.h); g.ctx.save(); g.ctx.translate(cx, cy); g.ctx.rotate(tilt);
    petals.forEach((p, k) => {
      if (motion && t - start > .15 + k * .22) p.woven = Math.min(1, p.woven + dt / 1.5);
      if (motion && p.woven === 1 && p.img.naturalWidth && (p.hold += dt) > 1 + k * .18) p.open = Math.min(1, p.open + dt / 1.8);
      const [a, b] = place(k), depth = .05 + k * .014, c = S / N, R = S * .2;
      p.dx = lerp(p.dx, clamp(mouse.tx, -2, 2) * S * depth * .6, .06); p.dy = lerp(p.dy, clamp(mouse.ty, -2, 2) * S * depth * .6, .06);
      const x = a + p.dx, y = b + p.dy;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i, d = Math.hypot(x + (i + .5) * c - mouse.x, y + (j + .5) * c - mouse.y); p.heat[q] = Math.max(p.heat[q] * .94, d < R ? 1 - d / R : 0); }
      cloth(g.ctx, x, y, S, N, p.pick, {woven: p.woven, heat: p.heat, time: motion ? t : 0, base: PALETTES[k][0], big: k === 0 || k === 3, open: p.img.naturalWidth ? p.open : 0, view: () => { const z = S * 1.36; g.ctx.save(); g.ctx.translate(x + S / 2 - p.dx * 1.6, y + S / 2 - p.dy * 1.6); g.ctx.rotate(-tilt); g.ctx.drawImage(p.img, -z / 2, -z / 2, z, z); g.ctx.restore(); }});
    });
    g.ctx.restore();
  }, size);
}

/* ---------- Bốn cánh của người xem: chỉ dệt khi họ thật sự làm ---------- */
const done = {}, KEYS = ['y', 'duong', 'dat', 'dau'], NAMES = {y: 'Ý tưởng của bạn đã vào mạng.', duong: 'Bạn đã đi hết năm bước.', dat: 'Bạn đã đi từ núi xuống biển.', dau: 'Bạn đã lật một dấu ấn.'};
const tracker = $('.theo'), notice = $('.bao'); let mine = 'xu-nghe', idea = '', noticeTimer, noticeAt = 0, onDone = () => {};
const hush = () => { clearTimeout(noticeTimer); notice.textContent = ''; };
function say(text) { notice.textContent = text; noticeAt = scrollY; clearTimeout(noticeTimer); noticeTimer = setTimeout(hush, 3200); }
// Cuộn sang chỗ khác thì thông báo cũ tắt ngay. Thẻ nổi lùi đi khi đã thấy tấm vải thật hoặc chân trang.
addEventListener('scroll', () => { if (notice.textContent && Math.abs(scrollY - noticeAt) > innerHeight * .35) hush(); }, {passive: true});
const covered = new Set(), hide = new IntersectionObserver(es => { for (const e of es) covered[e.isIntersecting ? 'add' : 'delete'](e.target); tracker.classList.toggle('lui', covered.size > 0); });
for (const e of [$('.vai'), $('.cuoi')]) hide.observe(e);
function finish(key) {
  if (done[key]) return; done[key] = true; tracker.hidden = false;
  const n = Object.keys(done).length, k = KEYS.indexOf(key), li = $('[data-canh=' + key + ']');
  $$('.hoa i', tracker)[k].classList.add('co'); $('b', tracker).textContent = n + '/4'; li.classList.add('xong'); $('span', li).textContent = 'Đã dệt';
  say(NAMES[key] + (n === 4 ? ' Tấm vải đã đủ bốn cánh.' : ' Dệt xong ' + n + '/4 cánh.')); onDone(k, n);
}

/* ---------- 2. Trí tuệ tập thể: điểm rời → mạng lưới → tấm vải ---------- */
{
  const section = $('.tri'), canvas = $('.tri-mang'), beats = $$('.nhip p'), r = random(7), nodes = [], links = []; let g, cell, mx, my, still = 0;
  const ring = d => { const out = []; for (let i = -d; i <= d; i++) { const j = d - Math.abs(i); out.push([i, j]); if (j) out.push([i, -j]); } return out; };
  const LABELS = ['Cảnh báo sạt lở', 'Nước ao tôm', 'Hoa văn thổ cẩm', 'Xe chạy rỗng', 'Phụ phẩm nông nghiệp'], COLORS = [NGHE, null, NON, null, TUOI, KIEN, null, NGHE];
  for (let d = 0; d < 8; d++) if (COLORS[d]) for (const [i, j] of ring(d)) nodes.push({i, j, color: COLORS[d]});
  nodes.forEach((n, k) => { n.u = r(); n.v = r(); n.phase = r() * 6.28; n.size = 3 + r() * 4; n.at = r(); if (k % 15 === 7) n.label = LABELS[(k - 7) / 15]; });
  // rải đều hơn: đẩy các điểm quá gần nhau ra xa
  for (let pass = 0; pass < 30; pass++) for (const a of nodes) for (const b of nodes) { const dx = a.u - b.u, dy = a.v - b.v, d = Math.hypot(dx, dy); if (d && d < .095) { a.u = clamp(a.u + dx / d * .004, .03, .97); a.v = clamp(a.v + dy / d * .004, .06, .94); } }
  const near = (n, list, k) => list.filter(m => m !== n).sort((a, b) => Math.hypot(a.u - n.u, a.v - n.v) - Math.hypot(b.u - n.u, b.v - n.v)).slice(0, k);
  nodes.forEach(n => near(n, nodes, 3).forEach(m => { if (!links.some(l => l.a === m && l.b === n)) links.push({a: n, b: m, at: r()}); }));
  const extra = [8, 9, 10].flatMap(d => ring(d).sort((a, b) => Math.abs(a[0]) - Math.abs(b[0]) || a[1] - b[1])); let added = 0;
  const words = $('.tri-chu'), area = () => g.w < 900 ? [10, 24, g.w - 20, Math.max(180, words.offsetTop - 44)] : [g.w * .46, 40, g.w * .52, g.h - 80];
  const size = () => { g = fit(canvas); const [x, y, w, h] = area(); cell = Math.min(w, h) / 20; mx = x + w / 2; my = y + h / 2; };
  const add = (u, v, label) => {
    if (added >= extra.length) return say('Tấm vải đã kín chỗ. Hãy cuộn tiếp để xem nó thành hình.');
    const [i, j] = extra[added++], n = {i, j, u, v, color: NGHE, phase: r() * 6.28, size: 8, at: 0, label, mine: true, age: motion ? 0 : 1};
    near(n, nodes, 3).forEach(m => links.push({a: n, b: m, at: 0, mine: true})); nodes.push(n);
    mine = (label || 'cham') + '|' + u.toFixed(3) + v.toFixed(3); if (label) idea = label; finish('y'); wake();
  };
  canvas.addEventListener('click', e => { const b = canvas.getBoundingClientRect(), [x, y, w, h] = area(); add(clamp((e.clientX - b.left - x) / w, .03, .97), clamp((e.clientY - b.top - y) / h, .05, .95)); });
  $('#gop').addEventListener('submit', e => { e.preventDefault(); const input = $('#y-tuong'), text = input.value.trim(); if (!text) { input.focus(); return say('Hãy viết vài chữ về ý tưởng của bạn trước.'); } add(.3 + Math.random() * .4, .25 + Math.random() * .5, text); input.value = ''; });
  const follow = glide(); watch(section);
  scene(section, (t, dt) => {
    const p = motion ? follow(through(section), dt) : .5, web = span(p, .06, .42), turn = span(p, .55, .88), c = g.ctx, [ax, ay, aw, ah] = area();
    if (motion) { const b = p < .3 ? 0 : p < .62 ? 1 : 2; if (still !== b || !beats[b].classList.contains('hien')) { still = b; beats.forEach((e, k) => e.classList.toggle('hien', k === b)); } }
    c.clearRect(0, 0, g.w, g.h);
    for (const n of nodes) {
      if (n.age < 1) n.age = Math.min(1, n.age + dt * 1.6);
      n.t = ease(clamp(turn * 1.5 - n.at * .5)); const wob = motion ? 7 * (1 - n.t) : 0;
      n.x = lerp(ax + n.u * aw + Math.sin(t * .6 + n.phase) * wob, mx + n.i * cell, n.t); n.y = lerp(ay + n.v * ah + Math.cos(t * .5 + n.phase) * wob, my + n.j * cell, n.t);
    }
    c.lineWidth = 1.5; c.lineCap = 'round';
    for (const l of links) {
      const k = l.mine ? ease(l.a.age) : ease(clamp(web * 1.6 - l.at * .6)), fade = 1 - Math.max(l.a.t, l.b.t); if (k <= 0 || fade <= 0) continue;
      c.globalAlpha = fade * (l.mine ? 1 : .55); c.strokeStyle = l.mine ? NGHE : '#8f9ae0'; c.beginPath(); c.moveTo(l.a.x, l.a.y); c.lineTo(lerp(l.a.x, l.b.x, k), lerp(l.a.y, l.b.y, k)); c.stroke();
    }
    c.globalAlpha = 1;
    for (const n of nodes) {
      const pop = n.age === undefined ? 1 : 1 + Math.sin(n.age * Math.PI) * 1.4, s = lerp(n.size * 1.7 * pop, cell * .92, n.t);
      c.fillStyle = n.color; c.beginPath(); c.roundRect(n.x - s / 2, n.y - s / 2, s, s, lerp(s / 2, 1, n.t)); c.fill();
    }
    c.font = '500 15px "Be Vietnam Pro",sans-serif'; c.textBaseline = 'middle';
    for (const n of nodes) if (n.label) { const w = c.measureText(n.label).width, left = n.x + w + 18 > g.w; c.globalAlpha = 1 - clamp(n.t * 3); if (!c.globalAlpha) continue; c.lineWidth = 5; c.strokeStyle = CHAM; c.fillStyle = n.mine ? NGHE : TRANG; const x = left ? n.x - w - 14 : n.x + 14; c.strokeText(n.label, x, n.y); c.fillText(n.label, x, n.y); }
    c.globalAlpha = 1;
  }, size);
}

/* ---------- 3. Hành trình: một sợi chỉ đổi hình qua năm bước, từ rối tới sản phẩm nằm trong tay người nuôi tôm ---------- */
if (motion) {
  const M = 480, steps = $$('.buoc'), shapes = steps.map(s => { const path = $('path', s), len = path.getTotalLength(); return Array.from({length: M}, (_, k) => { const q = path.getPointAtLength(len * k / (M - 1)); return [q.x, q.y]; }); });
  const box = $('.cac-buoc'), canvas = $('.san canvas'), svg = $('.soi'), base = $('.soi-nen'), line = $('.soi-ve'), screen = new Path2D('M135 60H265A30 30 0 0 1 295 90V310A30 30 0 0 1 265 340H135A30 30 0 0 1 105 310V90A30 30 0 0 1 135 60Z'), water = new Path2D('M105 270C125 250 150 250 168 270S212 290 232 270S275 250 295 270V310A30 30 0 0 1 265 340H135A30 30 0 0 1 105 310Z'), drop = new Path2D('M200 112C218 142 234 160 234 182A34 34 0 0 1 166 182C166 160 182 142 200 112Z'); let g, len = 1, mids = [], drawn = '';
  // Sợi chỉ không gãy góc được. Mỗi hình có sẵn các bản mềm dần (trung bình có trọng số dọc theo sợi, hai đầu giữ nguyên):
  // vừa bắt đầu đổi hình là góc cạnh tan thành đường cong, chỉ khi cuộn xong mới rõ cạnh trở lại.
  const SOFT = [0, 2, 5, 9, 16, 27], soft = shapes.map(pts => SOFT.map(sigma => {
    if (!sigma) return pts; const R = sigma * 3, W = Array.from({length: 2 * R + 1}, (_, i) => Math.exp(-((i - R) ** 2) / (2 * sigma * sigma))), sum = W.reduce((a, b) => a + b);
    const at = (q, d) => q < 0 ? 2 * pts[0][d] - pts[-q][d] : q >= M ? 2 * pts[M - 1][d] - pts[2 * M - 2 - q][d] : pts[q][d];
    return pts.map((_, q) => [0, 1].map(d => W.reduce((a, w, i) => a + w * at(q + i - R, d), 0) / sum));
  }));
  const X = new Float32Array(M), Z = new Float32Array(M), U = new Float32Array(M), V = new Float32Array(M);
  function round(R) { // chia lại điểm cho đều theo chiều dài rồi lấy trung bình ba lượt: mấu nhọn nào cũng thành khúc cong
    let sum = 0; for (let q = 1; q < M; q++) sum += Math.hypot(X[q] - X[q - 1], Z[q] - Z[q - 1]);
    const step = sum / (M - 1); let j = 1, gone = 0, d = Math.hypot(X[1] - X[0], Z[1] - Z[0]);
    for (let q = 0; q < M; q++) { const want = q * step; while (j < M - 1 && gone + d < want) { gone += d; j++; d = Math.hypot(X[j] - X[j - 1], Z[j] - Z[j - 1]); } const m = d ? clamp((want - gone) / d) : 0; U[q] = lerp(X[j - 1], X[j], m); V[q] = lerp(Z[j - 1], Z[j], m); }
    X.set(U); Z.set(V);
    for (let pass = 0; pass < 3; pass++) for (const [from, to] of [[X, U], [Z, V]]) {
      const at = q => q < 0 ? 2 * from[0] - from[-q] : q >= M ? 2 * from[M - 1] - from[2 * M - 2 - q] : from[q];
      let run = 0; for (let i = -R; i <= R; i++) run += at(i); for (let q = 0; q < M; q++) { to[q] = run / (2 * R + 1); run += at(q + R + 1) - at(q - R); } from.set(to);
    }
  }
  const size = () => {
    g = fit(canvas); const edge = box.getBoundingClientRect().top; drawn = ''; mids = steps.map(s => { const h = $('h3', s).getBoundingClientRect(); return h.top + h.height / 2 - edge; });
    const w = svg.clientWidth, H = box.clientHeight; let d = 'M' + w * .5 + ' 0', y = 0;
    mids.forEach((m, k) => { const x = k % 2 ? w * .2 : w * .8, h = (m - y) / 2, px = k ? (k % 2 ? w * .8 : w * .2) : w * .5; d += `C${px} ${y + h} ${x} ${m - h} ${x} ${m}`; y = m; });
    d += `C${mids.length % 2 ? w * .8 : w * .2} ${(y + H) / 2} ${w * .5} ${(y + H) / 2} ${w * .5} ${H}`;
    base.setAttribute('d', d); line.setAttribute('d', d); len = line.getTotalLength(); line.style.strokeDasharray = len;
  };
  const follow = glide(9); watch(box);
  scene($('.hanh-than'), (t, dt) => {
    const small = g.w < 1 || innerWidth < 900, y = follow(VH * (small ? .74 : .5) - top(box), dt); // điểm đang đọc
    line.style.strokeDashoffset = len * (1 - clamp(y / tall(box)));
    let k = 0; while (k < mids.length - 1 && y > mids[k + 1]) k++;
    const f = k < mids.length - 1 ? span((y - mids[k]) / (mids[k + 1] - mids[k]), .2, .9) : 0, stage = k + f;
    if (stage > 3.7) finish('duong');
    const live = stage < 1 || stage > 3 || f > 0, now = stage.toFixed(4); if (!live && drawn === now) return; drawn = now; // hình đang đứng yên thì không vẽ lại
    const c = g.ctx, u = Math.min(g.w, g.h * (small ? .98 : .86)) / 400, messy = clamp(1 - stage);
    c.clearRect(0, 0, g.w, g.h); c.save(); c.translate((g.w - 400 * u) / 2, (g.h - 400 * u) / 2); c.scale(u, u);
    const end = clamp((stage - 3.82) / .18); // sản phẩm có khối, có màu, có tín hiệu
    if (end) {
      c.globalAlpha = end; c.translate(0, Math.sin(t * 1.8) * 4 * end); c.fillStyle = TRANG; c.fill(screen); c.fillStyle = NON; c.fill(water); c.fillStyle = TUOI; c.fill(drop);
      c.globalAlpha = 1;
    }
    c.lineWidth = 7; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = KIEN; c.beginPath();
    // Giữa hai bước, sợi chỉ được kéo căng thành một gợn sóng rồi mới cuộn thành hình kế, nên hai hình không bao giờ chồng dở lên nhau.
    const A = shapes[k], B = shapes[Math.min(k + 1, 4)], pulled = f ? Math.sin(Math.PI * f) ** 2 : 0, level = Math.min(1, pulled * 2.6) * (SOFT.length - 1), low = Math.min(SOFT.length - 2, Math.floor(level)), mix = level - low, forms = soft[f < .5 ? k : Math.min(k + 1, 4)], F = forms[low], G = forms[low + 1], straight = pulled * pulled * (3 - 2 * pulled), jig = messy * 5 * (1 - straight), y0 = lerp(A[0][1], B[0][1], f), y1 = lerp(A[M - 1][1], B[M - 1][1], f);
    for (let q = 0; q < M; q++) { const v = q / (M - 1); X[q] = lerp(lerp(F[q][0], G[q][0], mix), 10 + 380 * v, straight) + jig * Math.sin(t * 2 + q * .13); Z[q] = lerp(lerp(F[q][1], G[q][1], mix), lerp(y0, y1, v) + 14 * Math.sin(v * 19 + t * 2), straight) + jig * Math.cos(t * 1.7 + q * .11); }
    if (pulled) round(Math.max(1, Math.round(11 * Math.min(1, pulled * 2))));
    for (let q = 0; q < M; q++) q ? c.lineTo(X[q], Z[q]) : c.moveTo(X[q], Z[q]);
    c.stroke();
    if (end) { // dấu báo ở góc màn hình
      const s = t * .7 % 1; c.globalAlpha = end * (1 - s); c.lineWidth = 4; c.strokeStyle = NGHE; c.beginPath(); c.arc(292, 66, 27 + s * 26, 0, 6.2832); c.stroke();
      c.globalAlpha = 1; c.translate(292, 66); c.scale(end, end); c.fillStyle = NGHE; c.beginPath(); c.arc(0, 0, 27, 0, 6.2832); c.fill(); c.fillStyle = CHAM; c.beginPath(); c.roundRect(-3.5, -16, 7, 19, 3.5); c.fill(); c.beginPath(); c.arc(0, 12, 4, 0, 6.2832); c.fill();
    }
    c.restore();
  }, size);
  document.fonts?.ready.then(remeasure);
} else watchEnd($('.buoc:last-child'), 'duong');
function watchEnd(el, key) { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { finish(key); io.disconnect(); } }, {threshold: .6}); io.observe(el); }

/* ---------- 4. Xuôi dòng Lam: màn rộng là năm cảnh ghim nối nhau, điện thoại vuốt bằng tay ---------- */
{
  const river = $('.dong-song'), stage = $('.dong-ghim'), lands = $$('.vung'), images = lands.map(l => $('img', l)), clouds = $$('.may i'), left = $('.la-trai'), right = $('.la-phai'), night = $('.dem'), svg = $('.song'), base = $('.song-nen'), line = $('.song-ve'); let wide = false, len = 1;
  if (!motion) watchEnd(lands[4], 'dat');
  else {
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
        const all = stage.scrollWidth - stage.clientWidth, x = stage.scrollLeft; if (x > all * .92) finish('dat');
        lands.forEach((l, k) => { const p = clamp((l.offsetLeft + l.offsetWidth - x) / (innerWidth + l.offsetWidth)); images[k].style.transform = `translate3d(${-13.8 * p}%,0,0)`; if (k === 3) night.style.opacity = .85 * clamp((p - .5) * 3); });
        return;
      }
      const p = follow(through(river), dt), q = p * 5; line.style.strokeDashoffset = len * (1 - p); if (p > .9) finish('dat');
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

/* ---------- 5. Dấu ấn: tấm vải nghiêng theo con trỏ, lật để đọc ---------- */
$$('.tam canvas').forEach((canvas, k) => {
  const P = [[CHAM, NGHE, KIEN, TRANG], [LA, NGHE, NON, TRANG], [KIEN, NGHE, CHAM, TRANG], [NGHE, CHAM, LA, TRANG]][(k + (k >> 2)) % 4], pick = motif(+canvas.dataset.hoa * 97, P);
  const paint = () => { const {ctx, w, h} = fit(canvas), c = Math.max(8, w / 32), nx = Math.ceil(w / c / 2), ny = Math.ceil(h / c / 2); ctx.fillStyle = P[0]; ctx.fillRect(0, 0, w, h); for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) { ctx.fillStyle = pick(i, j); ctx.fillRect(w / 2 + (i - .45) * c, h / 2 + (j - .45) * c, c * .9, c * .9); } };
  scenes.push({el: canvas, on: false, draw() {}, size: paint}); paint();
});
const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
$$('.tam').forEach(card => {
  const body = $('.tam-than', card), back = $('.tam-sau', card), front = $('.tam-truoc', card), open = $('.tam-mo', card), shut = $('.tam-dong', card);
  const flip = (on, focus = true) => { card.classList.toggle('mo-ra', on); back.inert = !on; front.inert = on; open.setAttribute('aria-expanded', on); if (focus) (on ? shut : open).focus({preventScroll: true}); if (on) finish('dau'); };
  flip(false, false); open.addEventListener('click', () => flip(true)); shut.addEventListener('click', () => flip(false));
  card.addEventListener('keydown', e => { if (e.key === 'Escape' && !back.inert) flip(false); });
  if (fine && motion) {
    card.addEventListener('pointermove', e => { const r = card.getBoundingClientRect(); body.classList.add('re'); body.style.setProperty('--doc', ((e.clientX - r.left) / r.width - .5) * 12 + 'deg'); body.style.setProperty('--ngang', (.5 - (e.clientY - r.top) / r.height) * 9 + 'deg'); });
    card.addEventListener('pointerleave', () => { body.classList.remove('re'); body.style.removeProperty('--doc'); body.style.removeProperty('--ngang'); });
  }
});

/* ---------- Tấm vải của bạn ---------- */
{
  const canvas = $('.vai-hinh'), N = 21, woven = [0, 0, 0, 0], PAL = [[LA, NGHE, NON, TRANG], [NON, LA, KIEN, CHAM], [TUOI, CHAM, TRANG, NGHE], [NGHE, CHAM, KIEN, TRANG]], bits = []; let g, picks = [], party = false, partied = false;
  const design = () => picks = PAL.map((p, k) => motif(hash(mine + k), p));
  const paint = (ctx, w, h, time, dt) => {
    const S = Math.min(w, h) * .38, gap = S * .04; ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(-10 * Math.PI / 180);
    KEYS.forEach((key, k) => {
      const x = k % 2 ? gap : -S - gap, y = k > 1 ? gap : -S - gap, big = k === 0 || k === 3;
      ctx.save(); corners(ctx, x, y, S, big); ctx.clip(); ctx.strokeStyle = '#4a53a0'; ctx.lineWidth = 1.5; for (let i = 0; i <= N; i++) { ctx.beginPath(); ctx.moveTo(x + i * S / N, y); ctx.lineTo(x + i * S / N, y + S); ctx.stroke(); } ctx.restore(); // sợi dọc đang chờ
      if (done[key]) woven[k] = motion ? Math.min(1, woven[k] + dt / 1.8) : 1;
      if (woven[k]) cloth(ctx, x, y, S, N, picks[k], {woven: woven[k], base: PAL[k][0], time, big});
    });
    ctx.restore();
  };
  design();
  const s = scene(canvas, (t, dt) => {
    const c = g.ctx; c.clearRect(0, 0, g.w, g.h); paint(c, g.w, g.h, motion ? t : 0, dt);
    if (party && !partied && woven.every(v => v === 1)) { partied = true; if (motion) for (let k = 0; k < 130; k++) { const a = Math.random() * 6.28, v = 120 + Math.random() * 420; bits.push({x: g.w / 2, y: g.h / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, s: 5 + Math.random() * 9, c: [NGHE, NON, KIEN, TUOI, TRANG][k % 5], life: 1}); } }
    for (const b of bits) { b.life -= dt / 1.9; b.vy += 420 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.life > 0) { c.globalAlpha = Math.min(1, b.life * 2); c.fillStyle = b.c; c.fillRect(b.x, b.y, b.s, b.s); } }
    c.globalAlpha = 1; if (bits.length && bits.every(b => b.life <= 0)) bits.length = 0;
  }, () => { g = fit(canvas); });
  onDone = (k, n) => {
    if (k === 0) design();
    if (n === 4) { party = true; $('.vai-loi').textContent = (idea ? 'Tấm vải này mang ý tưởng “' + idea + '” của bạn. ' : '') + 'Hoa văn sinh ra từ chính chỗ bạn đặt ý tưởng, nên không tấm nào giống tấm nào.'; $('#luu').hidden = false; }
    if (s.on) wake();
  };
  $('#luu').addEventListener('click', () => {
    const out = document.createElement('canvas'); out.width = out.height = 1200; const c = out.getContext('2d'); c.fillStyle = CHAM; c.fillRect(0, 0, 1200, 1200); paint(c, 1200, idea ? 1100 : 1200, 0, 9);
    if (idea) { c.fillStyle = TRANG; c.textAlign = 'center'; c.font = '600 44px "Phudu","Be Vietnam Pro",sans-serif'; c.fillText(idea, 600, 1140, 1080); }
    out.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'tam-vai-cua-toi.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); say('Đã lưu tấm vải của bạn.'); });
  });
}

/* ---------- Chồng vải trải ra thành từng tấm; bốn cánh rời khép thành bức tranh ---------- */
if (motion) {
  const list = $('.cac-tam'), cards = $$('.tam'); let from = [], spread = false;
  const size = () => { spread = innerWidth >= 1200; cards.forEach(c => c.style.transform = ''); const w = list.clientWidth, y0 = cards[0].offsetTop; from = cards.map((c, k) => [w / 2 - c.offsetLeft + list.offsetLeft - c.offsetWidth / 2, y0 + 40 - c.offsetTop, (k - 3.5) * 3.2]); cards.forEach((c, k) => { c.style.position = 'relative'; c.style.zIndex = cards.length - k; }); };
  const near = glide(), join = glide(); watch(list);
  scene(list, (_, dt) => { if (!spread) return; const p = near(clamp((VH - top(list)) / VH), dt); cards.forEach((c, k) => { const t = 1 - ease(span(p, .12 + k * .015, .42 + k * .015)); c.style.transform = t ? `translate(${from[k][0] * t}px,${from[k][1] * t}px) rotate(${from[k][2] * t}deg)` : ''; }); }, size);
  const flower = $('.moi-hoa'), parts = $$('div', flower), away = [[-26, -30, -16], [12, -38, 14], [-34, 30, 12], [8, 40, -18]];
  watch(flower);
  scene(flower, (_, dt) => { const t = 1 - ease(join(clamp((VH - top(flower)) / Math.min(VH, tall(flower) + VH * .25) * 1.25 - .25), dt)); parts.forEach((e, k) => e.style.transform = t > .001 ? `translate(${away[k][0] * t}%,${away[k][1] * t}%) rotate(${away[k][2] * t}deg)` : ''); });
  /* Sợi chỉ đỏ đi từ cảnh trước sang cảnh sau. data-chi: điểm đầu và điểm cuối theo phần trăm bề ngang. */
  $$('[data-chi]').forEach(sec => {
    let [a, b] = sec.dataset.chi.split(',').map(v => v / 100), at = .66; const follow = glide(9), tail = sec.previousElementSibling?.querySelector('.cac-buoc'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path')); let len = 1;
    svg.setAttribute('class', 'chi'); svg.setAttribute('aria-hidden', 'true'); sec.append(svg);
    watch(svg);
    scene(svg, (_, dt) => { path.style.strokeDashoffset = len * (1 - follow(clamp((VH * at - top(svg)) / tall(svg)), dt)); }, () => {
      if (tail) { // nối liền với sợi chỉ của hành trình: cùng chỗ, cùng nhịp
        const r = tail.getBoundingClientRect(), s = sec.getBoundingClientRect(), into = innerWidth < 900 ? 60 : innerHeight * .12; a = (r.left + $('.soi', tail).clientWidth / 2 - s.left) / s.width; at = innerWidth < 900 ? .74 : .5; svg.style.top = r.bottom - s.top + 'px'; svg.style.height = s.top - r.bottom + into + 'px';
      }
      const w = svg.clientWidth, h = svg.clientHeight, m = (a + b) / 2 * w, u = Math.min(60, w * .08);
      path.setAttribute('d', `M${a * w} 0C${a * w} ${h * .3} ${m + u * 2} ${h * .25} ${m + u} ${h * .5}S${m - u * 1.6} ${h * .72} ${m - u * .6} ${h * .5}S${b * w} ${h * .55} ${b * w} ${h}`); len = path.getTotalLength(); path.style.strokeDasharray = len;
    });
  });
}

/* ---------- Nút hút nhẹ theo con trỏ ---------- */
if (fine && motion) $$('.hut').forEach(b => {
  b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.translate = (e.clientX - r.left - r.width / 2) * .18 + 'px ' + (e.clientY - r.top - r.height / 2) * .28 + 'px'; });
  b.addEventListener('pointerleave', () => { b.animate([{translate: b.style.translate}, {translate: '0 0'}], {duration: 350, easing: 'cubic-bezier(.2,1.6,.4,1)'}); b.style.translate = ''; });
});
})();
