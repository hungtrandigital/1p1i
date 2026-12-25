/* Sổ điểm AI. Máy chủ quyết định mọi lần cộng, trừ và hết hạn; trình duyệt chỉ hiển thị.
   Mỗi lần cộng là một lô riêng. Lô điểm hằng ngày hết hạn đúng 7 ngày sau lúc nhận, lô khởi tạo và lô nạp thì không. */
'use strict';
const {Problem} = require('./problem.js');
const DAY = 864e5, START = 1000, DAILY = 1000, KEEP_DAYS = 7, PACKAGES = [500, 2000, 5000], SHOWN = 30;
const COST = {brainstorm: 30, research: 80, plan: 60, production: 100};
/* Giờ Việt Nam luôn là UTC+7. */
const vnDay = ms => new Date(ms + 7 * 36e5).toISOString().slice(0, 10);
/* Tên các dòng lịch sử mà bản cũ lưu ở trình duyệt. */
const OLD = new Map(Object.entries({'Điểm khởi tạo': 'start', 'Credits khởi tạo': 'start', 'Gợi ý hướng phát triển': 'brainstorm', 'Phản biện ý tưởng': 'research', 'Gợi ý khung kế hoạch': 'plan', 'Rà soát hồ sơ hiện thực hóa': 'production'}));
/* Số dư cũ do trình duyệt tự ghi nên không tin được: chỉ chuyển tối đa 100.000 điểm. */
const MAX = 1e5;

