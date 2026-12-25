/* Sổ nhận hồ sơ và bài toán gửi từ cổng. Máy chủ đánh số phiên bản, ghi giờ nhận và không sửa bản đã nhận:
   mã, số phiên bản và ngày do trình duyệt tác giả ghi chỉ để đối chiếu. */
'use strict';
const SCAN = 1000, LIMIT = {items: 50, versions: 20, bytes: 250000};
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v), SAFE_ID = /^[\w-]{1,80}$/;
const list = v => (Array.isArray(v) ? v : []).filter(x => isObject(x) && typeof x.id === 'string' && SAFE_ID.test(x.id));

function createSubmissions(db, now = Date.now, skip = () => false) {
  db.exec(`CREATE TABLE IF NOT EXISTS submissions(seq INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, item_id TEXT NOT NULL, version INTEGER NOT NULL, received_at INTEGER, claimed_at TEXT, bytes INTEGER NOT NULL, data TEXT NOT NULL, UNIQUE(user_id,kind,item_id,version))`);
  const get = (sql, ...a) => db.prepare(sql).get(...a);
  /* So các mục đang gửi với bản đã nhận. Đọc sổ của tài khoản một lần (tối đa LIMIT.bytes), vì danh sách do trình duyệt gửi có thể rất dài.
     Bài toán chỉ nhận một lần: sửa sau khi đề xuất là việc của ban tổ chức. */
  function review(user, state) {
    const had = new Map(), count = {idea: 0, problem: 0}, take = [], refused = []; let used = 0;
    if (skip(user)) return {take, refused};
    for (const r of db.prepare('SELECT kind,item_id,version,bytes,data FROM submissions WHERE user_id=? ORDER BY version').all(user)) { const k = r.kind + ' ' + r.item_id; if (!had.has(k)) count[r.kind]++; had.set(k, r); used += r.bytes; }
    const offer = (kind, id, claimed, value) => {
      const was = had.get(kind + ' ' + id); if (was && kind === 'problem') return;
      if (!was && count[kind] >= LIMIT.items) { refused.push(id); return; }
      const data = JSON.stringify(value); if (was?.data === data) return;
      const version = (was?.version || 0) + 1, bytes = Buffer.byteLength(data);
      if (used + bytes > LIMIT.bytes || version > LIMIT.versions) { refused.push(id); return; }
      if (!was) count[kind]++; used += bytes; had.set(kind + ' ' + id, {version, data}); take.push({kind, id, version, bytes, data, claimed: typeof claimed === 'string' ? claimed.slice(0, 40) : null});
    };
    for (const p of list(state?.customChallenges).slice(0, SCAN)) offer('problem', p.id, p.at, p);
    for (const i of list(state?.ideas).slice(0, SCAN)) if (i.submitted && isObject(i.submission) && isObject(i.submission.data)) offer('idea', i.id, i.submission.at, i.submission.data);
    return {take, refused};
  }
  /* Chạy trong giao dịch lưu dữ liệu của tác giả. Trả mã những mục vượt hạn mức nên chưa nhận. */
  function accept(user, state, at = now()) {
    const {take, refused} = review(user, state);
    for (const x of take) db.prepare('INSERT INTO submissions(user_id,kind,item_id,version,received_at,claimed_at,bytes,data) VALUES(?,?,?,?,?,?,?,?)').run(user, x.kind, x.id, x.version, at, x.claimed, x.bytes, x.data);
    return refused;
  }
  return {
    accept,
    tooMany: state => [state.ideas, state.customChallenges].some(v => Array.isArray(v) && v.length > SCAN),
    /* Khi khởi động: nhận những hồ sơ gửi lúc chưa có sổ này, hoặc lúc máy chủ lùi về bản cũ. Không ghi giờ vì máy chủ không biết. */
    fill() { for (const s of db.prepare('SELECT user_id,data FROM states').all()) { try { accept(s.user_id, JSON.parse(s.data), null); } catch (e) { console.error('Chưa nhận được hồ sơ cũ của', s.user_id, e.message); } } },
    refused(user) {
      let state; try { state = JSON.parse(get('SELECT data FROM states WHERE user_id=?', user)?.data || 'null'); } catch { }
      const {take, refused} = review(user, state); return [...take.map(x => x.id), ...refused];
    },
    /* Mọi phiên bản nhận sau số thứ tự `after`; số này tăng dần và không dùng lại, kể cả khi có tài khoản bị xóa. */
    since(after) {
      const out = new Map(); let seq = after;
      for (const r of db.prepare('SELECT s.*,u.name,u.email,u.role,u.org FROM submissions s JOIN users u ON u.id=s.user_id WHERE s.seq>? ORDER BY s.seq').all(after)) {
        seq = r.seq;
        if (!out.has(r.user_id)) out.set(r.user_id, {userId: r.user_id, author: {name: r.name, email: r.email, role: r.role, org: r.org}, ideas: [], customChallenges: []});
        const to = out.get(r.user_id), got = {seq: r.seq, receivedAt: r.received_at ? new Date(r.received_at).toISOString() : null, claimedAt: r.claimed_at, data: JSON.parse(r.data)};
        if (r.kind === 'problem') { to.customChallenges.push({id: r.item_id, ...got}); continue; }
        let idea = to.ideas.find(i => i.id === r.item_id); if (!idea) to.ideas.push(idea = {id: r.item_id, versions: []});
        idea.versions.push({n: r.version, ...got});
      }
      return {seq, submissions: [...out.values()]};
    },
    /* Bản mới nhất của từng mục, tác giả lấy từ tài khoản. */
    all() {
      const out = new Map(), rows = db.prepare(`SELECT s.*,u.name,u.email,u.role,u.org FROM submissions s JOIN users u ON u.id=s.user_id
        WHERE s.version=(SELECT max(version) FROM submissions WHERE user_id=s.user_id AND kind=s.kind AND item_id=s.item_id) ORDER BY s.seq`).all();
      for (const r of rows) {
        if (!out.has(r.user_id)) out.set(r.user_id, {userId: r.user_id, author: {name: r.name, email: r.email, role: r.role, org: r.org}, ideas: [], customChallenges: []});
        const to = out.get(r.user_id), data = JSON.parse(r.data), received = r.received_at ? {receivedAt: new Date(r.received_at).toISOString()} : {};
        if (r.kind === 'problem') to.customChallenges.push({...data, id: r.item_id, ...received});
        else to.ideas.push({id: r.item_id, submitted: true, submission: {version: r.version, at: r.claimed_at, ...received, author: to.author, data}});
      }
      return [...out.values()];
    }
  };
}
module.exports = {createSubmissions, LIMIT};
