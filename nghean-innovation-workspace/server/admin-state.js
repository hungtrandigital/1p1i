/* Kho xử lý của ban tổ chức: một bản dùng chung cho mọi cán bộ, và phần kết quả trả về cho từng tác giả. */
'use strict';
const {Problem} = require('./problem.js');

const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
const list = v => Array.isArray(v) ? v.filter(isObject) : [];
const str = v => typeof v === 'string' ? v : '';
const PUBLIC_FIELDS = ['title', 'org', 'sector', 'area', 'desc', 'beneficiary', 'kpi', 'data', 'need', 'criteria', 'deadline', 'visibility'];
const PUBLISHED = ['published', 'testing'];
const wasPublished = p => PUBLISHED.includes(p.status) || (p.status === 'closed' && !!p.publishedAt);
const LEFT = 'Tài khoản đã xóa', GONE = 'Tác giả đã xóa tài khoản', GONE_TITLE = 'Nội dung đã xóa theo yêu cầu của tác giả';

/* Dựng lại hồ sơ của tác giả đã xóa tài khoản từ danh sách ô được giữ, để ô mới thêm sau này không vô tình giữ lại nội dung.
   Giữ: mã, mốc thời gian, điểm chấm, kết quả, số văn bản. Mọi phần chữ tự do (nội dung, lý do, ghi chú, bản tóm tắt) đều bỏ. */
const num = v => Number.isFinite(v) ? v : 0;
const keepDecision = d => isObject(d) ? {outcome: str(d.outcome), ref: str(d.ref), reason: '', at: str(d.at)} : null;
const keepMinutes = m => isObject(m) ? {recommend: str(m.recommend), summary: '', at: str(m.at)} : null;
const keepReview = r => ({recommend: str(r.recommend), comment: '', at: str(r.at), scores: Object.fromEntries(Object.entries(isObject(r.scores) ? r.scores : {}).map(([k, x]) => [k, {score: num(x?.score), reason: ''}]))});
const keepAssignment = a => ({expert: str(a.expert), state: str(a.state), at: str(a.at), ...(a.via === 'account' ? {via: 'account'} : {}), ...(a.reason ? {reason: ''} : {}), ...(isObject(a.review) ? {review: keepReview(a.review)} : {})});
const keepSetup = e => isObject(e) ? {weights: isObject(e.weights) ? e.weights : {}, minReviews: num(e.minReviews), version: 1} : null;
const keepRound = r => ({at: str(r.at), reason: '', version: r.version ? 1 : undefined, evalSetup: keepSetup(r.evalSetup), assignments: list(r.assignments).map(keepAssignment), minutes: keepMinutes(r.minutes), decision: keepDecision(r.decision)});
function anonymous(c) {
  const last = list(c.versions).at(-1), settled = isObject(c.decision) && ['decided', 'followup', 'closed'].includes(c.status), rounds = list(c.rounds).map(keepRound);
  return {
    id: c.id, ideaId: null, userId: null, authorGone: true, source: str(c.source), problemId: str(c.problemId), code: str(c.code), author: {name: GONE, org: '', role: '', email: ''},
    status: settled ? c.status : 'closed', statusAt: str(c.statusAt), receivedAt: str(c.receivedAt), firstResponseAt: str(c.firstResponseAt) || null, extraDays: num(c.extraDays),
    versions: [{n: 1, at: str(last?.at) || str(c.receivedAt), data: {...Object.fromEntries(Object.keys(last?.data || {}).map(k => [k, ''])), title: GONE_TITLE}}],
    cls: {}, similar: {}, supplement: null, supplementCount: num(c.supplementCount), notes: [],
    // Hồ sơ đang xử lý lại không thể đi tiếp khi không còn nội dung: kết thúc, chỉ giữ các vòng đã có kết quả.
    assignments: settled ? list(c.assignments).map(keepAssignment) : [], evalSetup: settled ? keepSetup(c.evalSetup) : null, minutes: settled ? keepMinutes(c.minutes) : null, decision: settled ? keepDecision(c.decision) : null,
    records: list(c.records).map(r => ({type: str(r.type), ref: str(r.ref), date: str(r.date), note: '', by: str(r.by)})), follow: list(c.follow).map(f => ({result: str(f.result), note: '', at: str(f.at)})), rounds,
    closing: settled ? isObject(c.closing) ? {kind: str(c.closing.kind), reason: '', at: str(c.closing.at)} : null : {kind: 'withdrawn', reason: GONE, at: str(c.statusAt)}
  };
}
/* Bài toán đã công bố: người khác đang làm theo nên giữ phần công khai, theo bản được công bố gần nhất. */
const publicPart = data => Object.fromEntries(PUBLIC_FIELDS.map(k => [k, str(data?.[k])]));
const keepProblem = (p, shown) => ({
  id: p.id, code: str(p.code), source: str(p.source), kind: str(p.kind), status: str(p.status), statusAt: str(p.statusAt), createdAt: str(p.createdAt), publishedAt: str(p.publishedAt), testCase: str(p.testCase) || null,
  userId: null, portalId: null, authorGone: true, note: '', responses: list(p.responses).map(r => ({note: '', at: str(r.at)})), data: {...publicPart(shown || {title: GONE_TITLE}), contact: '', org: GONE}
});
/* Dọn hồ sơ và bài toán của người không còn tài khoản: chưa có kết quả thì bỏ, đã có thì ẩn danh. Không đụng tới nhật ký. */
function settle(state, exists, shown) {
  const gone = x => typeof x.userId === 'string' && !exists(x.userId), dropped = new Set(), blanked = new Set();
  const sweep = (items, keep, clean) => items.filter(x => !gone(x) || keep(x) || (dropped.add(x.id), false)).map(x => gone(x) ? (blanked.add(x.id), clean(x)) : x);
  state.cases = sweep(state.cases, c => c.decision || list(c.rounds).some(r => r.decision), anonymous);
  state.problems = sweep(state.problems, wasPublished, p => keepProblem(p, PUBLISHED.includes(p.status) ? p.data : shown(p.id)));
  const touched = id => dropped.has(id) || blanked.has(id);
  if (Array.isArray(state.ops) && dropped.size + blanked.size) state.ops = state.ops.filter(o => !touched(o?.result?.id));
  return {dropped, blanked, touched};
}

