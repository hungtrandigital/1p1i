/* Tài khoản, phiên đăng nhập và dữ liệu cá nhân. Chỉ dùng thư viện có sẵn của Node 24. */
'use strict';
const {DatabaseSync} = require('node:sqlite');
const {randomBytes, scrypt, timingSafeEqual, createHash} = require('node:crypto');
const {promisify} = require('node:util');
const {Problem} = require('./problem.js'), {createCredits} = require('./credits.js'), {createAdminState} = require('./admin-state.js'), {createSubmissions} = require('./submissions.js'), {createExperts} = require('./experts.js');
const scryptRaw = promisify(scrypt), MAX_HASHES = 60;
let hashing = 0;
/* Băm mật khẩu tốn CPU: quá nhiều yêu cầu cùng lúc thì từ chối thay vì xếp hàng không giới hạn. */
async function scryptAsync(...args) {
  if (hashing >= MAX_HASHES) throw new Problem(503, 'busy');
  hashing++; try { return await scryptRaw(...args); } finally { hashing--; }
}

const DAY = 864e5, SESSION_DAYS = 30, RESET_HOURS = 24, STAFF_HOURS = 12;
const ROLES = ['Nhà sáng tạo', 'Sinh viên', 'Giảng viên', 'Doanh nghiệp', 'Đơn vị chính quyền'];
const COMMON = new Set(['12345678', '123456789', '1234567890', '11111111', '00000000', '88888888', 'password', 'password1', 'password123', 'matkhau1', 'matkhau123', 'qwertyui', 'qwerty123', 'abc12345', 'abcd1234', 'iloveyou', 'nghean123', 'innovationworks']);
const SCRYPT = {N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024};

const sha = v => createHash('sha256').update(v).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const clean = (v, max) => typeof v === 'string' ? v.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
const normEmail = v => clean(v, 255).toLowerCase();

async function hashPassword(pw) {
  const salt = randomBytes(16);
  return salt.toString('base64') + '$' + (await scryptAsync(pw.normalize('NFKC'), salt, 32, SCRYPT)).toString('base64');
}
async function checkPassword(pw, stored) {
  const [salt, key] = stored.split('$').map(x => Buffer.from(x, 'base64'));
  return timingSafeEqual(await scryptAsync(pw.normalize('NFKC'), salt, 32, SCRYPT), key);
}

/* demoEmail: tài khoản xem thử, mật khẩu công khai. Dữ liệu vẫn lưu nhưng không vào sổ nhận hồ sơ.
   split: trang quản trị có địa chỉ và phiên riêng. */
