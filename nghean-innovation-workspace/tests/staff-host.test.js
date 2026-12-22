/* Trang quản trị ở địa chỉ riêng (STAFF_URL). Chạy: node --test tests/staff-host.test.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), http = require('node:http');
const {createServer} = require('../server/server.js');
const PORTAL = 'http://portal.localhost', STAFF = 'http://staff.localhost', HOUR = 36e5, DEMO = {demoEmail: 'demo@example.test', demoPassword: 'xem-thu-cong-khai'};
const password = 'song-lam-xanh', person = {name: 'Nguyễn Thị Lam', password, role: 'Giảng viên', org: '', consent: true};
const STORE = {v: 2, seq: {}, cases: [], problems: [], log: [], ops: [], experts: ['ex1', 'ex2'].map(id => ({id, role: 'expert', status: 'active', name: 'Chuyên gia ' + id, title: '', org: '', field: '', sectors: [], email: '', pause: null}))};
async function boot(t, opts = {}) {
  const clock = {now: Date.now()}, server = createServer({dbFile: ':memory:', now: () => clock.now, siteUrl: PORTAL, staffUrl: STAFF, ...DEMO, ...opts});
  await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => { server.close(); server.closeAllConnections(); });
  const raw = (method, path, {host = PORTAL.slice(7), headers = {}, body} = {}) => new Promise((done, fail) => {
    const q = http.request({host: '127.0.0.1', port: server.address().port, method, path, headers: {Host: host, ...(body && {'Content-Length': Buffer.byteLength(JSON.stringify(body))}), ...headers}}, r => { let s = ''; r.on('data', d => s += d); r.on('end', () => { let data; try { data = JSON.parse(s); } catch { } done({status: r.statusCode, headers: r.headers, text: s, data}); }); });
    q.on('error', fail); q.end(body && JSON.stringify(body));
  });
  /* Một trình duyệt: giữ cookie riêng cho từng địa chỉ như trình duyệt thật. */
  const browser = () => {
    const jars = {[PORTAL]: '', [STAFF]: ''}, b = {jars};
    b.call = async (site, method, path, body, headers = {}) => {
      const r = await raw(method, path, {host: site.slice(7), body, headers: {Cookie: jars[site], ...(method !== 'GET' && {Origin: site, 'Content-Type': 'application/json'}), ...headers}});
      const c = r.headers['set-cookie']?.[0]; if (c) jars[site] = c.split(';')[0]; return r;
    };
    b.portal = (m, p, body, h) => b.call(PORTAL, m, '/api' + p, body, h); b.staff = (m, p, body, h) => b.call(STAFF, m, '/api' + p, body, h);
    return b;
  };
  const {accounts} = server, make = async (email, name = email) => { const r = await browser().portal('POST', '/register', {...person, name, email, ...(email === DEMO.demoEmail && {password: DEMO.demoPassword})}); assert.equal(r.status, 200, r.text); return r.data.user.id; };
  const id = {}; for (const who of ['btc', 'lam', 'an']) id[who] = await make(who + '@example.com');
  id.demo = accounts.db.prepare('SELECT id FROM users WHERE email=?').get(DEMO.demoEmail)?.id || await make(DEMO.demoEmail);
  accounts.setStaff('btc@example.com', true); accounts.setStaff(DEMO.demoEmail, true);
  const into = async (who, site = STAFF, pw = who === 'demo' ? DEMO.demoPassword : password) => { const b = browser(), r = await b.call(site, 'POST', '/api/login', {email: who === 'demo' ? DEMO.demoEmail : who + '@example.com', password: pw}); b.last = r; return b; };
  const btc = await into('btc'); assert.equal(btc.last.status, 200, btc.last.text);
  assert.equal((await btc.staff('PUT', '/admin-state', {user: id.btc, rev: 0, state: STORE})).status, 200);
  const link = async (who, ex) => { const inv = (await btc.staff('POST', '/expert-invites', {user: id.btc, expert: ex})).data, b = await into(who, PORTAL), r = await b.portal('POST', '/expert-invites/accept', {user: id[who], token: inv.token}); assert.equal(r.status, 200, r.text); return {inv, b, r}; };
  return {server, clock, raw, browser, into, btc, id, link, accounts, db: accounts.db};
}
const is = (r, status, error) => assert.deepEqual([r.status, r.data?.error], [status, error]);