/* Nhật ký chỉ được thêm: các dòng đã lưu giữ nguyên bản trên máy chủ, dòng mới do máy chủ ghi giờ và tài khoản.
   Trả null khi phần cũ không khớp, tức là trang đang giữ bản khác với máy chủ. Không so giờ vì trang còn giữ giờ của mình. */
const LINE = ['actor', 'ref', 'code', 'action', 'detail'], sameLine = (a, b) => LINE.every(k => JSON.stringify(a[k]) === JSON.stringify(b[k]));
function appendLog(old, next, user, at) {
  if (next.length < old.length || !old.every((x, i) => sameLine(x, next[i]))) return null;
  return old.concat(next.slice(old.length).map(x => ({...x, at: new Date(at).toISOString(), account: user.name || user.email, by: user.id})));
}
/* Nhật ký tìm hồ sơ theo mã. Mã phải riêng, hồ sơ không đổi chủ và mã mới không trùng mã đã có trong nhật ký,
   để không ai gắn dòng nhật ký vào một tài khoản tự tạo rồi xóa tài khoản đó cho mất dấu. */
function checkOwners(state, was) {
  const old = {cases: new Map(list(was?.cases).map(x => [x.id, x])), problems: new Map(list(was?.problems).map(x => [x.id, x]))}, logged = new Set(list(was?.log).map(x => x.ref)), other = {cases: 'problems', problems: 'cases'};
  const taken = new Set(['config', ...list(state.experts).map(x => x.id)]), owner = x => x.userId ?? null;
  for (const kind of ['cases', 'problems']) {
    const seen = new Set();
    for (const x of state[kind]) {
      const before = old[kind].get(x.id), twin = old[other[kind]].get(x.id); // tác giả tự đặt mã ở cổng nên hồ sơ và bài toán của họ có thể trùng mã
      if (seen.has(x.id) || taken.has(x.id) || (before ? owner(before) !== owner(x) : logged.has(x.id) && !(twin && owner(twin) === owner(x)))) throw new Problem(400, 'state');
      seen.add(x.id);
    }
  }
}

/* Phiếu và khai báo của chuyên gia có tài khoản chỉ do chính họ ghi. Cán bộ được phân công mới, thu hồi phần chưa nộp và lưu vòng.
   via: phân công do API chuyên gia ghi, vẫn khóa sau khi gỡ liên kết. So cả trọng số và phiên bản, để phiếu không bị gán sang bản khác. */
