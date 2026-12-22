/* Trạng thái hồ sơ hiện trên cổng, suy ra từ dữ liệu quản trị. Chạy: node --test tests/portal.test.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const line = /^function isDeployed.*$/m.exec(fs.readFileSync(path.join(__dirname, '../dist/app.js'), 'utf8'))[0];
const deployed = c => vm.runInNewContext('const adminCase=()=>c;' + line + ';isDeployed({})', {c});
test('chỉ ghi "đã triển khai" khi hồ sơ còn kết quả hiện hành', () => {
  const follow = [{result: 'adopted'}];
  assert.equal(deployed({decision: {result: 'approved'}, follow}), true);
  assert.equal(deployed({decision: null, follow}), false, 'hồ sơ đã mở lại');
  assert.equal(deployed({decision: {result: 'approved'}, follow: [{result: 'testing'}]}), false);
  assert.equal(deployed(undefined), false);
});
