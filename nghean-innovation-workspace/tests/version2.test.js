const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const dir = path.join(__dirname, '..', 'dist', 'version2'), read = f => fs.readFileSync(path.join(dir, f), 'utf8'), html = read('index.html'), js = read('v2.js') + read('boot.js');

test('v2 chỉ nạp file của chính nó, có ?v= và có thật', () => {
  const links = [...html.matchAll(/(?:src|href|srcset)="([^"]+)"/g)].flatMap(m => m[1].startsWith('data:') ? [] : m[1].split(', ')).map(s => s.split(' ')[0]).filter(s => /\.(?:js|css|webp|png|svg)(?:\?|$)/.test(s));
  links.push(...[...js.matchAll(/'(assets\/[^']+)'/g)].map(m => m[1]));
  assert.ok(links.length > 15);
  for (const l of links) { assert.match(l, /^[a-z0-9/-]+\.[a-z0-9]+\?v=[\w.-]+$/i, l); assert.ok(fs.existsSync(path.join(dir, l.split('?')[0])), l); }
});
test('v2 hợp chính sách bảo mật và không đụng dữ liệu của cổng', () => {
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)/); assert.doesNotMatch(html, /\son[a-z]+=/i); assert.match(html, /name="robots" content="noindex/);
  assert.doesNotMatch(js, /localStorage|sessionStorage|fetch\(|XMLHttpRequest|\/api\b/);
});
test('liên kết trong trang v2 trỏ đúng mục', () => {
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(id), id);
  for (const key of ['y', 'duong', 'dat', 'dau']) assert.ok(html.includes(`data-canh="${key}"`), key);
});