const canon = v => JSON.stringify(v, (k, x) => isObject(x) ? Object.fromEntries(Object.keys(x).sort().map(n => [n, x[n]])) : x);
function guardSheets(state, was, linked) {
  const locked = a => a.via === 'account' || linked.has(a.expert), firm = a => !['pending', 'withdrawn'].includes(a.state);
  const own = a => a.via === 'account' ? 'account' : null;
  const mark = (a, setup) => canon([a.expert, a.at, a.state, own(a), a.review ?? null, a.reason ?? null, setup?.weights ?? null, setup?.version ?? null]);
  const read = c => ({open: list(c?.assignments).filter(locked).map(a => ({a, key: mark(a, c.evalSetup)})), past: list(c?.rounds).flatMap(r => list(r.assignments).filter(locked).map(a => ({a, key: mark(a, r.evalSetup)})))});
  const refuse = () => { throw new Problem(403, 'expert_sheet'); }, next = new Map(state.cases.map(c => [c.id, c]));
  for (const c of list(was?.cases)) if (!next.has(c.id)) { const o = read(c); if ([...o.open, ...o.past].some(x => firm(x.a))) refuse(); }
  const old = new Map(list(was?.cases).map(c => [c.id, c]));
  for (const c of state.cases) {
    for (const a of [...list(c.assignments), ...list(c.rounds).flatMap(r => list(r.assignments))]) if (!own(a)) delete a.via; // chỉ có một giá trị hợp lệ
    const o = read(old.get(c.id)), n = read(c), left = {open: o.open.filter(x => firm(x.a)), past: o.past.filter(x => firm(x.a))};
    // Đổi chủ hồ sơ sang tài khoản không có thật sẽ bị settle() coi là tác giả đã xóa, rồi phiếu mất theo.
    if ([...o.open, ...o.past].some(x => firm(x.a)) && (old.get(c.id).userId ?? null) !== (c.userId ?? null)) refuse();
    // via chỉ do API chuyên gia đặt: cán bộ gửi lên thì chỉ giữ nếu phân công đó đã có sẵn.
    const had = a => [...o.open, ...o.past].some(x => own(x.a) && x.a.expert === a.expert && x.a.at === a.at);
    const take = (from, key) => { const i = left[from].findIndex(x => x.key === key); return i >= 0 && !!left[from].splice(i, 1); };
    for (const where of ['past', 'open']) for (const {a, key} of n[where]) {
      delete a.draft; delete a.draftAt;
      if (!firm(a)) { if (a.review) refuse(); if (a.state === 'pending' || !had(a)) delete a.via; } else if (!(where === 'past' && take('past', key)) && !take('open', key)) refuse();
    }
    // Phần còn lại phải là phân công đã nhận mà cán bộ vừa thu hồi.
    const pulled = [...n.open, ...n.past].filter(x => x.a.state === 'withdrawn');
    if (left.past.length || left.open.some(({a}) => a.state !== 'accepted' || !pulled.some(x => x.a.expert === a.expert && x.a.at === a.at))) refuse();
  }
}

