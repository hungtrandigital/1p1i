/* Kiểm thử tài khoản qua HTTP. Chạy: node --test tests/accounts.test.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), {request} = require('node:http');
const {createServer} = require('../server/server.js');
const person = {name: 'Nguyễn Thị Lam', email: 'lam@example.com', password: 'song-lam-xanh', role: 'Sinh viên', org: 'Đại học Vinh', lang: 'vi', consent: true};

async function boot(t, opts = {}) {
  const server = createServer({dbFile: ':memory:', ...opts});
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const client = () => {
    let jar = '';
    return async (method, url, body, headers = {}) => {
      const r = await fetch(base + url, {method, redirect: 'manual', headers: {...(body !== undefined ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(jar ? {Cookie: jar} : {}), ...headers}, body: body === undefined ? undefined : JSON.stringify(body)});
      const set = r.headers.get('set-cookie'); if (set) jar = set.split(';')[0];
      const text = await r.text(); let data = text; try { data = JSON.parse(text); } catch { }
      return {status: r.status, data, set, headers: r.headers};
    };
  };
  return {server, base, client};
}

test('đăng ký, đăng xuất, đăng nhập', async t => {
  const {client, server} = await boot(t), c = client();
  const r = await c('POST', '/api/register', person);
  assert.equal(r.status, 200); assert.match(r.set, /HttpOnly; SameSite=Lax/); assert.equal(r.data.user.password, undefined);
  assert.ok(!JSON.stringify(server.accounts.db.prepare('SELECT * FROM users').all()).includes(person.password));
  assert.equal((await c('GET', '/api/me')).data.user.email, person.email);
  await c('POST', '/api/logout', {});
  assert.equal((await c('GET', '/api/me')).data.user, null);
  assert.equal((await c('POST', '/api/login', {email: ' LAM@example.com ', password: person.password})).status, 200);
});

test('từ chối thông tin không hợp lệ', async t => {
  const {client} = await boot(t), c = client();
  for (const [over, code] of [[{email: 'abc'}, 'email'], [{name: ' '}, 'name'], [{password: 'ngan'}, 'password_length'], [{password: '12345678'}, 'password_weak'], [{consent: false}, 'consent'], [{role: 'admin'}, 'role']])
    assert.equal((await c('POST', '/api/register', {...person, ...over})).data.error, code);
  await c('POST', '/api/register', {...person, staff: true});
  assert.equal((await c('GET', '/api/me')).data.user.staff, false);
  assert.equal((await client()('POST', '/api/register', person)).data.error, 'email_taken');
});

test('sai mật khẩu và email lạ trả cùng một lỗi, thử quá nhiều bị chặn', async t => {
  const {client} = await boot(t), c = client(); await c('POST', '/api/register', person);
  const a = await client()('POST', '/api/login', {email: person.email, password: 'sai-mat-khau'}), b = await client()('POST', '/api/login', {email: 'la@example.com', password: 'sai-mat-khau'});
  assert.deepEqual([a.status, a.data], [b.status, b.data]);
  let last; for (let i = 0; i < 10; i++) last = await client()('POST', '/api/login', {email: person.email, password: 'sai'});
  assert.equal(last.status, 429);
});

test('chặn yêu cầu từ trang khác và nội dung không phải JSON', async t => {
  const {client} = await boot(t), c = client();
  assert.equal((await c('POST', '/api/register', person, {Origin: 'https://evil.example'})).status, 403);
  assert.equal((await c('POST', '/api/register', person, {'Content-Type': 'text/plain'})).status, 415);
});

test('dữ liệu theo tài khoản, không lẫn người dùng và không ghi đè bản mới hơn', async t => {
  const {client} = await boot(t), a = client(), a2 = client(), b = client();
  const {user} = (await a('POST', '/api/register', person)).data; await a2('POST', '/api/login', person);
  await b('POST', '/api/register', {...person, email: 'khac@example.com'});
  assert.equal((await a('PUT', '/api/state', {user: user.id, rev: 0, state: {ideas: [{id: 'x'}]}})).data.rev, 1);
  assert.equal((await a2('GET', '/api/state')).data.state.ideas[0].id, 'x');
  assert.equal((await b('GET', '/api/state')).data.state, null);
  assert.equal((await a2('PUT', '/api/state', {user: user.id, rev: 0, state: {ideas: []}})).data.error, 'state_conflict');
  assert.equal((await b('PUT', '/api/state', {user: user.id, rev: 1, state: {ideas: []}})).data.error, 'account_changed');
  assert.equal((await client()('GET', '/api/state')).status, 401);
});

test('đổi mật khẩu đăng xuất thiết bị khác, liên kết đặt lại chỉ dùng một lần', async t => {
  const {client, server} = await boot(t), a = client(), other = client();
  const uid = (await a('POST', '/api/register', person)).data.user.id; await other('POST', '/api/login', person);
  assert.equal((await a('POST', '/api/password', {user: uid, current: 'sai', password: 'mat-khau-moi'})).data.error, 'password_wrong');
  assert.equal((await a('POST', '/api/password', {user: uid, current: person.password, password: 'mat-khau-moi'})).status, 200);
  assert.ok((await a('GET', '/api/me')).data.user); assert.equal((await other('GET', '/api/me')).data.user, null);
  assert.deepEqual((await other('POST', '/api/forgot', {email: 'khong-co@example.com'})).data, (await other('POST', '/api/forgot', {email: person.email})).data);
  assert.equal(server.accounts.pendingResets().length, 1);
  const token = server.accounts.issueReset(person.email);
  assert.equal((await other('POST', '/api/reset', {token, password: 'ngan'})).data.error, 'password_length');
  assert.equal((await other('POST', '/api/reset', {token, password: 'dat-lai-roi'})).status, 200);
  assert.equal((await client()('POST', '/api/reset', {token, password: 'lan-thu-hai'})).data.error, 'reset_link');
  assert.equal((await a('GET', '/api/me')).data.user, null);
});

test('xóa tài khoản xóa luôn dữ liệu', async t => {
  const {client, server} = await boot(t), a = client(), {user} = (await a('POST', '/api/register', person)).data;
  await a('PUT', '/api/state', {user: user.id, rev: 0, state: {ideas: []}});
  assert.equal((await a('DELETE', '/api/me', {user: user.id, password: 'sai'})).status, 403);
  assert.equal((await a('DELETE', '/api/me', {user: user.id, password: person.password})).status, 200);
  for (const x of ['users', 'sessions', 'states']) assert.equal(server.accounts.db.prepare('SELECT count(*) n FROM ' + x).get().n, 0);
});

test('trang quản trị chỉ mở cho tài khoản được cấp quyền, không đọc được file ngoài dist', async t => {
  const {client, server, base} = await boot(t), a = client(); await a('POST', '/api/register', person);
  for (const p of ['/admin.html', '/admin.js', '/ADMIN.html', '/x/../admin.html', '/%61dmin.html']) assert.notEqual((await a('GET', p)).status, 200, p);
  server.accounts.setStaff(person.email, true);
  assert.equal((await a('GET', '/admin.html')).status, 200);
  assert.equal((await a('GET', '/')).status, 200);
  for (const p of ['/../server/server.js', '/..%2fserver%2fserver.js', '/..%5cserver%5cserver.js', '/%00', '/%']) {
    const code = await new Promise(r => request(base, {path: p}, x => { x.resume(); r(x.statusCode); }).end());
    assert.equal(code, 404, p);
  }
});
test('giới hạn đăng nhập không né được bằng ký tự thừa hay đổi địa chỉ IPv6', async t => {
  const {client} = await boot(t, {trustProxy: true}), c = client(); await c('POST', '/api/register', person);
  const tryLogin = (email, ip) => c('POST', '/api/login', {email, password: 'sai-mat-khau'}, {'CF-Connecting-IP': ip}); let last;
  for (let i = 0; i < 11; i++) last = await tryLogin('\u0001'.repeat(i) + person.email, '2001:db8:1:2::' + (i + 1).toString(16)); assert.equal(last.status, 429);
  assert.equal((await tryLogin(person.email, '2001:db8:1:3::1')).status, 401);
});
test('từ chối bớt khi quá nhiều yêu cầu băm mật khẩu cùng lúc', async t => {
  const {client} = await boot(t, {trustProxy: true}), c = client();
  const all = await Promise.all(Array.from({length: 90}, (_, i) => c('POST', '/api/login', {email: 'x' + i + '@example.com', password: 'sai-mat-khau'}, {'CF-Connecting-IP': '10.0.0.' + i})));
  assert.ok(all.some(r => r.status === 503 && r.data.error === 'busy')); assert.ok(all.every(r => [401, 503].includes(r.status)));
  assert.equal((await c('POST', '/api/login', {email: 'y@example.com', password: 'sai-mat-khau'})).status, 401);
});
test('chỉ ban tổ chức đọc được hồ sơ đã gửi, tác giả lấy từ tài khoản', async t => {
  const {client, server} = await boot(t), a = client(), s = client(), {user} = (await a('POST', '/api/register', person)).data;
  await a('PUT', '/api/state', {user: user.id, rev: 0, state: {ideas: [{id: 'nhap', title: 'riêng tư'}, {id: 'gui', submitted: '22/12/2026', submission: {version: 1, author: {name: 'Mạo danh'}, data: {title: 'Đã gửi'}}}, null], customChallenges: [{id: 'bt'}]}});
  await s('POST', '/api/register', {...person, email: 'btc@example.com'}); assert.equal((await client()('GET', '/api/submissions')).status, 401); assert.equal((await s('GET', '/api/submissions')).status, 403);
  server.accounts.setStaff('btc@example.com', true); const {submissions} = (await s('GET', '/api/submissions')).data;
  assert.equal(submissions.length, 1); assert.deepEqual(submissions[0].ideas.map(i => i.id), ['gui']); assert.equal(submissions[0].ideas[0].submission.author.name, person.name); assert.ok(!JSON.stringify(submissions).includes('riêng tư'));
});
test('không sửa nhầm tài khoản khi trình duyệt đang hiện người khác', async t => {
  const {client} = await boot(t), a = client(), b = client(), old = (await a('POST', '/api/register', person)).data.user; await b('POST', '/api/register', {...person, name: 'Người Khác', email: 'khac@example.com'});
  for (const [method, url, body] of [['PATCH', '/api/me', {name: 'Bị ghi đè', role: 'Sinh viên'}], ['DELETE', '/api/me', {password: person.password}], ['POST', '/api/password', {current: person.password, password: 'mat-khau-khac'}], ['POST', '/api/lang', {lang: 'en'}]])
    for (const user of [old.id, undefined]) assert.equal((await b(method, url, {...body, user})).data.error, 'account_changed', method + url);
  const now = (await b('GET', '/api/me')).data.user; assert.deepEqual([now.name, now.lang], ['Người Khác', 'vi']); assert.equal((await client()('POST', '/api/login', {...person, email: 'khac@example.com'})).status, 200);
});

const DEMO = {demoEmail: ' Lam@Example.com', demoPassword: person.password};
test('tài khoản xem thử chỉ lộ khi bật đủ hai biến; không bật thì mọi thứ như cũ', async t => {
  for (const opts of [{}, {demoEmail: person.email}, {demoPassword: person.password}]) {
    const {client, server} = await boot(t, opts), c = client();
    assert.deepEqual((await c('GET', '/api/demo-login')).data, {});
    const user = (await c('POST', '/api/register', person)).data.user.id; server.accounts.setStaff(person.email, true);
    assert.equal((await c('GET', '/api/submissions')).status, 200);
    assert.equal((await c('PATCH', '/api/me', {...person, user, name: 'Tên mới'})).data.user.name, 'Tên mới');
    assert.equal((await c('PUT', '/api/state', {user, rev: 0, state: {ideas: []}})).status, 200);
    assert.equal((await c('POST', '/api/password', {user, current: person.password, password: 'mat-khau-moi-khac'})).status, 200);
    assert.equal((await client()('POST', '/api/forgot', {email: person.email})).status, 200);
    assert.equal((await c('DELETE', '/api/me', {user, password: 'mat-khau-moi-khac'})).status, 200);
  }
});

test('tài khoản xem thử mở được trang quản trị nhưng không đọc dữ liệu thật, không sửa được gì', async t => {
  const {client, server} = await boot(t, DEMO), other = client(), c = client();
  assert.equal((await c('GET', '/api/demo-login')).data.password, person.password);
  const real = (await other('POST', '/api/register', {...person, email: 'khac@example.com', name: 'Người Thật'})).data.user.id;
  await other('PUT', '/api/state', {user: real, rev: 0, state: {ideas: [{id: 'gui', submitted: '22/12/2026', submission: {version: 1, data: {title: 'Đã gửi'}}}], customChallenges: []}});
  await client()('POST', '/api/register', person); server.accounts.setStaff(person.email, true);
  // Viết hoa hay thêm khoảng trắng lúc đăng nhập vẫn là tài khoản xem thử.
  const user = (await c('POST', '/api/login', {email: ' LAM@EXAMPLE.com ', password: person.password})).data.user.id;
  assert.equal((await c('GET', '/admin.html')).status, 200); assert.equal((await c('GET', '/admin.js')).status, 200);
  assert.equal((await c('GET', '/api/me')).status, 200); assert.equal((await c('GET', '/api/state')).status, 200);
  for (const [method, url, body] of [['GET', '/submissions'], ['PATCH', '/me', {...person, user}], ['DELETE', '/me', {user, password: person.password}], ['POST', '/password', {user, current: person.password, password: 'mat-khau-moi-khac'}],
    ['PUT', '/state', {user, rev: 0, state: {ideas: []}}], ['POST', '/lang', {user, lang: 'en'}], ['POST', '/credits/visit', {user}], ['POST', '/credits/spend', {user}], ['POST', '/credits/topup', {user}], ['GET', '/api-them-sau-nay'], ['POST', '/api-them-sau-nay', {}]]) {
    const r = await c(method, '/api' + url, body); assert.deepEqual([r.status, r.data], [403, {error: 'demo'}], method + ' ' + url);
  }
  assert.equal((await client()('POST', '/api/login', person)).status, 200);
  // Cán bộ khác vẫn đọc được hồ sơ và vẫn sửa được tài khoản của mình.
  server.accounts.setStaff('khac@example.com', true); assert.equal((await other('GET', '/api/submissions')).data.submissions[0].author.name, 'Người Thật');
  assert.equal((await other('POST', '/api/password', {user: real, current: person.password, password: 'mat-khau-moi-khac'})).status, 200);
});

test('trang Quên mật khẩu không cấp liên kết; chỉ liên kết do người vận hành tạo mới đặt lại được', async t => {
  const {client, server} = await boot(t, DEMO), count = () => server.accounts.db.prepare('SELECT COUNT(*) n FROM resets').get().n;
  await client()('POST', '/api/register', person); await client()('POST', '/api/register', {...person, email: 'khac@example.com'});
  const demo = await client()('POST', '/api/forgot', {email: person.email.toUpperCase()}), normal = await client()('POST', '/api/forgot', {email: 'khac@example.com'});
  assert.deepEqual([demo.status, demo.data], [403, {error: 'demo'}]); assert.deepEqual(normal.data, {ok: true}); assert.equal(count(), 0);
  assert.equal((await client()('POST', '/api/reset', {token: 'doan-mo', password: 'mat-khau-moi-khac'})).data.error, 'reset_link');
  assert.equal((await client()('POST', '/api/reset', {token: server.accounts.issueReset(person.email), password: 'mat-khau-moi-khac'})).status, 200);
});

test('người gõ sai không khóa người khác dùng chung tài khoản xem thử', async t => {
  const {client} = await boot(t, {demoEmail: person.email, demoPassword: person.password}); await client()('POST', '/api/register', person);
  for (let i = 0; i < 12; i++) assert.equal((await client()('POST', '/api/login', {email: person.email, password: 'sai-mat-khau'})).status, 401);
  assert.equal((await client()('POST', '/api/login', person)).status, 200);
});