function createAccounts(file, {now, demoEmail, split = false} = {}) {
  const isDemo = email => !!demoEmail && normEmail(email) === normEmail(demoEmail);
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON;
  CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL, org TEXT NOT NULL DEFAULT '', lang TEXT NOT NULL DEFAULT 'vi', password TEXT NOT NULL, staff INTEGER NOT NULL DEFAULT 0, consent_at TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS staff_sessions(hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL, pw TEXT NOT NULL, ended TEXT);
  CREATE TABLE IF NOT EXISTS resets(hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS reset_requests(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS states(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, rev INTEGER NOT NULL, data TEXT NOT NULL);`);
  const credits = createCredits(db, now); credits.openAll();
  const get = (sql, ...a) => db.prepare(sql).get(...a), run = (sql, ...a) => db.prepare(sql).run(...a), all = (sql, ...a) => db.prepare(sql).all(...a);
  const view = u => u && {id: u.id, email: u.email, name: u.name, role: u.role, org: u.org, lang: u.lang, staff: !!u.staff, createdAt: u.created_at, ...(isDemo(u.email) && {demo: true}), ...(experts.idOf(u) && {expert: experts.idOf(u)})};
  const byEmail = email => get('SELECT * FROM users WHERE email=?', normEmail(email));
  const dummy = hashPassword(token()), admin = createAdminState(db, now), inbox = createSubmissions(db, now, id => isDemo(get('SELECT email FROM users WHERE id=?', id)?.email || '')), experts = createExperts(db, admin, {now, isDemo, onUnlink: id => endRights(id)});

  /* Chữ đã xóa còn nằm trong file WAL cho tới khi file này được dọn. */
  const sweepLog = () => { try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch (e) { console.error('Chưa dọn được WAL', e.message); } };

  function profile(p) {
    const name = clean(p.name, 80), org = clean(p.org, 120);
    if (name.length < 2) throw new Problem(400, 'name');
    if (!ROLES.includes(p.role)) throw new Problem(400, 'role');
    return {name, org, role: p.role, lang: p.lang === 'en' ? 'en' : 'vi'};
  }
  function strong(pw, email) {
    if (typeof pw !== 'string' || pw.length < 8 || pw.length > 200) throw new Problem(400, 'password_length');
    const low = pw.toLowerCase();
    if (COMMON.has(low) || low === email || low === email.split('@')[0] || /^(.)\1+$/.test(pw)) throw new Problem(400, 'password_weak');
  }
  function open(userId) {
    const t = token();
    run('DELETE FROM sessions WHERE expires<?', Date.now());
    run('INSERT INTO sessions VALUES(?,?,?)', sha(t), userId, Date.now() + SESSION_DAYS * DAY);
    return t;
  }
  /* ---------- Phiên ở địa chỉ quản trị ----------
     pw: dấu của mật khẩu lúc đăng nhập. Bản mã cũ không biết bảng này, nên mật khẩu đổi trong lúc lùi bản vẫn làm phiên hết hiệu lực.
     ended: đã mất quyền. Dòng ở lại tới lúc hết hạn chỉ để trả lời lý do, không bao giờ dùng lại được, kể cả khi được cấp lại quyền. */
  /* Trigger nằm trong cơ sở dữ liệu nên vẫn chạy khi lùi về bản mã không biết bảng staff_sessions. */
  const END = "BEGIN UPDATE staff_sessions SET ended='removed' WHERE user_id=OLD.";
  db.exec(`CREATE TRIGGER IF NOT EXISTS staff_rights_removed AFTER UPDATE OF staff ON users WHEN OLD.staff<>0 AND NEW.staff=0 ${END}id; END;
    CREATE TRIGGER IF NOT EXISTS expert_rights_removed AFTER DELETE ON expert_accounts ${END}user_id; END;`);
  const clock = now || Date.now, mayManage = u => !!u.staff || !!experts.idOf(u);
  function openStaff(u) {
    const t = token();
    run('DELETE FROM staff_sessions WHERE expires<=?', clock());
    run('INSERT INTO staff_sessions(hash,user_id,expires,pw) VALUES(?,?,?,?)', sha(t), u.id, clock() + STAFF_HOURS * 36e5, sha(u.password));
    return t;
  }
  /* asked: tài khoản mà trang đang mở. Trình duyệt giữ phiên của người khác thì không nói lý do, để trang của người trước không coi là mình bị gỡ quyền. */
  function staffSession(t, asked) {
    const s = t && get('SELECT * FROM staff_sessions WHERE hash=? AND expires>?', sha(t), clock()), u = s && row(s.user_id);
    if (!u || s.pw !== sha(u.password)) return {};
    return s.ended || !mayManage(u) ? asked && asked !== u.id ? {} : {ended: 'removed'} : {user: u};
  }
  /* Mất quyền thì phiên ở cổng cũng kết thúc; phiên quản trị do trigger ở trên đánh dấu. */
  const endRights = userId => { if (split) run('DELETE FROM sessions WHERE user_id=?', userId); };
  const signOutAll = userId => { for (const x of ['sessions', 'staff_sessions']) run('DELETE FROM ' + x + ' WHERE user_id=?', userId); };
  async function confirm(user, pw) {
    if (typeof pw !== 'string' || pw.length > 200 || !await checkPassword(pw, user.password)) throw new Problem(403, 'password_wrong');
  }
  const row = id => get('SELECT * FROM users WHERE id=?', id);

  return {
    db, credits, admin, experts, close: () => db.close(), sessionSeconds: SESSION_DAYS * 86400, staffSeconds: STAFF_HOURS * 3600, staffSession,
    user: t => t ? get('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires>?', sha(t), Date.now()) : undefined,
    view,
    async register(p) {
      const email = normEmail(p.email), info = profile(p);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Problem(400, 'email');
      strong(p.password, email);
      if (p.consent !== true) throw new Problem(400, 'consent');
      if (byEmail(email)) throw new Problem(409, 'email_taken');
      const now = new Date().toISOString(), id = randomBytes(12).toString('hex'), hash = await hashPassword(p.password);
      const made = run('INSERT INTO users(id,email,name,role,org,lang,password,consent_at,created_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING', id, email, info.name, info.role, info.org, info.lang, hash, now, now);
      if (!made.changes) throw new Problem(409, 'email_taken');
      credits.open(id);
      return {user: view(row(id)), token: open(id)};
    },
    async login(p, staffSide = false) {
      const u = byEmail(p.email), pw = typeof p.password === 'string' && p.password.length <= 200 ? p.password : '';
      // Luôn băm một lần để thời gian trả lời không cho biết email có tồn tại hay không.
      const ok = await checkPassword(pw, u ? u.password : await dummy);
      if (!u || !ok) throw new Problem(401, 'login');
      if (staffSide && !mayManage(u)) throw new Problem(403, 'no_access');
      return {user: view(u), token: staffSide ? openStaff(u) : open(u.id)};
    },
    staffLogout: t => { if (t) run('DELETE FROM staff_sessions WHERE hash=?', sha(t)); },
    logout: t => { if (t) run('DELETE FROM sessions WHERE hash=?', sha(t)); },
    update(user, p) {
      const i = profile(p);
      run('UPDATE users SET name=?,role=?,org=?,lang=? WHERE id=?', i.name, i.role, i.org, i.lang, user.id);
      return view(row(user.id));
    },
    setLang(user, lang) { run('UPDATE users SET lang=? WHERE id=?', lang === 'en' ? 'en' : 'vi', user.id); },
    async changePassword(user, p) {
      await confirm(user, p.current); strong(p.password, user.email);
      run('UPDATE users SET password=? WHERE id=?', await hashPassword(p.password), user.id);
      signOutAll(user.id); run('DELETE FROM resets WHERE user_id=?', user.id);
      return open(user.id);
    },
    async remove(user, p) { await confirm(user, p.password); db.exec('BEGIN IMMEDIATE'); try { experts.drop(user.id); run('DELETE FROM users WHERE id=?', user.id); admin.forget(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); admin.reset(); throw e; } sweepLog(); },
    requestReset(email) {
      const u = byEmail(email);
      if (u) run('INSERT INTO reset_requests VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET at=excluded.at', u.id, new Date().toISOString());
    },
    issueReset(email) {
      const u = byEmail(email); if (!u) return null;
      const t = token();
      run('DELETE FROM resets WHERE user_id=?', u.id);
      run('INSERT INTO resets VALUES(?,?,?)', sha(t), u.id, Date.now() + RESET_HOURS * 36e5);
      run('DELETE FROM reset_requests WHERE user_id=?', u.id);
      return t;
    },
    async reset(p) {
      const h = sha(String(p.token || '')), find = () => get('SELECT u.* FROM resets r JOIN users u ON u.id=r.user_id WHERE r.hash=? AND r.expires>?', h, Date.now()), u = find();
      if (!u) throw new Problem(400, 'reset_link');
      strong(p.password, u.email);
      const hash = await hashPassword(p.password);
      if (!run('DELETE FROM resets WHERE hash=?', h).changes) throw new Problem(400, 'reset_link');
      run('UPDATE users SET password=? WHERE id=?', hash, u.id); signOutAll(u.id);
      return {user: view(u), token: open(u.id)};
    },
    state(user) { const s = get('SELECT rev,data FROM states WHERE user_id=?', user.id); return s ? {rev: s.rev, state: JSON.parse(s.data)} : {rev: 0, state: null}; },
    saveState(user, p) {
      if (p.user !== user.id) throw new Problem(409, 'account_changed');
      if (!p.state || typeof p.state !== 'object' || !Array.isArray(p.state.ideas)) throw new Problem(400, 'state');
      if (inbox.tooMany(p.state)) throw new Problem(413, 'too_large');
      db.exec('BEGIN IMMEDIATE');
      try {
      const cur = get('SELECT rev FROM states WHERE user_id=?', user.id)?.rev || 0;
      if (p.rev !== cur) throw new Problem(409, 'state_conflict');
      run('INSERT INTO states VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET rev=excluded.rev,data=excluded.data', user.id, cur + 1, JSON.stringify(p.state));
      const refused = inbox.accept(user.id, p.state); db.exec('COMMIT');
      return {rev: cur + 1, ...(refused.length && {refused})};
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    /* Hồ sơ đã gửi và bài toán được đề xuất, cho ban tổ chức. Tác giả lấy từ tài khoản, không tin dữ liệu trình duyệt gửi lên. */
    /* Máy chủ gọi khi khởi động: bù những gì bản cũ không biết làm nếu từng lùi mã. */
    catchUp() {
      let intact = true; try { const {state} = admin.read(); if (state && ![state.cases, state.problems, state.log].every(Array.isArray)) throw new Error('thiếu danh sách'); } catch (e) { intact = false; console.error('Kho của ban tổ chức bị hỏng, chưa dọn được. Khôi phục từ bản sao lưu.', e.message); }
      db.exec('BEGIN IMMEDIATE'); try { inbox.fill(); if (intact) { admin.forget(); experts.tidy(); } db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); admin.reset(); throw e; } sweepLog(); },
    submissions: () => inbox.all(), submissionsSince: after => inbox.since(after),
    /* Phần tác giả được biết, kèm mã những mục máy chủ chưa nhận vì vượt hạn mức. */
    results: user => ({...admin.resultsFor(user.id), refused: inbox.refused(user.id)}),
    /* Cán bộ không vừa quản lý vừa chấm: được cấp quyền thì mất liên kết chuyên gia. */
    setStaff(email, on) { const u = byEmail(email); if (!u) return false; run('UPDATE users SET staff=? WHERE id=?', on ? 1 : 0, u.id); if (on) experts.drop(u.id); else if (u.staff) endRights(u.id); return true; },
    list: () => all('SELECT email,name,role,org,staff,created_at FROM users ORDER BY created_at DESC'),
    pendingResets: () => all('SELECT u.email,r.at FROM reset_requests r JOIN users u ON u.id=r.user_id ORDER BY r.at')
  };
}
module.exports = {createAccounts, Problem, ROLES, normEmail};
