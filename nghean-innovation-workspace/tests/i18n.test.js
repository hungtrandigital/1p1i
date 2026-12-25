/* Mọi câu trong giao diện phải có bản tiếng Anh. Chạy: node --test tests/i18n.test.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '../dist', f), 'utf8'), VN = /[À-ỹĐđ]/;
const {EN, KNOWLEDGE_EN} = vm.runInNewContext('const EN={};' + read('i18n-en.js') + ';({EN,KNOWLEDGE_EN})');
const code = read('app.js') + read('account.js'), html = read('index.html');
test('mọi câu trong mã và khung trang đều có bản dịch', () => {
  const keys = new Set([...code.matchAll(/\bT\('((?:[^'\\]|\\.)*)'/g)].map(m => vm.runInNewContext("'" + m[1] + "'")));
  for (const m of html.matchAll(/ data-t>([^<]+)</g)) keys.add(m[1]);
  for (const m of html.matchAll(/<[^>]*data-t-attr="([^"]+)"[^>]*>/g)) for (const a of m[1].split(' ')) keys.add(new RegExp(' ' + a + '="([^"]*)"').exec(m[0])[1]);
  for (const name of ['SOLUTION_TYPES', 'ROLES']) for (const m of new RegExp('const ' + name + '\\s*=\\s*\\[(.*?)\\]').exec(code)[1].matchAll(/'([^']*)'/g)) keys.add(m[1]);
  for (const block of ['errorText = code => .*? : T\\(\\{([\\s\\S]*?)\\}\\[code\\]', 'accountPages = \\{(.*?)\\}', 'const aiLabel=\\{(.*?)\\}']) for (const m of new RegExp(block).exec(code)[1].matchAll(/: ?'([^']*)'/g)) keys.add(m[1]);
  assert.ok(keys.size > 350); assert.deepEqual([...keys].filter(k => !Object.hasOwn(EN, k)), []);
});
test('bản dịch giữ đủ biến và không sót tiếng Việt', () => {
  const vars = s => (s.match(/\{\w+\}/g) || []).sort().join(), names = /Nghệ An|Cửa Lò|NGHỆ AN|Mường Lống|Kỳ Sơn|Con Cuông|Giăng|Nestlé|Phan Bội Châu|Pù Mát|Thương hiệu & Công luận/g;
  for (const [vi, en] of Object.entries(EN)) { assert.equal(vars(en), vars(vi), vi); assert.ok(!VN.test(en.replace(names, '')), en); }
});
test('lĩnh vực, địa bàn và kho tri thức có bản dịch', () => {
  const {base} = vm.runInNewContext(read('data-province.js') + read('data-business.js') + read('data.js') + ';({base:baseChallenges})', {console});
  for (const c of base) for (const k of ['sector', 'area']) assert.ok(Object.hasOwn(EN, c[k]), c[k]);
  for (const k of ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8']) assert.ok(KNOWLEDGE_EN[k].body && KNOWLEDGE_EN[k].desc, k);
});
test('mục lịch sử và sáng kiến xứ Nghệ có đủ hai ngôn ngữ và nguồn', () => {
  const h = vm.runInNewContext(read('data-heritage.js') + ';HERITAGE');
  for (const x of [...h.past, ...h.recent]) {
    for (const k of ['when', 'name', 'place', 'text', 'by']) assert.ok(x[k].length === 2 && x[k][0] && x[k][1], x.name[0] + ': ' + k);
    assert.ok(x.src.length && x.src.every(s => s[0] && /^https:\/\//.test(s[1])), x.name[0]);
  }
});
test('không còn câu tiếng Việt nào nằm ngoài T()', () => {
  const app = read('app.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''), body = app.slice(app.indexOf('const freshState')).replace(/\bT\('(?:[^'\\]|\\.)*'/g, '').replace(/const aiLabel=.*/, '');
  assert.deepEqual([...body.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(m => m[1]).filter(x => VN.test(x)).filter(x => !['Hạn chế', 'Nạp điểm mô phỏng', 'Nguyễn Thanh Hải Hà Tĩnh', 'Lê Nguyễn Nhật Long', 'Chờ bổ sung yêu cầu', 'Chờ xác nhận nguồn dữ liệu'].includes(x)), []);
});
test('vai trò: đổi tên hiển thị nhưng giá trị gửi và lưu vẫn khớp máy chủ', () => {
  const fs = require('node:fs'), path = require('node:path'), code = fs.readFileSync(path.join(__dirname, '../dist/account.js'), 'utf8');
  const {ROLES} = require('../server/accounts.js'), sent = /const ROLES = (\[.*?\]);/.exec(code)[1].replaceAll("'", '"');
  assert.deepEqual(JSON.parse(sent), ROLES);
  const names = /const roleName = .*/.exec(code)[0]; for (const r of ROLES) assert.ok(names.includes(`'${r}': T(`), r);
});
