const test = require('node:test'), assert = require('node:assert/strict'), {execFileSync} = require('node:child_process'), path = require('node:path');
const headers = NOINDEX => JSON.parse(execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', '-e', `
  const {createServer} = require(${JSON.stringify(path.join(__dirname, '..', 'server', 'server.js'))}), s = createServer({dbFile: ':memory:'});
  s.listen(0, '127.0.0.1', async () => {
    const base = 'http://127.0.0.1:' + s.address().port, out = [];
    for (const p of ['/', '/app.js', '/khong-co', '/admin.html', '/api/me']) out.push((await fetch(base + p, {redirect: 'manual'})).headers.get('x-robots-tag'));
    console.log(JSON.stringify(out)); s.close(); s.closeAllConnections();
  });`], {env: {...process.env, NOINDEX}, encoding: 'utf8'}));

test('NOINDEX=1 chặn công cụ tìm kiếm ở mọi loại phản hồi, để trống thì không', () => {
  assert.deepEqual(headers('1'), Array(5).fill('noindex, nofollow'));
  assert.deepEqual(headers(''), Array(5).fill(null));
});
