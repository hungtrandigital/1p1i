import assert from 'node:assert/strict';
import {test} from 'node:test';
import {LINKS} from '../../backend/contracts/links.ts';
import {parse, ticketOf} from '../src/rules/route.ts';
import {oneLine} from '../src/rules/submit.ts';

test('mở được đúng các địa chỉ mà thư dẫn tới', () => {
  const at = (x: string) => x.slice(1), code = 'a'.repeat(43);
  assert.equal(parse(at(LINKS.staff.login)).page, 'home'); assert.equal(parse(at(LINKS.staff.notices)).page, 'notifications');
  assert.deepEqual(ticketOf(at(LINKS.staff.invite) + code), {kind: 'invite', token: code}); assert.deepEqual(ticketOf(at(LINKS.staff.resetPassword) + code), {kind: 'reset', token: code});
  for (const x of ['', '#invite', '#invite/a/b', '#case/' + code]) assert.equal(ticketOf(x), null, x);
});
test('ô một dòng: tab, xuống dòng và ký tự ẩn không lọt lên máy chủ; tiếng Việt giữ nguyên', () => { assert.equal(oneLine('TS.\tLê  Hoàng\r\nDuy'), 'TS. Lê  Hoàng Duy'); assert.equal(oneLine('a\u202eb\u2066c\u0085d'), 'abc d'); assert.equal(oneLine('Đỗ Thị Ngữ'), 'Đỗ Thị Ngữ'); });
