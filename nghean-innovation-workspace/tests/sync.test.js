/* Chạy mã đồng bộ của trình duyệt (dist/account.js) với máy chủ thật. Chạy: node --test tests/sync.test.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const {createServer} = require('../server/server.js');
const code = fs.readFileSync(path.join(__dirname, '../dist/account.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms)), person = email => ({name: 'Người Thử', email, password: 'song-lam-xanh', role: 'Sinh viên', org: '', consent: true});

async function boot(t) {
  const server = createServer({dbFile: ':memory:'}); await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  // Một "trình duyệt": giữ localStorage và cookie, mỗi lần open() là một lần tải trang.
  return () => {
    const store = new Map(), net = {down: false, delay: () => 0}; let jar = '';
    const localStorage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: k => void store.delete(k)};
    async function fetchIt(url, o = {}) {
      const key = (o.method || 'GET') + ' ' + url; await sleep(net.delay(key, 'before')); if (net.down) throw new Error('offline');
      const r = await fetch(base + url, {...o, headers: {...o.headers, Cookie: jar, Origin: base}}), text = await r.text();
      const set = r.headers.get('set-cookie'); if (set) jar = set.split(';')[0];
      await sleep(net.delay(key, 'after')); return {ok: r.ok, json: async () => JSON.parse(text)};
    }
    async function open() {
      const noop = () => {}, page = vm.createContext({localStorage, sessionStorage: {getItem: () => null, setItem: noop, removeItem: noop}, fetch: fetchIt, AbortSignal, structuredClone, console, setTimeout: (f, ms) => setTimeout(f, ms).unref(), clearTimeout,
        addEventListener: noop, document: {addEventListener: noop, activeElement: null, hidden: false}, location: {hash: '', reload: noop}, $: () => ({contains: () => false}), T: s => s, LANG: 'vi', render: noop, refreshChrome: noop, notify: noop, notifyLater: noop, fmt: String, uid: () => Math.random().toString(36).slice(2, 12), go: noop, closeModal: noop, modal: '', btn: () => '', escapeHTML: s => s});
      vm.runInContext('var showModal=h=>{modal=h};' + code + `;var freshState=()=>({credits:1000,ideas:[],customChallenges:[],bookmarks:[],selected:null,notifs:[],profile:{}});var state={...freshState(),...readStore(STATE_KEY)};
        var save=()=>{if(!storeState())return;scheduleSync()};var edit=(id,o)=>{let i=state.ideas.find(x=>x.id===id);if(!i){i={id};state.ideas.unshift(i)}Object.assign(i,o,{mtime:Date.now()});state.selected=id;save()}`, page);
      return page;
    }
    return {store, net, open, run: (page, js) => vm.runInContext(js, page)};
  };
}
const signUp = (b, page, email) => b.run(page, `(async()=>useAccount((await api('POST','/register',${JSON.stringify(person(email))})).user))()`);
const signIn = (b, page, email) => b.run(page, `(async()=>useAccount((await api('POST','/login',${JSON.stringify(person(email))})).user))()`);
const idea = (b, page, id) => b.run(page, `JSON.stringify(state.ideas.find(x=>x.id==='${id}')||null)`).replace(/^null$/, '{}');
const field = (b, page, id, k) => JSON.parse(idea(b, page, id))[k];

test('nội dung gõ khi máy chủ mất kết nối vẫn còn sau khi kết nối lại', async t => {
  const b = (await boot(t))(); let p = await b.open(); await signUp(b, p, 'a@example.com'); b.run(p, `edit('x',{title:'A'})`); await b.run(p, 'pushState()');
  b.net.down = true; p = await b.open(); await b.run(p, 'startAccounts()'); b.run(p, `edit('x',{problem:'gõ lúc mất mạng'})`);
  b.net.down = false; p = await b.open(); await b.run(p, 'startAccounts()'); assert.equal(field(b, p, 'x', 'problem'), 'gõ lúc mất mạng');
});
test('nội dung gõ trong lúc trang đang khởi động không bị ghi đè', async t => {
  const b = (await boot(t))(); let p = await b.open(); await signUp(b, p, 'a@example.com'); b.run(p, `edit('x',{title:'A'})`); await b.run(p, 'pushState()');
  b.net.delay = (k, when) => k === 'GET /api/state' && when === 'after' ? 150 : 0; p = await b.open(); const ready = b.run(p, 'startAccounts()'); await sleep(80); b.run(p, `edit('x',{problem:'gõ sớm'})`); await ready;
  assert.equal(field(b, p, 'x', 'problem'), 'gõ sớm');
});
test('hai thiết bị sửa hai ô khác nhau thì giữ được cả hai', async t => {
  const make = await boot(t), a = make(), b = make(), pa = await a.open(), pb = await b.open(); await signUp(a, pa, 'a@example.com'); a.run(pa, `edit('x',{title:'Gốc'})`); await a.run(pa, 'pushState()'); await signIn(b, pb, 'a@example.com');
  b.run(pb, `edit('x',{problem:'từ điện thoại'})`); await b.run(pb, 'pushState()'); await sleep(5); a.run(pa, `edit('x',{title:'từ máy tính'})`); await a.run(pa, 'pushState()');
  assert.deepEqual([field(a, pa, 'x', 'title'), field(a, pa, 'x', 'problem')], ['từ máy tính', 'từ điện thoại']);
  await b.run(pb, 'pullState()'); assert.equal(field(b, pb, 'x', 'title'), 'từ máy tính');
});
test('sửa trong lúc đang lưu thì vẫn được lưu tiếp', async t => {
  const b = (await boot(t))(); let p = await b.open(); await signUp(b, p, 'a@example.com'); b.net.delay = k => k === 'PUT /api/state' ? 60 : 0;
  b.run(p, `edit('x',{title:'một'})`); const saving = b.run(p, 'pushState()'); await sleep(30); b.run(p, `edit('x',{title:'một hai'})`); await saving; assert.equal(b.run(p, 'isDirty()'), false);
  p = await b.open(); await b.run(p, 'startAccounts()'); assert.equal(field(b, p, 'x', 'title'), 'một hai');
});
test('bản nháp của khách vẫn là ý tưởng đang mở sau khi đăng nhập', async t => {
  const make = await boot(t), a = make(), b = make(), pa = await a.open(), pb = await b.open(); await signUp(a, pa, 'a@example.com'); a.run(pa, `edit('cu',{title:'Cũ'})`); await a.run(pa, 'pushState()');
  b.run(pb, `edit('nhap',{title:'Nháp'})`); await signIn(b, pb, 'a@example.com'); assert.equal(b.run(pb, 'state.selected'), 'nhap'); assert.equal(b.run(pb, 'state.ideas.length'), 2);
});
test('phần chưa lưu của hai người dùng chung máy không đè nhau', async t => {
  const b = (await boot(t))(); let p = await b.open();
  for (const [mail, id] of [['a@example.com', 'cua-a'], ['b@example.com', 'cua-b']]) { await signUp(b, p, mail); b.net.down = true; b.run(p, `edit('${id}',{title:'${id}'})`); b.run(p, 'dropAccount()'); b.net.down = false; assert.equal(b.run(p, 'state.ideas.length'), 0); }
  await signIn(b, p, 'a@example.com'); assert.equal(b.run(p, 'state.ideas.map(x=>x.id).join()'), 'cua-a');
  b.run(p, 'dropAccount()'); await signIn(b, p, 'b@example.com'); assert.equal(b.run(p, 'state.ideas.map(x=>x.id).join()'), 'cua-b');
});
test('bỏ lưu bài viết không bị thiết bị khác khôi phục', async t => {
  const make = await boot(t), a = make(), b = make(), pa = await a.open(), pb = await b.open(); await signUp(a, pa, 'a@example.com'); a.run(pa, `state.bookmarks=['k1','k2'];save()`); await a.run(pa, 'pushState()'); await signIn(b, pb, 'a@example.com');
  a.run(pa, `state.bookmarks=['k2'];save()`); b.run(pb, `state.bookmarks.push('k3');save()`); await b.run(pb, 'pushState()'); await a.run(pa, 'pushState()'); assert.equal(a.run(pa, 'state.bookmarks.slice().sort().join()'), 'k2,k3');
});
test('dữ liệu quá lớn: báo đúng lý do và vẫn đăng xuất được', async t => {
  const b = (await boot(t))(), p = await b.open(); await signUp(b, p, 'a@example.com'); b.run(p, `edit('x',{problem:'a'.repeat(1100000)})`); await b.run(p, 'logout()');
  assert.match(b.run(p, 'modal'), /Dữ liệu quá lớn/); assert.ok(b.run(p, 'account')); await b.run(p, `endSession('')`); assert.equal(b.run(p, 'account'), null); assert.equal(b.store.has('innovationworks-na-v1'), false);
});
test('hai tab trên cùng trình duyệt không làm mất chữ của nhau', async t => {
  const b = (await boot(t))(), one = await b.open(); await signUp(b, one, 'a@example.com'); b.run(one, `edit('x',{title:'Gốc',problem:'cũ'})`); await b.run(one, 'pushState()');
  const two = await b.open(); await b.run(two, 'startAccounts()'); b.run(two, `edit('x',{problem:'mới từ tab hai'})`); await b.run(two, 'pushState()');
  await b.run(one, 'pullState()'); assert.equal(field(b, one, 'x', 'problem'), 'mới từ tab hai'); b.run(one, `edit('x',{title:'mới từ tab một'})`); await b.run(one, 'pushState()');
  const three = await b.open(); await b.run(three, 'startAccounts()'); assert.deepEqual([field(b, three, 'x', 'title'), field(b, three, 'x', 'problem')], ['mới từ tab một', 'mới từ tab hai']);
});
test('sửa xen kẽ ngẫu nhiên giữa hai tab và một máy khác: không ô nào mất', async t => {
  const make = await boot(t), b = make(), c = make(), one = await b.open(); await signUp(b, one, 'a@example.com'); b.run(one, `edit('x',{title:'Gốc'})`); await b.run(one, 'pushState()');
  const two = await b.open(); await b.run(two, 'startAccounts()'); const far = await c.open(); await signIn(c, far, 'a@example.com');
  const sides = [[b, one, 'title'], [b, two, 'problem'], [c, far, 'users']], last = {}; let seed = 7; const rnd = n => (seed = seed * 1103515245 + 12345 & 0x7fffffff) % 997 % n;
  for (let i = 0; i < 60; i++) { const [who, page, key] = sides[rnd(3)], act = rnd(4); if (act < 2) { last[key] = key + i; who.run(page, `edit('x',{${key}:'${key + i}'})`); } else if (act === 2) await who.run(page, 'pushState()'); else await who.run(page, 'pulledAt=0;pullState()'); }
  for (const [who, page] of [...sides, ...sides]) await who.run(page, 'pushState()'); const d = make(), fresh = await d.open(); await signIn(d, fresh, 'a@example.com');
  for (const [k, v] of Object.entries(last)) assert.equal(field(d, fresh, 'x', k), v, k);
});
test('đăng xuất khi đang lưu không để lại dữ liệu trên máy', async t => {
  const b = (await boot(t))(), p = await b.open(); await signUp(b, p, 'a@example.com'); b.net.delay = (k, w) => k === 'PUT /api/state' && w === 'after' ? 80 : 0;
  b.run(p, `edit('x',{title:'riêng'})`); const saving = b.run(p, 'pushState()'); await sleep(20); b.run(p, 'dropAccount()'); await saving; assert.equal(b.store.has('iw-base'), false); assert.equal(b.store.has('iw-sync'), false);
});
test('mất mạng sau khi máy chủ đã trừ điểm: bấm lại không bị trừ lần hai', async t => {
  const b = (await boot(t))(), p = await b.open(); await signUp(b, p, 'a@example.com'); await b.run(p, 'visitWallet(true)'); assert.equal(b.run(p, 'wallet.balance'), 2000);
  b.run(p, `var real=fetch,lost=1;fetch=async(...a)=>{const r=await real(...a);if(lost&&a[0].endsWith('/spend')){lost=0;throw new Error('offline')}return r}`);
  await assert.rejects(b.run(p, `creditOnce('spend','x:plan',{step:'plan'})`), {code: 'offline'}); await b.run(p, `creditOnce('spend','x:plan',{step:'plan'})`); assert.equal(b.run(p, 'wallet.balance'), 1940);
  await b.run(p, `creditOnce('spend','x:plan',{step:'plan'})`); assert.equal(b.run(p, 'wallet.balance'), 1880);
});
test('không mở được ví thì báo lỗi, gọi lại được; mã giao dịch giữ qua lỗi quá tải', async t => {
  const b = (await boot(t))(), p = await b.open(); await signUp(b, p, 'a@example.com'); await b.run(p, 'visitWallet(true)');
  b.net.down = true; await b.run(p, 'visitWallet(true)'); assert.equal(b.run(p, 'walletError'), 'offline'); b.net.down = false; await b.run(p, 'visitWallet()'); assert.equal(b.run(p, 'walletError'), '');
  b.run(p, `var real=api,codes=['too_many','busy','server'];api=async(...a)=>{const r=await real(...a);if(a[1].endsWith('/spend')&&codes.length)throw {code:codes.pop()};return r}`);
  for (let i = 0; i < 3; i++) await assert.rejects(b.run(p, `creditOnce('spend','x:plan',{step:'plan'})`)); await b.run(p, `creditOnce('spend','x:plan',{step:'plan'})`); assert.equal(b.run(p, 'wallet.balance'), 1940);
});
