/* Bắt buộc https sau proxy và NOINDEX. Chạy: node --test tests/https.test.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), http = require('node:http');
const {createServer} = require('../server/server.js');
const PORTAL = 'https://cong.example.com', STAFF = 'https://quan-tri.example.com', HSTS = 'max-age=86400';
async function boot(t, opts) {
  const server = createServer({dbFile: ':memory:', trustProxy: true, ...opts}); await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => { server.close(); server.closeAllConnections(); });
  return (method, path, {host = 'cong.example.com', proto, headers = {}, body} = {}) => new Promise((done, fail) => {
    const q = http.request({host: '127.0.0.1', port: server.address().port, method, path, headers: {Host: host, ...(proto !== undefined && {'X-Forwarded-Proto': proto}), ...(body && {'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body)}), ...headers}}, r => { let s = ''; r.on('data', d => s += d); r.on('end', () => done({status: r.statusCode, to: r.headers.location, hsts: r.headers['strict-transport-security'], robots: r.headers['x-robots-tag'], cookie: r.headers['set-cookie'], text: s})); });
    q.on('error', fail); q.end(body);
  });
}
const person = JSON.stringify({name: 'Nguyễn Thị Lam', email: 'lam@example.com', password: 'song-lam-xanh', role: 'Giảng viên', consent: true});
for (const [mode, staffUrl] of [['có STAFF_URL', STAFF], ['không có STAFF_URL', '']]) {
  test('http chuyển sang https một lần, không lặp, ' + mode, async t => {
    const ask = await boot(t, {siteUrl: PORTAL, staffUrl});
    for (const proto of ['http', 'HTTP', ' http ']) for (const m of ['GET', 'HEAD']) for (const p of ['/', '/?a=1&b=%C3%A1', '/version2', '/api/me', '/khong-co']) {
      const r = await ask(m, p, {proto}); assert.deepEqual([r.status, r.to, r.hsts, r.cookie], [302, PORTAL + p, undefined, undefined], m + p);
      const next = await ask(m, new URL(r.to).pathname + new URL(r.to).search, {host: new URL(r.to).host, proto: 'https'}); assert.ok(!next.to?.startsWith(PORTAL) && next.hsts === HSTS, p + ' ' + next.to);
    }
    if (staffUrl) for (const p of ['/', '/admin.html?x=1', '/staff-login.html']) assert.equal((await ask('GET', p, {host: 'quan-tri.example.com', proto: 'http'})).to, STAFF + p);
  });
  test('http: yêu cầu gửi dữ liệu bị từ chối và không được xử lý, ' + mode, async t => {
    const ask = await boot(t, {siteUrl: PORTAL, staffUrl}), headers = {Origin: PORTAL};
    for (const [m, p] of [['POST', '/api/register'], ['PUT', '/api/state'], ['DELETE', '/api/me'], ['PATCH', '/api/me'], ['OPTIONS', '/'], ['POST', '/']]) { const r = await ask(m, p, {proto: 'http', headers, body: person}); assert.deepEqual([r.status, JSON.parse(r.text).error, r.to, r.cookie], [403, 'https', undefined, undefined], m + p); }
    const made = await ask('POST', '/api/register', {proto: 'https', headers, body: person}); assert.equal(made.status, 200, 'lần gửi qua http chưa tạo tài khoản'); assert.match(made.cookie[0], /; Secure/);
  });
  test('thiếu header, giá trị lạ hoặc nhiều giá trị: như cũ, ' + mode, async t => {
    const ask = await boot(t, {siteUrl: PORTAL, staffUrl});
    for (const proto of [undefined, '', 'https,http', 'http,https', 'http, http', ['http', 'https'], 'ws', 'httpx', 'http://evil.test']) { const r = await ask('GET', '/', {proto}); assert.deepEqual([r.status, r.to, r.hsts], [200, undefined, undefined], String(proto)); }
    assert.deepEqual((({status, to}) => [status, to])(await ask('GET', '/healthz', {host: '127.0.0.1', proto: 'http'})), [200, undefined]);
  });
  test('đích không lấy từ người gửi, ' + mode, async t => {
    const ask = await boot(t, {siteUrl: PORTAL, staffUrl});
    for (const p of ['//evil.test/x', 'http://evil.test/x', '/.//evil.test', '/@evil.test', '/\\evil.test']) { const r = await ask('GET', p, {proto: 'http', headers: {'X-Forwarded-Host': 'evil.test'}}); assert.equal(r.status, 302, p); assert.equal(new URL(r.to).origin, PORTAL, p); }
    const r = await ask('GET', '/', {host: 'evil.test', proto: 'http'}); assert.deepEqual([r.status, r.to], staffUrl ? [421, undefined] : [302, PORTAL + '/']);
  });
}
test('không tin header khi không ở sau proxy; SITE_URL trống hoặc http thì không chuyển', async t => {
  for (const o of [{trustProxy: false, siteUrl: PORTAL}, {trustProxy: false, siteUrl: PORTAL, staffUrl: STAFF}, {siteUrl: ''}, {siteUrl: 'http://cong.localhost'}]) { const ask = await boot(t, o), r = await ask('GET', '/', {proto: 'http'}); assert.deepEqual([r.status, r.to, r.hsts], [200, undefined, undefined], JSON.stringify(o)); if (o.trustProxy === false) assert.equal((await ask('GET', '/', {proto: 'https'})).hsts, undefined); }
  const local = await boot(t, {siteUrl: 'http://cong.localhost', staffUrl: 'http://quan-tri.localhost'}); assert.equal((await local('GET', '/', {host: 'cong.localhost', proto: 'http'})).status, 200);
  assert.throws(() => createServer({dbFile: ':memory:', trustProxy: true, siteUrl: PORTAL + '/'}), /SITE_URL/);
});
test('NOINDEX: mọi trả lời, chỉ khi bật', async t => {
  const calls = [['GET', '/', 'https'], ['GET', '/', 'http'], ['GET', '/khong-co', 'https'], ['GET', '/admin.html', 'https'], ['GET', '/api/me', 'https'], ['GET', '/api/admin-state', 'https'], ['POST', '/', 'http'], ['POST', '/', 'https'], ['GET', '/version2', 'https'], ['GET', '/healthz'], ['HEAD', '/app.js', 'https']];
  for (const staffUrl of [STAFF, '']) for (const noindex of [true, false]) { const ask = await boot(t, {siteUrl: PORTAL, staffUrl, noindex}); for (const [m, p, proto] of calls) assert.equal((await ask(m, p, {proto})).robots, noindex ? 'noindex, nofollow' : undefined, m + p); if (noindex && staffUrl) assert.equal((await ask('GET', '/', {host: 'la.test'})).robots, 'noindex, nofollow'); }
});
