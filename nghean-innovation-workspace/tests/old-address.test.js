/* Địa chỉ cổng cũ sau khi đổi tên miền (OLD_SITE_URL). Chạy: node --test tests/old-address.test.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), http = require('node:http');
const {createServer} = require('../server/server.js');
const PORTAL = 'http://portal.localhost', STAFF = 'http://staff.localhost', OLD = 'http://old.localhost';
async function boot(t, opts) {
  const server = createServer({dbFile: ':memory:', ...opts}); await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => { server.close(); server.closeAllConnections(); });
  return (method, path, {host = 'old.localhost', headers = {}, body} = {}) => new Promise((done, fail) => {
    const q = http.request({host: '127.0.0.1', port: server.address().port, method, path, headers: {Host: host, ...(body && {'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body)}), ...headers}}, r => { let s = ''; r.on('data', d => s += d); r.on('end', () => done({status: r.statusCode, to: r.headers.location, cookie: r.headers['set-cookie'], cache: r.headers['cache-control'], text: s})); });
    q.on('error', fail); q.end(body);
  });
}
test('khai sai hoặc trùng thì không khởi động', () => {
  for (const o of [{siteUrl: PORTAL, oldUrl: PORTAL}, {siteUrl: PORTAL, staffUrl: STAFF, oldUrl: STAFF}, {siteUrl: PORTAL, oldUrl: OLD + '/'}, {siteUrl: PORTAL, oldUrl: 'old.localhost'}, {siteUrl: PORTAL, oldUrl: 'http://old.example.com'}, {siteUrl: PORTAL, oldUrl: PORTAL + '.'}, {siteUrl: '', oldUrl: OLD}, {siteUrl: 'sai', oldUrl: OLD}]) assert.throws(() => createServer({dbFile: ':memory:', ...o}), /SITE_URL/, JSON.stringify(o));
});
for (const [mode, staffUrl, staff] of [['đã tách trang quản trị', STAFF, STAFF], ['chung một địa chỉ', '', PORTAL]]) test('chuyển hướng GET và HEAD, ' + mode, async t => {
  const ask = await boot(t, {siteUrl: PORTAL, staffUrl, oldUrl: OLD});
  for (const [path, to] of [['/', PORTAL + '/'], ['/?a=1&b=%C3%A1', PORTAL + '/?a=1&b=%C3%A1'], ['/index.html', PORTAL + '/index.html'], ['/version2', PORTAL + '/version2'], ['/version2/', PORTAL + '/version2/'], ['/khong-co', PORTAL + '/khong-co'], ['/x/admin.html', PORTAL + '/x/admin.html'],
    ['/admin.html?x=1', staff + '/admin.html?x=1'], ['/admin', staff + '/admin'], ['/admin.js?v=3', staff + '/admin.js?v=3'], ['/ADMIN.html', staff + '/ADMIN.html'], ['/%61dmin.html', staff + '/%61dmin.html']])
    for (const m of ['GET', 'HEAD']) { const r = await ask(m, path); assert.deepEqual([r.status, r.to, r.cookie, r.cache], [302, to, undefined, 'no-store'], m + path); }
  assert.equal((await ask('GET', '/', {host: 'OLD.localhost:80'})).to, PORTAL + '/'); assert.equal((await ask('GET', '/healthz')).status, 200);
});
test('đích chỉ lấy từ cấu hình', async t => {
  const ask = await boot(t, {siteUrl: PORTAL, staffUrl: STAFF, oldUrl: OLD});
  for (const path of ['//evil.test/x', '/\\evil.test/x', '/@evil.test', '/.evil.test', 'http://evil.test/x', '/%2F%2Fevil.test', '/%0d%0aX: 1'.replace(' ', '%20'), '/%zz']) { const r = await ask('GET', path, {headers: {'X-Forwarded-Host': 'evil.test'}}); assert.equal(r.status, 302, path); assert.equal(new URL(r.to).origin, PORTAL, path + ' ' + r.to); }
  assert.equal((await ask('GET', '/', {host: 'evil.test'})).status, 421); assert.equal((await ask('GET', '/', {host: 'old.localhost.evil.test'})).status, 421);
});
test('API và mọi yêu cầu gửi dữ liệu bị từ chối, không chuyển hướng, không đặt cookie', async t => {
  const ask = await boot(t, {siteUrl: PORTAL, staffUrl: STAFF, oldUrl: OLD}), body = JSON.stringify({email: 'a@example.com', password: 'song-lam-xanh'});
  for (const [m, p] of [['GET', '/api/me'], ['GET', '/api'], ['GET', '/API/me'], ['HEAD', '/api/me'], ['POST', '/api/login'], ['PUT', '/api/state'], ['POST', '/'], ['POST', '/admin.html'], ['DELETE', '/api/me'], ['OPTIONS', '/']]) {
    const r = await ask(m, p, {...(['POST', 'PUT', 'DELETE'].includes(m) && {body}), headers: {Origin: OLD}}); assert.deepEqual([r.status, r.to, r.cookie], [410, undefined, undefined], m + p); if (m !== 'HEAD') assert.equal(JSON.parse(r.text).error, 'moved');
  }
  assert.equal((await ask('POST', '/api/login', {host: 'portal.localhost', body, headers: {Origin: OLD}})).status, 403, 'địa chỉ cũ không gửi được sang địa chỉ mới');
});
test('không đặt OLD_SITE_URL: tên cũ không được xử lý riêng', async t => {
  assert.equal((await (await boot(t, {siteUrl: PORTAL, staffUrl: STAFF, oldUrl: ''}))('GET', '/')).status, 421);
  const ask = await boot(t, {siteUrl: PORTAL, oldUrl: ''}); assert.equal((await ask('GET', '/')).status, 200); assert.deepEqual(JSON.parse((await ask('GET', '/api/me')).text), {user: null});
  const both = await boot(t, {siteUrl: PORTAL, oldUrl: OLD}); assert.equal((await both('GET', '/', {host: 'gi-cung-duoc.localhost'})).status, 200, 'chưa tách thì tên khác vẫn như trước');
});
