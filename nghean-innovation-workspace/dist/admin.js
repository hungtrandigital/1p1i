/* Giao diện trang quản trị. Mọi thay đổi dữ liệu gọi execute() trong admin-core.js. */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const day = iso => iso ? new Date(iso).toLocaleDateString('vi-VN') : '';
const moment = iso => new Date(iso).toLocaleString('vi-VN', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
const num = (n, d = 1) => Number(n).toLocaleString('vi-VN', {maximumFractionDigits: d});
const lines = v => esc(v).replace(/\n/g, '<br>');
const fileSize = n => !n ? '' : n >= 1048576 ? num(n / 1048576) + ' MB' : num(Math.max(1, Math.round(n / 1024)), 0) + ' KB';

/* Chuyên gia có tài khoản chỉ là chính mình. Cán bộ không xem thay vai của chuyên gia đã có tài khoản. */
const pickActor = id => remote?.expert ? db.experts[0] : (!hasAccount(id) && findActor(id)) || OFFICERS[0];
let actor = OFFICERS[0]; // đọc lại từ kho ở mỗi lần vẽ, vì hồ sơ chuyên gia sửa được
let tab = 'dossier', shownCase = null, detailOpen = false, toastTimer;
const NO_FILTER = {q: '', status: '', sector: '', late: false, sort: '', pq: '', pstatus: '', lq: '', lactor: '', rsector: '', handler: '', pkind: '', eq: '', esector: '', eload: ''};
const filters = {...NO_FILTER, period: '0', dim: 'sector'};

const NAV = [
  ['dashboard', 'Tổng quan', ['coord', 'auth'], 'Điều hành', 'M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6'],
  ['work', 'Việc của tôi', ['expert'], 'Thẩm định', 'M9 4h6v3H9zM9 5H5v16h14V5h-4M8.5 14l2.5 2.5 4.5-5'],
  ['done', 'Phiếu đã gửi', ['expert'], 'Thẩm định', 'M4 12l16-8-5 16-3.5-6.500zM11.500 13.500 20 4'],
  ['me', 'Thông tin của tôi', ['expert'], 'Thẩm định', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c.5-4.500 3.500-7 8-7s7.500 2.500 8 7'],
  ['cases', 'Hồ sơ sáng kiến', ['coord', 'auth'], 'Nghiệp vụ', 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6'],
  ['evaluation', 'Thẩm định', ['coord', 'auth'], 'Nghiệp vụ', 'M9 4h6v3H9zM9 5H5v16h14V5h-4M8.5 14l2.5 2.5 4.5-5'],
  ['experts', 'Chuyên gia', ['coord', 'auth'], 'Nghiệp vụ', 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500'],
  ['results', 'Kết quả ứng dụng', ['coord', 'auth'], 'Nghiệp vụ', 'M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM9 14l-1.5 7 4.5-2.500 4.500 2.500L15 14'],
  ['problems', 'Bài toán', ['coord', 'auth'], 'Nghiệp vụ', 'M12 3a6 6 0 0 0-3.500 10.900V17h7v-3.100A6 6 0 0 0 12 3zM9.500 21h5'],
  ['assistant', 'Trợ lý AI', ['coord', 'auth', 'tech'], 'Nghiệp vụ', 'M12 4l1.800 5.200L19 11l-5.200 1.800L12 18l-1.800-5.200L5 11l5.200-1.800zM19 16v4M17 18h4'],
  ['log', 'Nhật ký', ['coord', 'auth', 'tech'], 'Hệ thống', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2'],
  ['config', 'Cấu hình', ['coord', 'tech'], 'Hệ thống', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5']
];
const TONE = {received: 'blue', review: 'blue', supplement: 'amber', eligible: 'blue', evaluating: 'violet', decided: 'green', followup: 'green', closed: 'gray',
  proposed: 'blue', needinfo: 'amber', standardizing: 'blue', pending: 'violet', published: 'green', testing: 'green', approved: 'green', improve: 'amber', rejected: 'red'};

/* ---------- Mảnh dùng lại ---------- */
const tag = (label, tone) => `<span class="tag ${tone || 'gray'}">${esc(label)}</span>`;
const statusTag = c => tag(STATUS[c.status], TONE[c.status]);
const cmdButton = (name, id, label, cls = 'primary') => `<button type="button" class="btn ${cls}" data-cmd="${name}" data-id="${esc(id)}">${esc(label)}</button>`;
const askButton = (name, id, label, cls = 'secondary') => `<button type="button" class="btn ${cls}" data-ask="${name}" data-id="${esc(id)}">${esc(label)}</button>`;
const options = (list, value, blank) => (blank === undefined ? '' : `<option value="">${esc(blank)}</option>`) + list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
const area = (name, label, hint = '', value = '', attrs = '') => `<label class="field"><span>${esc(label)}</span><textarea name="${name}" ${attrs} placeholder="${esc(hint)}">${esc(value)}</textarea></label>`;
const input = (name, label, value = '', attrs = '') => `<label class="field"><span>${esc(label)}</span><input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const select = (name, label, list, value, blank) => `<label class="field"><span>${esc(label)}</span><select name="${name}">${options(list, value, blank)}</select></label>`;
const pageHead = (title, desc, action = '') => `<div class="page-head"><div><h1>${esc(title)}</h1><p>${esc(desc)}</p></div>${action}</div>`;
const facts = rows => `<dl class="facts">${rows.filter(Boolean).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const metricRow = (list, cls = '') => `<section class="metrics ${cls}">${list.map(([label, value, note]) => `<div class="metric"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(note)}</small></div>`).join('')}</section>`;
const table = (head, rows, cls = '') => `<div class="scroll"><table class="${cls}"><thead><tr>${head.map(h => `<th${h[0] === '#' ? ' class="n"' : ''}>${esc(h.replace('#', ''))}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((v, i) => `<td${head[i][0] === '#' ? ' class="n"' : ''}>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
/* Thanh ngang một chuỗi số liệu, giá trị luôn ghi ở cuối thanh. */
const bars = rows => { const max = Math.max(1, ...rows.map(r => r[1])); return `<ul class="bars">${rows.map(([label, n]) => `<li><span>${esc(label)}</span><i><b style="width:${n / max * 100}%"></b></i><em>${n}</em></li>`).join('')}</ul>`; };
const chips = (act, list, value) => `<div class="chips">${list.map(([v, label, n]) => `<button type="button" data-act="${act}" data-value="${v}" aria-pressed="${v === value}">${esc(label)} <b>${n}</b></button>`).join('')}</div>`;
const caseLink = c => `<a href="#case/${esc(c.id)}">${esc(versionFor(c, actor).data.title)}</a><small>${esc(c.code)} · ${esc(c.author.name)}</small>`;
const periodSelect = () => `<label class="inline">Kỳ tiếp nhận <select data-filter="period">${options([['0', 'Toàn bộ'], ['7', '7 ngày qua'], ['30', '30 ngày qua'], ['90', '90 ngày qua']], filters.period)}</select></label>`;
/* Màu theo nghĩa: xanh dương tiếp nhận, tím đang xử lý, vàng cần chú ý, đỏ quá hạn, xanh lá có kết quả. Nhãn chữ luôn đi kèm. */
const ICON = {
  inbox: 'M4 13l2.500-8h11L20 13v6H4zM4 13h5l1 2.500h4l1-2.500h5', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2', alert: 'M12 4 2.500 20h19zM12 10v4.500M12 17.500v.1', edit: 'M5 19h4L19 9l-4-4L5 15zM13 7l4 4',
  check: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.500l2.800 2.800L16 9.500', award: 'M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM9 14l-1.500 7 4.500-2.500 4.500 2.500L15 14', rocket: 'M5 19l4-1-3-3zM9 15c1-5 4-9 10-10-1 6-5 9-10 10zM14.500 9.500v.1', bulb: 'M12 3a6 6 0 0 0-3.500 10.900V17h7v-3.100A6 6 0 0 0 12 3zM9.500 21h5',
  people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500'
};
const track = (part, label) => `<span class="track" role="img" aria-label="${esc(label)}"><i style="width:${Math.min(100, part * 100)}%"></i></span>`;
/* base là mẫu số; không có mẫu số thì không vẽ thanh tỷ lệ. */
const kpi = (icon, tone, label, value, note, base = null) => `<div class="kpi t-${tone}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[icon]}"/></svg><span>${esc(label)}</span><strong>${esc(value)}${base === null ? '' : `<em>/${base}</em>`}</strong>${base === null ? '' : track(base ? value / base : 0, base ? num(value / base * 100, 0) + '%' : 'Chưa có dữ liệu')}<small>${esc(note)}</small></div>`;
const kpiRow = list => `<section class="kpis">${list.map(x => kpi(...x)).join('')}</section>`;
const ratioRow = (tone, r) => `<li class="t-${tone}"><span>${esc(r.label)}</span><b>${num(r.value)}/${r.base}</b>${track(r.base ? r.value / r.base : 0, r.base ? num(r.value / r.base * 100, 0) + '%' : 'Chưa có dữ liệu')}</li>`;
const expertLink = id => actor.role !== 'expert' && findExpert(id) ? `<a href="#expert/${esc(id)}">${esc(actorName(id))}</a>` : esc(actorName(id));
const empty = msg => `<p class="empty">${esc(msg)}</p>`;
function dueTag(c) {
  const d = dueInfo(c);
  if (!d) return '';
  return d.overdue ? tag('Quá hạn ' + Math.max(1, -d.left) + ' ngày', 'red') : `<span class="muted">Còn ${d.left} ngày</span>`;
}
function toast(msg, bad) {
  clearTimeout(toastTimer);
  const t = $('#toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  toastTimer = setTimeout(() => t.className = '', bad ? 6000 : 3500);
}

/* ---------- Việc cần làm theo vai trò ---------- */
function todo(c) {
  if (!canView(c, actor)) return '';
  if (actor.role === 'expert') return {pending: 'Xác nhận xung đột lợi ích', accepted: 'Chấm điểm'}[assignmentOf(c, actor).state] && c.status === 'evaluating' ? {pending: 'Xác nhận xung đột lợi ích', accepted: 'Chấm điểm'}[assignmentOf(c, actor).state] : '';
  if (actor.role === 'auth') return c.status === 'evaluating' && c.minutes ? 'Quyết định kết quả' : '';
  if (actor.role !== 'coord') return '';
  if (c.status === 'received') return 'Bắt đầu rà soát';
  if (c.status === 'review') return missingFields(c).length ? 'Yêu cầu bổ sung' : missingDims(c).length ? 'Phân loại' : 'Xác nhận đủ điều kiện';
  if (c.status === 'eligible') return 'Phân công chuyên gia';
  if (c.status === 'evaluating' && !c.minutes) return readyForMinutes(c) ? 'Lập biên bản' : activeAssignments(c).length < c.evalSetup.minReviews ? 'Phân công thay thế' : '';
  if (c.status === 'decided') return 'Chuyển bước sau kết quả';
  return '';
}

/* ---------- Tổng quan ---------- */
function periodCases() {
  const d = Number(filters.period);
  return db.cases.filter(c => !d || Date.now() - Date.parse(c.receivedAt) <= d * DAY);
}
function groupBy(list, pick) {
  const out = Object.create(null); // tên do người dùng nhập, có thể là 'constructor'
  for (const x of list) (out[pick(x)] ??= []).push(x);
  return Object.entries(out).sort((a, b) => b[1].length - a[1].length);
}
function intakeChart(cases) {
  const weeks = weeklyIntake(cases), max = Math.max(1, ...weeks.map(w => w.count)), short = t => new Date(t).toLocaleDateString('vi-VN', {day: 'numeric', month: 'numeric'});
  return `<ul class="columns">${weeks.map(w => `<li title="${short(w.from)} đến ${short(w.to)}: ${w.count} hồ sơ"><em>${w.count}</em><i style="height:${w.count / max * 120}px"></i><span>${short(w.to)}</span></li>`).join('')}</ul>`;
}
const reportCases = () => periodCases().filter(c => !filters.rsector || (c.cls.sector || 'none') === filters.rsector);
const SECTOR_OPTIONS = [...DIMS.sector[1], ['none', 'Chưa phân loại']];
const DIM_PARTS = [['open', 'Đang xử lý', isOpen], ['done', 'Có kết quả', c => !isOpen(c) && !!c.decision], ['off', 'Kết thúc, chưa có kết quả', c => !isOpen(c) && !c.decision]];
function dimChart(list) {
  const parts = DIM_PARTS, groups = groupBy(list, c => c.cls[filters.dim] || 'Chưa phân loại'), max = Math.max(1, ...groups.map(g => g[1].length));
  return `<ul class="legend">${parts.map(([k, l]) => `<li><i class="s-${k}"></i>${l}</li>`).join('')}</ul><ul class="bars">${groups.map(([name, v]) => `<li><span>${esc(name)}</span><i class="stacked">${parts.map(([k, l, f]) => [k, l, v.filter(f).length]).filter(x => x[2]).map(([k, l, n]) => `<b class="s-${k}" style="width:${n / max * 100}%" title="${esc(name)}, ${l.toLowerCase()}: ${n} hồ sơ">${n}</b>`).join('')}</i><em>${v.length}</em></li>`).join('')}</ul>`;
}
/* Các bước nối tiếp nhau; "Cần bổ sung" là nhánh rẽ khỏi rà soát, không phải bước tiếp theo. */
function stepFlow(list) {
  const steps = pipeline(list), step = p => `<button type="button" class="t-${TONE[p.status]}${p.count ? '' : ' none'}" data-act="status" data-value="${p.status}"><strong>${p.count}<span class="sr"> hồ sơ</span></strong><span>${STATUS[p.status]}</span>${p.count && db.config.sla[p.status] ? `<small>Đã chờ TB ${num(p.wait)} ngày</small>` : ''}${p.overdue ? tag(p.overdue + ' quá hạn', 'red') : ''}</button>`,
    side = steps.find(p => p.status === 'supplement');
  return `<ol class="pipeline">${steps.filter(p => p !== side).map(p => `<li>${step(p)}${p.status === 'review' ? `<div class="branch">${step(side)}</div>` : ''}</li>`).join('')}</ol>`;
}
/* Chờ trung bình so với thời hạn trung bình của các hồ sơ ở bước đó, tính cả gia hạn. */
const slaChart = list => `<ul class="sla">${pipeline(list).filter(p => db.config.sla[p.status]).map(p => { const max = p.limit; return `<li class="t-${p.overdue ? 'red' : 'violet'}"><span>${STATUS[p.status]}</span><b>${p.count ? num(p.wait) + '/' + num(max) + ' ngày' : '<span class="muted">Không có hồ sơ</span>'}</b>${track(p.count ? p.wait / max : 0, p.count ? 'Đã dùng ' + num(p.wait / max * 100, 0) + '% thời hạn' : 'Không có hồ sơ')}${p.overdue ? `<small>${p.overdue}/${p.count} hồ sơ quá hạn</small>` : ''}</li>`; }).join('')}</ul>`;
function orgChart() {
  const rows = groupBy(db.problems, p => p.data.org || 'Chưa có đơn vị').map(([org, list]) => ({org, answered: list.some(p => p.responses.length), testing: list.some(p => p.status === 'testing'), n: db.cases.filter(c => list.some(p => p.id === c.problemId)).length})).filter(x => x.n || x.answered).sort((a, b) => b.n - a.n), max = Math.max(1, ...rows.map(x => x.n));
  return rows.length ? `<ul class="sla pairs">${rows.slice(0, 6).map(x => `<li class="t-blue"><span>${esc(x.org)}</span><b>${x.n} phương án</b>${track(x.n / max, x.n + ' phương án')}<small>${x.testing ? 'Đang thử nghiệm' : x.answered ? 'Đã phản hồi' : 'Chưa phản hồi'}</small></li>`).join('')}</ul>${rows.length > 6 ? `<p class="hint">6 trên ${rows.length} đơn vị có phương án hoặc phản hồi.</p>` : ''}` : empty('Chưa có đơn vị nào nhận phương án.');
}
function detailTables(list, rows) {
  const value = r => r.value === null ? 'Chưa có' : num(r.value) + (r.unit ? ' ' + r.unit : ''), share = r => r.base === null ? '' : r.base ? num(r.value / r.base * 100, 0) + '%' : 'Chưa có';
  return `<details class="panel" id="detail" ${detailOpen ? 'open' : ''}><summary>Bảng số liệu chi tiết</summary><p class="hint">Các dòng nhóm Bài toán tính trên toàn danh mục, không theo bộ lọc.</p>${table(['Nhóm', 'Chỉ số', '#Giá trị', '#Tỷ lệ', 'Mẫu số'], rows.map(r => [r.group, esc(r.label), value(r), share(r), esc(r.base === null ? r.baseLabel : r.base + ' ' + r.baseLabel)]))}`
    + (list.length ? `<h3 class="group">Hồ sơ theo ${DIMS[filters.dim][0].toLowerCase()}</h3>${table([DIMS[filters.dim][0], '#Hồ sơ', ...DIM_PARTS.map(p => '#' + p[1]), '#Chấp thuận', '#Công nhận'], groupBy(list, c => c.cls[filters.dim] || 'Chưa phân loại').map(([k, v]) => [esc(k), v.length, ...DIM_PARTS.map(p => v.filter(p[2]).length), v.filter(c => c.decision?.outcome === 'approved').length, v.filter(c => c.records.some(r => r.type === 'recognition')).length]))}` : '') + '</details>';
}
function viewDashboard() {
  const all = reportCases(), rows = indicators(all), ind = Object.fromEntries(rows.map(r => [r.key, r])), v = k => ind[k].value, b = k => ind[k].base,
    jobs = db.cases.filter(todo).sort((a, b) => (dueInfo(a)?.left ?? 99) - (dueInfo(b)?.left ?? 99)), waitingPub = actor.role === 'auth' ? db.problems.filter(p => p.status === 'pending') : [];
  const jobList = waitingPub.map(p => `<li><a href="#problem/${esc(p.id)}"><b>Duyệt công bố bài toán</b><span>${esc(p.code)} · ${esc(p.data.title)}</span></a></li>`)
    .concat(jobs.slice(0, 6).map(c => `<li><a href="#case/${esc(c.id)}"><b>${esc(todo(c))}</b><span>${esc(c.code)} · ${esc(current(c).data.title)}</span></a>${dueTag(c)}</li>`));
  const scope = `${all.length}/${db.cases.length} hồ sơ trong phạm vi`, sector = SECTOR_OPTIONS.map(o => [].concat(o)).find(o => o[0] === filters.rsector);
  return pageHead('Tổng quan', 'Mỗi hồ sơ đếm một lần, gồm cả dữ liệu minh họa.', '<div class="row"><button class="btn secondary" type="button" data-act="print">In báo cáo</button><button class="btn primary" type="button" data-act="export">Xuất CSV</button></div>')
    + `<div class="filters">${periodSelect()}<label class="inline">Lĩnh vực <select data-filter="rsector">${options(SECTOR_OPTIONS, filters.rsector, 'Mọi lĩnh vực')}</select></label><span class="muted">${scope}</span></div><p class="print-only">Kỳ tiếp nhận: ${filters.period === '0' ? 'toàn bộ' : filters.period + ' ngày qua'}. Lĩnh vực: ${sector ? esc(sector.at(-1)) : 'mọi lĩnh vực'}. ${scope}.</p>`
    + kpiRow([['inbox', 'blue', 'Hồ sơ tiếp nhận', v('received'), v('open') + ' đang xử lý'], ['clock', 'violet', 'Phản hồi đầu tiên', v('response') === null ? 'Chưa có' : num(v('response')) + ' ngày', v('response') === null ? 'chưa có hồ sơ được phản hồi' : 'trung bình ' + ind.response.baseLabel], ['alert', 'red', 'Quá hạn xử lý', v('overdue'), 'trên số đang xử lý', b('overdue')], ['edit', 'amber', 'Từng phải bổ sung', v('supplemented'), 'trên số tiếp nhận', b('supplemented')],
      ['check', 'green', 'Đã có kết quả', v('judged'), 'trên số tiếp nhận', b('judged')], ['award', 'green', 'Được công nhận', v('recognized'), 'trên số có kết quả', b('recognized')], ['rocket', 'green', 'Được tiếp nhận sử dụng', v('adopted'), 'trên số đã vào theo dõi', b('adopted')], ['bulb', 'blue', 'Bài toán có phương án', v('solved'), 'đang công bố, không theo bộ lọc', b('solved')]])
    + `<section class="panel"><h2>Hồ sơ theo bước xử lý</h2>${stepFlow(all)}</section>`
    + `<div class="two"><section class="panel"><div class="split"><h2>Việc cần bạn xử lý</h2>${jobs.length ? `<button type="button" class="link" data-act="all-jobs">Xem tất cả hồ sơ</button>` : ''}</div>${jobList.length ? `<ul class="jobs">${jobList.join('')}</ul>` : empty('Không có việc nào đang chờ bạn.')}<p class="hint">${jobs.length > 6 ? '6 trên ' + jobs.length + ' hồ sơ cần xử lý. ' : ''}Mọi kỳ, không theo bộ lọc.</p></section>`
    + `<section class="panel"><div class="split"><h2>Hoạt động gần đây</h2><a href="#log">Nhật ký</a></div><ul class="plain feed">${db.log.slice(-6).reverse().map(l => { const page = findCase(l.ref) ? 'case' : findProblem(l.ref) ? 'problem' : findExpert(l.ref) ? 'expert' : ''; return `<li><b>${esc(l.action)}</b><small>${page ? `<a href="#${page}/${esc(l.ref)}">${esc(l.code)}</a>` : esc(l.code)} · ${esc(actorName(l.actor))} · ${moment(l.at)}</small></li>`; }).join('')}</ul></section></div>`
    + `<div class="three"><section class="panel"><h2>Hồ sơ nhận theo tuần</h2>${intakeChart(db.cases)}<p class="hint">8 khoảng 7 ngày gần nhất, ghi ngày cuối khoảng. Không theo bộ lọc.</p></section>`
    + `<section class="panel"><div class="split"><h2>Phân nhóm</h2><select data-filter="dim" aria-label="Chiều phân nhóm">${options(Object.entries(DIMS).map(([k, d]) => [k, d[0]]), filters.dim)}</select></div>${all.length ? dimChart(all) : empty('Không có hồ sơ trong phạm vi này.')}</section>`
    + `<section class="panel"><h2>Thời gian chờ so với thời hạn</h2>${slaChart(all)}<p class="hint">Trung bình các hồ sơ ở từng bước, thời hạn gồm cả gia hạn.</p></section></div>`
    + `<div class="three"><section class="panel"><h2>Sau đánh giá</h2><ul class="sla">${['prototype', 'verified', 'adopted', 'transferred'].map(k => ratioRow('green', ind[k])).join('')}</ul><p class="hint">Trên số hồ sơ đã vào theo dõi. Một hồ sơ có thể đạt nhiều mức.</p></section>`
    + `<section class="panel"><div class="split"><h2>Bài toán</h2><a href="#problems">Danh mục</a></div><p class="big">${v('published')} <span>đang công bố</span></p><ul class="sla">${['solved', 'answered', 'testing'].map(k => ratioRow('blue', ind[k])).join('')}</ul><p class="hint">Toàn danh mục, không theo bộ lọc.</p></section>`
    + `<section class="panel"><h2>Tham gia</h2><ul class="counts">${['authors', 'orgs', 'sectors'].map(k => `<li><strong>${v(k)}</strong><span>${esc(ind[k].label)}</span></li>`).join('')}</ul><ul class="sla">${ratioRow('blue', ind.valid)}</ul></section></div>`
    + `<section class="panel"><h2>Đơn vị có bài toán nhận phương án</h2>${orgChart()}<p class="hint">Toàn danh mục, không theo bộ lọc.</p></section>${detailTables(all, rows)}`;
}

/* ---------- Danh sách hồ sơ ---------- */
const caseSorts = {
  '': (a, b) => !!todo(b) - !!todo(a) || (dueInfo(a)?.left ?? 999) - (dueInfo(b)?.left ?? 999),
  newest: (a, b) => b.receivedAt.localeCompare(a.receivedAt), oldest: (a, b) => a.receivedAt.localeCompare(b.receivedAt),
  title: (a, b) => versionFor(a, actor).data.title.localeCompare(versionFor(b, actor).data.title, 'vi')
};
function filteredCases() {
  const q = filters.q.toLowerCase().trim();
  return periodCases().filter(c => canView(c, actor) && (!filters.status || c.status === filters.status) && (!filters.sector || (c.cls.sector || 'none') === filters.sector)
    && (!filters.handler || (handlerNow(c) || 'none') === filters.handler) && (!filters.late || dueInfo(c)?.overdue) && (!q || [c.code, versionFor(c, actor).data.title, c.author.name].join(' ').toLowerCase().includes(q)))
    .sort(caseSorts[filters.sort]);
}
/* Cột Phụ trách: người đang lo hồ sơ lúc này. Tên lấy từ phân công theo khâu thì ghi kèm tên khâu. */
const inCharge = c => { const who = handlerNow(c), step = stepHandler(c, stepOf(c)); const all = staffId(c.handler); return who ? esc(STAFF[who]) + (step ? `<small>${esc(STEP_WORK[stepOf(c)])}</small>` : '') + (step && all && all !== who ? `<small>Phụ trách chung: ${esc(STAFF[all])}</small>` : '') : '<span class="muted">Chưa giao</span>'; };
function caseRows() {
  const list = filteredCases();
  if (!list.length) return `<section class="panel">${empty('Không có hồ sơ phù hợp bộ lọc.')}</section>`;
  const bulk = actor.role === 'coord';
  const bar = bulk ? `<div class="bulk"><label class="check"><input type="checkbox" data-pick-all> Chọn tất cả</label><span class="muted" id="picked">Chưa chọn hồ sơ</span><button type="button" class="btn secondary" data-act="bulk" data-value="startReview">Bắt đầu rà soát</button><select id="bulk-handler" aria-label="Cán bộ phụ trách">${options(Object.entries(STAFF), '', 'Chọn cán bộ')}</select><button type="button" class="btn secondary" data-act="bulk" data-value="setHandler">Giao phụ trách</button></div>` : '';
  return `<p class="muted count">${list.length} hồ sơ</p>${bar}<div class="panel flush">${table([...(bulk ? ['Chọn'] : []), 'Hồ sơ', 'Bài toán', 'Lĩnh vực', 'Phụ trách', 'Ngày nhận', 'Trạng thái', 'Thời hạn bước', 'Việc của bạn'], list.map(c => { const p = findProblem(c.problemId); return [...(bulk ? [`<input type="checkbox" name="pick" value="${esc(c.id)}" aria-label="Chọn ${esc(c.code)}">`] : []), caseLink(c) + (c.source === 'sample' ? '' : `<small>${SOURCE[c.source]}</small>`), p ? `<span title="${esc(p.data.title)}">${esc(p.code)}</span>` : '<span class="muted">Tự đề xuất</span>', esc(c.cls.sector || 'Chưa phân loại'), inCharge(c) + (c.urgent ? ' ' + tag('Ưu tiên', 'red') : ''), day(c.receivedAt), statusTag(c), dueTag(c), esc(todo(c))]; }), bulk ? 'list pickable' : 'list')}</div>`;
}
function viewCases() {
  const mine = periodCases().filter(c => canView(c, actor));
  return pageHead('Hồ sơ sáng kiến', 'Hồ sơ cần bạn xử lý được xếp lên đầu.', actor.role === 'coord' ? askButton('createCase', '', 'Nhập hồ sơ trực tiếp', 'primary') : '')
    + chips('case-status', [['', 'Tất cả', mine.length], ...Object.entries(STATUS).map(([k, l]) => [k, l, mine.filter(c => c.status === k).length])], filters.status)
    + `<div class="filters"><input type="search" data-filter="q" value="${esc(filters.q)}" placeholder="Tìm theo mã, tên, tác giả" aria-label="Tìm hồ sơ">${periodSelect()}<select data-filter="sector" aria-label="Lĩnh vực">${options(SECTOR_OPTIONS, filters.sector, 'Mọi lĩnh vực')}</select><select data-filter="handler" aria-label="Phụ trách">${options([...Object.entries(STAFF), ['none', 'Chưa giao']], filters.handler, 'Mọi cán bộ phụ trách')}</select><select data-filter="sort" aria-label="Sắp xếp">${options([['', 'Việc của bạn trước'], ['newest', 'Mới nhận trước'], ['oldest', 'Nhận lâu nhất trước'], ['title', 'Theo tên']], filters.sort)}</select><label class="check"><input type="checkbox" data-filter="late" ${filters.late ? 'checked' : ''}> Chỉ hồ sơ quá hạn</label></div><div id="results">${caseRows()}</div>`;
}

/* ---------- Hàng đợi thẩm định ---------- */
const ASSIGN_STATE = {pending: ['Chờ xác nhận', 'amber'], accepted: ['Đang chấm', 'blue'], submitted: ['Đã gửi phiếu', 'green'], recused: ['Rút do xung đột', 'gray'], withdrawn: ['Đã thu hồi', 'gray']};
const standInTag = a => standIn(a) ? ' ' + tag('Nhập thay', 'amber') : '';
const waiting = () => db.cases.filter(c => c.status === 'eligible' && allowed('assign', c, actor));
const expertChecks = c => { const list = rankExperts(c); return list.length ? list.map(x => `<label class="check"><input type="checkbox" name="experts" value="${esc(x.expert.id)}"> <span>${esc(x.expert.name)} ${db.config.ai && x.match ? tag('Phù hợp lĩnh vực', 'green') : ''}<small>${[x.expert.field && esc(x.expert.field), 'đang giữ ' + x.busy + ' phiếu'].filter(Boolean).join(' · ')}</small></span></label>`).join('') : '<p>Hiện chưa có chuyên gia nào đang sẵn sàng. Thêm chuyên gia ở trang Chuyên gia.</p>'; };
function viewEvaluation() {
  const by = s => db.cases.filter(c => c.status === s), eligible = by('eligible'), running = by('evaluating'), decide = running.filter(c => c.minutes), ready = running.filter(c => !c.minutes && readyForMinutes(c));
  const step = c => c.minutes ? 'Chờ quyết định' : readyForMinutes(c) ? 'Chờ lập biên bản' : activeAssignments(c).length < c.evalSetup.minReviews ? 'Thiếu chuyên gia' : 'Đang chấm';
  const score = c => { const e = visibleReviews(c, actor).length ? evaluation(c) : null; return e ? num(e.average) + '/100' + (e.count > 1 ? `<small>chênh ${num(e.spread)}</small>` : '') : '<span class="muted">Chưa có</span>'; };
  return pageHead('Thẩm định', 'Hàng đợi, tiến độ chấm và số hồ sơ của từng chuyên gia.', waiting().length ? askButton('assign', waiting()[0].id, 'Tạo lượt thẩm định', 'primary') : '')
    + metricRow([['Chờ phân công', eligible.length, 'đủ điều kiện, chưa có chuyên gia'], ['Đang chấm', running.length - decide.length - ready.length, 'chưa đủ phiếu đánh giá'], ['Chờ lập biên bản', ready.length, 'đã đủ phiếu'], ['Chờ quyết định', decide.length, 'đã có biên bản']], 'm4')
    + `<section class="panel"><h2>Hồ sơ đang thẩm định</h2>${running.length ? table(['Hồ sơ', 'Bước', 'Phiếu', 'Chuyên gia', 'Điểm trung bình', 'Thời hạn'], running.map(c => { const got = submittedReviews(c).length, need = Math.max(activeAssignments(c).length, c.evalSetup.minReviews); return [caseLink(c), step(c), `<span class="meter"><i style="width:${got / need * 100}%"></i></span>${got}/${need}`, `<ul class="experts">${c.assignments.map(a => `<li>${expertLink(a.expert)} ${tag(...ASSIGN_STATE[a.state])}${standInTag(a)}</li>`).join('')}</ul>`, score(c), dueTag(c)]; }), 'queue') : empty('Không có hồ sơ nào đang thẩm định.')}</section>`
    + `<div class="two even"><section class="panel"><h2>Chờ phân công chuyên gia</h2>${eligible.length ? table(['Hồ sơ', 'Lĩnh vực', 'Thời hạn', ...(waiting().length ? ['Phân công'] : [])], eligible.map(c => [caseLink(c), esc(c.cls.sector || ''), dueTag(c), ...(waiting().length ? [askButton('assign', c.id, 'Chọn chuyên gia')] : [])]), 'queue') : empty('Không có hồ sơ nào chờ phân công.')}</section>`
    + `<section class="panel"><div class="split"><h2>Hồ sơ theo chuyên gia</h2><a href="#experts">Danh sách chuyên gia</a></div>${table(['Chuyên gia', '#Chờ xác nhận', '#Đang chấm', '#Đã gửi', '#Rút'], expertLoad().filter(x => x.pending + x.accepted + x.submitted + x.recused).map(x => [`${expertLink(x.expert.id)}<small>${esc(x.expert.field)}</small>`, x.pending, x.accepted, x.submitted, x.recused]))}<p class="hint">Chỉ gồm chuyên gia từng được phân công. “Đã gửi” tính cả phiếu của các vòng trước.</p></section></div>`
    + `<section class="panel"><h2>Tiêu chí đang áp dụng</h2>${table(['Tiêu chí', 'Nội dung xem xét', '#Trọng số'], CRITERIA.map(k => [k.name, k.desc, db.config.weights[k.id] + '%']))}<p class="hint">Mỗi hồ sơ cần tối thiểu ${db.config.minReviews} chuyên gia. Hồ sơ đang thẩm định giữ trọng số tại thời điểm phân công.</p></section>`;
}

/* ---------- Chuyên gia ---------- */
const LOAD_TONE = {free: 'green', busy: 'blue', full: 'amber', paused: 'gray'};
const personForm = (e = {}) => `<p class="hint">${remote ? 'Lưu vào kho dùng chung của ban tổ chức.' : 'Chỉ lưu trên trình duyệt này; máy khác chưa thấy.'}</p>` + input('name', EXPERT_FIELDS.name, e.name, 'required maxlength="160"') + '<div class="fields">' + ['title', 'org', 'field'].map(k => input(k, EXPERT_FIELDS[k], e[k], 'maxlength="160"')).join('') + input('email', 'Email (không bắt buộc)', e.email, 'type="email" maxlength="160"') + '</div>'
  + `<fieldset><legend>Lĩnh vực nhận thẩm định</legend><div class="fields picks">${DIMS.sector[1].map(v => `<label class="check"><input type="checkbox" name="sectors" value="${esc(v)}" ${e.sectors?.includes(v) ? 'checked' : ''}> <span>${esc(v)}</span></label>`).join('')}</div></fieldset>`;
const avatar = name => `<span class="avatar" aria-hidden="true">${esc(name.split(' ').slice(-2).map(w => w[0]).join(''))}</span>`;
function expertRows() {
  const q = filters.eq.toLowerCase().trim(), list = expertLoad().filter(x => (!filters.esector || x.expert.sectors.includes(filters.esector)) && (!filters.eload || workload(x) === filters.eload) && (!q || [x.expert.name, x.expert.title, x.expert.org, x.expert.field].join(' ').toLowerCase().includes(q)));
  if (!list.length) return `<section class="panel">${empty('Không có chuyên gia phù hợp bộ lọc.')}</section>`;
  return `<p class="muted count">${list.length} chuyên gia</p><div class="panel flush">${table(['Chuyên gia', 'Đơn vị', 'Lĩnh vực nhận thẩm định', '#Chờ xác nhận', '#Đang chấm', '#Đã gửi', 'Tình trạng'], list.map(x => [`<div class="person">${avatar(x.expert.name)}<div><a href="#expert/${x.expert.id}">${esc(x.expert.name)}</a><small>${esc(x.expert.title)}</small>${remote?.accounts && actor.role === 'coord' ? `<small>Tài khoản: ${ACCOUNT_STATE[accountState(x.expert.id)][0].toLowerCase()}</small>` : ''}</div></div>`, esc(x.expert.org), x.expert.sectors.map(esc).join('; '), x.pending, x.accepted, x.submitted, tag(WORKLOAD[workload(x)], LOAD_TONE[workload(x)])]), 'list')}</div>`;
}
function viewExperts() {
  const load = expertLoad(), sum = k => load.reduce((s, x) => s + x[k], 0);
  return pageHead('Chuyên gia', 'Lĩnh vực, tình trạng và hồ sơ thẩm định của từng chuyên gia.', allowed('createExpert', null, actor) ? askButton('createExpert', '', 'Thêm chuyên gia', 'primary') : '')
    + kpiRow([['people', 'blue', 'Chuyên gia', load.length, load.filter(x => workload(x) === 'free').length + ' đang sẵn sàng'], ['alert', 'amber', 'Chờ xác nhận', sum('pending'), 'phân công chưa khai báo xung đột lợi ích'], ['edit', 'violet', 'Đang chấm', sum('accepted'), 'phiếu chưa gửi'], ['check', 'green', 'Đã gửi', sum('submitted'), 'phiếu, tính cả các vòng trước']])
    + `<div class="filters"><input type="search" data-filter="eq" value="${esc(filters.eq)}" placeholder="Tìm theo tên, chức danh, đơn vị" aria-label="Tìm chuyên gia"><select data-filter="esector" aria-label="Lĩnh vực">${options(DIMS.sector[1], filters.esector, 'Mọi lĩnh vực')}</select><select data-filter="eload" aria-label="Tình trạng">${options(Object.entries(WORKLOAD), filters.eload, 'Mọi tình trạng')}</select></div><div id="results">${expertRows()}</div><p class="hint">Mười chuyên gia có sẵn là minh họa, tên người và đơn vị là hư cấu. Tình trạng tính theo số phiếu đang giữ: từ 3 phiếu là nhiều việc.</p>`;
}
/* Tài khoản đăng nhập của chuyên gia, chỉ có khi dùng kho chung. Mã mời chỉ hiện một lần nên không lưu ở đâu trong trang. */
function accountPanel(e) {
  if (!remote || actor.role !== 'coord') return '';
  if (!remote.accounts) return '<section class="panel"><h2>Tài khoản đăng nhập</h2><p>Chưa tải được thông tin tài khoản. Trang sẽ thử lại sau một phút.</p></section>';
  const k = accountState(e.id), x = remote.accounts.get(e.id), i = x?.invite, button = (act, label, cls = 'secondary') => `<button type="button" class="btn ${cls}" data-act="${act}" data-id="${esc(e.id)}">${label}</button>`;
  const say = {
    linked: () => `<p>${esc(x.account?.name)} (${esc(x.account?.email)}) đã nhận lời mời ngày ${day(x.linkedAt)}. Chuyên gia tự đăng nhập, xác nhận và chấm hồ sơ được giao.</p>${x.emailDiffers ? `<p class="notice">Email tài khoản khác email trong hồ sơ (${esc(e.email)}). Hãy hỏi lại chuyên gia; nếu không phải họ, gỡ quyền ngay.</p>` : ''}`,
    pending: () => `<p>${i.by ? esc(i.by) + ' tạo' : 'Tạo'} liên kết ngày ${day(i.createdAt)}, hết hạn ${moment(i.expiresAt)}. Liên kết không xem lại được; nếu thất lạc, hãy tạo liên kết mới.</p>`,
    expired: () => '<p>Liên kết đã hết hạn mà chưa được nhận.</p>', revoked: () => '<p>Liên kết đã bị thu hồi, không dùng được nữa.</p>',
    unlinked: () => '<p>Tài khoản đã bị gỡ quyền. Phiếu đã gửi vẫn giữ nguyên.</p>',
    none: () => '<p>Chuyên gia chưa có tài khoản. Tạo liên kết mời rồi tự gửi cho họ; hệ thống chưa gửi email.</p>'
  }[k];
  return `<section class="panel account"><div class="split"><h2>Tài khoản đăng nhập</h2>${tag(...ACCOUNT_STATE[k])}</div>${say()}<div class="row gap">${k === 'linked' ? button('unlink', 'Gỡ quyền chuyên gia') : button('invite', k === 'none' ? 'Tạo liên kết mời' : 'Tạo liên kết mới', k === 'pending' ? 'secondary' : 'primary') + (k === 'pending' ? button('revoke', 'Thu hồi liên kết', 'quiet') : '')}</div></section>`;
}
/* Mọi thao tác tài khoản: hỏi lại khi không lấy lại được, chờ máy chủ, rồi vẽ lại. */
async function manageAccount(act, id) {
  const e = findExpert(id), open = expertCases(id).filter(x => x.live && ['pending', 'accepted'].includes(x.a.state)).length;
  const ask = {invite: accountState(id) === 'pending' && 'Tạo liên kết mới? Liên kết đã gửi trước đó sẽ không dùng được nữa.', revoke: `Thu hồi liên kết mời của ${e.name}?`,
    unlink: `Gỡ quyền của ${e.name}? Họ mất quyền vào ngay và bản nháp chưa gửi bị xóa. Phiếu đã gửi vẫn giữ.` + (open ? ` Còn ${open} phân công chưa gửi phiếu, bạn cần thu hồi ở từng hồ sơ.` : '')}[act];
  if (saving || (ask && !confirm(ask))) return;
  saving = true; busy(true);
  let r; try { r = await manage({invite: '/expert-invites', revoke: '/expert-invites/revoke', unlink: '/expert-accounts/unlink'}[act], id); } finally { saving = false; busy(false); }
  if (locked()) return;
  const restore = keepDrafts(); render(); showRescue(restore());
  if (r.error) return toast(r.error, true);
  if (act !== 'invite') return toast(act === 'revoke' ? 'Đã thu hồi liên kết' : 'Đã gỡ quyền');
  $('#dialog').innerHTML = `<h2 id="dialog-title">Liên kết mời ${esc(e.name)}</h2><p>Chỉ hiện một lần. Dùng được một lần, hết hạn ${moment(r.expiresAt)}. Ai có liên kết này đều nhận được quyền, nên hãy gửi riêng cho chuyên gia.</p><label class="field"><span>Liên kết</span><input type="text" id="invite-link" readonly value="${esc(new URL('index.html#expert-invite/' + r.token, r.site || location.href).href)}"></label><div class="row end"><button type="button" class="btn secondary" data-act="cancel">Đóng</button><button type="button" class="btn primary" data-act="copy-invite">Sao chép</button></div>`;
  $('#dialog').classList.remove('wide'); $('#dialog').showModal(); $('#invite-link').select();
}
async function copyInvite() {
  const box = $('#invite-link'); box.select();
  try { await navigator.clipboard.writeText(box.value); toast('Đã sao chép liên kết'); } catch (e) { toast('Chưa sao chép được. Liên kết đã được chọn, hãy bấm Ctrl+C.', true); }
}
/* Trang không còn thuộc về người đã mở nó: bỏ mọi dữ liệu khỏi màn hình và bộ nhớ.
   gone: vẫn người đó nhưng mất quyền, nên đưa chữ đang gõ ra để sao lại. switched: người khác, không hiện gì của người trước.
   ended: đã đăng xuất, giữ phần chưa lưu trong bộ nhớ của tab (held), chỉ trả lại khi đúng tài khoản đó đăng nhập lại. */
let held = null, removed = false;
const LOCKED = {
  ended: () => ['Phiên đăng nhập đã kết thúc', held.drafts.length || held.rescue ? 'Phần bạn chưa lưu được giữ tạm trong tab này. Đăng nhập lại ở tab mới bằng đúng tài khoản, rồi quay lại đây để làm tiếp.' : 'Đăng nhập lại để tiếp tục.', `<a class="btn primary" href="admin.html"${held.drafts.length || held.rescue ? ' target="_blank" rel="noopener"' : ''}>Đăng nhập lại</a>`],
  switched: () => ['Trình duyệt đang dùng tài khoản khác', 'Dữ liệu của tài khoản trước đã được xóa khỏi trang này.', '<a class="btn primary" href="admin.html">Mở lại trang</a>'],
  gone: expert => [expert ? 'Bạn không còn quyền chuyên gia' : 'Bạn không còn quyền quản trị', expert ? REFUSED.expert_only + ' Phiếu đã gửi vẫn được giữ.' : 'Liên hệ người vận hành nếu bạn cần tiếp tục.', '']
};
const joined = (...list) => list.filter(Boolean).join('\n\n');
function lock(why, expert) {
  const main = $('#main'); removed = why === 'gone';
  main.innerHTML = ''; $('#dialog').innerHTML = ''; if ($('#dialog').open) $('#dialog').close();
  $('#nav').innerHTML = ''; $('#actor').innerHTML = ''; $('.role').hidden = true; $('.poc').textContent = ''; $('#toast').textContent = ''; $('#toast').className = '';
  const [title, text, link] = LOCKED[why](expert);
  main.innerHTML = `<section class="panel"><h1>${title}</h1><p>${text}</p><p class="row gap">${link}<a class="btn secondary" href="index.html">Về cổng công khai</a>${apart && why !== 'ended' ? '<button type="button" class="btn secondary" data-act="signout">Đăng xuất</button>' : ''}</p></section>`;
  $('#signout').hidden = true;
  setTitle();
}
/* Gọi sau mỗi lần nói chuyện với máy chủ. true: trang đã khóa, dừng việc đang làm. */
function locked() {
  if (!remote?.out) return !db;
  const why = remote.out, expert = !!remote.expert, rescue = joined($('.rescue')?.value, ...draftText(takeDrafts(dialogForms()))), drafts = parked.concat(takeDrafts(pageForms()));
  held = why === 'ended' ? {user: remote.user, expert, drafts, rescue, tab, shownCase} : null;
  parked = []; db = shown = dialogBase = undefined; remote = null; stale = false; lastBulk = {}; Object.assign(filters, NO_FILTER);
  lock(why, expert);
  if (why === 'gone') addRescue(joined(rescue, ...draftText(drafts)));
  return true;
}
/* Đăng xuất ở địa chỉ quản trị riêng: kết thúc phiên trên máy chủ, xóa trang này và các tab khác cùng địa chỉ.
   Tab khác đang có chữ chưa lưu thì khóa như khi hết phiên, chữ chỉ hiện lại cho đúng tài khoản đó. */
let leaving = false;
const tabs = globalThis.BroadcastChannel && new BroadcastChannel('iw-admin');
const toSignIn = () => { leaving = true; document.body.replaceChildren(); location.replace('staff-login.html'); };
if (tabs) tabs.onmessage = () => {
  if (leaving || held) return;
  if (!remote) return toSignIn();
  remote.out ||= 'ended'; if (!saving) locked();
};
async function signOut(b) {
  if (saving) return toast('Đang lưu. Hãy đợi lưu xong rồi đăng xuất.', true);
  const unsaved = sheetForm()?.dataset.unsaved || unsent().length || $('.rescue')?.value;
  if (unsaved && !confirm('Có nội dung chưa lưu trên trang này. Đăng xuất sẽ làm mất phần đó. Bạn vẫn muốn đăng xuất?')) return;
  b.disabled = true;
  try { await request('POST', '/logout', {}); } catch (e) {
    b.disabled = false; const m = 'Chưa đăng xuất được. ' + explain(e);
    if (covered()) $('#cover p').textContent = m; else toast(m, true);
    return;
  }
  tabs?.postMessage('out'); toSignIn();
}
/* Đang khóa vì hết phiên: đúng người đăng nhập lại thì trả lại trang và phần chưa lưu, người khác thì bỏ hẳn. */
let returning = false;
async function comeBack() {
  if (!held || returning) return;
  returning = true;
  try {
    const {user} = await request('GET', '/me'); if (!user) return;
    if (user.id !== held.user) { held = null; return lock('switched'); }
    await connect(); const h = held; held = null;
    shownCase = h.shownCase; tab = h.tab; parked = h.drafts; begin(); showRescue(h.rescue);
  } catch (e) { if (!held) return; if (e.status === 403) { const h = held; held = null; lock('gone', h.expert); addRescue(joined(h.rescue, ...draftText(h.drafts))); } }
  finally { returning = false; }
}
function viewExpert(id) {
  const x = expertLoad().find(l => l.expert.id === id);
  if (!x) return pageHead('Không tìm thấy chuyên gia', '', '<a class="btn secondary" href="#experts">Về danh sách</a>');
  const e = x.expert, jobs = expertCases(id);
  return `<a class="back" href="#experts">Chuyên gia</a>${pageHead(e.name, [e.title, e.org].filter(Boolean).join(' · '), `<div class="row">${tag(WORKLOAD[workload(x)], LOAD_TONE[workload(x)])}${['saveExpert', 'pauseExpert'].filter(n => allowed(n, e, actor)).map(n => askButton(n, id, n === 'saveExpert' ? 'Sửa' : e.status === 'paused' ? 'Giữ tạm ngừng' : COMMANDS[n].label)).join('')}${allowed('resumeExpert', e, actor) ? cmdButton('resumeExpert', id, COMMANDS.resumeExpert.label) : ''}</div>`)}`
    + `<div class="two"><section class="panel"><h2>Hồ sơ thẩm định</h2>${jobs.length ? table(['Hồ sơ', 'Ngày mời', 'Tình trạng phiếu', 'Bước của hồ sơ'], jobs.map(({c, a, live, round}) => [caseLink(c) + (round ? `<small>Vòng ${round}</small>` : ''), day(a.at), live || !['pending', 'accepted'].includes(a.state) ? tag(...ASSIGN_STATE[a.state]) + standInTag(a) : tag('Đã dừng', 'gray'), statusTag(c)]), 'queue') : empty('Chưa có hồ sơ thẩm định nào.')}</section>`
    + `<section class="panel"><h2>Thông tin</h2>${facts([['Chuyên môn', esc(e.field || 'Chưa có')], ['Nhận thẩm định', e.sectors.map(esc).join('<br>')], ['Email', esc(e.email || 'Chưa có')], ['Chờ xác nhận', x.pending], ['Đang chấm', x.accepted], ['Đã gửi', x.submitted], ['Rút do xung đột', x.recused]])}${pauseNote(e)}${e.source === 'sample' ? '<p class="hint">Hồ sơ minh họa, tên người và đơn vị là hư cấu.</p>' : ''}</section></div>`
    + accountPanel(e)
    + `<section class="panel"><h2>Lịch sử thay đổi</h2>${db.log.some(l => l.ref === id) ? `<ul class="plain">${db.log.filter(l => l.ref === id).reverse().map(logRow).join('')}</ul>` : empty('Chưa có thay đổi nào.')}</section>`;
}

/* ---------- Kết quả ứng dụng ---------- */
function viewResults() {
  const list = db.cases.filter(c => c.decision).sort((a, b) => b.decision.at.localeCompare(a.decision.at)), has = t => list.filter(c => c.records.some(r => r.type === t)).length;
  const followed = list.filter(isFollowed), record = (c, t) => c.records.filter(r => r.type === t).map(r => `${esc(r.ref)}<small>${day(r.date)}</small>`).join('') || '<span class="muted">Chưa có</span>';
  return pageHead('Kết quả ứng dụng', 'Hồ sơ đã có kết quả thẩm định, các bản ghi liên quan và tiến độ sau đánh giá.')
    + metricRow([['Có kết quả thẩm định', list.length, list.filter(c => c.decision.outcome === 'approved').length + ' được chấp thuận'], ['Có quyết định công nhận', has('recognition') + '/' + list.length, 'trên số có kết quả'], ['Ghi danh 1PERSON1IP', has('onep') + '/' + list.length, 'trên số có kết quả'], ['Đã vào theo dõi', followed.length + '/' + list.length, 'trên số có kết quả']], 'm4')
    + `<section class="panel"><h2>Sổ theo dõi kết quả</h2>${list.length ? table(['Hồ sơ', 'Kết quả', ...Object.values(RECORDS), 'Trạng thái'], list.map(c => [caseLink(c), tag(OUTCOME[c.decision.outcome], TONE[c.decision.outcome]) + `<small>${day(c.decision.at)}</small>`, ...Object.keys(RECORDS).map(t => record(c, t)), statusTag(c)]), 'queue') : empty('Chưa có hồ sơ nào có kết quả thẩm định.')}<p class="hint">Công nhận, ghi danh, bảo hộ và hỗ trợ là các bản ghi riêng, không tự sinh từ kết quả thẩm định.</p></section>`
    + `<div class="two even"><section class="panel"><h2>Mức đạt được sau đánh giá</h2>${bars(Object.entries(FOLLOW).filter(([k]) => k !== 'note').map(([k, l]) => [l, followed.filter(c => c.follow.some(f => f.result === k)).length]))}<p class="hint">Số hồ sơ, trên ${followed.length} hồ sơ đã vào theo dõi. Một hồ sơ có thể đạt nhiều mức.</p></section>`
    + `<section class="panel"><h2>Cập nhật gần đây</h2>${followed.length ? `<ul class="plain">${followed.flatMap(c => c.follow.map(f => [c, f])).sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(0, 6).map(([c, f]) => `<li><b>${FOLLOW[f.result]}</b><p>${lines(f.note)}</p><small><a href="#case/${esc(c.id)}">${esc(c.code)}</a> · ${day(f.at)}</small></li>`).join('')}</ul>` : empty('Chưa có cập nhật theo dõi.')}</section></div>`;
}

/* ---------- Chi tiết hồ sơ ---------- */
function viewCase(id) {
  const c = findCase(id);
  if (!c || !canView(c, actor)) return pageHead('Không mở được hồ sơ', 'Hồ sơ không tồn tại hoặc vai trò hiện tại không được giao hồ sơ này.', `<a class="btn secondary" href="#${actor.role === 'expert' ? 'work">Về việc của tôi' : 'cases">Về danh sách'}</a>`);
  if (actor.role === 'expert') return viewSheet(c);
  if (shownCase !== id) { shownCase = id; tab = defaultTab(c); }
  const tabs = [['dossier', 'Hồ sơ'], ['classify', 'Phân loại'], ['ai', 'AI hỗ trợ' + (actor.role === 'coord' && aiPending(c) ? ` (${aiPending(c)})` : '')], ['evaluate', 'Thẩm định'], ['result', 'Kết quả'], ['history', 'Lịch sử']];
  if (!tabs.some(t => t[0] === tab)) tab = 'dossier';
  const body = {dossier: tabDossier, classify: tabClassify, ai: tabAI, evaluate: tabEvaluate, result: tabResult, history: tabHistory}[tab](c);
  return `<a class="back" href="#cases">Hồ sơ sáng kiến</a>${pageHead(versionFor(c, actor).data.title, c.code + ' · Phiên bản ' + versionFor(c, actor).n + ' · Nhận ngày ' + day(c.receivedAt) + (versionFor(c, actor).sentAt ? ' · Gửi ngày ' + day(versionFor(c, actor).sentAt) : versionFor(c, actor).claimedAt ? ' · Tác giả ghi gửi ngày ' + day(versionFor(c, actor).claimedAt) : '') + stepNote(c), `<div class="row">${c.urgent ? tag('Ưu tiên', 'red') : ''}${statusTag(c)}${dueTag(c)}${[['setHandler', staffId(c.handler) ? 'Phụ trách: ' + STAFF[c.handler] : 'Giao phụ trách'], ['assignSteps', 'Phân công theo khâu'], ['extendDue', 'Gia hạn'], ['addNote', 'Thêm ghi chú']].filter(([n]) => allowed(n, c, actor)).map(([n, l]) => askButton(n, c.id, l)).join('')}</div>`)}`
    + `<ol class="steps">${caseSteps(c).map(x => `<li class="step-${x.state}" ${x.state === 'now' ? 'aria-current="step"' : ''}>${x.label}${x.state === 'skipped' ? '<span class="sr"> (không qua bước này)</span>' : ''}${x.state !== 'skipped' && stepHandler(c, x.key) ? `<small class="step-who"><span class="sr">Cán bộ: </span>${esc(STAFF[stepHandler(c, x.key)])}</small>` : ''}</li>`).join('')}</ol>`
    + nextStep(c)
    + `<div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === tab}" data-act="tab" data-value="${k}">${l}</button>`).join('')}</div><div class="case-body">${body}</div>`;
}
function defaultTab(c) {
  return {review: missingFields(c).length ? 'dossier' : 'classify', eligible: 'evaluate', evaluating: 'evaluate', decided: 'result', followup: 'result', closed: 'result'}[c.status] || 'dossier';
}
function nextStep(c) {
  let msg = '', buttons = [];
  const can = n => allowed(n, c, actor), miss = missingFields(c);
  if (c.status === 'received') { msg = 'Hồ sơ đã được ghi nhận, chờ rà soát. Tiếp nhận không đồng nghĩa với được công nhận.'; if (can('startReview')) buttons.push(cmdButton('startReview', c.id, 'Bắt đầu rà soát')); }
  else if (c.status === 'review') {
    msg = miss.length ? 'Thiếu thông tin bắt buộc: ' + miss.map(k => k === 'title' ? 'Tên' : CASE_FIELDS[k]).join(', ') + '.' : missingDims(c).length ? 'Hồ sơ đủ thông tin bắt buộc. Cần xác nhận phân loại.' : 'Hồ sơ đủ thông tin và đã phân loại.';
    if (!miss.length && !missingDims(c).length && can('markEligible')) buttons.push(cmdButton('markEligible', c.id, 'Xác nhận đủ điều kiện'));
  } else if (c.status === 'supplement') { msg = 'Đang chờ tác giả bổ sung: ' + c.supplement.message; if (c.source === 'sample' && can('simulateSupplement')) buttons.push(cmdButton('simulateSupplement', c.id, 'Mô phỏng tác giả gửi bổ sung', 'secondary')); if (c.source === 'direct' && can('enterSupplement')) buttons.push(askButton('enterSupplement', c.id, 'Nhập bản bổ sung', 'primary')); }
  else if (c.status === 'eligible') msg = 'Chọn chuyên gia ở tab Thẩm định. Mỗi hồ sơ cần tối thiểu ' + db.config.minReviews + ' chuyên gia.';
  else if (c.status === 'evaluating') msg = c.minutes ? 'Đã có biên bản, chờ người có thẩm quyền quyết định.' : c.returned ? 'Biên bản bị trả lại: ' + c.returned : readyForMinutes(c) ? 'Đã đủ phiếu đánh giá, có thể lập biên bản.' : 'Đã nhận ' + submittedReviews(c).length + '/' + Math.max(activeAssignments(c).length, c.evalSetup.minReviews) + ' phiếu đánh giá.';
  else if (c.status === 'decided') { msg = 'Kết quả thẩm định: ' + OUTCOME[c.decision.outcome] + '.'; if (c.decision.outcome !== 'rejected' && can('startFollow')) buttons.push(askButton('startFollow', c.id, 'Chuyển theo dõi', 'primary')); if (can('reopen') && !c.records.some(r => r.type === 'recognition')) buttons.push(askButton('reopen', c.id, 'Mở lại để xem xét')); }
  else if (c.status === 'followup') { msg = 'Theo dõi hỗ trợ, thử nghiệm và chuyển giao.'; if (can('addFollow')) buttons.push(askButton('addFollow', c.id, 'Cập nhật theo dõi', 'primary')); }
  else { msg = (c.closing.kind === 'withdrawn' ? 'Tác giả rút hồ sơ: ' : 'Đã kết thúc: ') + c.closing.reason; if (can('reopen') && !c.authorGone && !c.records.some(r => r.type === 'recognition')) buttons.push(askButton('reopen', c.id, 'Mở lại')); }
  if (can('requestSupplement') && !c.minutes) buttons.push(askButton('requestSupplement', c.id, 'Yêu cầu bổ sung', miss.length && c.status === 'review' ? 'primary' : 'secondary'));
  if (can('closeCase')) buttons.push(askButton('closeCase', c.id, 'Kết thúc hồ sơ', 'quiet'));
  return `<section class="next"><p>${esc(msg)}</p>${buttons.length ? `<div class="row">${buttons.join('')}</div>` : ''}</section>`;
}
const tabDossier = c => { const [fields, info] = dossier(c); return `<div class="two">${fields}<div class="stack">${info}</div></div>`; };
/* Trả [nội dung, thông tin bên cạnh]; màn hình chấm của chuyên gia xếp lại hai phần này. */
function dossier(c) {
  const version = versionFor(c, actor), d = version.data, p = findProblem(c.problemId), files = d.files || [], optional = Object.keys(CASE_FIELDS).filter(k => !REQUIRED.includes(k)), filled = keys => keys.filter(k => text(d[k])).length + '/' + keys.length,
    summary = c.ai?.version === version.n ? c.ai.summary?.text : '';
  return [`<section class="panel reads">${files.length ? `<div class="read"><h3>Tài liệu đính kèm</h3><ul class="plain">${files.map(f => `<li>${esc(f.name)}<small>${fileSize(f.size)}</small></li>`).join('')}</ul><p class="hint">Bản thử nghiệm chỉ ghi tên và dung lượng tệp tác giả khai trên cổng. Hệ thống chưa lưu tài liệu nên chưa mở được tại đây.</p></div>` : ''}${Object.entries(CASE_FIELDS).map(([k, l]) => `<div class="read"><h3>${l}${REQUIRED.includes(k) ? '' : ' <span class="muted">(tùy chọn)</span>'}</h3>${d[k] ? `<p>${lines(d[k])}</p>` : files.length && REQUIRED.includes(k) ? '<p class="muted">Tác giả khai có trong tài liệu (chưa lưu trên hệ thống)</p>' : `<p class="${REQUIRED.includes(k) ? 'missing' : 'muted'}">${REQUIRED.includes(k) ? 'Còn thiếu' : 'Chưa cung cấp'}</p>`}</div>`).join('')}</section>`,
    `${summary ? `<section class="panel"><h2>Tóm tắt đã xác nhận</h2><p>${lines(summary)}</p><p class="hint">Nháp tự động, điều phối viên đã kiểm tra.</p></section>` : ''}${actor.role !== 'expert' && c.notes?.length ? `<section class="panel"><h2>Ghi chú nội bộ</h2><ul class="plain">${c.notes.slice().reverse().map(n => `<li>${lines(n.note)}<small>${esc(actorName(n.by))} · ${moment(n.at)}</small></li>`).join('')}</ul><p class="hint">Tác giả và chuyên gia không thấy ghi chú này.</p></section>` : ''}<aside class="panel"><h2>Thông tin chung</h2>${facts([['Mức đầy đủ', `${filled(requiredFor(d))} mục bắt buộc${files.length ? ' · ' + files.length + ' tài liệu đính kèm' : ''}<br>${filled(optional)} mục tùy chọn`], ['Tác giả / nhóm', esc(c.author.name || 'Chưa cung cấp')], ['Đơn vị', esc(c.author.org || 'Chưa cung cấp')], actor.role === 'coord' && ['Liên hệ', esc(c.author.email || 'Chưa cung cấp')], ['Luồng tiếp nhận', p ? 'Giải bài toán' : 'Sáng kiến tự đề xuất'], p && ['Bài toán', actor.role === 'expert' ? esc(p.code + ' · ' + p.data.title) : `<a href="#problem/${esc(p.id)}">${esc(p.code)} · ${esc(p.data.title)}</a>`], ['Loại giải pháp', esc(d.type || 'Chưa chọn')], ['Nguồn', SOURCE[c.source]]])}<h2>Phiên bản</h2><ul class="plain">${c.versions.slice().reverse().map(v => `<li>Phiên bản ${v.n}<small>${moment(v.at)}${c.evalSetup?.version === v.n ? ' · đang dùng để thẩm định' : ''}</small></li>`).join('')}</ul>${c.evalSetup && c.evalSetup.version < current(c).n && actor.role !== 'expert' ? '<p class="hint">Có phiên bản mới hơn bản đang thẩm định.' + (actor.role === 'coord' ? ' Muốn đánh giá bản mới, dùng “Yêu cầu bổ sung” hoặc “Mở lại để xem xét”.' : '') + '</p>' : ''}</aside>`];
}
function tabClassify(c) {
  const edit = allowed('classify', c, actor), s = db.config.ai ? suggest(c) : {}, sims = db.config.ai ? similarCases(c) : [];
  const form = Object.entries(DIMS).map(([k, [label, values]]) => {
    const g = s[k];
    return edit ? `<div class="dim">${select(k, label, values, c.cls[k] || g?.value || '', 'Chọn')}${g ? `<p class="hint">Gợi ý: <b>${esc(g.value)}</b>, căn cứ “${esc(g.quote)}”</p>` : `<p class="hint">${db.config.ai ? 'Không có gợi ý, cần chọn thủ công.' : 'Gợi ý đang tắt.'}</p>`}</div>`
      : `<div class="dim"><span class="muted">${label}</span><b>${esc(c.cls[k] || 'Chưa phân loại')}</b></div>`;
  }).join('');
  return `<div class="two"><section class="panel"><h2>Phân loại nghiệp vụ</h2>${edit ? `<form data-cmd="classify" data-id="${esc(c.id)}"><div class="dims">${form}</div><button class="btn primary">${missingDims(c).length ? 'Xác nhận phân loại' : 'Cập nhật phân loại'}</button></form>` : `<div class="dims">${form}</div>`}</section>`
    + `<section class="panel"><h2>Hồ sơ có nội dung gần giống</h2>${!db.config.ai ? empty('Gợi ý đang tắt trong Cấu hình.') : sims.length ? sims.map(x => `<div class="similar"><a href="#case/${esc(x.other.id)}">${esc(current(x.other).data.title)}</a><small>${esc(x.other.code)} · Cụm từ chung: ${esc(x.shared.slice(0, 6).join(', '))}</small><div class="row">${similarVerdict(c, x.other.id) ? tag(similarVerdict(c, x.other.id) === 'related' ? 'Có liên quan' : 'Không liên quan', similarVerdict(c, x.other.id) === 'related' ? 'amber' : 'gray') : '<span class="muted">Chưa rà soát</span>'}${allowed('markSimilar', c, actor) ? `<button type="button" class="btn quiet" data-cmd="markSimilar" data-id="${esc(c.id)}" data-other="${esc(x.other.id)}" data-verdict="related">Có liên quan</button><button type="button" class="btn quiet" data-cmd="markSimilar" data-id="${esc(c.id)}" data-other="${esc(x.other.id)}" data-verdict="unrelated">Không liên quan</button>` : ''}</div></div>`).join('') : empty('Chưa thấy hồ sơ nào có nhiều cụm từ chung.')}<p class="hint">Khi production, AI sẽ so sánh theo ý nghĩa, kể cả khi hai hồ sơ dùng từ khác nhau. Mức gần giống không phải bằng chứng sao chép.</p></section></div>`;
}
const AI_NOTE = 'Khi production, AI sẽ đọc toàn bộ hồ sơ để tóm tắt, chỉ ra mục thiếu hoặc mâu thuẫn và soạn sẵn câu hỏi bổ sung, gợi ý phân loại, tìm hồ sơ gần giống theo ý nghĩa và đề xuất chuyên gia phù hợp. Cán bộ xác nhận từng gợi ý và là người quyết định.';
function tabAI(c) {
  if (!db.config.ai) return `<section class="panel">${empty('Trợ lý AI đang tắt.')}<p><a href="#assistant">Mở trang Trợ lý AI</a></p></section>`;
  const st = aiState(c), found = aiFindings(c), draft = draftSummary(c), edit = allowed('aiSummary', c, actor), asks = acceptedAsks(c), verdicts = {accepted: ['Đã chấp nhận', 'green'], edited: ['Đã sửa và chấp nhận', 'green'], rejected: ['Đã bác bỏ', 'gray']};
  const tone = {'Thiếu bắt buộc': 'red', 'Rủi ro dữ liệu': 'red', 'Cần làm rõ': 'amber', 'Nên bổ sung': 'gray'}, button = (f, v, l, on) => `<button type="button" class="btn ${on ? 'primary' : 'secondary'}" aria-pressed="${on}" data-cmd="aiVerdict" data-id="${esc(c.id)}" data-key="${f.key}" data-verdict="${v}">${l}</button>`;
  return `<p class="notice">${AI_NOTE}</p><div class="two"><section class="panel"><h2>Mục cần kiểm tra</h2>${found.length ? `<ul class="plain findings">${found.map(f => { const v = st.findings[f.key]; return `<li class="${v === 'rejected' ? 'off' : ''}"><div class="split"><b>${esc(fieldLabel(f.field))}</b>${tag(f.level, tone[f.level])}</div><p>${esc(f.note)}</p>${f.quote ? `<p class="quote">Căn cứ: “${esc(f.quote)}”</p>` : ''}<p>Câu hỏi gợi ý: ${esc(f.ask)}</p>${edit ? `<div class="row">${button(f, 'accepted', 'Chấp nhận', v === 'accepted')}${button(f, 'rejected', 'Bác bỏ', v === 'rejected')}</div>` : v ? tag(...verdicts[v]) : ''}</li>`; }).join('')}</ul>` : empty('Không phát hiện mục nào cần kiểm tra.')}</section>`
    + `<div class="stack"><section class="panel"><div class="split"><h2>Tóm tắt hồ sơ</h2>${st.summary ? tag(...verdicts[st.summary.verdict]) : ''}</div>${edit ? `<form data-cmd="aiSummary" data-id="${esc(c.id)}">${area('text', 'Bản nháp, sửa trước khi xác nhận', '', st.summary?.text || draft.map(x => x.label + ': ' + x.quote).join('\n'))}<div class="row"><button class="btn primary" name="verdict" value="accept">Xác nhận tóm tắt</button><button class="btn secondary" name="verdict" value="reject">Bác bỏ</button></div></form><p class="hint">Nháp trích câu đầu của từng mục. Sau khi xác nhận, chuyên gia và người có thẩm quyền sẽ thấy bản này.</p>` : st.summary?.text ? `<p>${lines(st.summary.text)}</p>` : empty('Chưa có tóm tắt được xác nhận.')}</section>`
    + `<section class="panel"><h2>Câu hỏi gửi tác giả</h2>${asks.length ? `<ul class="bullets">${asks.map(q => `<li>${esc(q)}</li>`).join('')}</ul>${allowed('requestSupplement', c, actor) ? askButton('requestSupplement', c.id, 'Soạn yêu cầu bổ sung', 'primary') : `<p class="hint">Gửi được khi hồ sơ ở bước rà soát.</p>`}` : empty('Chấp nhận một mục bên trái để đưa câu hỏi vào yêu cầu bổ sung.')}</section></div></div>`;
}
/* ---------- Trang Trợ lý AI ---------- */
function viewAssistant() {
  const stats = aiStats(), rows = [
    ['summary', 'Tóm tắt hồ sơ', 'Trích câu đầu của từng mục', 'Viết tóm tắt mạch lạc từ toàn bộ hồ sơ, dẫn lại đoạn nguồn'], ['findings', 'Phát hiện thiếu sót, gợi ý câu hỏi', 'Kiểm tra mục trống, mục tiêu không đo được, dữ liệu cá nhân', 'Phát hiện cả mâu thuẫn giữa các mục, soạn câu hỏi sát nội dung'],
    ['classify', 'Gợi ý phân loại', 'Dò từ khóa theo danh mục, kèm đoạn trích', 'Hiểu ngữ cảnh để chọn danh mục, nêu căn cứ'], ['similar', 'Tìm hồ sơ gần giống', 'Đếm cụm từ chung, tối đa 3 hồ sơ', 'So sánh theo ý nghĩa, chỉ ra điểm giống và khác']];
  const queue = actor.role === 'tech' ? [] : db.cases.filter(c => aiPending(c)).sort((a, b) => aiPending(b) - aiPending(a)), sum = k => Object.values(stats).reduce((s, x) => s + x[k], 0), judged = sum('accepted') + sum('edited') + sum('rejected');
  return pageHead('Trợ lý AI', 'AI đề xuất, cán bộ xác nhận hoặc bác bỏ. Mọi lựa chọn đều ghi nhật ký.', `<div class="row">${tag(db.config.ai ? 'Đang bật' : 'Đang tắt', db.config.ai ? 'green' : 'gray')}${allowed('toggleAI', null, actor) ? cmdButton('toggleAI', '', db.config.ai ? 'Tắt trợ lý' : 'Bật trợ lý', 'secondary') : ''}</div>`)
    + `<p class="notice">${AI_NOTE}</p>`
    + metricRow([['Gợi ý chờ rà soát', db.config.ai ? sum('waiting') : 0, 'trên hồ sơ chưa thẩm định'], ['Được chấp nhận nguyên văn', sum('accepted') + '/' + judged, 'trên số đã rà soát'], ['Phải sửa', sum('edited') + '/' + judged, 'trên số đã rà soát'], ['Bị bác bỏ', sum('rejected') + '/' + judged, 'trên số đã rà soát']], 'm4')
    + `<section class="panel"><h2>AI hỗ trợ việc gì</h2>${table(['Việc', 'Bản thử nghiệm', 'Khi production, AI sẽ', '#Chấp nhận', '#Phải sửa', '#Bác bỏ', '#Đang chờ'], rows.map(([k, a, b, d]) => [`<b>${a}</b>`, b, d, stats[k].accepted, stats[k].edited, stats[k].rejected, db.config.ai ? stats[k].waiting : 0]).concat([['<b>Gợi ý chuyên gia</b>', 'Khớp lĩnh vực, ưu tiên người ít việc', 'Đối chiếu nội dung hồ sơ với chuyên môn, cảnh báo xung đột lợi ích', ...Array(4).fill('<span class="muted">–</span>')]]), 'queue')}<p class="hint">Số liệu này để đo độ phù hợp của gợi ý trước khi thống nhất ngưỡng chấp nhận.</p></section>`
    + `<div class="two">${actor.role === 'tech' ? '' : `<section class="panel"><h2>Hồ sơ có gợi ý chờ rà soát</h2>${queue.length ? table(['Hồ sơ', 'Trạng thái', '#Gợi ý chờ', ''], queue.map(c => [caseLink(c), statusTag(c), aiPending(c), `<button type="button" class="btn secondary" data-act="open-ai" data-id="${esc(c.id)}">Rà soát</button>`]), 'queue') : empty(db.config.ai ? 'Không còn gợi ý nào chờ rà soát.' : 'Trợ lý đang tắt.')}</section>`}`
    + `<section class="panel"><h2>Giới hạn</h2><ul class="bullets"><li>AI không chấm điểm, không đề xuất kết quả thẩm định và không chuyển trạng thái.</li><li>Mức gần giống không phải bằng chứng sao chép hay kết luận về tính mới.</li><li>Có phiên bản hồ sơ mới thì tóm tắt, phát hiện và đánh giá gần giống phải rà lại.</li><li>Tắt trợ lý thì mọi bước vẫn làm thủ công được.</li></ul></section></div>`;
}
function reviewCard(a, w) {
  return `<article class="review"><header><b>${esc(actorName(a.expert))}${standInTag(a)}</b><span><b>${num(reviewScore(a.review, w))}</b>/100 ${tag(OUTCOME[a.review.recommend], TONE[a.review.recommend])}</span></header><table><tbody>${CRITERIA.map(k => `<tr><td>${k.name} <span class="muted">${w[k.id]}%</span></td><td class="n">${a.review.scores[k.id].score}/5</td><td>${esc(a.review.scores[k.id].reason)}</td></tr>`).join('')}</tbody></table>${a.review.comment ? `<p>${lines(a.review.comment)}</p>` : ''}</article>`;
}
function tabEvaluate(c) {
  const e = evaluation(c), shown = visibleReviews(c, actor), free = rankExperts(c), can = allowed('assign', c, actor) && !c.minutes && free.length;
  if (!c.assignments.length && !can) return `<section class="panel">${empty('Hồ sơ chưa được phân công thẩm định.')}</section>` + pastRounds(c);
  return `<div class="two"><div class="stack">${shown.length ? `<section class="panel"><h2>Phiếu đánh giá</h2>${e ? `<p>Điểm trung bình <b>${num(e.average)}/100</b> từ ${e.count} phiếu, chênh lệch ${num(e.spread)} điểm. Điểm số để tham khảo, không tự động thành kết quả.</p>` : ''}${shown.map(a => reviewCard(a, c.evalSetup.weights)).join('')}</section>` : actor.role === 'auth' && c.assignments.length ? `<section class="panel">${empty('Phiếu đánh giá hiển thị sau khi điều phối viên lập biên bản.')}</section>` : ''}${minutesPanel(c)}</div>`
    + `<section class="panel"><h2>Phân công chuyên gia</h2>${c.assignments.length ? `<ul class="plain">${c.assignments.map(a => `<li class="split"><span>${esc(actorName(a.expert))}<small>${esc(a.reason || findExpert(a.expert)?.field)}</small></span><span>${tag(...ASSIGN_STATE[a.state])}${standInTag(a)}</span></li>`).join('')}</ul>` : ''}${allowed('withdrawAssign', c, actor) && c.assignments.some(a => ['pending', 'accepted'].includes(a.state)) ? `<div class="row gap">${askButton('withdrawAssign', c.id, 'Thu hồi phân công')}</div>` : ''}${can ? `<form data-cmd="assign" data-id="${esc(c.id)}"><fieldset><legend>${c.assignments.length ? 'Phân công thêm' : 'Chọn chuyên gia'}</legend>${expertChecks(c)}</fieldset><button class="btn primary">Phân công</button><p class="hint">Chuyên gia chấm độc lập, không thấy phiếu của nhau.</p></form>` : ''}</section></div>` + pastRounds(c);
}
function minutesPanel(c) {
  if (c.minutes) return `<section class="panel"><h2>Biên bản thẩm định</h2><p>${lines(c.minutes.summary)}</p>${facts([['Đề xuất', tag(OUTCOME[c.minutes.recommend], TONE[c.minutes.recommend])], ['Ngày lập', day(c.minutes.at)]])}</section>${allowed('decide', c, actor) ? `<section class="panel"><h2>Quyết định kết quả thẩm định</h2><form data-cmd="decide" data-id="${esc(c.id)}">${select('outcome', 'Kết quả', Object.entries(OUTCOME), '', 'Chọn kết quả')}${area('reason', 'Căn cứ quyết định')}${input('ref', 'Số văn bản (nếu có)')}<div class="row"><button class="btn primary">Ghi nhận kết quả</button>${askButton('returnMinutes', c.id, 'Trả lại biên bản')}</div></form></section>` : ''}`;
  if (allowed('saveMinutes', c, actor) && readyForMinutes(c)) return `<section class="panel"><h2>Lập biên bản thẩm định</h2><form data-cmd="saveMinutes" data-id="${esc(c.id)}">${area('summary', 'Tổng hợp ý kiến', 'Điểm thống nhất, điểm còn khác nhau và điều kiện kèm theo')}${select('recommend', 'Đề xuất kết quả', Object.entries(OUTCOME), '', 'Chọn đề xuất')}<button class="btn primary">Lập biên bản, trình quyết định</button></form></section>`;
  return '';
}
function pastRounds(c) {
  if (!c.rounds.length) return '';
  return `<section class="panel"><h2>Các vòng thẩm định trước</h2><ul class="plain">${c.rounds.map((r, i) => `<li>Vòng ${i + 1}, phiên bản ${r.version}: ${r.decision ? OUTCOME[r.decision.outcome] : 'chưa có kết quả'}, ${r.assignments.filter(a => a.state === 'submitted').length} phiếu${r.assignments.some(standIn) ? ` (${r.assignments.filter(standIn).length} nhập thay: ${r.assignments.filter(standIn).map(a => esc(actorName(a.expert))).join(', ')})` : ''}<small>${esc(r.reason)} · ${day(r.at)}</small></li>`).join('')}</ul></section>`;
}

/* ---------- Màn hình làm việc của chuyên gia ----------
   Chỉ dùng phân công và phiếu của chính người đang xem; không nêu tên hay số người cùng chấm. */
const dueText = d => !d ? 'Không đặt hạn' : d.overdue ? tag('Quá hạn ' + Math.max(1, -d.left) + ' ngày', 'red') + `<small>Hạn ${day(d.at)}</small>` : `<b>Hạn ${day(d.at)}</b><small>Còn ${d.left} ngày</small>`;
const pauseNote = e => e.status !== 'paused' ? '' : `<p class="notice">Đang tạm ngừng tham gia${e.pause ? ' từ ' + day(e.pause.at) + (e.pause.by === e.id ? ', do chuyên gia tự báo' : ', do điều phối viên đặt') + '.' + (actor.role !== 'expert' || e.pause.by === actor.id ? ' Lý do: ' + esc(e.pause.reason) : '') : '.'}<br>Hồ sơ đang thẩm định vẫn được hoàn tất.</p>`;
function viewWork() {
  const list = expertTasks(actor.id), late = list.filter(x => x.due?.overdue).length;
  const head = pageHead('Việc của tôi', list.length ? `${list.length} hồ sơ cần bạn xử lý` + (late ? `, ${late} hồ sơ quá hạn` : '') + '. Hạn gần nhất ở trên.' : actor.name) + pauseNote(actor);
  if (!list.length) return head + `<section class="panel"><h2>Hiện không có hồ sơ nào cần chấm</h2><p>Khi có hồ sơ mời bạn thẩm định, hồ sơ sẽ hiện ở đây kèm hạn chót. Mỗi hồ sơ có ba bước:</p><ol class="how"><li>Đọc hồ sơ, xác nhận không có xung đột lợi ích hoặc khai báo để rút.</li><li>Chấm ${CRITERIA.length} tiêu chí, mỗi tiêu chí có căn cứ. Có thể lưu nháp và quay lại.</li><li>Xem lại rồi gửi. Phiếu đã gửi không sửa được.</li></ol><p class="row"><a class="btn secondary" href="#me">Kiểm tra lĩnh vực nhận thẩm định</a><a class="btn quiet" href="#done">Phiếu đã gửi</a></p></section>`;
  return head + `<ul class="panel tasks">${list.map(({c, a, due}) => {
    const n = sheetProgress(a.draft, c.evalSetup.weights).done, wait = a.state === 'pending';
    return `<li><div><a href="#case/${esc(c.id)}">${esc(versionFor(c, actor).data.title)}</a><small>${esc(c.code)} · ${esc(c.cls.sector || 'Chưa phân loại')} · Mời ngày ${day(a.at)}</small></div><div>${tag(...ASSIGN_STATE[a.state])}<small>${wait ? 'Cần khai báo xung đột lợi ích' : `Đã xong ${n}/${CRITERIA.length} tiêu chí`}</small></div><div>${dueText(due)}</div><a class="btn ${wait ? 'secondary' : 'primary'}" href="#case/${esc(c.id)}">${wait ? 'Đọc và xác nhận' : n === CRITERIA.length ? 'Xem lại và gửi' : a.draft ? 'Chấm tiếp' : 'Bắt đầu chấm'}</a></li>`;
  }).join('')}</ul>`;
}
function viewDone() {
  const list = expertCases(actor.id).filter(x => x.a.state === 'submitted' && (x.round ? x.c.rounds[x.round - 1] : x.c).evalSetup).sort((x, y) => y.a.review.at.localeCompare(x.a.review.at));
  return pageHead('Phiếu đã gửi', 'Phiếu của bạn và bước hiện tại của hồ sơ. Phiếu đã gửi không sửa được.') + (list.length ? `<div class="stack">${list.map(({c, a, round}) => {
    const r = round ? c.rounds[round - 1] : c, v = c.versions.find(v => v.n === r.evalSetup.version) || current(c);
    return `<details class="panel sent"><summary><span>${esc(v.data.title)}<small>${esc(c.code)} · Phiên bản ${v.n}${round ? ' · Vòng thẩm định trước' : ''} · Gửi ngày ${day(a.review.at)}</small></span><span class="row"><b>${num(reviewScore(a.review, r.evalSetup.weights))}/100</b>${statusTag(c)}</span></summary>${reviewCard(a, r.evalSetup.weights)}${!round && canView(c, actor) ? `<p class="gap"><a href="#case/${esc(c.id)}">Mở hồ sơ</a></p>` : ''}</details>`;
  }).join('')}</div>` : `<section class="panel">${empty('Bạn chưa gửi phiếu nào. Phiếu sẽ hiện ở đây ngay sau khi gửi.')}<p class="gap"><a class="btn secondary" href="#work">Về việc của tôi</a></p></section>`);
}
function viewMe() {
  const e = actor, x = expertLoad().find(l => l.expert.id === e.id);
  return pageHead(e.name, [e.title, e.org].filter(Boolean).join(' · '), `<div class="row">${tag(WORKLOAD[workload(x)], LOAD_TONE[workload(x)])}${allowed('pauseExpert', e, actor) ? askButton('pauseExpert', e.id, 'Tạm ngừng tham gia') : ''}${allowed('resumeExpert', e, actor) ? cmdButton('resumeExpert', e.id, 'Tham gia trở lại') : ''}</div>`)
    + pauseNote(e) + (e.status === 'paused' && !allowed('resumeExpert', e, actor) ? '<p class="hint">Liên hệ điều phối viên để tham gia trở lại.</p>' : '')
    + `<div class="two even"><section class="panel"><h2>Thông tin</h2>${facts([['Chuyên môn', esc(e.field || 'Chưa có')], ['Nhận thẩm định', e.sectors.map(esc).join('<br>')], ['Email', esc(e.email || 'Chưa có')]])}<p class="hint">Thông tin do điều phối viên quản lý. Cần sửa thì báo điều phối viên.</p></section>`
    + `<section class="panel"><h2>Hồ sơ thẩm định</h2>${facts([['Chờ xác nhận', x.pending], ['Đang chấm', x.accepted], ['Đã gửi', x.submitted], !remote?.expert && ['Rút do xung đột', x.recused]])}</section></div>`;
}
function viewSheet(c) {
  const a = assignmentOf(c, actor), live = c.status === 'evaluating', v = versionFor(c, actor), [fields, info] = dossier(c);
  let side;
  if (a.state === 'submitted') side = `<section class="panel"><h2>Phiếu của bạn</h2><p>Đã gửi ngày ${day(a.review.at)}. Phiếu không sửa được.</p>${reviewCard(a, c.evalSetup.weights)}</section>`;
  else if (!live) side = `<section class="panel">${empty('Hồ sơ không còn ở bước thẩm định, bạn không cần làm gì thêm.')}</section>`;
  else if (a.state === 'pending') side = `<section class="panel"><h2 id="sheet-title" tabindex="-1">Xác nhận trước khi chấm</h2><p>Đọc thông tin tác giả và nội dung hồ sơ. Khai báo xung đột nếu bạn có một trong các quan hệ sau:</p><ul class="bullets"><li>Là tác giả, thành viên nhóm hoặc người thân của họ.</li><li>Cùng đơn vị, đang hướng dẫn hoặc hợp tác với nhóm.</li><li>Có lợi ích tài chính từ kết quả của hồ sơ.</li></ul><p class="hint">Danh sách gợi ý, chưa phải quy chế của tỉnh.</p>${c.own ? '<p class="notice">Bạn là tác giả của hồ sơ này nên không chấm được. Hãy khai báo xung đột để điều phối viên mời người khác.</p>' : ''}<div class="row gap">${c.own ? '' : cmdButton('acceptReview', c.id, 'Tôi không có xung đột lợi ích')}${askButton('recuse', c.id, 'Khai báo xung đột')}</div></section>`;
  else side = sheetPanel(c, a);
  return `<a class="back" href="#work">Việc của tôi</a>${pageHead(v.data.title, `${c.code} · Phiên bản ${v.n}`, `<div class="row">${a.state === 'submitted' || !live ? statusTag(c) : tag(...ASSIGN_STATE[a.state]) + dueTag(c)}</div>`)}`
    + (live && a.state !== 'submitted' ? `<p class="to-sheet"><button type="button" class="btn secondary" data-act="to-sheet">${a.state === 'pending' ? 'Tới phần xác nhận' : 'Tới phiếu chấm'}</button></p>` : '')
    + `<div class="desk"><div class="stack read-pane" tabindex="0" role="region" aria-label="Nội dung hồ sơ">${fields}${info}</div><div class="stack">${side}</div></div>`;
}
function sheetPanel(c, a) {
  const w = c.evalSetup.weights, old = a.draft || {};
  return `<section class="panel"><div class="split"><h2 id="sheet-title" tabindex="-1">Phiếu đánh giá</h2>${askButton('recuse', c.id, 'Khai báo xung đột', 'quiet')}</div><p class="hint">Chấm từ 0 đến 5 theo nội dung hồ sơ. Căn cứ cần ít nhất ${REASON_MIN} ký tự.</p><form data-cmd="submitReview" data-id="${esc(c.id)}" data-sheet="${esc(sheetKey(c, a))}" data-saved="${esc(a.draftAt || '')}" data-had="${a.draft ? 1 : ''}" novalidate>${CRITERIA.map(k => `<fieldset class="criterion"><legend>${k.name} <span class="muted">${w[k.id]}%</span></legend><p>${k.desc}</p><div class="scale">${SCALE.map((s, i) => `<label title="${s}"><input type="radio" name="s_${k.id}" value="${i}" aria-label="${i}, ${s}" ${old['s_' + k.id] === String(i) ? 'checked' : ''}><span>${i}</span></label>`).join('')}<span class="level" data-level="${k.id}"></span></div>${area('r_' + k.id, 'Căn cứ', 'Dẫn nội dung trong hồ sơ làm căn cứ cho mức điểm', old['r_' + k.id])}</fieldset>`).join('')}${select('recommend', 'Khuyến nghị chung', Object.entries(OUTCOME), old.recommend, 'Chọn khuyến nghị')}${area('comment', 'Ý kiến khác (tùy chọn)', '', old.comment)}<p class="error" id="sheet-error" role="alert"></p><div class="sheet-bar"><p><b data-total></b><small data-saved-text></small></p><div class="row"><button type="button" class="btn secondary" data-act="draft">Lưu nháp</button><button class="btn primary">Xem lại và gửi</button></div></div></form></section>`;
}
const OVER = ' <button type="button" class="btn secondary" data-act="draft-over">Lưu đè bằng bản đang mở</button>';
const sheetForm = () => $('#main form[data-cmd=submitReview]');
const sheetData = f => ({...Object.fromEntries(new FormData(f)), sheet: f.dataset.sheet});
const setText = (el, v) => { if (el.textContent !== v) el.textContent = v; };
function sheetStatus(f = sheetForm()) {
  if (!f) return;
  const c = findCase(f.dataset.id), a = c && assignmentOf(c, actor), p = sheetData(f), open = c?.status === 'evaluating' && a?.state === 'accepted' && sheetKey(c, a) === p.sheet;
  f.querySelectorAll('.sheet-bar button').forEach(b => { b.disabled = !open; });
  /* Hồ sơ bị thu hồi, trả bổ sung hoặc sang vòng mới khi phiếu đang mở: giữ chữ trên màn hình để người chấm sao lại. */
  if (!open) { setText(f.querySelector('.error'), 'Phiếu này không còn nhận nội dung vì hồ sơ vừa được thu hồi hoặc chuyển bước. Hãy sao lại phần đã viết trước khi rời trang.'); setText($('[data-saved-text]'), 'Không lưu được nữa'); return; }
  const s = sheetProgress(p, c.evalSetup.weights);
  for (const k of CRITERIA) setText($(`[data-level="${k.id}"]`), draftScore(p, k) === null ? 'Chưa chọn' : SCALE[draftScore(p, k)]);
  setText($('[data-total]'), `Tạm tính ${num(s.total)}/100`);
  setText($('[data-saved-text]'), `Xong ${s.done}/${CRITERIA.length} tiêu chí · ` + (f.dataset.unsaved ? 'Có thay đổi chưa lưu' : f.dataset.saved ? 'Đã lưu nháp ' + moment(f.dataset.saved) : f.dataset.had ? 'Đã có nháp' : 'Chưa có nháp'));
}
/* Lưu nháp không vẽ lại trang, để giữ chỗ đang đọc và con trỏ. over: đè lên bản nháp mới hơn của tab khác, chỉ khi người dùng bấm. */
/* Mốc nháp mà phiếu đang mở dựa vào, kể cả lần lưu mất phản hồi nhưng thật ra đã xong. */
const draftBase = f => doneBefore(f.dataset.draftOp)?.result.at || f.dataset.saved;
async function saveSheet(f, over) {
  const p = sheetData(f), id = f.dataset.id, by = actor, box = f.querySelector('.error'), op = f.dataset.draftOp ||= newOp();
  const r = await change(() => execute('saveDraft', id, {...p, ...(over ? {} : {base: f.dataset.saved})}, by), op, JSON.stringify(p));
  if (locked()) return r;
  if (r.ok) { f.dataset.saved = r.at; delete f.dataset.draftOp; }
  if (r.changed) return saveSheet(f, over); // lần trước mất phản hồi nhưng đã lưu nội dung cũ
  if (r.error) {
    box.innerHTML = esc(r.error) + (r.newer ? OVER : '');
    if (f.isConnected && db !== shown) staleNote(); // vừa có bản mới hoặc bị thu hồi
    if (f.isConnected) sheetStatus(f);
    toast('Chưa lưu được nháp. ' + r.error, true); return r;
  }
  box.textContent = ''; toast('Đã lưu nháp');
  if (!f.isConnected) { stale = true; catchUp(); return r; }
  for (const e of f.elements) if (e.type === 'radio') e.defaultChecked = p[e.name] === e.value; else if (e.options) for (const o of e.options) o.defaultSelected = o.value === p[e.name]; else if (e.name) e.defaultValue = p[e.name];
  if (!fieldsOf(f).some(x => x.changed)) delete f.dataset.unsaved; // có thể đã gõ thêm trong lúc lưu
  sheetStatus(f); return r;
}
/* Rời trang khi phiếu có thay đổi: gửi lưu trước khi trang được vẽ lại. Không lưu được thì trả lại phần chữ để hiện cho người chấm. */
async function keepSheet() {
  const f = sheetForm(); if (!f?.dataset.unsaved) return '';
  const p = sheetData(f), r = await saveSheet(f); if (!r.error) return '';
  return r.error + '\n\n' + [...CRITERIA.map(k => `${k.name}: ${p['s_' + k.id] === undefined ? 'chưa chọn điểm' : p['s_' + k.id] + '/5'}\n${p['r_' + k.id]}`), 'Khuyến nghị: ' + (OUTCOME[p.recommend] || 'chưa chọn'), p.comment && 'Ý kiến khác: ' + p.comment].filter(Boolean).join('\n\n');
}
/* Hết phiên thì gộp vào phần đang giữ. Mất quyền thì vẫn là người đó nên hiện ra. Người khác thì bỏ. */
function showRescue(lost) { if (db || removed) addRescue(lost); else if (held) held.rescue = joined(held.rescue, lost); }
function addRescue(lost) {
  if (!lost) return;
  $('#main').insertAdjacentHTML('afterbegin', `<section class="panel"><h2>Nội dung chưa lưu được</h2><p>Sao lại nội dung dưới đây nếu bạn còn cần.</p><textarea class="rescue" readonly aria-label="Nội dung chưa lưu">${esc(lost)}</textarea><div class="row gap"><button type="button" class="btn secondary" data-act="drop-rescue">Đóng</button></div></section>`);
}
function previewSheet(f) {
  sheetStatus(f); if (f.querySelector('.sheet-bar button').disabled) return;
  const c = findCase(f.dataset.id), r = readSheet(sheetData(f)), box = f.querySelector('.error');
  box.textContent = r.error || '';
  f.querySelectorAll('[aria-invalid]').forEach(x => { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); });
  if (r.error) { const x = f.querySelector(`[name="${r.at}"]`); x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'sheet-error'); x.focus(); return toast(r.error, true); }
  $('#dialog').innerHTML = `<h2 id="dialog-title">Xem lại phiếu trước khi gửi</h2><p>${esc(versionFor(c, actor).data.title)}</p>${reviewCard({expert: actor.id, review: r.review}, c.evalSetup.weights)}<p class="notice">Sau khi gửi, bạn không sửa được phiếu.</p><div class="row end"><button type="button" class="btn secondary" data-act="cancel">Quay lại sửa</button><button type="button" class="btn primary" data-act="send-sheet">Gửi phiếu đánh giá</button></div>`;
  $('#dialog').classList.add('wide'); $('#dialog').showModal();
}
function tabResult(c) {
  if (!c.decision) return `<section class="panel">${empty('Chưa có kết quả thẩm định.')}</section>` + pastRounds(c);
  const types = Object.entries(RECORDS).filter(([k]) => k !== 'recognition' || (actor.role === 'auth' && c.decision.outcome === 'approved' && !c.records.some(r => r.type === 'recognition')));
  return `<div class="two"><div class="stack"><section class="panel"><h2>Kết quả thẩm định</h2>${facts([['Kết quả', tag(OUTCOME[c.decision.outcome], TONE[c.decision.outcome])], ['Căn cứ', lines(c.decision.reason)], ['Số văn bản', esc(c.decision.ref || 'Chưa nhập')], ['Ngày ghi nhận', day(c.decision.at)]])}</section>${c.follow.length ? `<section class="panel"><h2>Theo dõi sau đánh giá</h2><ul class="plain">${c.follow.slice().reverse().map(f => `<li><b>${FOLLOW[f.result]}</b><small>${day(f.at)}</small><p>${lines(f.note)}</p></li>`).join('')}</ul></section>` : ''}</div>`
    + `<section class="panel"><h2>Bản ghi liên quan</h2><p class="hint">Công nhận, ghi danh, bảo hộ và hỗ trợ là các bản ghi riêng, không tự sinh từ kết quả thẩm định.</p><ul class="plain">${Object.entries(RECORDS).map(([k, l]) => { const rs = c.records.filter(r => r.type === k); return `<li><b>${l}</b>${rs.length ? rs.map(r => `<p>${esc(r.ref)} · ${day(r.date)}${r.note ? ' · ' + esc(r.note) : ''}</p>`).join('') : '<small>Chưa có</small>'}</li>`; }).join('')}</ul>${allowed('addRecord', c, actor) ? `<form data-cmd="addRecord" data-id="${esc(c.id)}">${select('type', 'Thêm bản ghi', types, '', 'Chọn loại')}${input('ref', 'Số hoặc mã đối chiếu')}${input('date', 'Ngày văn bản', '', 'type="date"')}${input('note', 'Ghi chú, liên kết chứng cứ')}<button class="btn secondary">Lưu bản ghi</button></form>` : ''}</section></div>` + pastRounds(c);
}
/* Máy chủ ghi tài khoản cho mọi dòng, kể cả dòng tự động: khi đó là người đang mở trang, không phải người làm. */
const whoDid = l => actorName(l.actor) + (l.account && !['system', 'author'].includes(l.actor) ? ' (tài khoản ' + l.account + ')' : '');
const logRow = l => `<li><span><b>${esc(l.action)}</b>${l.detail && actor.role !== 'tech' ? `<span class="detail">${esc(l.detail)}</span>` : ''}</span><small>${esc(whoDid(l))} · ${moment(l.at)}</small></li>`;
const tabHistory = c => `<section class="panel"><ul class="plain">${db.log.filter(l => l.ref === c.id).reverse().map(logRow).join('')}</ul></section>`;

/* ---------- Bài toán ---------- */
function problemRows() {
  const order = Object.keys(PSTATUS), q = filters.pq.toLowerCase().trim();
  const list = db.problems.filter(p => (!filters.pstatus || p.status === filters.pstatus) && (!filters.pkind || p.kind === filters.pkind) && (!q || [p.code, p.data.title, p.data.org, p.data.sector].join(' ').toLowerCase().includes(q))).sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  if (!list.length) return `<section class="panel">${empty('Không có bài toán phù hợp bộ lọc.')}</section>`;
  return `<p class="muted count">${list.length} bài toán</p><div class="panel flush">${table(['Bài toán', 'Lĩnh vực', 'Trạng thái', '#Phương án', 'Chủ bài toán', 'Thông tin tối thiểu', 'Hạn nộp'], list.map(p => { const m = missingProblem(p).length; return [`<a href="#problem/${esc(p.id)}">${esc(p.data.title)}</a><small>${esc(p.code)} · ${esc(p.data.org || 'Chưa có đơn vị')}</small>`, esc(p.data.sector), tag(PSTATUS[p.status], TONE[p.status]), db.cases.filter(c => c.problemId === p.id).length, p.responses.length ? 'Đã phản hồi' : '<span class="muted">Chưa phản hồi</span>', m ? 'Thiếu ' + m + ' mục' : 'Đủ', p.data.deadline ? day(p.data.deadline) : '<span class="muted">Không đặt</span>']; }), 'list')}</div>`;
}
function viewProblems() {
  return pageHead('Bài toán', 'Tiếp nhận, chuẩn hóa và duyệt công bố nhu cầu từ các đơn vị.', actor.role === 'coord' ? askButton('createProblem', '', 'Nhập bài toán', 'primary') : '')
    + '<p class="notice">Nội dung chính thức của 28 bài toán của tỉnh chưa được cung cấp. Danh mục dưới đây là đề bài mẫu, tư liệu tham khảo và bài toán được đề xuất trên cổng.</p>'
    + chips('problem-status', [['', 'Tất cả', db.problems.length], ...Object.entries(PSTATUS).map(([k, l]) => [k, l, db.problems.filter(p => p.status === k).length])], filters.pstatus)
    + `<div class="filters"><input type="search" data-filter="pq" value="${esc(filters.pq)}" placeholder="Tìm theo mã, tên, đơn vị, lĩnh vực" aria-label="Tìm bài toán"><select data-filter="pkind" aria-label="Khối">${options([['government', 'Địa phương'], ['enterprise', 'Doanh nghiệp'], ['inspiration', 'Gợi mở sáng tạo']], filters.pkind, 'Mọi khối')}</select></div><div id="results">${problemRows()}</div>`;
}
function viewProblem(id) {
  const p = findProblem(id);
  if (!p) return pageHead('Không tìm thấy bài toán', '', '<a class="btn secondary" href="#problems">Về danh sách</a>');
  const can = n => allowed(n, p, actor), miss = missingProblem(p), solutions = db.cases.filter(c => c.problemId === p.id), edit = can('saveProblem'), long = ['desc', 'kpi', 'data', 'need', 'criteria'];
  const buttons = [can('submitPublish') && !miss.length && cmdButton('submitPublish', p.id, 'Trình duyệt công bố'), can('publish') && cmdButton('publish', p.id, 'Duyệt công bố'), can('rejectPublish') && askButton('rejectPublish', p.id, 'Trả lại đề bài'), can('askOwner') && askButton('askOwner', p.id, 'Yêu cầu đơn vị bổ sung'), can('ownerResponse') && askButton('ownerResponse', p.id, 'Ghi phản hồi của chủ bài toán'), can('startTest') && solutions.some(c => c.decision?.outcome === 'approved' && c.status !== 'closed') && askButton('startTest', p.id, 'Chuyển thử nghiệm'), can('reopenProblem') && cmdButton('reopenProblem', p.id, 'Mở lại bài toán', 'secondary'), can('closeProblem') && askButton('closeProblem', p.id, 'Kết thúc bài toán', 'quiet')].filter(Boolean);
  const msg = p.note || (['proposed', 'needinfo', 'standardizing'].includes(p.status) ? miss.length ? 'Còn thiếu: ' + miss.map(k => PROBLEM_FIELDS[k]).join(', ') + '.' : 'Đề bài đủ thông tin tối thiểu' + (p.status === 'standardizing' ? ', có thể trình duyệt.' : '. Lưu bản chuẩn hóa để trình duyệt.') : p.status === 'pending' ? 'Chờ người có thẩm quyền duyệt phiên bản công bố.' : p.status === 'testing' ? 'Đang thử nghiệm phương án ' + (findCase(p.testCase)?.code || '') + '.' : 'Bài toán đang nhận phương án.');
  const field = ([k, l]) => k === 'visibility' ? select(k, l, ['Công khai', 'Hạn chế'], p.data[k], 'Chọn') : long.includes(k) ? area(k, l, '', p.data[k]) : input(k, l, p.data[k], k === 'deadline' ? 'type="date"' : '');
  return `<a class="back" href="#problems">Bài toán</a>${pageHead(p.data.title, p.code + ' · Tạo ngày ' + day(p.createdAt), tag(PSTATUS[p.status], TONE[p.status]))}<section class="next"><p>${esc(msg)}</p>${buttons.length ? `<div class="row">${buttons.join('')}</div>` : ''}</section>`
    + `<div class="two"><section class="panel"><h2>Đề bài</h2>${edit ? `<form data-cmd="saveProblem" data-id="${esc(p.id)}"><div class="fields">${Object.entries(PROBLEM_FIELDS).map(field).join('')}</div><button class="btn primary">Lưu đề bài chuẩn hóa</button></form>` : facts(Object.entries(PROBLEM_FIELDS).map(([k, l]) => [l, p.data[k] ? lines(p.data[k]) : '<span class="muted">Chưa có</span>']))}</section>`
    + `<div class="stack"><section class="panel"><h2>Phương án đã nhận</h2>${solutions.length ? `<ul class="plain">${solutions.map(c => `<li class="split"><span><a href="#case/${esc(c.id)}">${esc(current(c).data.title)}</a><small>${esc(c.code)}</small></span>${statusTag(c)}</li>`).join('')}</ul>` : empty('Chưa có phương án.')}</section><section class="panel"><h2>Phản hồi của chủ bài toán</h2>${p.responses.length ? `<ul class="plain">${p.responses.map(r => `<li>${lines(r.note)}<small>${day(r.at)}</small></li>`).join('')}</ul>` : empty('Chưa có phản hồi.')}</section><section class="panel"><h2>Lịch sử</h2><ul class="plain">${db.log.filter(l => l.ref === p.id).reverse().map(logRow).join('')}</ul></section></div></div>`;
}

/* ---------- Nhật ký, cấu hình ---------- */
function logRows() {
  const q = filters.lq.toLowerCase().trim(), open = actor.role !== 'tech';
  const list = db.log.filter(l => (!filters.lactor || l.actor === filters.lactor) && (!q || [l.code, l.action, open ? l.detail : ''].join(' ').toLowerCase().includes(q)));
  if (!list.length) return `<section class="panel">${empty('Không có thao tác phù hợp bộ lọc.')}</section>`;
  return `<p class="muted count">${list.length} thao tác${list.length > 200 ? ', hiển thị 200 thao tác gần nhất' : ''}</p><div class="panel flush">${table(['Thời điểm', 'Người thực hiện', 'Mã', 'Thao tác', ...(open ? ['Chi tiết'] : [])], list.slice(-200).reverse().map(l => [moment(l.at), esc(whoDid(l)), esc(l.code), esc(l.action), ...(open ? [esc(l.detail)] : [])]), 'list log')}</div>`;
}
function viewLog() {
  const who = [...new Set(db.log.map(l => l.actor))].map(id => [id, actorName(id)]);
  return pageHead('Nhật ký thao tác', actor.role === 'tech' ? 'Quản trị kỹ thuật xem được thao tác, không xem nội dung nghiệp vụ.' : 'Mới nhất ở trên.')
    + `<div class="filters"><input type="search" data-filter="lq" value="${esc(filters.lq)}" placeholder="Tìm theo mã hoặc thao tác" aria-label="Tìm trong nhật ký"><select data-filter="lactor" aria-label="Người thực hiện">${options(who, filters.lactor, 'Mọi người thực hiện')}</select></div><div id="results">${logRows()}</div>`;
}
const ROLES = {coord: 'Điều phối viên', expert: 'Chuyên gia', auth: 'Người có thẩm quyền', tech: 'Quản trị kỹ thuật'}, TARGETS = {new: 'Nhập mới', case: 'Hồ sơ sáng kiến', problem: 'Bài toán', expert: 'Chuyên gia', config: 'Cấu hình'};
/* Bảng quyền dựng thẳng từ COMMANDS nên luôn khớp với quy tắc đang chạy. */
const permissionTable = () => Object.entries(TARGETS).map(([on, label]) => `<h3 class="group">${label}</h3>${table(['Thao tác', ...Object.values(ROLES)], Object.values(COMMANDS).filter(k => k.on === on).map(k => [esc(k.label), ...Object.keys(ROLES).map(r => k.roles.includes(r) ? '<span class="yes">Được phép</span>' : '<span class="muted" aria-label="Không">–</span>')]), 'fixed perms')}`).join('');
function viewConfig() {
  const g = db.config, edit = allowed('saveRules', null, actor), dis = edit ? '' : 'disabled';
  return pageHead('Cấu hình', 'Giá trị thử nghiệm theo đề án, chưa phải quy chế thẩm định của tỉnh.')
    + `<div class="two"><section class="panel"><form data-cmd="saveRules"><h2>Trọng số tiêu chí (%)</h2><div class="grid">${CRITERIA.map(k => input('w_' + k.id, k.name, g.weights[k.id], 'type="number" min="0" max="100" ' + dis)).join('')}</div><h2>Thời hạn từng bước (ngày)</h2><div class="grid">${Object.keys(g.sla).map(k => input('d_' + k, STATUS[k], g.sla[k], 'type="number" min="1" max="90" ' + dis)).join('')}</div><h2>Thẩm định</h2><div class="grid">${input('minReviews', 'Số chuyên gia tối thiểu', g.minReviews, 'type="number" min="1" max="3" ' + dis)}</div>${edit ? '<button class="btn primary">Lưu cấu hình</button>' : '<p class="hint">Tiêu chí và thời hạn do điều phối viên cấu hình.</p>'}<p class="hint">Hồ sơ đang thẩm định giữ trọng số tại thời điểm phân công.</p></form></section>`
    + '<div class="stack">' + (remote ? '' : `<section class="panel"><h2>Dữ liệu minh họa</h2><p>Đưa trang quản trị về dữ liệu minh họa ban đầu.${demo ? '' : ' Hồ sơ đã gửi trên cổng sẽ được nhận lại từ đầu.'}</p><button type="button" class="btn quiet" data-act="reset">Khôi phục dữ liệu minh họa</button></section>`) + '</div></div>'
    + `<div class="two"><section class="panel"><h2>Quyền theo vai trò</h2>${permissionTable()}<p class="hint">Chuyên gia chỉ thao tác trên hồ sơ được giao. Quyền xem hồ sơ: điều phối viên và người có thẩm quyền xem tất cả, quản trị kỹ thuật không xem.</p></section>`
    + `<div class="stack"><section class="panel"><h2>Tài khoản mô phỏng</h2><ul class="plain">${actors().map(a => `<li class="split"><span>${esc(a.name)}${a.field ? `<small>${esc(a.field)}</small>` : ''}</span><span class="muted">${ROLES[a.role]}</span></li>`).join('')}</ul><p class="hint">Vai trò chọn ở góc trên bên phải, chưa gắn với tài khoản đăng nhập. Mười chuyên gia có sẵn là hư cấu.</p></section><section class="panel"><h2>Danh mục phân loại</h2>${Object.values(DIMS).map(([l, v]) => `<div class="read"><h3>${l}</h3><p>${v.map(esc).join('; ')}</p></div>`).join('')}</section></div></div>`;
}

/* ---------- Hộp thoại cho lệnh cần lý do ---------- */
const caseForm = d => Object.keys(CASE_FIELDS).sort((a, b) => REQUIRED.includes(b) - REQUIRED.includes(a)).map(k => area(k, CASE_FIELDS[k] + (REQUIRED.includes(k) ? '' : ' (tùy chọn)'), '', d[k])).join('');
/* Khâu hiện tại đã giao riêng cho người khác cán bộ phụ trách chung: nói rõ ở đầu trang, vì nút bên cạnh chỉ ghi cán bộ phụ trách chung. */
const stepNote = c => { const who = stepHandler(c, stepOf(c)); return who && who !== staffId(c.handler) ? ' · Khâu hiện tại: ' + STAFF[who] : ''; };
const ASK = {
  assignSteps: c => `<p class="hint">Khâu chưa giao riêng do cán bộ phụ trách chung đảm nhận${staffId(c.handler) ? ' (' + esc(STAFF[c.handler]) + ')' : ', hiện hồ sơ chưa có cán bộ phụ trách chung'}. Khâu đã qua không phân công lại.</p><div class="fields">` + caseSteps(c).filter(x => STEP_WORK[x.key]).map(x => { const lock = stepLocked(c, x.key); return `<label class="field"><span>${esc(STEP_WORK[x.key])}${lock ? ' (đã qua)' : x.state === 'now' ? ' (đang xử lý)' : ''}</span><select name="${x.key}" ${lock ? 'disabled' : ''}>${options(Object.entries(STAFF), stepHandler(c, x.key), 'Chưa giao riêng')}</select></label>`; }).join('') + '</div>',
  setHandler: c => select('handler', 'Cán bộ phụ trách', Object.entries(STAFF), c.handler, 'Chọn cán bộ') + select('urgent', 'Mức ưu tiên', [['no', 'Bình thường'], ['yes', 'Ưu tiên']], c.urgent ? 'yes' : 'no'),
  extendDue: c => `<p class="hint">Bước “${STATUS[c.status]}” đang có ${db.config.sla[c.status] + (c.extraDays || 0)} ngày.</p>` + input('days', 'Thêm số ngày', 3, 'type="number" min="1" max="30"') + area('reason', 'Lý do'),
  addNote: () => area('note', 'Nội dung', 'Chỉ điều phối viên và người có thẩm quyền thấy'),
  enterSupplement: c => `<p class="hint">Yêu cầu: ${esc(c.supplement.message)}</p>` + input('title', 'Tên sáng kiến', current(c).data.title) + select('type', 'Loại giải pháp', DIMS.solution[1], current(c).data.type, 'Chưa xác định') + caseForm(current(c).data),
  withdrawAssign: c => select('expert', 'Chuyên gia', c.assignments.filter(a => ['pending', 'accepted'].includes(a.state)).map(a => [a.expert, actorName(a.expert)]), '', 'Chọn chuyên gia') + area('reason', 'Lý do'),
  createCase: () => '<p class="hint">Dùng cho hồ sơ giấy, email hoặc nộp tại quầy. Mục còn trống sẽ được yêu cầu bổ sung ở bước rà soát.</p>' + input('title', 'Tên sáng kiến') + '<div class="fields">' + input('author', 'Tác giả / nhóm') + input('org', 'Đơn vị') + input('email', 'Liên hệ') + select('type', 'Loại giải pháp', DIMS.solution[1], '', 'Chưa xác định') + '</div>' + select('problemId', 'Giải bài toán', db.problems.filter(p => ['published', 'testing'].includes(p.status)).map(p => [p.id, p.code + ' · ' + p.data.title]), '', 'Sáng kiến tự đề xuất') + caseForm({}),
  createProblem: () => input('title', 'Tên bài toán') + '<div class="fields">' + ['org', 'contact', 'sector', 'area'].map(k => input(k, PROBLEM_FIELDS[k])).join('') + '</div>' + area('desc', PROBLEM_FIELDS.desc) + area('need', PROBLEM_FIELDS.need),
  recuse: () => area('reason', 'Lý do xung đột lợi ích'), requestSupplement: c => (c.status === 'evaluating' ? '<p class="notice">Các phiếu đã chấm được lưu thành vòng cũ. Bản bổ sung sẽ được phân công thẩm định lại.</p>' : '') + area('message', 'Nội dung tác giả cần bổ sung', c.source === 'direct' ? 'Hồ sơ nộp trực tiếp: hãy tự báo cho tác giả' : 'Tác giả sẽ thấy nội dung này trên cổng', acceptedAsks(c).length ? 'Đề nghị bổ sung:\n- ' + acceptedAsks(c).join('\n- ') : missingFields(c).length ? 'Bổ sung: ' + missingFields(c).map(k => k === 'title' ? 'Tên' : CASE_FIELDS[k]).join(', ') + '.' : ''),
  returnMinutes: () => area('reason', 'Lý do trả lại'), startFollow: () => area('plan', 'Hướng hỗ trợ tiếp theo', 'Hoàn thiện, thử nghiệm, ghi danh 1PERSON1IP hoặc chuyển giao'),
  addFollow: () => select('result', 'Loại cập nhật', Object.entries(FOLLOW), 'note') + area('note', 'Nội dung, minh chứng'), reopen: () => area('reason', 'Lý do mở lại'),
  closeCase: () => select('kind', 'Hình thức', [['done', 'Kết thúc xử lý'], ['withdrawn', 'Tác giả rút hồ sơ']], 'done') + area('reason', 'Lý do'),
  askOwner: () => area('message', 'Nội dung cần đơn vị bổ sung'), rejectPublish: () => area('reason', 'Lý do trả lại'), ownerResponse: () => area('note', 'Nội dung phản hồi'),
  createExpert: () => personForm(), saveExpert: personForm, pauseExpert: e => `<p>${e.id === actor.id ? 'Bạn' : esc(e.name)} sẽ không hiện trong ô phân công và gợi ý. Hồ sơ đang thẩm định vẫn giữ nguyên.</p>` + area('reason', 'Lý do', '', '', `maxlength="${PAUSE_MAX}"`),
  assign: c => { const list = waiting(); return select('caseId', 'Hồ sơ đủ điều kiện', list.map(x => [x.id, x.code + ' · ' + current(x).data.title]), c.id) + `<fieldset><legend>Chuyên gia, cần ít nhất ${db.config.minReviews} người</legend><div id="assign-experts">${expertChecks(c)}</div></fieldset><p class="hint">Chuyên gia chấm độc lập, không thấy phiếu của nhau.</p>`; },
  startTest: p => select('caseId', 'Phương án đã được chấp thuận', db.cases.filter(c => c.problemId === p.id && c.decision?.outcome === 'approved' && c.status !== 'closed').map(c => [c.id, c.code + ' · ' + current(c).data.title]), '', 'Chọn phương án'), closeProblem: () => area('reason', 'Lý do')
};
function openAsk(name, id) {
  dialogBase = shown; // bản người dùng đang nhìn thấy, không phải bản vừa tải ngầm
  const target = {case: findCase, problem: findProblem, expert: findExpert}[COMMANDS[name].on]?.(id);
  $('#dialog').innerHTML = `<form data-cmd="${name}" data-id="${esc(id)}"><h2 id="dialog-title">${esc(COMMANDS[name].label)}</h2>${ASK[name](target)}<p class="error" role="alert"></p><div class="row end"><button type="button" class="btn secondary" data-act="cancel">Hủy</button><button class="btn primary">Xác nhận</button></div></form>`;
  $('#dialog').classList.toggle('wide', ['createCase', 'createProblem', 'enterSupplement', 'createExpert', 'saveExpert', 'assign'].includes(name));
  $('#dialog').showModal();
}

/* ---------- Xuất báo cáo ---------- */
function exportCSV() {
  const cell = v => { let s = String(v ?? ''); if (/^[\s]*[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const head = ['Mã hồ sơ', 'Tên', 'Nguồn', 'Mã bài toán', 'Ngày tiếp nhận', 'Phiên bản', 'Phiên bản thẩm định', 'Trạng thái', 'Quá hạn', ...Object.values(DIMS).map(d => d[0]), 'Số lần bổ sung', 'Chuyên gia', 'Số phiếu', 'Điểm trung bình', 'Kết quả thẩm định', 'Số văn bản kết quả', 'Quyết định công nhận', 'Mã 1PERSON1IP'];
  const ref = (c, t) => c.records.find(r => r.type === t)?.ref || '';
  const rows = reportCases().map(c => { const e = actor.role === 'coord' || c.minutes ? evaluation(c) : null; return [c.code, current(c).data.title, SOURCE[c.source], findProblem(c.problemId)?.code, day(c.receivedAt), current(c).n, c.evalSetup?.version, STATUS[c.status], dueInfo(c)?.overdue ? 'Có' : '', ...Object.keys(DIMS).map(k => c.cls[k]), c.supplementCount, activeAssignments(c).map(a => actorName(a.expert)).join('; '), e?.count ?? '', e ? num(e.average) : '', c.decision ? OUTCOME[c.decision.outcome] : '', c.decision?.ref, ref(c, 'recognition'), ref(c, 'onep')]; });
  const url = URL.createObjectURL(new Blob(['\ufeff' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')], {type: 'text/csv;charset=utf-8'})), a = document.createElement('a');
  a.href = url; a.download = 'tong-quan-ho-so-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Đã xuất ' + rows.length + ' hồ sơ');
}

/* ---------- Điều hướng, sự kiện ---------- */
const PARENT = {case: 'cases', problem: 'problems', expert: 'experts'};
function render() {
  shown = db; stale = false;
  actor = pickActor(actor.id);
  if (location.hash === '#reports') history.replaceState(null, '', '#dashboard'); // đường dẫn cũ
  const [route, id] = location.hash.slice(1).split('/'), pages = NAV.filter(n => n[2].includes(actor.role));
  const section = actor.role === 'expert' && route === 'case' ? 'work' : PARENT[route] || route, groups = [...new Set(pages.map(n => n[3]))];
  const page = pages.some(n => n[0] === section) ? route : pages[0][0];
  const active = page === 'case' ? section : PARENT[page] || page;
  $('.brand small').textContent = actor.role === 'expert' ? 'Chuyên gia thẩm định' : 'Ban tổ chức';
  if (page !== 'case') shownCase = null;
  $('#nav').innerHTML = groups.map(g => `<div><p>${g}</p>${pages.filter(n => n[3] === g).map(n => { const k = ['cases', 'work'].includes(n[0]) ? db.cases.filter(todo).length : n[0] === 'problems' && actor.role === 'auth' ? db.problems.filter(p => p.status === 'pending').length : n[0] === 'assistant' && actor.role === 'coord' ? db.cases.filter(aiPending).length : 0; return `<a href="#${n[0]}" ${active === n[0] ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${n[4]}"/></svg>${n[1]}${k ? `<span title="Việc cần xử lý">${k}</span>` : ''}</a>`; }).join('')}</div>`).join('');
  $('#actor').innerHTML = [['Ban tổ chức', OFFICERS], ['Chuyên gia', db.experts.filter(e => !hasAccount(e.id))]].map(([l, list]) => `<optgroup label="${l}">${options(list.map(a => [a.id, a.name + (a.status === 'paused' ? ' (tạm ngừng)' : a.field ? ' (' + a.field + ')' : '')]), actor.id)}</optgroup>`).join('');
  $('#main').innerHTML = legacyNote() + skippedNote() + {work: viewWork, done: viewDone, me: viewMe, dashboard: viewDashboard, evaluation: viewEvaluation, experts: viewExperts, expert: () => viewExpert(id), assistant: viewAssistant, results: viewResults, cases: viewCases, case: () => viewCase(id), problems: viewProblems, problem: () => viewProblem(id), log: viewLog, config: viewConfig}[page]();
  sheetStatus();
  unpark();
  setTitle();
}
/* render() dựng lại cả trang. Chữ đang gõ được ghép theo từng ô: ô nào người khác vừa đổi thì hiện bản mới, phần của mình đưa ra để sao lại. */
const pageForms = () => [...document.querySelectorAll('#main form[data-cmd]')];
const sameForm = (a, b) => a.dataset.cmd === b.dataset.cmd && a.dataset.id === b.dataset.id;
const isPick = e => ['checkbox', 'radio'].includes(e.type);
const startOf = e => isPick(e) ? e.defaultChecked : e.options ? ([...e.options].find(o => o.defaultSelected) || e.options[0])?.value : e.defaultValue;
const nowOf = e => isPick(e) ? e.checked : e.value;
const fieldsOf = f => [...f.elements].filter(e => e.name && e.type !== 'submit').map(e => ({name: e.name, value: e.value, pick: isPick(e), start: startOf(e), now: nowOf(e), changed: startOf(e) !== nowOf(e), label: (e.closest('.field, .check')?.querySelector('span') || e.closest('fieldset')?.querySelector('legend'))?.textContent.trim() || e.name}));
const typing = () => pageForms().some(f => fieldsOf(f).some(x => x.changed));
const takeDrafts = (forms, sent) => forms.filter(f => f !== sent).map(f => ({form: f, fields: fieldsOf(f).filter(x => x.changed)})).filter(x => x.fields.length);
const draftText = list => list.flatMap(d => d.fields).filter(x => !x.pick || x.now).map(x => x.label + ': ' + x.value);
function putDrafts(saved) {
  const lost = [], missing = [];
  for (const d of saved) {
    const now = pageForms().find(f => sameForm(f, d.form)); if (!now) { missing.push(d); continue; }
    for (const x of d.fields) {
      const e = [...now.elements].find(y => y.name === x.name && (!x.pick || y.value === x.value));
      if (e && nowOf(e) === x.now) continue;
      if (!e || startOf(e) !== x.start) lost.push(...draftText([{fields: [x]}]));
      else if (x.pick) e.checked = x.now; else e.value = x.now;
    }
    if (now === sheetForm() && fieldsOf(now).some(x => x.changed)) { now.dataset.unsaved = '1'; sheetStatus(now); }
  }
  return {lost, missing};
}
function keepDrafts(sent) {
  const saved = takeDrafts(pageForms(), sent);
  return () => { const {lost, missing} = putDrafts(saved); return lost.concat(draftText(missing)).join('\n\n'); };
}
/* Đổi tab trong hồ sơ: cất chữ đang gõ, trả lại khi mở lại tab đó. Rời hồ sơ thì đưa phần chữ ra để sao lại. */
let parked = [];
function park() { const now = takeDrafts(pageForms()); parked = parked.filter(d => !now.some(x => sameForm(x.form, d.form))).concat(now); }
function unpark() { if (!parked.length) return; const {lost, missing} = putDrafts(parked); parked = missing; showRescue(lost.join('\n\n')); }
const dialogForms = () => $('#dialog').open ? [...document.querySelectorAll('#dialog form[data-cmd]')] : [];
const unsent = () => parked.concat(takeDrafts(pageForms().concat(dialogForms()), sheetForm()));
function leave() {
  const text = [$('.rescue')?.value, ...draftText(unsent())].filter(Boolean).join('\n\n'); parked = [];
  const sheet = keepSheet();
  return () => { showRescue(text); sheet.then(showRescue); };
}
/* shown: kho lúc vẽ trang. dialogBase: bản đang hiện khi mở hộp thoại. stale: trang đang hiện dữ liệu cũ vì người dùng đang nhập. */
let saving = false, shown, dialogBase, stale = false;
const newOp = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
const busy = on => { for (const x of [$('#main'), $('#dialog')]) x.inert = on; document.body.classList.toggle('saving', on); };
async function save(run, op, sent) {
  if (saving) return null;
  const focus = document.activeElement;
  saving = true; if (remote) busy(true);
  try { return await change(run, op, sent); }
  catch (e) { console.error(e); return {error: 'Không thực hiện được thao tác.'}; }
  finally { saving = false; busy(false); if (remote && focus?.isConnected) focus.focus(); } // trang có thể đã khóa trong lúc chờ: vẫn phải mở nút
}
function staleNote() {
  stale = true;
  if (!$('#stale')) $('#main').insertAdjacentHTML('afterbegin', '<p class="notice split" id="stale" role="status"><span>Có dữ liệu mới. Phần bạn đang nhập vẫn được giữ.</span><button type="button" class="btn secondary" data-act="reload-view">Tải bản mới</button></p>');
}
function catchUp() { if (!stale || $('#dialog').open) return; if (typing()) staleNote(); else render(); }
$('#dialog').addEventListener('close', catchUp);
async function runCommand(name, id, payload, form) {
  const by = actor, inDialog = !!form?.closest('dialog'), base = inDialog ? dialogBase : shown;
  if (['acceptReview', 'recuse'].includes(name)) { const c = base.cases.find(x => x.id === id), a = c && assignmentOf(c, by); if (a) payload = {...payload, sheet: sheetKey(c, a)}; } // khai báo cho đúng bản đang đọc
  const sent = JSON.stringify(payload);
  const op = form ? form.dataset.op ||= newOp() : newOp(); let drift;
  const r = await save(() => {
    drift = differs(base, name, id);
    return outdated(base, name, id) ? MOVED : execute(name, id, name === 'submitReview' ? {...payload, base: draftBase(form)} : payload, by);
  }, op, sent).then(x => x && {...x}); // MOVED, NEWER là hằng số dùng chung, không sửa thẳng
  if (!r) return;
  if (locked()) return;
  if (r.repeated && name === 'addNote') drift = differs(base, name, id);
  if (r.changed && form) { delete form.dataset.op; r.ok = false; r.error = 'Lần gửi trước đã được lưu với nội dung cũ. Phần bạn vừa sửa thêm chưa được lưu.'; }
  if (r.duplicate && form && !form.elements.same) form.querySelector('.error').insertAdjacentHTML('beforebegin', '<label class="check"><input type="checkbox" name="same" value="yes"> <span>Đây là người khác, vẫn lưu</span></label>');
  if (r.error) {
    if (name === 'submitReview' && $('#dialog').open) $('#dialog').close();
    if (db !== shown) stale = true;
    if (r.moved) r.error += inDialog ? ' Sao lại nội dung đang nhập, rồi đóng hộp thoại để xem bản mới.' : form ? ' Bấm “Tải bản mới” ở đầu trang.' : '';
    const box = form?.isConnected && form.querySelector('.error'); if (box) box.textContent = r.error; else toast(r.error, true);
    if (box && r.newer) box.insertAdjacentHTML('beforeend', OVER);
    catchUp(); return;
  }
  if ($('#dialog').open) $('#dialog').close();
  const c = COMMANDS[name].on === 'case' && findCase(id);
  if (c && ['startReview', 'markEligible', 'decide', 'startFollow', 'reopen', 'simulateSupplement', 'enterSupplement'].includes(name)) tab = canView(c, actor) ? defaultTab(c) : 'dossier';
  const restore = keepDrafts(form);
  if (name === 'recuse') location.hash = 'work';
  if (name === 'submitReview') location.hash = 'done';
  if (name === 'createCase') location.hash = 'case/' + r.id;
  if (name === 'createExpert') location.hash = 'expert/' + r.id;
  if (name === 'createProblem') location.hash = 'problem/' + r.id;
  render();
  showRescue(restore());
  if (name === 'acceptReview') $('#sheet-title')?.focus();
  if (payload?.key) $(`[data-key="${payload.key}"][data-verdict="${payload.verdict}"]`)?.focus();
  if (drift && id) $('#main').insertAdjacentHTML('afterbegin', '<p class="notice" role="status">Mục này vừa có thay đổi từ người khác hoặc tác giả. Trang đang hiện bản mới, hãy xem lại.</p>');
  toast(r.label + ': đã ghi nhận');
}
let lastBulk = {}; // chưa rõ đã lưu chưa thì lần bấm lại dùng cùng mã thao tác
async function runBulk(name) {
  const ids = [...document.querySelectorAll('[name=pick]:checked')].map(x => x.value), handler = $('#bulk-handler').value;
  if (!ids.length) return toast('Chọn ít nhất một hồ sơ.', true);
  if (name === 'setHandler' && !handler) return toast('Chọn cán bộ phụ trách.', true);
  const by = actor, base = shown, key = JSON.stringify([name, ids, handler]);
  if (lastBulk.key !== key) lastBulk = {key, op: newOp()};
  const r = await save(() => bulk(base, name, ids, {handler}, by), lastBulk.op, key);
  if (!r || locked()) return;
  if (!r.unsure) lastBulk = {};
  if (!r.error || db !== shown) render(); // chưa lưu được thì giữ các ô đã chọn
  if (r.error) return toast(r.error, true);
  const code = list => list.map(id => findCase(id)?.code || id).join(', '), bad = r.failed.length + r.moved.length;
  toast(`${COMMANDS[name].label}: ${ids.length - bad}/${ids.length} hồ sơ` + (r.failed.length ? '. Bỏ qua ' + code(r.failed) + ' vì không ở bước phù hợp' : '') + (r.moved.length ? '. Bỏ qua ' + code(r.moved) + ' vì vừa có thay đổi, hãy xem lại' : '') + '.', bad > 0);
}
/* Trình duyệt từng dùng trang khi chưa có kho chung: dữ liệu cũ không tự nhập lên, nhưng không để mất âm thầm. */
function download(name, body, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], {type})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
/* Kho đầy: nêu rõ mục nào chưa vào, không chỉ báo thoáng qua. */
const skippedNote = () => remote?.skipped.length && actor.role === 'coord' ? `<section class="notice"><p>Kho gần đầy nên ${num(remote.skipped.length)} mục gửi từ cổng chưa vào danh sách. Máy chủ vẫn giữ đủ nội dung. Báo người vận hành.</p><ul>${remote.skipped.slice(0, 20).map(x => `<li>${esc(x.title || 'Chưa có tên')}${x.author ? ' (' + esc(x.author) + ')' : ''}</li>`).join('')}</ul>${remote.skipped.length > 20 ? `<p>Và ${num(remote.skipped.length - 20)} mục khác.</p>` : ''}</section>` : '';
const legacyNote = () => remote && actor.role === 'coord' && localStorage.getItem(ADMIN_KEY) ? '<section class="notice"><p>Trình duyệt này còn dữ liệu quản trị từ trước khi có kho dùng chung. Dữ liệu đó không nằm trong kho chung.</p><div class="row gap"><button type="button" class="btn secondary" data-act="legacy-save">Tải về tệp JSON</button><button type="button" class="btn quiet" data-act="legacy-drop">Xóa khỏi trình duyệt</button></div></section>' : '';
/* Đổi hồ sơ trong hộp tạo lượt thẩm định: danh sách chuyên gia và gợi ý theo hồ sơ mới, giữ người đã chọn. */
document.addEventListener('change', e => {
  const f = e.target.closest('#dialog form[data-cmd=assign]'); if (!f || e.target.name !== 'caseId') return;
  const kept = new FormData(f).getAll('experts');
  f.dataset.id = e.target.value; $('#assign-experts').innerHTML = expertChecks(findCase(e.target.value));
  f.querySelectorAll('[name=experts]').forEach(x => { x.checked = kept.includes(x.value); });
});
document.addEventListener('change', e => {
  if (!e.target.matches('[name=pick],[data-pick-all]')) return;
  const all = [...document.querySelectorAll('[name=pick]')];
  if (e.target.matches('[data-pick-all]')) all.forEach(x => { x.checked = e.target.checked; });
  const n = all.filter(x => x.checked).length;
  $('#picked').textContent = n ? 'Đã chọn ' + n + ' hồ sơ' : 'Chưa chọn hồ sơ';
  $('[data-pick-all]').checked = n > 0 && n === all.length;
});
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const {cmd, ask, act, id, value, ...rest} = b.dataset;
  if (cmd) runCommand(cmd, id, rest);
  else if (ask) openAsk(ask, id);
  else if (act === 'cancel') $('#dialog').close();
  else if (act === 'tab') { park(); tab = value; render(); $('.tabs [aria-selected=true]')?.focus(); }
  else if (act === 'status') { const {rsector} = filters; Object.assign(filters, NO_FILTER, {status: value, sector: rsector, rsector}); location.hash = 'cases'; }
  else if (act === 'all-jobs') { Object.assign(filters, NO_FILTER, {period: '0'}); location.hash = 'cases'; }
  else if (act === 'case-status' || act === 'problem-status') { filters[act === 'case-status' ? 'status' : 'pstatus'] = value; render(); $('.chips [aria-pressed=true]')?.focus(); }
  else if (act === 'draft') saveSheet(b.closest('form'));
  else if (act === 'send-sheet') { const f = sheetForm(); runCommand('submitReview', f.dataset.id, sheetData(f), f).then(() => sheetStatus()); }
  else if (act === 'draft-over') saveSheet(b.closest('form'), true);
  else if (act === 'drop-rescue') b.closest('section').remove();
  else if (act === 'to-sheet') $('#sheet-title').focus();
  else if (act === 'open-ai') { shownCase = id; tab = 'ai'; location.hash = 'case/' + id; }
  else if (act === 'bulk') runBulk(value);
  else if (['invite', 'revoke', 'unlink'].includes(act)) manageAccount(act, id);
  else if (act === 'copy-invite') copyInvite();
  else if (act === 'signout') signOut(b);
  else if (act === 'print') window.print();
  else if (act === 'export') exportCSV();
  else if (act === 'reload-view') { const restore = keepDrafts(); render(); showRescue(restore()); }
  else if (act === 'legacy-save') download('du-lieu-quan-tri-cu.json', localStorage.getItem(ADMIN_KEY), 'application/json');
  else if (act === 'legacy-drop' && confirm('Xóa hẳn dữ liệu quản trị cũ trên trình duyệt này? Hãy tải tệp về trước nếu còn cần.')) { localStorage.removeItem(ADMIN_KEY); b.closest('section').remove(); }
  else if (act === 'reset' && !remote && confirm('Xóa mọi thao tác quản trị trên trình duyệt này và khôi phục dữ liệu minh họa?')) { localStorage.removeItem(ADMIN_KEY); loadStore(); render(); toast('Đã khôi phục dữ liệu minh họa'); }
});
document.addEventListener('toggle', e => { if (e.target.id === 'detail') detailOpen = e.target.open; }, true);
/* Bảng số liệu đang thu gọn vẫn phải có trong bản in. */
let closeAfterPrint = false;
addEventListener('beforeprint', () => { const d = $('#detail'); if (d && !d.open) { closeAfterPrint = true; d.open = true; } });
addEventListener('afterprint', () => { const d = $('#detail'); if (d && closeAfterPrint) d.open = false; closeAfterPrint = false; });
document.addEventListener('submit', e => {
  const f = e.target; if (!f.dataset.cmd) return;
  e.preventDefault();
  if (f.dataset.cmd === 'submitReview') return previewSheet(f);
  const data = new FormData(f), payload = Object.fromEntries(data);
  if (e.submitter?.name) payload[e.submitter.name] = e.submitter.value;
  if (data.has('experts')) payload.experts = data.getAll('experts');
  if (data.has('sectors')) payload.sectors = data.getAll('sectors');
  runCommand(f.dataset.cmd, f.dataset.id, payload, f);
});
document.addEventListener('input', e => {
  const k = e.target.dataset.filter;
  if (!k) { const f = e.target.closest('form'); if (f && f === sheetForm()) { f.dataset.unsaved = '1'; sheetStatus(f); } return; }
  filters[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  const rows = {pq: problemRows, pkind: problemRows, lq: logRows, lactor: logRows, eq: expertRows, esector: expertRows, eload: expertRows}[k] || caseRows;
  if (['period', 'rsector', 'dim'].includes(k)) { render(); $(`[data-filter=${k}]`)?.focus(); } else $('#results').innerHTML = rows();
});
$('#actor').addEventListener('change', e => {
  if (!db) return;
  const after = leave();
  actor = findActor(e.target.value); sessionStorage.setItem('admin-actor', actor.id);
  shownCase = null; Object.assign(filters, NO_FILTER); render(); after();
});
window.addEventListener('beforeunload', e => { if (!leaving && (saving || sheetForm()?.dataset.unsaved || unsent().length || held?.drafts.length || held?.rescue)) e.preventDefault(); });
window.addEventListener('hashchange', () => { if (!db) return; const after = leave(); if ($('#dialog').open) $('#dialog').close(); render(); after(); scrollTo(0, 0); });
window.addEventListener('storage', e => {
  if (remote || !db) return;
  if (e.key !== ADMIN_KEY && e.key !== PORTAL_KEY) return;
  const before = db.cases.length;
  const latest = readJSON(ADMIN_KEY); if (latest?.v === 2) db = latest;
  if (e.key === PORTAL_KEY && syncPortal()) { persist(); if (db.cases.length > before) toast('Có hồ sơ mới từ cổng'); }
  sheetStatus();
  if (typing() || $('#dialog').open) staleNote(); else render();
});
/* Hồ sơ mới từ máy khác và thao tác của cán bộ khác: tải lại mỗi phút và khi quay lại trang. */
let lastNote = '';
const noteOnce = m => { if (m && m !== lastNote) toast(m, true); lastNote = m; };
async function refresh() {
  if (covered()) return recheck(true);
  if (held && !document.hidden) return comeBack();
  if (!remote || !db || saving || document.hidden) return;
  try {
    await verify(); if (locked()) return;
    const r = await serial(pull); if (locked()) return;
    noteOnce(remote.warning);
    if (r.changed && db !== shown) stale = true;
    if (!stale) { shown = db; return; }
    sheetStatus();
    if (saving) return;
    const idle = !typing() && !$('#dialog').open; catchUp();
    if (idle && r.added) toast('Có ' + r.added + ' hồ sơ mới từ cổng');
  } catch (e) { if (!locked()) noteOnce(explain(e)); }
}
setInterval(refresh, 60000);
/* Tab bị ẩn hoặc trang được nút Back đưa lại từ bộ nhớ trình duyệt: che trang từ lúc rời đi, chỉ mở khi biết vẫn đúng người.
   Dùng hộp thoại để nằm trên mọi hộp thoại khác. Tự nhớ ô đang gõ, vì đóng rồi mở lại hộp thoại (Esc) thì trình duyệt quên. */
let typingAt = null;
const cover = $('#cover'), covered = () => document.documentElement.classList.contains('away');
/* Tiêu đề tab có tên hồ sơ nên cũng phải che. */
const setTitle = () => { document.title = (!covered() && $('#main h1')?.textContent || 'Quản trị') + ' · Quản trị InnovationWorks'; };
function hide(failed) {
  cover.innerHTML = failed ? '<h2 id="cover-title">Chưa kiểm tra được phiên đăng nhập</h2><p>Nội dung được ẩn cho tới khi kết nối lại với máy chủ. Phần bạn đang gõ vẫn còn.</p><div class="row end">' + (apart ? '<button type="button" class="btn secondary" data-act="signout">Đăng xuất</button>' : '') + '<button type="button" class="btn primary" id="recheck">Thử lại</button></div>' : '<h2 id="cover-title" class="soon">Đang kiểm tra phiên đăng nhập</h2>';
  if (!covered()) typingAt = document.activeElement;
  if (!cover.open) cover.showModal();
  document.documentElement.classList.add('away'); setTitle();
  if (failed) { $('#recheck').onclick = recheck; $('#recheck').focus(); }
}
function unhide() { document.documentElement.classList.remove('away'); setTitle(); if (cover.open) cover.close(); if (typingAt?.isConnected && typingAt !== document.body) typingAt.focus({preventScroll: true}); typingAt = null; }
cover.addEventListener('cancel', e => e.preventDefault());
cover.addEventListener('close', () => { if (covered()) cover.showModal(); }); // Esc hai lần vẫn đóng được hộp thoại
let checking = false;
/* quiet === true: lượt tự hỏi mỗi phút, không đổi câu báo đang hiện. Nút và sự kiện truyền vào một đối tượng nên không tính. */
async function recheck(quiet) {
  if (document.hidden || checking) return;
  if (!covered()) return refresh();
  checking = true;
  try {
    if (remote) { const same = quiet === true && cover.querySelector('#recheck'); if (!same) hide(); const now = await verify(); if (!locked() && now === 'unknown') return same || hide(true); }
    if (!document.hidden || !db) unhide();
  } catch (e) { console.error(e); hide(true); } finally { checking = false; }
  refresh();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) recheck(); else if (remote) hide(); });
addEventListener('pagehide', () => { if (remote) hide(); });
addEventListener('pageshow', e => { if (e.persisted) recheck(); });
addEventListener('online', recheck);
function begin() {
  actor = pickActor(sessionStorage.getItem('admin-actor'));
  $('.role').hidden = !!remote?.expert; $('#signout').hidden = !apart;
  $('.poc').textContent = remote?.expert ? 'Tài khoản ' + remote.account + '. Hồ sơ là thông tin riêng của người gửi, chỉ dùng để thẩm định.' : remote ? 'Kho dùng chung, tài khoản ' + remote.account + '. Có thông tin thật của người gửi hồ sơ.' : demo ? 'Đang xem thử với dữ liệu mẫu. Tên người, đơn vị là hư cấu. Thao tác chỉ lưu trên trình duyệt này.' : 'Dữ liệu minh họa, tên người và đơn vị là hư cấu. Thao tác chỉ lưu trên trình duyệt này.';
  render();
  if (remote) noteOnce(remote.warning);
  if (remote && document.hidden) hide(); // tab mở ở nền, chưa xem lần nào: không có visibilitychange
}
connect().then(begin).catch(e => {
  if (leaving || apart && e.status === 401) return toSignIn();
  console.error(e); try { apart ||= localStorage.getItem('iw-apart') === '1'; } catch (x) { } $('#signout').hidden = !apart; // /me lỗi thì chưa biết, dựa vào lần đăng nhập ở trang riêng
  $('.poc').textContent = '';
  $('#main').innerHTML = `<section class="panel"><h1>Chưa mở được trang quản trị</h1><p>${esc(explain(e))}</p><button type="button" class="btn secondary" id="retry">Tải lại trang</button></section>`;
  $('#retry').onclick = () => location.reload();
});
