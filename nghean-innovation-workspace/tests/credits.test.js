/* Sổ điểm AI: cộng hằng ngày, thứ tự dùng, hết hạn, gửi lại và nâng cấp dữ liệu cũ. Chạy: node --test tests/credits.test.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm'), {DatabaseSync} = require('node:sqlite');
const {createServer} = require('../server/server.js'), {COST, PACKAGES} = require('../server/credits.js');
const DAY = 864e5, vn = s => Date.parse(s + '+07:00'), person = email => ({name: 'Người Thử', email, password: 'song-lam-xanh', role: 'Sinh viên', org: '', consent: true});
let n = 0; const ref = () => 'ref-000' + ++n;

async function boot(t, at = '2026-12-22T09:00:00', dbFile = ':memory:') {
  const clock = {now: vn(at)}, server = createServer({dbFile, now: () => clock.now}); await new Promise(r => server.listen(0, '127.0.0.1', r));
  let open = true; const stop = () => new Promise(r => { if (!open) return r(); open = false; server.close(r); server.closeAllConnections(); }); t.after(stop);
  const base = 'http://127.0.0.1:' + server.address().port;
  const device = async (email, how = 'register') => {
    let jar = '', id;
    const send = async (url, body, method = 'POST') => { const r = await fetch(base + '/api' + url, {method, headers: {'Content-Type': 'application/json', Origin: base, Cookie: jar}, body: JSON.stringify({user: id, ...body})}), set = r.headers.get('set-cookie'); if (set) jar = set.split(';')[0]; return {status: r.status, ...await r.json()}; };
    id = (await send('/' + how, person(email))).user.id;
    return {id, send, visit: () => send('/credits/visit'), spend: (step, r = ref()) => send('/credits/spend', {step, ref: r}), topup: (amount, r = ref()) => send('/credits/topup', {amount, ref: r})};
  };
  return {clock, server, device, stop, db: server.accounts.db};
}
const lots = r => r.wallet.expiring.map(x => x.amount);

test('nhiều tab và thiết bị ghé cùng lúc chỉ được cộng một lần trong ngày', async t => {
  const {device} = await boot(t), a = await device('a@example.com'), b = await device('a@example.com', 'login');
  const all = await Promise.all([a, b, a, b, a, b, a, b].map(x => x.visit()));
  assert.equal(all.reduce((s, r) => s + r.granted, 0), 1000); assert.equal((await a.visit()).wallet.balance, 2000);
});
test('ngày tính theo giờ Việt Nam, phiên còn đăng nhập vẫn được cộng', async t => {
  const {clock, device} = await boot(t, '2026-12-22T23:59:59'), a = await device('a@example.com'); assert.equal((await a.visit()).granted, 1000);
  clock.now += 999; assert.equal((await a.visit()).granted, 0); clock.now += 1; assert.equal((await a.visit()).granted, 1000);
  clock.now = vn('2026-12-23T07:00:00'); assert.equal((await a.visit()).granted, 0, 'nửa đêm giờ quốc tế không phải ngày mới');
});
test('lô điểm hết hạn đúng 7 ngày sau lúc nhận, điểm khởi tạo và điểm nạp thì không', async t => {
  const {clock, device} = await boot(t), a = await device('a@example.com'), start = clock.now; await a.visit(); await a.topup(500); await a.spend('research');
  clock.now = start + 7 * DAY - 1; let r = await a.spend('brainstorm'); assert.equal(r.granted, 1000); assert.equal(r.wallet.balance, 1000 + 500 + 890 + 1000); assert.deepEqual(lots(r), [890, 1000]);
  clock.now++; r = await a.topup(500); assert.equal(r.wallet.balance, 3000); assert.deepEqual(lots(r), [1000]);
  assert.deepEqual(r.wallet.log.filter(l => l.kind === 'expired'), [{kind: 'expired', amount: -890, at: start + 7 * DAY}]);
  clock.now += 400 * DAY; assert.equal((await a.visit()).wallet.balance, 3000);
});
test('dùng lô sắp hết hạn trước và trừ được qua nhiều lô', async t => {
  const {clock, device} = await boot(t), a = await device('a@example.com'); await a.visit(); for (let i = 0; i < 9; i++) await a.spend('production');
  clock.now += DAY; await a.visit(); await a.spend('research'); let r = await a.spend('research');
  assert.deepEqual(lots(r), [940]); assert.equal(r.wallet.balance, 1940);
  for (let i = 0; i < 10; i++) r = await a.spend('production'); assert.deepEqual(lots(r), []); assert.equal(r.wallet.balance, 940);
});
test('hai lần dùng cùng lúc không làm số dư âm', async t => {
  const {device, db} = await boot(t), a = await device('a@example.com'), b = await device('a@example.com', 'login'); await a.visit(); db.prepare("UPDATE credit_lots SET remaining=iif(kind='start',150,0)").run();
  const r = await Promise.all([a.spend('production'), b.spend('production')]); assert.deepEqual(r.map(x => x.status).sort(), [200, 409]); assert.equal(r.find(x => x.status === 409).error, 'credits');
  db.prepare('UPDATE credit_lots SET remaining=0').run(); assert.equal((await a.spend('brainstorm')).status, 409); assert.equal((await a.topup(500)).wallet.balance, 500);
});
test('gửi lại cùng một mã không trừ hay cộng lần hai', async t => {
  const {device} = await boot(t), a = await device('a@example.com'), r1 = ref(), r2 = ref();
  await Promise.all([a.spend('plan', r1), a.spend('plan', r1)]); assert.equal((await a.spend('plan', r1)).wallet.balance, 1940);
  await a.topup(500, r2); assert.equal((await a.topup(500, r2)).wallet.balance, 2440); assert.equal((await a.spend('plan', r2)).status, 400);
});
test('máy chủ từ chối yêu cầu sai và không nhận số dư từ trình duyệt', async t => {
  const {device, db} = await boot(t), a = await device('a@example.com'), b = await device('b@example.com');
  assert.equal((await a.spend('toString')).status, 400); assert.equal((await a.spend(['plan'])).status, 400, 'tên bước phải là chuỗi'); assert.equal((await a.topup(1e6)).status, 400); assert.equal((await a.topup(-500)).status, 400); assert.equal((await a.spend('plan', 'x')).status, 400);
  assert.equal((await a.send('/credits/visit', {user: b.id})).error, 'account_changed');
  await a.send('/state', {rev: 0, state: {ideas: [], credits: 999999}}, 'PUT'); assert.equal((await a.visit()).wallet.balance, 2000);
  await a.send('/me', {password: 'song-lam-xanh'}, 'DELETE'); assert.equal(db.prepare('SELECT count(*) AS n FROM credit_log WHERE user_id=?').get(a.id).n + db.prepare('SELECT count(*) AS n FROM credit_lots WHERE user_id=?').get(a.id).n, 0);
});
test('nâng cấp cơ sở dữ liệu cũ giữ số dư và lịch sử, chỉ chuyển một lần', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-')), file = path.join(dir, 'old.db'), old = new DatabaseSync(file); let one, two; t.after(async () => { await one?.stop(); await two?.stop(); fs.rmSync(dir, {recursive: true, force: true}); });
  old.exec(`CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL, org TEXT NOT NULL DEFAULT '', lang TEXT NOT NULL DEFAULT 'vi', password TEXT NOT NULL, staff INTEGER NOT NULL DEFAULT 0, consent_at TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE states(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, rev INTEGER NOT NULL, data TEXT NOT NULL);`);
  const add = (id, data) => { old.prepare("INSERT INTO users VALUES(?,?,'Tên','Sinh viên','','vi','x',0,'','')").run(id, id + '@example.com'); if (data) old.prepare('INSERT INTO states VALUES(?,1,?)').run(id, data); };
  add('u1', JSON.stringify({ideas: [], credits: 1420, ledger: [{title: 'Phản biện ý tưởng', amount: -80, date: '22/12/2026'}, {title: 'Nạp điểm mô phỏng', amount: 500, date: '21/12/2026'}, {title: 'Điểm khởi tạo', amount: 1000, date: '20/12/2026'}]}));
  add('u2', null); add('u3', JSON.stringify({ideas: [], credits: -50, ledger: 'hỏng'})); add('u4', '{hỏng');
  const odd = ['constructor', '__proto__', {toString: 1}, null].map(title => ({title, amount: 1, date: '22/12/2026'})); odd.push({title: 'x', amount: 1, date: {toString: 1}}, {title: 'x', amount: 1e17, date: ''}, {title: 'x', amount: 5, date: '1/1/0001'});
  add('u5', JSON.stringify({ideas: [], credits: 700, ledger: odd})); add('u6', JSON.stringify({ideas: [], credits: 1e17, ledger: [null, 3]})); old.close();
  one = await boot(t, '2026-12-22T15:00:00', file); const wallet = (w, id) => w.server.accounts.credits.visit(id).wallet;
  let w = wallet(one, 'u1'); assert.equal(w.balance, 2420); assert.deepEqual(w.log.map(l => [l.kind, l.amount]), [['daily', 1000], ['research', -80], ['topup', 500], ['start', 1000]]);
  assert.deepEqual(['u2', 'u3', 'u4'].map(id => wallet(one, id).balance), [2000, 1000, 2000]); assert.deepEqual([wallet(one, 'u5').balance, wallet(one, 'u6').balance], [1700, 101000], 'điểm cũ bất thường bị đưa về trần 100.000'); one.server.accounts.credits.spend('u1', 'plan', ref()); await one.stop();
  two = await boot(t, '2026-12-22T16:00:00', file); assert.equal(wallet(two, 'u1').balance, 2360); await two.stop();
});
test('hỏi ví quá dồn dập bị chặn theo từng tài khoản và cho biết phải chờ bao lâu', async t => {
  const {device} = await boot(t), a = await device('a@example.com'), b = await device('b@example.com'), all = []; for (let i = 0; i < 61; i++) all.push((await a.visit()).status);
  assert.deepEqual([all[59], all[60]], [200, 429]); assert.equal((await b.visit()).status, 200);
});
test('giá và gói điểm trên giao diện khớp với máy chủ', () => {
  const app = fs.readFileSync(path.join(__dirname, '../dist/app.js'), 'utf8');
  assert.deepEqual({...vm.runInNewContext('(' + /const aiCost=(\{.*?\});/.exec(app)[1] + ')')}, COST); assert.ok(app.includes(JSON.stringify(PACKAGES) + '.map(n=>'));
});