function createCredits(db, now = Date.now) {
  let capped = 0;
  db.exec(`CREATE TABLE IF NOT EXISTS credit_lots(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, amount INTEGER NOT NULL, remaining INTEGER NOT NULL CHECK(remaining>=0), at INTEGER NOT NULL, expires INTEGER, day TEXT, UNIQUE(user_id,day));
  CREATE TABLE IF NOT EXISTS credit_log(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, amount INTEGER NOT NULL, at INTEGER NOT NULL, ref TEXT, UNIQUE(user_id,ref));`);
  const get = (sql, ...a) => db.prepare(sql).get(...a), run = (sql, ...a) => db.prepare(sql).run(...a), all = (sql, ...a) => db.prepare(sql).all(...a);
  function tx(work) {
    db.exec('BEGIN IMMEDIATE');
    try { const r = work(now()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  const log = (user, kind, amount, at, ref = null) => run('INSERT INTO credit_log(user_id,kind,amount,at,ref) VALUES(?,?,?,?,?)', user, kind, amount, at, ref);
  const lot = (user, kind, amount, at, expires = null, day = null) => run('INSERT INTO credit_lots(user_id,kind,amount,remaining,at,expires,day) VALUES(?,?,?,?,?,?,?)', user, kind, amount, amount, at, expires, day);

  /* Dữ liệu cũ do trình duyệt gửi lên nên có thể bất thường: lỗi ở lịch sử của một tài khoản thì chỉ bỏ lịch sử đó, không cản cả máy chủ. */
  function ensure(user, t) {
    if (get('SELECT 1 FROM credit_lots WHERE user_id=?', user)) return;
    db.exec('SAVEPOINT wallet');
    try { begin(user, t, true); } catch (e) { console.error('Bỏ lịch sử điểm cũ của', user, e.message); db.exec('ROLLBACK TO wallet'); begin(user, t, false); }
    db.exec('RELEASE wallet');
  }
  /* Mở ví lần đầu. Tài khoản có từ trước giữ số dư và lịch sử đang nằm trong dữ liệu trình duyệt đã lưu. */
  function begin(user, t, history) {
    let old; try { old = JSON.parse(get('SELECT data FROM states WHERE user_id=?', user)?.data || 'null'); } catch { }
    const kept = Number.isFinite(old?.credits); if (kept && old.credits > MAX) capped++;
    lot(user, 'start', kept ? Math.min(MAX, Math.max(0, Math.floor(old.credits))) : START, t);
    const rows = history && kept && Array.isArray(old.ledger) ? old.ledger.filter(l => l && Number.isFinite(l.amount) && Math.abs(l.amount) <= MAX && typeof l.title === 'string' && typeof l.date === 'string').slice(0, SHOWN).reverse() : [];
    if (!rows.length) return void log(user, 'start', kept ? get('SELECT remaining FROM credit_lots WHERE user_id=?', user).remaining : START, t);
    for (const l of rows) {
      const [, d, m, y] = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(l.date) || [], at = y ? Date.UTC(+y, m - 1, +d, 5) : t;
      log(user, OLD.get(l.title) || (l.amount > 0 ? 'topup' : 'ai'), Math.trunc(l.amount), Math.max(0, Math.min(at, t)));
    }
  }
  function settle(user, t) {
    ensure(user, t);
    for (const x of all('SELECT id,remaining,expires FROM credit_lots WHERE user_id=? AND remaining>0 AND expires<=? ORDER BY expires,id', user, t)) {
      run('UPDATE credit_lots SET remaining=0 WHERE id=?', x.id); log(user, 'expired', -x.remaining, x.expires);
    }
  }
  /* Việc đầu tiên trong ngày, dù là mở trang hay dùng điểm, đều được cộng điểm hôm đó. */
  function grant(user, t) {
    settle(user, t);
    const granted = run('INSERT INTO credit_lots(user_id,kind,amount,remaining,at,expires,day) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,day) DO NOTHING', user, 'daily', DAILY, DAILY, t, t + KEEP_DAYS * DAY, vnDay(t)).changes ? DAILY : 0;
    if (granted) log(user, 'daily', DAILY, t);
    return granted;
  }
  const lots = user => all('SELECT id,remaining,expires FROM credit_lots WHERE user_id=? AND remaining>0 ORDER BY expires IS NULL,expires,id', user);
  function wallet(user) {
    const open = lots(user);
    return {balance: open.reduce((n, x) => n + x.remaining, 0), expiring: open.filter(x => x.expires).map(x => ({amount: x.remaining, expires: x.expires})),
      log: all('SELECT kind,amount,at FROM credit_log WHERE user_id=? ORDER BY at DESC,id DESC LIMIT ?', user, SHOWN), rev: get('SELECT max(id) AS n FROM credit_log WHERE user_id=?', user).n || 0};
  }
  /* Trình duyệt gửi lại cùng một mã khi mất mạng giữa chừng: không cộng hay trừ lần hai. */
  function repeated(user, kind, ref) {
    if (typeof ref !== 'string' || !/^[\w-]{8,60}$/.test(ref)) throw new Problem(400, 'ref');
    const was = get('SELECT kind FROM credit_log WHERE user_id=? AND ref=?', user, ref);
    if (was && was.kind !== kind) throw new Problem(400, 'ref');
    return !!was;
  }

  return {
    open: user => tx(t => ensure(user, t)),
    /* Chuyển số dư của mọi tài khoản cũ một lần khi khởi động bản mới. */
    openAll: () => tx(t => { for (const u of all('SELECT id FROM users WHERE id NOT IN (SELECT user_id FROM credit_lots)')) ensure(u.id, t); if (capped) console.log('Số dư cũ vượt trần, đã đưa về ' + MAX + ' điểm: ' + capped + ' tài khoản'); }),
    visit: user => tx(t => ({granted: grant(user, t), wallet: wallet(user)})),
    spend: (user, step, ref) => tx(t => {
      if (typeof step !== 'string' || !Object.hasOwn(COST, step)) throw new Problem(400, 'step');
      const granted = grant(user, t);
      if (!repeated(user, step, ref)) {
        let due = COST[step]; const open = lots(user);
        if (open.reduce((n, x) => n + x.remaining, 0) < due) throw new Problem(409, 'credits');
        for (const x of open) { const n = Math.min(due, x.remaining); if (n) run('UPDATE credit_lots SET remaining=remaining-? WHERE id=?', n, x.id); due -= n; if (!due) break; }
        log(user, step, -COST[step], t, ref);
      }
      return {granted, wallet: wallet(user)};
    }),
    topup: (user, amount, ref) => tx(t => {
      if (!PACKAGES.includes(amount)) throw new Problem(400, 'amount');
      const granted = grant(user, t);
      if (!repeated(user, 'topup', ref)) { lot(user, 'topup', amount, t); log(user, 'topup', amount, t, ref); }
      return {granted, wallet: wallet(user)};
    })
  };
}
module.exports = {createCredits, vnDay, COST, PACKAGES};
