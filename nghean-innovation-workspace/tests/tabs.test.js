/* Nhiều tab trên cùng trình duyệt, có sự kiện storage, tải lại và đóng trang thật. Chạy: node --test tests/tabs.test.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const {createServer} = require('../server/server.js');
const read = f => fs.readFileSync(path.join(__dirname, '../dist', f), 'utf8'), code = read('account.js'), save = /^function save\(\).*$/m.exec(read('app.js'))[0];
const sleep = ms => new Promise(r => setTimeout(r, ms)), person = email => ({name: 'Người ' + email[0], email, password: 'song-lam-xanh', role: 'Sinh viên', org: '', consent: true});

async function boot(t, opts) {
  const server = createServer({dbFile: ':memory:', ...opts}); await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => { server.close(); server.closeAllConnections(); });
  const base = 'http://127.0.0.1:' + server.address().port, db = server.accounts.db;
  const browser = () => {
    const B = {store: new Map(), tabs: new Set(), down: false, fail: () => false, lose: () => false, hang: () => false, wait: null, jar: ''};
    const changed = (from, key, oldValue, newValue) => { if (oldValue !== newValue) for (const x of B.tabs) if (x !== from) setTimeout(() => { if (B.tabs.has(x)) x.fire('storage', {key, oldValue, newValue}); }, 2); };
    B.open = async () => {
      const tab = {reloads: 0}, noop = () => {};
      const load = () => {
        const me = tab.page = {}, on = {}, alive = () => B.tabs.has(tab) && tab.page === me, add = (type, f) => (on[type] ??= []).push(f);
        tab.fire = (type, e = {}) => { for (const f of on[type] || []) f(e); };
        const localStorage = {getItem: k => B.store.get(k) ?? null, setItem: (k, v) => { const old = B.store.get(k) ?? null; B.store.set(k, String(v)); changed(tab, k, old, String(v)); }, removeItem: k => { const old = B.store.get(k) ?? null; B.store.delete(k); changed(tab, k, old, null); }};
        const fetchIt = async (url, o = {}) => {
          if (B.down || B.fail((o.method || 'GET') + ' ' + url)) throw new Error('offline');
          if (B.hang((o.method || 'GET') + ' ' + url)) return new Promise((_, no) => o.signal?.addEventListener('abort', () => no(o.signal.reason)));
          const r = await fetch(base + url, {method: o.method, body: o.body, headers: {...o.headers, Cookie: B.jar, Origin: base}}), text = await r.text(), set = r.headers.get('set-cookie'); if (set) B.jar = set.split(';')[0];
          if (B.lose((o.method || 'GET') + ' ' + url)) throw new Error('offline'); // máy chủ đã làm xong nhưng phản hồi không về tới nơi
          return alive() ? {ok: r.ok, headers: r.headers, json: async () => JSON.parse(text)} : new Promise(noop);
        };
        tab.ctx = vm.createContext({localStorage, sessionStorage: {getItem: () => null, setItem: noop, removeItem: noop}, fetch: fetchIt, AbortSignal: {timeout: ms => AbortSignal.timeout(B.wait ?? ms)}, structuredClone, console, setTimeout: (f, ms) => setTimeout(() => alive() && f(), ms).unref(), clearTimeout, addEventListener: add, document: {addEventListener: add, activeElement: null, hidden: false},
          location: {hash: '', reload: () => { if (alive()) { tab.reloads++; tab.fire('pagehide'); load(); tab.run('startAccounts()'); } }}, $: () => ({contains: () => false}), T: s => s, LANG: 'vi', render: noop, refreshChrome: noop, notify: noop, notifyLater: noop, fmt: String, uid: () => Math.random().toString(36).slice(2, 12), go: noop, closeModal: noop, showModal: noop, btn: () => '', escapeHTML: s => s});
        vm.runInContext(code + `;var freshState=()=>({credits:1000,ideas:[],customChallenges:[],bookmarks:[],selected:null,notifs:[],profile:{}});var state={...freshState(),...readStore(STATE_KEY)};${save}
          var edit=(id,o)=>{let i=state.ideas.find(x=>x.id===id);if(!i){i={id};state.ideas.unshift(i)}Object.assign(i,o,{mtime:Date.now()});state.selected=id;save()}`, tab.ctx);
      };
      tab.run = js => vm.runInContext(js, tab.ctx); tab.field = k => tab.run(`(state.ideas.find(x=>x.id==='x')||{}).${k}`);
      tab.close = () => { tab.fire('pagehide'); B.tabs.delete(tab); };
      B.tabs.add(tab); load(); await tab.run('startAccounts()'); return tab;
    };
    return B;
  };
  const saved = email => JSON.parse(db.prepare('SELECT s.data FROM states s JOIN users u ON u.id=s.user_id WHERE email=?').get(email).data).ideas;
  return {browser, server, saved, user: email => ({...db.prepare('SELECT name,org FROM users WHERE email=?').get(email)})};
}
const enter = (tab, email, how = 'register') => tab.run(`(async()=>useAccount((await api('POST','/${how}',${JSON.stringify(person(email))})).user))()`);
async function withA(w) { const B = w.browser(), one = await B.open(); await enter(one, 'a@example.com'); one.run(`edit('x',{title:'Của A',problem:'P'})`); await one.run('pushState()'); return {B, one}; }

test('tab mở lúc mất mạng không đưa ý tưởng của người trước vào tài khoản người sau', async t => {
  const w = await boot(t), {B, one} = await withA(w); B.down = true; const stale = await B.open(); B.down = false; assert.equal(stale.field('title'), 'Của A');
  await one.run(`api('POST','/logout',{})`); one.run('dropAccount()'); stale.run(`state.selected='x';save()`); assert.equal(B.store.has('innovationworks-na-v1'), false, 'không ghi trước khi tải lại');
  await sleep(40); assert.ok(stale.reloads >= 1); assert.equal(stale.field('title'), undefined); await enter(one, 'b@example.com'); await sleep(60); assert.deepEqual(w.saved('b@example.com'), []);
});
test('cookie đã đổi sang người khác: lưu hồ sơ ở tab cũ không ghi đè người đó', async t => {
  const w = await boot(t), other = await w.browser().open(); await enter(other, 'b@example.com'); other.run(`edit('b',{title:'Của B'})`); await other.run('pushState()');
  const {B, one} = await withA(w), two = await B.open(), token = w.server.accounts.issueReset('b@example.com'), jar = B.jar; B.fail = k => k === 'GET /api/state';
  const reset = one.run(`accountForms['reset-form']({password:'mat-khau-moi-1',again:'mat-khau-moi-1'},{dataset:{token:'${token}'}})`).catch(() => {}); for (let i = 0; B.jar === jar && i < 500; i++) await sleep(20); // băm mật khẩu có thể lâu khi máy bận
  assert.notEqual(B.jar, jar); await Promise.race([reset, sleep(300)]); B.fail = () => false;
  await assert.rejects(two.run(`accountForms['account-form']({name:'Tên của A',role:'Sinh viên',org:'Đơn vị A'})`), {code: 'account_changed'});
  assert.deepEqual(w.user('b@example.com'), {name: 'Người b', org: ''}); assert.deepEqual(w.saved('b@example.com').map(i => i.title), ['Của B']);
});
test('cùng sửa một ô: lần sửa sau thắng dù ý tưởng còn được sửa ở ô khác', async t => {
  const w = await boot(t), {one} = await withA(w), far = await w.browser().open(); await enter(far, 'a@example.com', 'login');
  await one.run('pulledAt=0;pullState()'); one.run(`edit('x',{title:'cũ hơn'})`); await sleep(5); far.run(`edit('x',{title:'mới hơn'})`); await far.run('pushState()'); await sleep(5); one.run(`edit('x',{users:'u'})`); await one.run('pushState()');
  const x = w.saved('a@example.com')[0]; assert.deepEqual([x.title, x.users], ['mới hơn', 'u']);
});

/* ---------- Điểm AI ---------- */
const plans = (w, kind = 'plan') => w.server.accounts.db.prepare('SELECT count(*) AS n FROM credit_log WHERE kind=?').get(kind).n, spend = tab => tab.run(`creditOnce('spend','x:plan',{step:'plan'})`);
test('mất phản hồi rồi hết phiên: đăng nhập lại và bấm lại không bị trừ lần hai', async t => {
  const w = await boot(t), {B, one} = await withA(w); B.lose = k => k === 'POST /api/credits/spend'; await assert.rejects(spend(one), {code: 'offline'}); assert.equal(plans(w), 1);
  B.lose = () => false; w.server.accounts.db.exec('DELETE FROM sessions'); await assert.rejects(spend(one), {code: 'signed_out'});
  await enter(one, 'a@example.com', 'login'); await spend(one); assert.equal(plans(w), 1); await spend(one); assert.equal(plans(w), 2, 'lần bấm mới sau khi xong thì tính bình thường');
});
test('máy chủ không trả lời: báo mất mạng thay vì chờ mãi, bấm lại vẫn dùng mã cũ', async t => {
  const w = await boot(t), {B, one} = await withA(w); B.lose = k => k === 'POST /api/credits/spend'; await spend(one).catch(() => {}); B.lose = () => false;
  B.wait = 40; B.hang = k => k === 'POST /api/credits/spend'; const code = await Promise.race([spend(one).catch(e => e.code), sleep(1500).then(() => 'treo')]); assert.equal(code, 'offline');
  B.wait = null; B.hang = () => false; await spend(one); assert.equal(plans(w), 1);
});
test('phản hồi điểm về sau khi đăng xuất không tải lại trang', async t => {
  const w = await boot(t), {B, one} = await withA(w), was = one.reloads; await one.run('visitWallet(true)');
  const late = one.run('visitWallet(true)'); one.run('dropAccount()'); await late; await sleep(20); assert.equal(one.reloads, was);
  await enter(one, 'a@example.com', 'login'); B.jar = ''; const denied = one.run('visitWallet(true)'); one.run('dropAccount()'); await denied; await sleep(20); assert.equal(one.reloads, was);
});
test('kết quả của ban tổ chức chỉ hiện cho đúng tài khoản và mất khi đăng xuất', async t => {
  const w = await boot(t), {B, one} = await withA(w), id = one.run('account.id'), admin = w.server.accounts.admin;
  admin.save({rev: 0, state: {v: 2, cases: [{id: 'c', userId: id, ideaId: 'x', code: 'HS-1', status: 'review'}], problems: [], log: []}}, {id: 'cb', name: 'Cán bộ'});
  one.run('pulledAt=0'); one.fire('focus'); await sleep(150); assert.equal(one.run('results.cases[0].code'), 'HS-1');
  await one.run(`api('POST','/logout',{})`); one.run('dropAccount()'); assert.equal(one.run('JSON.stringify(results)'), '{}');
  await enter(one, 'b@example.com'); await sleep(150); assert.equal(one.run('results.cases.length'), 0);
});
const demo = {demoEmail: 'a@example.com', demoPassword: 'song-lam-xanh'}, titles = tab => JSON.parse(tab.run('JSON.stringify(state.ideas.map(i=>i.title).sort())')), quiet = tab => tab.run('var asked=0,closeModal=()=>{},go=()=>{},showModal=()=>{asked++}');
test('tài khoản xem thử: không gửi dữ liệu lên máy chủ, đăng xuất không báo chưa lưu, nháp trở lại là của khách', async t => {
  const w = await boot(t, demo), B = w.browser(), one = await B.open(); let sent = 0; B.fail = x => { sent += x === 'PUT /api/state'; return false; };
  one.run(`edit('k',{title:'Nháp của khách'})`); await enter(one, 'a@example.com'); assert.deepEqual(titles(one), ['Nháp của khách']); assert.equal(one.run('state.profile.name'), 'Người a');
  one.run(`edit('x',{title:'Nháp lúc xem thử'})`); await one.run('pushState()'); one.fire('pagehide'); assert.equal(sent, 0);
  quiet(one); await one.run('logout()'); assert.deepEqual([one.run('asked'), one.run('account'), one.run('state.profile.name')], [0, null, undefined]); assert.deepEqual(titles(one), ['Nháp của khách', 'Nháp lúc xem thử']);
  await enter(one, 'b@example.com'); assert.deepEqual(w.saved('b@example.com').map(i => i.title).sort(), ['Nháp của khách', 'Nháp lúc xem thử']);
});
test('tài khoản xem thử: chuyển thẳng sang tài khoản riêng hoặc hết phiên vẫn không mất nháp; không lấy dữ liệu cũ hay nháp của tài khoản khác', async t => {
  const w = await boot(t, demo), B = w.browser(), one = await B.open(); await enter(one, 'c@example.com'); one.run(`edit('c',{title:'Của C'})`); B.fail = x => x === 'PUT /api/state'; await one.run('pushState()');
  await enter(one, 'a@example.com'); assert.deepEqual(titles(one), [], 'nháp chưa lưu của C không hiện ở tài khoản xem thử'); B.fail = () => false;
  const {id} = w.server.accounts.db.prepare("SELECT id FROM users WHERE email='a@example.com'").get(); w.server.accounts.saveState({id}, {user: id, rev: 0, state: {ideas: [{id: 'cu', title: 'Dữ liệu cũ của tài khoản xem thử'}]}});
  one.run(`edit('k',{title:'Nháp'})`); const two = await B.open(); assert.deepEqual(titles(two), ['Nháp']);
  w.server.accounts.db.exec('DELETE FROM sessions'); const three = await B.open(); assert.deepEqual([three.run('account'), titles(three)], [null, ['Nháp']]);
  await enter(three, 'a@example.com', 'login'); await enter(three, 'b@example.com'); assert.deepEqual(w.saved('b@example.com').map(i => i.title), ['Nháp']);
  await enter(three, 'c@example.com', 'login'); assert.deepEqual(w.saved('c@example.com').map(i => i.title), ['Của C']);
});