test('khai sai địa chỉ thì không khởi động; bỏ trống thì chạy chung một địa chỉ', async t => {
  for (const [siteUrl, staffUrl] of [['', STAFF], [PORTAL, PORTAL], [PORTAL, PORTAL + '.'], [PORTAL + '.', STAFF], ['https://a.example.com', 'https://a.example.com.'], [PORTAL, STAFF + '/'], [PORTAL, 'staff.localhost'], [PORTAL, 'http://admin.example.com'], [PORTAL, 'https://a.example.com/x']]) assert.throws(() => createServer({dbFile: ':memory:', siteUrl, staffUrl}), /SITE_URL|STAFF_URL/, siteUrl + ' ' + staffUrl);
  const server = createServer({dbFile: ':memory:', siteUrl: PORTAL, staffUrl: ''}); await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => { server.close(); server.closeAllConnections(); });
  const base = 'http://127.0.0.1:' + server.address().port, get = p => fetch(base + p, {redirect: 'manual'});
  assert.deepEqual(await (await get('/api/me')).json(), {user: null});
  for (const f of ['html', 'js', 'css']) assert.equal((await get('/staff-login.' + f)).status, 404);
  assert.match((await get('/admin.html')).headers.get('location'), /login\/admin/);
});
test('chỉ nhận hai tên máy chủ đã khai, không tin X-Forwarded-Host', async t => {
  const {raw} = await boot(t);
  for (const host of ['la.localhost', 'staff.localhost.evil.test', 'staff.localhost:81', '127.0.0.1']) for (const p of ['/', '/api/me', '/admin.html']) assert.equal((await raw('GET', p, {host})).status, 421, host + p);
  assert.equal((await raw('GET', '/healthz', {host: '127.0.0.1'})).status, 200);
  assert.equal((await raw('GET', '/api/me', {host: 'STAFF.localhost:80'})).data.apart, true);
  const forged = await raw('GET', '/api/me', {headers: {'X-Forwarded-Host': 'staff.localhost', Forwarded: 'host=staff.localhost'}}); assert.deepEqual(forged.data, {user: null, split: true});
  assert.equal((await raw('GET', '/api/admin-state', {headers: {'X-Forwarded-Host': 'staff.localhost'}})).status, 404);
});
test('tệp của từng địa chỉ', async t => {
  const {raw, btc} = await boot(t), at = async (site, p, b) => { const r = b ? await b.call(site, 'GET', p) : await raw('GET', p, {host: site.slice(7)}); return r.headers.location ? r.status + ' ' + r.headers.location : r.status; };
  for (const [p, want] of [['/', 200], ['/index.html', 200], ['/app.js', 200], ['/data.js', 200], ['/admin.html', '302 ' + STAFF + '/admin.html'], ['/admin', '302 ' + STAFF + '/admin.html'], ['/ADMIN.html', '302 ' + STAFF + '/admin.html'], ['/admin.js', 404], ['/admin-core.js', 404], ['/admin.css', 404], ['/%61dmin.js', 404], ['/x/../admin.js', 404], ['/staff-login.html', 404], ['/staff-login.js', 404], ['/staff-login.css', 404], ['/Staff-Login.html', 404]]) assert.equal(await at(PORTAL, p), want, 'cổng ' + p);
  for (const [p, want] of [['/', '302 /admin.html'], ['/admin', '302 /admin.html'], ['/index.html', '302 ' + PORTAL + '/index.html'], ['/admin.html', '302 /staff-login.html'], ['/admin.js', '302 /staff-login.html'], ['/admin-core.js', '302 /staff-login.html'], ['/admin.css', '302 /staff-login.html'], ['/staff-login.html', 200], ['/staff-login.js', 200], ['/staff-login.css', 200], ['/data.js', 200], ['/data-province.js', 200], ['/data-business.js', 200], ['/logo.js', 200], ['/app.js', 404], ['/account.js', 404], ['/i18n-en.js', 404], ['/version2/', 404], ['/version2', 404], ['/ADMIN.js', 404]]) assert.equal(await at(STAFF, p), want, 'quản trị ' + p);
  for (const p of ['/admin.html', '/admin.js', '/admin-core.js', '/admin.css']) { assert.equal(await at(STAFF, p, btc), 200); assert.notEqual(await at(PORTAL, p, btc), 200); }
});
/* Mọi đường API nhận được, theo từng địa chỉ và vai trò. 404: đóng ở địa chỉ đó. */
const BOTH = ['GET /me', 'POST /login', 'POST /logout', 'GET /demo-login'];
const PORTAL_ONLY = ['PATCH /me', 'DELETE /me', 'POST /register', 'POST /forgot', 'POST /reset', 'POST /password', 'POST /lang', 'GET /state', 'PUT /state', 'GET /my-results', 'POST /credits/visit', 'POST /credits/spend', 'POST /credits/topup', 'POST /expert-invites/check', 'POST /expert-invites/accept'];
const MANAGE = ['GET /admin-state', 'PUT /admin-state', 'GET /submissions', 'GET /expert-accounts', 'POST /expert-invites', 'POST /expert-invites/revoke', 'POST /expert-accounts/unlink'], REVIEW = ['GET /expert/state', 'POST /expert/action'];
test('danh sách API ở trên đủ mọi đường mà máy chủ có', () => {
  const code = require('node:fs').readFileSync(require('node:path').join(__dirname, '../server/server.js'), 'utf8'), used = new Set([...code.matchAll(/key === '((?:GET|PUT|POST|PATCH|DELETE) \/[^']*)'/g)].map(m => m[1]));
  const known = new Set([...BOTH, ...PORTAL_ONLY, ...MANAGE, ...REVIEW]); for (const k of used) assert.ok(known.has(k), k + ' chưa được xếp vào địa chỉ nào'); assert.ok(used.size > 15);
});
test('mọi đường API theo địa chỉ và vai trò', async t => {
  const {into, browser, link, id} = await boot(t); await link('lam', 'ex1');
  const send = (b, site, key, who) => { const [m, p] = key.split(' '); return b.call(site, m, '/api' + p, m === 'GET' ? undefined : {user: id[who], rev: 0}); };
  for (const who of ['guest', 'btc', 'lam', 'demo']) {
    const s = who === 'guest' ? browser() : await into(who), p = ['guest', 'demo'].includes(who) ? browser() : await into(who, PORTAL);
    for (const k of PORTAL_ONLY) is(await send(s, STAFF, k, who), 404, 'not_found');
    for (const k of [...MANAGE, ...REVIEW]) is(await send(p, PORTAL, k, who), 404, 'not_found');
    for (const k of MANAGE) { const r = await send(s, STAFF, k, who); if (who === 'btc') assert.ok(![401, 403].includes(r.status) && r.data.error !== 'not_found', k + r.text); else is(r, ...{guest: [401, 'signed_out'], lam: [403, 'staff_only'], demo: [403, 'demo_locked']}[who]); }
    for (const k of REVIEW) { const r = await send(s, STAFF, k, who); if (who === 'lam') assert.ok(![401, 403].includes(r.status), k + r.text); else is(r, ...{guest: [401, 'signed_out'], btc: [403, 'expert_only'], demo: [403, 'demo_locked']}[who]); }
  }
});
test('phiên của địa chỉ này không dùng được ở địa chỉ kia; cookie chỉ thuộc một địa chỉ', async t => {
  const {into, raw} = await boot(t), p = await into('btc', PORTAL), s = await into('btc'), cookie = s.last.headers['set-cookie'][0];
  assert.match(cookie, /^__Host-iw_staff=[\w-]{20,}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=43200$/); assert.doesNotMatch(cookie, /Domain/i);
  const value = c => c.split('=')[1], [pc, sc] = [p.jars[PORTAL], s.jars[STAFF]];
  for (const c of [pc, '__Host-iw_staff=' + value(pc), 'iw_session=' + value(sc)]) { is(await raw('GET', '/api/admin-state', {host: STAFF.slice(7), headers: {Cookie: c}}), 401, 'signed_out'); assert.equal((await raw('GET', '/api/me', {host: STAFF.slice(7), headers: {Cookie: c}})).data.user, null); }
  for (const c of [sc, 'iw_session=' + value(sc), '__Host-iw_staff=' + value(pc)]) { is(await raw('GET', '/api/state', {headers: {Cookie: c}}), 401, 'signed_out'); assert.equal((await raw('GET', '/api/me', {headers: {Cookie: c}})).data.user, null); }
  assert.equal((await s.staff('POST', '/logout', {})).status, 200); assert.equal((await p.portal('GET', '/me')).data.user.email, 'btc@example.com'); is(await raw('GET', '/api/admin-state', {host: STAFF.slice(7), headers: {Cookie: sc}}), 401, 'signed_out');
  const s2 = await into('btc'); await p.portal('POST', '/logout', {}); assert.equal((await s2.staff('GET', '/me')).data.user.staff, true);
});
test('Origin phải đúng địa chỉ của chính trang đó', async t => {
  const {btc, id, into} = await boot(t), p = await into('lam', PORTAL);
  for (const Origin of [PORTAL, 'https://staff.localhost', STAFF + ':81', 'null', '', 'http://evil.test']) { is(await btc.staff('PUT', '/admin-state', {user: id.btc, rev: 1, state: STORE}, {Origin}), 403, 'origin'); is(await btc.staff('POST', '/logout', {}, {Origin}), 403, 'origin'); }
  is(await p.portal('POST', '/logout', {}, {Origin: STAFF}), 403, 'origin'); is(await p.portal('POST', '/login', {email: 'lam@example.com', password}, {Origin: STAFF}), 403, 'origin');
});
test('đăng nhập ở địa chỉ quản trị: cần quyền, chỉ nói thiếu quyền khi mật khẩu đúng', async t => {
  const {into, link} = await boot(t); is((await into('an')).last, 403, 'no_access'); is((await into('an', STAFF, 'sai-mat-khau')).last, 401, 'login'); is((await into('khong-co', STAFF)).last, 401, 'login');
  assert.equal((await into('an')).jars[STAFF], ''); await link('lam', 'ex1'); const {data} = await (await into('lam')).staff('GET', '/me'); assert.equal(data.user.expert, 'ex1'); assert.equal(data.apart, true);
});
test('tài khoản xem thử chỉ dùng ở địa chỉ quản trị; cổng không lộ tài khoản khác', async t => {
  const {into, browser, raw, id, accounts} = await boot(t), g = browser();
  assert.deepEqual((await g.portal('GET', '/demo-login')).data, {}); assert.equal((await g.staff('GET', '/demo-login')).data.email, DEMO.demoEmail);
  for (const pw of [DEMO.demoPassword, 'sai-mat-khau']) is((await into('demo', PORTAL, pw)).last, 403, 'demo_moved');
  for (const who of ['btc', 'an', 'khong-co']) is((await into(who, PORTAL, 'sai-mat-khau')).last, 401, 'login');
  const d = await into('demo'); assert.equal((await d.staff('GET', '/me')).data.user.demo, true); is(await d.staff('GET', '/admin-state'), 403, 'demo_locked');
  const old = await accounts.login({email: DEMO.demoEmail, password: DEMO.demoPassword}); assert.equal((await raw('GET', '/api/me', {headers: {Cookie: 'iw_session=' + old.token}})).data.user, null, 'phiên xem thử mở ở cổng từ trước khi tách'); assert.ok(id.demo);
});
test('lời mời: nhận ở cổng, liên kết trỏ về cổng, không tự mở phiên quản trị, không có mã trong chuyển hướng', async t => {
  const {link, db, id} = await boot(t), {inv, b, r} = await link('lam', 'ex1');
  assert.equal(inv.site, PORTAL); assert.equal(r.headers.location, undefined); assert.equal(r.headers['set-cookie'], undefined); assert.equal(db.prepare('SELECT count(*) n FROM staff_sessions WHERE user_id=?').get(id.lam).n, 0);
  const go = await b.call(PORTAL, 'GET', '/admin.html?token=' + inv.token); assert.equal(go.headers.location, STAFF + '/admin.html');
});
test('phiên quản trị hết hạn sau 12 giờ và được dọn', async t => {
  const {btc, clock, into, db} = await boot(t); clock.now += 12 * HOUR - 1000; assert.equal((await btc.staff('GET', '/me')).data.user.staff, true); clock.now += 2000;
  assert.deepEqual((await btc.staff('GET', '/me')).data, {user: null, apart: true}); is(await btc.staff('GET', '/admin-state'), 401, 'signed_out');
  await into('btc'); assert.equal(db.prepare('SELECT count(*) n FROM staff_sessions').get().n, 1);
});
test('đổi, đặt lại mật khẩu và xóa tài khoản kết thúc phiên ở cả hai địa chỉ', async t => {
  const {into, id, accounts, db, clock} = await boot(t), next = 'nui-hong-linh', left = () => ['sessions', 'staff_sessions'].map(x => db.prepare('SELECT count(*) n FROM ' + x + ' WHERE user_id=?').get(id.btc).n);
  let s = await into('btc'), p = await into('btc', PORTAL), other = await into('btc', PORTAL);
  { const made = accounts.issueReset('btc@example.com'), t = made.token || made; assert.equal((await into('khong-co', PORTAL)).last.status, 401); const r = await p.portal('POST', '/reset', {token: t, password}); assert.equal(r.status, 200, r.text); assert.deepEqual(left(), [1, 0]); assert.equal((await s.staff('GET', '/me')).data.user, null); s = await into('btc'); other = await into('btc', PORTAL); }
  assert.equal((await p.portal('POST', '/password', {user: id.btc, current: password, password: next})).status, 200);
  assert.deepEqual((await s.staff('GET', '/me')).data, {user: null, apart: true}); assert.equal((await other.portal('GET', '/me')).data.user, null); assert.equal((await p.portal('GET', '/me')).data.user.id, id.btc);
  s = await into('btc', STAFF, next); assert.equal(s.last.status, 200); assert.equal(left()[1], 1); clock.now += 1000;
  // Bản mã cũ đổi mật khẩu mà không biết bảng staff_sessions.
  db.prepare('UPDATE users SET password=(SELECT password FROM users WHERE id=?) WHERE id=?').run(id.an, id.btc); assert.equal((await s.staff('GET', '/me')).data.user, null);
  s = await into('btc'); p = await into('btc', PORTAL); assert.equal((await s.staff('GET', '/me')).data.user.id, id.btc);
  { const r = await p.portal('DELETE', '/me', {user: id.btc, password}); assert.equal(r.status, 200, r.text); } assert.deepEqual(left(), [0, 0]); assert.equal((await s.staff('GET', '/me')).data.user, null);
});
test('gỡ quyền: phiên chỉ còn đọc được lý do, cấp lại quyền không làm nó sống lại, hết hạn thì dọn', async t => {
  const {into, id, link, btc, accounts, db, clock, browser} = await boot(t); await link('lam', 'ex1'); const s = await into('lam'), p = await into('lam', PORTAL), row = () => db.prepare('SELECT count(*) n FROM staff_sessions WHERE user_id=?').get(id.lam).n;
  assert.equal((await btc.staff('POST', '/expert-accounts/unlink', {user: id.btc, expert: 'ex1'})).status, 200);
  const dead = async () => {
    assert.deepEqual((await s.staff('GET', '/me')).data, {user: null, apart: true, ended: 'removed'}); assert.deepEqual((await s.staff('GET', '/me', undefined, {'X-Account': id.lam})).data.ended, 'removed');
    assert.equal((await s.staff('GET', '/me', undefined, {'X-Account': ''})).data.ended, 'removed', 'trang đăng nhập không gửi mã tài khoản');
    assert.deepEqual((await s.staff('GET', '/me', undefined, {'X-Account': id.btc})).data, {user: null, apart: true}, 'trang của người khác không nhận lý do này');
    for (const k of [...MANAGE, ...REVIEW]) { const [m, u] = k.split(' '); is(await s.staff(m, u, m === 'GET' ? undefined : {user: id.lam}), 401, 'signed_out'); }
    assert.equal((await s.call(STAFF, 'GET', '/admin.html')).headers.location, '/staff-login.html');
  };
  await dead(); assert.equal((await p.portal('GET', '/me')).data.user, null); assert.deepEqual((await browser().staff('GET', '/me')).data, {user: null, apart: true}); is((await into('lam')).last, 403, 'no_access');
  await link('lam', 'ex1'); await dead(); assert.equal((await into('lam')).last.status, 200); await dead();
  clock.now += 12 * HOUR + 1; assert.deepEqual((await s.staff('GET', '/me')).data, {user: null, apart: true}); await into('btc'); assert.equal(row(), 0);
  // Cán bộ, và quyền bị gỡ bởi bản mã cũ (không đánh dấu dòng).
  const c = await into('btc'); accounts.setStaff('btc@example.com', false); assert.equal((await c.staff('GET', '/me')).data.ended, 'removed'); accounts.setStaff('btc@example.com', true); assert.equal((await c.staff('GET', '/me')).data.user, null);
  const q = await into('btc'), qp = await into('btc', PORTAL); accounts.setStaff('btc@example.com', false); accounts.setStaff('btc@example.com', true); assert.equal((await q.staff('GET', '/me')).data.user, null, 'gỡ rồi cấp lại ngay'); assert.equal((await qp.portal('GET', '/me')).data.user, null);
});
test('quyền bị gỡ rồi cấp lại bởi bản mã cũ, không biết bảng staff_sessions: phiên trước đó không sống lại', async t => {
  const {into, id, link, db} = await boot(t), row = who => db.prepare('SELECT * FROM expert_accounts WHERE user_id=?').get(id[who]); await link('lam', 'ex1'); await link('an', 'ex2');
  const c = await into('btc'), s = await into('lam'), other = await into('an'), link1 = row('lam');
  db.prepare('UPDATE users SET staff=0 WHERE id=?').run(id.btc); db.prepare('UPDATE users SET staff=1 WHERE id=?').run(id.btc);
  db.prepare('DELETE FROM expert_accounts WHERE user_id=?').run(id.lam); db.prepare('INSERT INTO expert_accounts VALUES(?,?,?)').run(...Object.values(link1)); assert.deepEqual(row('lam'), link1);
  is(await c.staff('GET', '/admin-state'), 401, 'signed_out'); is(await s.staff('GET', '/expert/state'), 401, 'signed_out'); assert.equal((await s.staff('GET', '/me')).data.ended, 'removed');
  assert.equal((await other.staff('GET', '/expert/state')).status, 200, 'người khác không bị ảnh hưởng');
  const again = await into('btc'); db.prepare('UPDATE users SET staff=1 WHERE id=?').run(id.btc); assert.equal((await again.staff('GET', '/admin-state')).status, 200, 'cấp quyền lần nữa không kết thúc phiên');
  db.prepare('DELETE FROM users WHERE id=?').run(id.an); assert.equal(db.prepare('SELECT count(*) n FROM staff_sessions WHERE user_id=?').get(id.an).n, 0);
});
