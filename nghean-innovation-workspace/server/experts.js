/* Tài khoản chuyên gia: lời mời, liên kết và phần kho mà từng chuyên gia được đọc, ghi. Hợp đồng: EXPERT-API.md. */
'use strict';
const {randomBytes, createHash} = require('node:crypto');
const {Problem} = require('./problem.js'), {publicPart, PUBLISHED} = require('./admin-state.js');

const INVITE_DAYS = 7, REASON_MIN = 10, TEXT_MAX = 5000, PAUSE_MAX = 500, PAUSE_PER_HOUR = 10;
const CRITERIA = ['fit', 'novelty', 'feasible', 'impact', 'scale'], OUTCOMES = ['approved', 'improve', 'rejected'];
const CASE_FIELDS = ['title', 'type', 'problem', 'solution', 'users', 'assumptions', 'evidence', 'risks', 'outcome', 'milestones', 'resources', 'deliverables', 'tests', 'links'];
const LABELS = {acceptReview: 'Xác nhận không xung đột lợi ích', recuse: 'Khai báo xung đột lợi ích', submitReview: 'Gửi phiếu đánh giá', pauseExpert: 'Tạm ngừng tham gia', resumeExpert: 'Tham gia trở lại', saveDraft: 'Lưu nháp phiếu đánh giá'};
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v), list = v => Array.isArray(v) ? v.filter(isObject) : [];
const str = v => typeof v === 'string' ? v : '', text = v => typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
/* Tài liệu tác giả liệt kê trên cổng: bản thử nghiệm chỉ có tên và dung lượng do trình duyệt khai, không có tệp nào được lưu. Cùng cách làm sạch với listedFiles ở dist/admin-core.js. */
const FILE_MAX = 5, FILE_BYTES = 20 * 1024 * 1024, FILE_JUNK = /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060\u2066-\u2069\ufeff]/g;
const listedFiles = v => list(v).map(f => ({name: text(f.name).replace(FILE_JUNK, '').trim().slice(0, 200), size: Number.isSafeInteger(f.size) && f.size >= 0 && f.size <= FILE_BYTES ? f.size : 0})).filter(f => f.name).slice(0, FILE_MAX);
const sha = v => createHash('sha256').update(v).digest('hex'), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/* Phiếu đã nộp mà không có via là do cán bộ nhập thay, không phải phiếu của chính chuyên gia. */
const standIn = a => a.state === 'submitted' && a.via !== 'account';
/* Phân công mới nhất của chuyên gia. Phần cán bộ thu hồi hay khai xung đột thay không che phiếu họ đã nộp; họ tự khai xung đột thì có. */
function lastOf(c, id) {
  const mine = list(c.assignments).filter(a => a.expert === id && !standIn(a)), last = mine.at(-1);
  return last && (last.state === 'withdrawn' || last.state === 'recused' && last.via !== 'account') && mine.findLast(a => a.state === 'submitted') || last;
}
const sheetKey = (c, a) => a.at + '|' + c.evalSetup?.version;
const setup = e => isObject(e) ? {weights: isObject(e.weights) ? e.weights : {}, version: e.version} : null;

function reason(v, max = TEXT_MAX) { const t = text(v); if (t.length < REASON_MIN || t.length > max) throw new Problem(400, 'reason'); return t; }
const wrong = field => Object.assign(new Problem(400, 'sheet'), {field});
/* Đọc các ô của phiếu. Nháp được thiếu; phiếu gửi đi phải đủ. */
function readSheet(p, whole) {
  const out = {};
  for (const k of [...CRITERIA.flatMap(c => ['s_' + c, 'r_' + c]), 'recommend', 'comment']) {
    const v = out[k] = text(p[k]);
    if (v.length > TEXT_MAX || (k.startsWith('s_') && !(whole ? /^[0-5]$/ : /^[0-5]?$/).test(v)) || (whole && k.startsWith('r_') && v.length < REASON_MIN) || (k === 'recommend' && (v || whole) && !OUTCOMES.includes(v))) throw wrong(k);
  }
  return out;
}
const toReview = d => ({scores: Object.fromEntries(CRITERIA.map(k => [k, {score: Number(d['s_' + k]), reason: d['r_' + k]}])), recommend: d.recommend, comment: d.comment});