function createAdminState(db, now = Date.now) {
  let linked = () => new Set(), wrote = () => {};
  db.exec('CREATE TABLE IF NOT EXISTS admin_state(id INTEGER PRIMARY KEY CHECK(id=1), rev INTEGER NOT NULL, data TEXT NOT NULL)');
  /* Bản công bố gần nhất của từng bài toán, để bản sửa chưa công bố không lộ ra khi tác giả xóa tài khoản. */
  db.exec('CREATE TABLE IF NOT EXISTS admin_published(id TEXT PRIMARY KEY, data TEXT NOT NULL)');
  const snapshot = db.prepare('SELECT data FROM admin_published WHERE id=?'), shown = id => JSON.parse(snapshot.get(id)?.data || 'null');
  const user = db.prepare('SELECT 1 FROM users WHERE id=?'), exists = id => !!user.get(id);
  let cached;
  function read() {
    const row = db.prepare('SELECT rev FROM admin_state WHERE id=1').get();
    if (!row) return {rev: 0, state: null};
    if (cached?.rev !== row.rev) cached = {rev: row.rev, state: JSON.parse(db.prepare('SELECT data FROM admin_state WHERE id=1').get().data)};
    return cached;
  }
  function write(rev, state) {
    db.prepare('INSERT INTO admin_state VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET rev=excluded.rev,data=excluded.data').run(rev, JSON.stringify(state));
    cached = undefined; wrote(state); return {rev};
  }
  return {
    read, shown,
    /* linked: mã chuyên gia đang có tài khoản. wrote: gọi sau mỗi lần ghi kho, trong cùng giao dịch. */
    watch(hooks) { ({linked, wrote} = hooks); },
    reset() { cached = undefined; },
    /* Sửa kho thay cho một tài khoản, gọi trong giao dịch. edit nhận bản sao mới nhất và hàm ghi nhật ký. */
    apply(user, edit) {
      const {rev, state: was} = read(), state = structuredClone(was);
      edit(state, (actor, ref, code, action, detail = '') => state.log.push({at: new Date(now()).toISOString(), actor, ref, code, action, detail, account: user.name || user.email, by: user.id}));
      return write(rev + 1, state);
    },
    save({rev, state}, user) {
      const named = v => Array.isArray(v) && v.every(x => isObject(x) && typeof x.id === 'string');
      if (!isObject(state) || state.v !== 2 || !named(state.cases) || !named(state.problems) || !Array.isArray(state.log) || !state.log.every(isObject)) throw new Problem(400, 'state');
      const {rev: cur, state: was} = read(), log = rev === cur && appendLog(was?.log || [], state.log, user, now());
      if (!log) throw new Problem(409, 'state_conflict');
      const people = list(state.experts).map(x => x.id), has = linked();
      if (new Set(people).size !== people.length || [...has].some(id => !people.includes(id))) throw new Problem(400, 'state');
      guardSheets(state, was, has);
      const {touched} = settle(state, exists, shown); checkOwners(state, was);
      state.log = log.map((x, i) => i >= (was?.log.length || 0) && touched(x.ref) ? {...x, detail: ''} : x);
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const p of state.problems) if (p.userId && PUBLISHED.includes(p.status)) db.prepare('INSERT INTO admin_published VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data WHERE data<>excluded.data').run(p.id, JSON.stringify(publicPart(p.data)));
        const r = write(cur + 1, state); db.exec('COMMIT'); return r;
      } catch (e) { db.exec('ROLLBACK'); cached = undefined; throw e; }
    },
    /* Gọi trong giao dịch, sau khi xóa tài khoản và khi khởi động (tài khoản có thể đã bị xóa lúc chạy bản cũ).
       Chủ hồ sơ trong kho đều từng có tài khoản, vì save() đã bỏ hồ sơ của chủ không có thật; nên ở đây được dọn cả nhật ký. */
    forget() {
      const {rev, state: was} = read(); if (!was) return;
      const state = structuredClone(was), {dropped, blanked} = settle(state, exists, shown); let changed = dropped.size + blanked.size > 0;
      /* Hồ sơ và bài toán của cùng tác giả có thể trùng mã: mục còn lại giữ nhật ký của nó, nhận ra bằng số hiệu (code). */
      const stays = x => [...state.cases, ...state.problems].some(i => i.id === x.ref && i.code === x.code);
      if (changed) { state.log = state.log.filter(x => !dropped.has(x.ref) || stays(x)).map(x => dropped.has(x.ref) || blanked.has(x.ref) ? {...x, detail: ''} : x); for (const id of [...dropped, ...blanked]) db.prepare('DELETE FROM admin_published WHERE id=?').run(id); }
      /* Cán bộ xóa tài khoản: nhật ký giữ việc đã làm, bỏ tên. */
      for (const x of state.log) if (x.by && x.account !== LEFT && !exists(x.by)) { x.account = LEFT; changed = true; }
      if (changed) write(rev + 1, state);
    },
    /* Chỉ trả phần tác giả được biết: không có liên hệ, ghi chú, phản hồi nội bộ, phiếu và tên chuyên gia, nhật ký. */
    resultsFor(userId) {
      const {state} = read(); if (!state) return {user: userId, cases: [], problems: []};
      return {
        user: userId,
        cases: state.cases.filter(c => c.userId === userId).map(c => ({
          ideaId: str(c.ideaId), code: str(c.code), status: str(c.status),
          supplement: isObject(c.supplement) ? {message: str(c.supplement.message)} : null, decision: isObject(c.decision) ? {outcome: str(c.decision.outcome)} : null,
          records: list(c.records).map(r => ({type: str(r.type)})), follow: list(c.follow).map(f => ({result: str(f.result)}))
        })),
        problems: state.problems.filter(p => p.userId === userId).map(p => ({
          id: str(p.portalId), code: str(p.code), status: str(p.status),
          // Chỉ trả đề bài khi đang công bố: bản kết thúc có thể chứa phần sửa chưa từng công bố.
          data: PUBLISHED.includes(p.status) ? publicPart(p.data) : {}
        }))
      };
    }
  };
}
module.exports = {createAdminState, publicPart, PUBLISHED};
