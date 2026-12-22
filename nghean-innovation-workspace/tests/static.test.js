/* Phục vụ tệp tĩnh. Chạy: node --test tests/static.test.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const {createServer} = require('../server/server.js');

test('thư mục có trang mà thiếu dấu / cuối thì chuyển hướng, không dẫn ra ngoài trang', async t => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-static-')), root = path.join(top, 'dist');
  for (const d of ['con/chau', 'rong', 'có dấu', 'evil.test']) fs.mkdirSync(path.join(root, d), {recursive: true}); fs.mkdirSync(path.join(top, 'ngoai'));
  for (const f of ['dist/index.html', 'dist/con/index.html', 'dist/con/chau/index.html', 'dist/có dấu/index.html', 'dist/evil.test/index.html', 'ngoai/index.html']) fs.writeFileSync(path.join(top, f), f);
  const server = createServer({dbFile: ':memory:', root}); await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(async () => { server.closeAllConnections(); await new Promise(r => server.close(r)); fs.rmSync(top, {recursive: true, force: true}); });
  // http.request giữ nguyên đường dẫn, còn fetch tự rút gọn "..".
  const get = (p, method = 'GET') => new Promise((ok, fail) => http.request({port: server.address().port, host: '127.0.0.1', path: p, method}, r => { let body = ''; r.on('data', d => body += d).on('end', () => ok([r.statusCode, r.headers.location ?? body])); }).on('error', fail).end());
  for (const [from, to] of [['/con', '/con/'], ['/con?lang=en&x=1', '/con/?lang=en&x=1'], ['/con/chau', '/con/chau/'], ['/c%C3%B3%20d%E1%BA%A5u', '/c%C3%B3%20d%E1%BA%A5u/'], ['/x/..//evil.test', '/evil.test/'], ['/%5Cevil.test', '/evil.test/']]) assert.deepEqual(await get(from), [301, to], from);
  assert.deepEqual(await get('/con', 'HEAD'), [301, '/con/']); assert.deepEqual(await get('/con/'), [200, 'dist/con/index.html']); assert.deepEqual(await get('/'), [200, 'dist/index.html']);
  for (const p of ['/rong', '/khong-co', '/..%2Fngoai', '/%2e%2e%2fngoai', '/..%5Cngoai', '/con%00']) assert.equal((await get(p))[0], 404, p);
  assert.equal((await get('/con', 'POST'))[0], 405);
});