function createExperts(db, admin, {now = Date.now, isDemo = () => false, onUnlink = () => {}} = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS expert_accounts(expert_id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, linked_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS expert_invites(expert_id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL, created_at TEXT NOT NULL, created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, revoked INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS expert_unlinks(expert_id TEXT PRIMARY KEY, at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS expert_drafts(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, case_id TEXT NOT NULL, sheet TEXT NOT NULL, at TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(user_id,case_id));`);
  const get = (sql, ...a) => db.prepare(sql).get(...a), run = (sql, ...a) => db.prepare(sql).run(...a), all = (sql, ...a) => db.prepare(sql).all(...a);
  const iso = () => new Date(now()).toISOString(), linkOf = userId => get('SELECT expert_id FROM expert_accounts WHERE user_id=?', userId)?.expert_id;
  const personIn = (state, id) => list(state?.experts).find(e => e.id === id);
  const tx = job => { db.exec('BEGIN IMMEDIATE'); try { const r = job(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); admin.reset(); throw e; } };

  /* Nháp chỉ sống khi phân công còn mở, đúng vòng và đúng phiên bản. */
  function sweep(state) {
    for (const d of all('SELECT d.user_id,d.case_id,d.sheet,a.expert_id FROM expert_drafts d LEFT JOIN expert_accounts a ON a.user_id=d.user_id')) {
      const c = d.expert_id && list(state.cases).find(x => x.id === d.case_id), a = c && lastOf(c, d.expert_id);
      if (!a || c.status !== 'evaluating' || a.state !== 'accepted' || sheetKey(c, a) !== d.sheet) run('DELETE FROM expert_drafts WHERE user_id=? AND case_id=?', d.user_id, d.case_id);
    }
  }
  admin.watch({linked: () => new Set(all('SELECT expert_id FROM expert_accounts').map(x => x.expert_id)), wrote: sweep});

  /* Người đang gọi: chỉ tài khoản thường đang liên kết với một hồ sơ còn trong danh sách. */
  function expertOf(user) {
    if (isDemo(user.email)) throw new Problem(403, 'demo_locked');
    const id = !user.staff && linkOf(user.id), {state} = id ? admin.read() : {}, person = id && personIn(state, id);
    if (!person) throw new Problem(403, 'expert_only');
    return {id, person};
  }

  /* ---------- Phần kho chuyên gia được đọc. Chỉ chép từng ô được phép, ô mới thêm sau này không tự lộ ra. ---------- */
  function contentOf(c, v) {
    const data = c.userId ? JSON.parse(get("SELECT data FROM submissions WHERE user_id=? AND kind='idea' AND item_id=? AND version=?", c.userId, str(c.ideaId), v.n)?.data || 'null') : v.data;
    if (!isObject(data)) return null;
    const files = listedFiles(data.files); return {...Object.fromEntries(CASE_FIELDS.map(k => [k, text(data[k])])), ...(files.length && {files})};
  }
  const ownSheet = a => ({expert: str(a.expert), state: str(a.state), at: str(a.at), ...(a.via === 'account' && {via: 'account'}), ...(isObject(a.review) && {review: {scores: a.review.scores, recommend: str(a.review.recommend), comment: str(a.review.comment), at: str(a.review.at)}})});
  function caseFor(c, id, user) {
    const last = lastOf(c, id), a = last && ['pending', 'accepted', 'submitted'].includes(last.state) ? last : null, wanted = new Map();
    const rounds = list(c.rounds).map(r => {
      const mine = list(r.assignments).filter(x => x.expert === id && x.state === 'submitted' && !standIn(x)); if (mine.length) wanted.set(r.evalSetup?.version, false);
      return {at: str(r.at), version: mine.length ? r.version : undefined, evalSetup: mine.length ? setup(r.evalSetup) : null, assignments: mine.map(ownSheet)};
    });
    if (a) wanted.set(c.evalSetup?.version, true); if (!wanted.size) return null;
    const versions = [];
    for (const v of list(c.versions)) if (wanted.has(v.n)) {
      const whole = wanted.get(v.n), data = contentOf(c, v);
      if (whole && !data) { console.error('Hồ sơ giao cho chuyên gia thiếu nội dung', c.id); return null; }
      versions.push({n: v.n, at: str(v.at), data: whole ? data : {title: data?.title || ''}});
    }
    if (a && !versions.some(v => v.n === c.evalSetup?.version)) { console.error('Hồ sơ giao cho chuyên gia thiếu phiên bản được chấm', c.id); return null; }
    const own = a && ownSheet(a), draft = a?.state === 'accepted' && get('SELECT at,data FROM expert_drafts WHERE user_id=? AND case_id=? AND sheet=?', user.id, c.id, sheetKey(c, a));
    if (draft) Object.assign(own, {draft: JSON.parse(draft.data), draftAt: draft.at});
    return {
      id: c.id, code: str(c.code), source: str(c.source), problemId: str(c.problemId), status: str(c.status), statusAt: str(c.statusAt), extraDays: Number(c.extraDays) || 0,
      author: {name: str(c.author?.name), org: str(c.author?.org)}, cls: {sector: str(c.cls?.sector)}, evalSetup: a ? setup(c.evalSetup) : null,
      versions: versions.sort((x, y) => x.n - y.n), assignments: own ? [own] : [], rounds, ...(c.userId === user.id && {own: true})
    };
  }
  function problemFor(p) {
    const data = PUBLISHED.includes(p.status) && isObject(p.data) ? p.data : admin.shown(p.id) || {title: p.data?.title, org: p.data?.org};
    return {id: p.id, code: str(p.code), status: str(p.status), data: publicPart(data)};
  }
  function view(user) {
    const {id, person: e} = expertOf(user), {rev, state} = admin.read(), cases = state.cases.map(c => caseFor(c, id, user)).filter(Boolean), about = new Set(cases.map(c => c.problemId));
    return {user: user.id, expert: id, rev, state: {
      v: 2, cases, problems: state.problems.filter(p => about.has(p.id)).map(problemFor), log: [], ops: [],
      experts: [{...Object.fromEntries(['id', 'status', 'name', 'title', 'org', 'field', 'email'].map(k => [k, str(e[k])])), role: 'expert', sectors: (Array.isArray(e.sectors) ? e.sectors : []).map(str), pause: isObject(e.pause) ? {by: str(e.pause.by), at: str(e.pause.at), ...(e.pause.by === id && {reason: str(e.pause.reason)})} : null}],
      config: {weights: state.config?.weights || {}, sla: {evaluating: state.config?.sla?.evaluating}, ai: false}
    }};
  }

  /* ---------- Thao tác của chuyên gia. Gửi lại đúng nội dung vừa lưu thì trả thành công, không ghi lần nữa. ---------- */
  function act(user, {name, id: target, payload: p}) {
    const {id, person} = expertOf(user); if (!Object.hasOwn(LABELS, name) || !isObject(p)) throw new Problem(400, 'action');
    const save = edit => { admin.apply(user, edit); };
    if (name === 'pauseExpert' || name === 'resumeExpert') {
      if (target !== id) throw new Problem(400, 'action');
      const mine = person.status === 'paused' && person.pause?.by === id, why = name === 'pauseExpert' && reason(p.reason, PAUSE_MAX);
      if (why ? mine && person.pause.reason === why : person.status === 'active') return {};
      if (why ? person.status !== 'active' : !mine) throw new Problem(409, 'step');
      // Mỗi lần đổi thêm một dòng nhật ký không xóa được, nên đếm ngay trong nhật ký để kho không bị làm đầy.
      const recent = admin.read().state.log.filter(x => x.by === user.id && [LABELS.pauseExpert, LABELS.resumeExpert].includes(x.action) && Date.parse(x.at) > now() - 36e5);
      if (recent.length >= PAUSE_PER_HOUR) throw Object.assign(new Problem(429, 'too_many'), {retry: Math.ceil((Date.parse(recent.at(-PAUSE_PER_HOUR).at) + 36e5 - now()) / 1000)});
      save((state, log) => { const e = personIn(state, id); e.status = why ? 'paused' : 'active'; e.pause = why ? {by: id, reason: why, at: iso()} : null; log(id, id, str(e.name), LABELS[name], why || ''); });
      return {};
    }
    const c = admin.read().state.cases.find(x => x.id === target), a = c && lastOf(c, id);
    if (!a || !['pending', 'accepted', 'submitted', 'recused'].includes(a.state)) throw new Problem(404, 'case');
    if (c.userId === user.id && name !== 'recuse') throw new Problem(403, 'own_case');
    if (p.sheet !== sheetKey(c, a)) throw new Problem(409, 'sheet_changed');
    const open = (...states) => { if (c.status !== 'evaluating' || !states.includes(a.state)) throw new Problem(409, 'step'); };
    const change = (edit, detail) => save((state, log) => { const x = state.cases.find(y => y.id === target), mine = lastOf(x, id); delete mine.draft; delete mine.draftAt; mine.via = 'account'; edit(mine); log(id, x.id, str(x.code), LABELS[name], detail); });
    if (name === 'acceptReview') { if (a.state === 'accepted') return {}; open('pending'); change(x => { x.state = 'accepted'; }); return {}; }
    if (name === 'recuse') { const why = reason(p.reason); if (a.state === 'recused' && a.reason === why) return {}; open('pending', 'accepted'); change(x => { x.state = 'recused'; x.reason = why; }, why); return {}; }
    const sheet = readSheet(p, name === 'submitReview'), kept = get('SELECT at,data FROM expert_drafts WHERE user_id=? AND case_id=? AND sheet=?', user.id, c.id, p.sheet);
    if (name === 'submitReview' && a.state === 'submitted') { const {at, ...sent} = a.review || {}; if (same(sent, toReview(sheet))) return {at}; }
    open('accepted');
    if (name === 'saveDraft' && kept?.data === JSON.stringify(sheet)) return {at: kept.at};
    if (p.base !== undefined && p.base !== (kept?.at || '')) throw new Problem(409, 'draft_newer');
    if (name === 'submitReview') { const at = iso(); change(x => { x.state = 'submitted'; x.review = {...toReview(sheet), at}; }); return {at}; }
    const at = new Date(Math.max(now(), kept ? Date.parse(kept.at) + 1 : 0)).toISOString(); // luôn tăng, để hai tab lưu cùng lúc không trùng mốc
    run('INSERT INTO expert_drafts VALUES(?,?,?,?,?) ON CONFLICT(user_id,case_id) DO UPDATE SET sheet=excluded.sheet,at=excluded.at,data=excluded.data', user.id, c.id, p.sheet, at, JSON.stringify(sheet));
    return {at};
  }

  /* ---------- Lời mời ---------- */
  const known = id => { const e = typeof id === 'string' && personIn(admin.read().state, id); if (!e) throw new Problem(404, 'expert'); return e; };
  function invited(token) {
    const i = get('SELECT i.* FROM expert_invites i JOIN users u ON u.id=i.created_by WHERE i.hash=? AND i.expires>? AND i.revoked=0 AND u.staff=1', sha(str(token)), now()), person = i && personIn(admin.read().state, i.expert_id);
    if (!person || get('SELECT 1 FROM expert_accounts WHERE expert_id=?', i.expert_id)) throw new Problem(400, 'invite_link');
    return {id: i.expert_id, person, expiresAt: new Date(i.expires).toISOString()};
  }
  function mayJoin(user) {
    if (isDemo(user.email)) throw new Problem(403, 'demo_locked');
    if (user.staff) throw new Problem(403, 'staff_account');
    if (linkOf(user.id)) throw new Problem(409, 'already_expert');
  }
  function unlink(userId) {
    const id = linkOf(userId); if (!id) return false;
    run('INSERT INTO expert_unlinks VALUES(?,?) ON CONFLICT(expert_id) DO UPDATE SET at=excluded.at', id, iso());
    run('DELETE FROM expert_drafts WHERE user_id=?', userId); run('DELETE FROM expert_accounts WHERE user_id=?', userId); onUnlink(userId); return true;
  }

  return {
    idOf: user => user.staff || isDemo(user.email) ? undefined : linkOf(user.id),
    view,
    act: (user, body) => tx(() => { const r = act(user, body), {rev, state} = view(user); return {...r, rev, state}; }),
    invite: (user, id) => tx(() => {
      const e = known(id); if (get('SELECT 1 FROM expert_accounts WHERE expert_id=?', id)) throw new Problem(409, 'expert_linked');
      const token = randomBytes(32).toString('base64url'), expires = now() + INVITE_DAYS * 864e5;
      run('INSERT INTO expert_invites(expert_id,hash,expires,created_at,created_by) VALUES(?,?,?,?,?) ON CONFLICT(expert_id) DO UPDATE SET hash=excluded.hash,expires=excluded.expires,created_at=excluded.created_at,created_by=excluded.created_by,revoked=0', id, sha(token), expires, iso(), user.id);
      admin.apply(user, (_, log) => log('coord', id, str(e.name), 'Tạo lời mời tài khoản'));
      return {token, expiresAt: new Date(expires).toISOString()};
    }),
    revoke: (user, id) => tx(() => { const e = known(id); if (run('UPDATE expert_invites SET revoked=1 WHERE expert_id=? AND revoked=0 AND expires>?', id, now()).changes) admin.apply(user, (_, log) => log('coord', id, str(e.name), 'Thu hồi lời mời tài khoản')); return {ok: true}; }),
    unlink: (user, id) => tx(() => {
      const e = known(id), row = get('SELECT user_id FROM expert_accounts WHERE expert_id=?', id);
      if (row && unlink(row.user_id)) admin.apply(user, (_, log) => log('coord', id, str(e.name), 'Gỡ liên kết tài khoản'));
      return {ok: true};
    }),
    check(user, token) { const i = invited(token); if (!user) return {expiresAt: i.expiresAt}; mayJoin(user); return {expiresAt: i.expiresAt, expert: {name: str(i.person.name), org: str(i.person.org)}}; },
    accept: (user, token) => tx(() => {
      const i = invited(token); mayJoin(user);
      run('INSERT INTO expert_accounts VALUES(?,?,?)', i.id, user.id, iso()); for (const x of ['expert_invites', 'expert_unlinks']) run('DELETE FROM ' + x + ' WHERE expert_id=?', i.id);
      admin.apply(user, (state, log) => {
        log(i.id, i.id, str(i.person.name), 'Nhận lời mời tài khoản');
        for (const c of state.cases) for (const a of list(c.assignments)) if (a.expert === i.id) {
          delete a.draft; delete a.draftAt; if (a.state !== 'accepted') continue;
          a.state = 'pending'; delete a.via; log(i.id, c.id, str(c.code), 'Chờ chuyên gia tự xác nhận xung đột lợi ích', 'Xác nhận trước khi nhận tài khoản không còn dùng');
        }
      });
    }),
    accounts() {
      const {state} = admin.read(), out = new Map(), at = id => out.get(id) || out.set(id, {expert: id, account: null, emailDiffers: false, linkedAt: null, unlinkedAt: null, invite: null}).get(id);
      for (const r of all('SELECT a.*,u.name,u.email FROM expert_accounts a JOIN users u ON u.id=a.user_id')) { const mail = text(personIn(state, r.expert_id)?.email).toLowerCase(); Object.assign(at(r.expert_id), {account: {name: r.name, email: r.email}, emailDiffers: !!mail && mail !== r.email, linkedAt: r.linked_at}); }
      for (const r of all('SELECT * FROM expert_unlinks')) at(r.expert_id).unlinkedAt = r.at;
      // Người tạo không còn là cán bộ thì mã cũng hết hiệu lực, nên báo như đã thu hồi.
      for (const r of all('SELECT i.*,u.name,u.staff FROM expert_invites i JOIN users u ON u.id=i.created_by')) at(r.expert_id).invite = {state: r.revoked || !r.staff ? 'revoked' : r.expires > now() ? 'pending' : 'expired', createdAt: r.created_at, expiresAt: new Date(r.expires).toISOString(), by: r.name};
      return {accounts: [...out.values()]};
    },
    drop: unlink,
    /* Khi khởi động: bản cũ không biết các bảng này, nên dọn những gì có thể đã lệch trong lúc lùi mã. */
    tidy() {
      for (const r of all('SELECT a.user_id FROM expert_accounts a JOIN users u ON u.id=a.user_id WHERE u.staff=1')) unlink(r.user_id);
      const {state} = admin.read(); if (state) sweep(state);
    }
  };
}
module.exports = {createExperts, LABELS, CRITERIA, OUTCOMES, CASE_FIELDS};
