/* Các cuộc trò chuyện và "ý để dành" của một tài khoản trên /version3/. Không đụng tới trang: v3.js gọi, tests/version3.test.js chạy riêng.
   Nơi lưu: kho của trình duyệt trên máy này, mỗi tài khoản một khóa (iw-v3-chuyen:<mã tài khoản>). Bản minh họa nên chưa đồng bộ lên máy chủ: sang máy khác sẽ không thấy.
   Mỗi cuộc trò chuyện chỉ giữ lời người dùng; lời trợ lý được tính lại từ đó (assistant.reply). Ai cùng nguồn cũng ghi được vào khóa này,
   nên khi đọc lại phải kiểm từng phần: phần nào hỏng thì bỏ riêng phần đó, không tin thứ gì ngoài chuỗi có giới hạn. */
const V3Store = (() => {
'use strict';
const KEY = 'iw-v3-chuyen:', TALKS = 40, LINES = 200, LINE = 300, TITLE = 48, NOTES = 20, NOTE = 120;
const ID = /^v3-[a-z0-9]{8,32}$/; // cùng dạng với mã ý tưởng cổng nhận khi chuyển sang (HANDOFF_ID trong app.js)
const clean = (t, max) => typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
const time = t => Number.isFinite(t) && t > 0 ? t : 0;
const newId = () => 'v3-' + Array.from({length: 12}, () => Math.floor(Math.random() * 36).toString(36)).join('');
// Tên lấy từ câu đầu, cắt ở ranh giới tiếng cho khỏi cụt giữa chữ.
function titleOf(line) { const t = clean(line, LINE); if (t.length <= TITLE) return t; const cut = t.slice(0, TITLE), at = cut.lastIndexOf(' '); return (at > 20 ? cut.slice(0, at) : cut) + '…'; }
function readTalk(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.id !== 'string' || !ID.test(d.id) || !Array.isArray(d.said) || !d.said.length || d.said.length > LINES) return null;
  const said = d.said.map(t => clean(t, LINE)); if (said.some(t => !t)) return null;
  return {id: d.id, title: clean(d.title, TITLE + 1) || titleOf(said[0]), said, at: Number.isInteger(d.at) && d.at >= 0 && d.at <= 4 ? d.at : 0, made: time(d.made), touched: time(d.touched), away: d.away === true, ideaId: typeof d.ideaId === 'string' && ID.test(d.ideaId) ? d.ideaId : ''};
}
/* storage: kho lâu dài của trình duyệt cho tài khoản thường; kho riêng của từng tab cho tài khoản xem thử, vì nhiều người dùng chung tài khoản đó trên một máy.
   Hai tab cùng mở: trước mỗi lần sửa, kho được đọc lại từ máy, nên tab này không ghi đè chuyện tab kia vừa thêm.
   Ghi không được (máy đầy, chế độ ẩn danh chặn): ok() trả false, trang phải nói rõ; từ lúc đó bản trong bộ nhớ là bản đúng cho tới khi ghi lại được. */
function open(storage, account) {
  const key = typeof account === 'string' && /^[\w-]{1,80}$/.test(account) ? KEY + account : '';
  let talks = [], notes = [], last = null, failed = !key;
  function load() {
    if (!key || failed) return;
    let raw = null; try { raw = storage.getItem(key); } catch (e) { return; }
    if (raw === last) return; last = raw; talks = []; notes = [];
    let d = null; try { d = JSON.parse(raw); } catch (e) { d = null; }
    if (!d || typeof d !== 'object' || Array.isArray(d)) return;
    const seen = new Set();
    if (Array.isArray(d.talks)) talks = d.talks.slice(0, TALKS * 2).map(readTalk).filter(t => t && !seen.has(t.id) && seen.add(t.id)).slice(0, TALKS);
    if (Array.isArray(d.notes)) notes = d.notes.slice(0, NOTES * 2).map(n => clean(n, NOTE)).filter(Boolean).slice(0, NOTES);
  }
  const save = () => { if (!key) return false; const raw = JSON.stringify({talks, notes}); try { storage.setItem(key, raw); last = raw; failed = false; } catch (e) { failed = true; } return !failed; };
  const find = id => talks.find(t => t.id === id) || null;
  const newest = (a, b) => b.touched - a.touched;
  load();
  return {
    key,
    ok: () => !failed, // lần ghi gần nhất có vào máy không (không có mã tài khoản thì không bao giờ)
    refresh: load, // tab khác vừa ghi: đọc lại
    get: find,
    list: () => talks.filter(t => !t.away).sort(newest),
    away: () => talks.filter(t => t.away).sort(newest),
    notes: () => [...notes],
    full: () => talks.length >= TALKS,
    /* Một cuộc trò chuyện chỉ được ghi lại khi người dùng đã nói câu đầu. Đủ số thì không mở thêm, cũng không tự xóa chuyện cũ: người dùng tự cất bớt hoặc xoá. */
    start(line, now) { load(); const text = clean(line, LINE); if (!text || talks.length >= TALKS) return null; const t = {id: newId(), title: titleOf(text), said: [text], at: 0, made: now, touched: now, away: false, ideaId: ''}; talks.push(t); save(); return t; },
    say(id, line, now) { load(); const t = find(id), text = clean(line, LINE); if (!t || !text || t.said.length >= LINES) return false; t.said.push(text); t.touched = now; save(); return true; },
    leg(id, at) { load(); const t = find(id); if (t && Number.isInteger(at) && at >= 0 && at <= 4 && t.at !== at) { t.at = at; save(); } },
    /* Mã ý tưởng trong cổng: trang đặt sau khi đã chuyển được sang cổng, một lần; lần sau "Mở hồ sơ" dùng lại đúng mã đó nên cổng không tạo bản thứ hai. */
    setIdea(id, ideaId) { load(); const t = find(id); if (!t || t.ideaId || typeof ideaId !== 'string' || !ID.test(ideaId)) return false; t.ideaId = ideaId; save(); return true; },
    putAway(id, away) { load(); const t = find(id); if (!t) return false; t.away = !!away; save(); return true; },
    /* Xoá hẳn chỉ cho chuyện đã cất, và không cho chuyện có hồ sơ đã gửi (sent do trang tra từ dữ liệu của cổng). */
    remove(id, sent) { load(); const t = find(id); if (!t || !t.away || sent) return false; talks = talks.filter(x => x !== t); save(); return true; },
    addNote(line) { load(); const text = clean(line, NOTE); if (!text || notes.length >= NOTES) return false; notes.unshift(text); save(); return true; },
    takeNote(k) { load(); if (!Number.isInteger(k) || k < 0 || k >= notes.length) return ''; const [text] = notes.splice(k, 1); save(); return text; },
    /* Bản trước chỉ giữ một cuộc trò chuyện trong kho tạm của tab ({user, said}): đưa nó vào danh sách một lần. */
    adopt(old, now) {
      load();
      if (!key || !old || typeof old !== 'object' || typeof old.user !== 'string' || KEY + old.user !== key || !Array.isArray(old.said) || !old.said.length || old.said.length > LINES) return null;
      const said = old.said.map(t => clean(t, LINE)); if (said.some(t => !t) || talks.length >= TALKS) return null;
      const t = {id: newId(), title: titleOf(said[0]), said, at: 0, made: now, touched: now, away: false, ideaId: ''}; talks.push(t); save(); return t;
    }
  };
}
return {open, titleOf, clean, newId, KEY, TALKS, LINES, LINE, NOTES, NOTE, ID};
})();
