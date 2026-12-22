import assert from 'node:assert/strict';
import {test} from 'node:test';
import {LINKS} from '../../backend/contracts/links.ts';
import {FileName, line, LoginName, text} from '../../backend/contracts/models.ts';
import {parse, ticketOf} from '../src/rules/route.ts';
import {plain} from '../src/rules/drafts.ts';
import {fileName, oneLine, visible} from '../src/rules/submit.ts';

test('mở được đúng các địa chỉ mà thư dẫn tới', () => {
  const at = (x: string) => x.slice(1), code = 'a'.repeat(43);
  assert.equal(parse(at(LINKS.staff.login)).page, 'home'); assert.equal(parse(at(LINKS.staff.notices)).page, 'notifications');
  assert.deepEqual(ticketOf(at(LINKS.staff.invite) + code), {kind: 'invite', token: code}); assert.deepEqual(ticketOf(at(LINKS.staff.resetPassword) + code), {kind: 'reset', token: code});
  for (const x of ['#invite/' + code + '/', '#Invite/' + code, '#/invite/' + code + '.', '#INVITE/' + code + '?a=1']) assert.deepEqual(ticketOf(x), {kind: 'invite', token: code}, x);
  for (const x of ['', '#invite', '#invited/' + code, '#case/' + code]) assert.equal(ticketOf(x), null, x);
});
test('ô một dòng: thứ gửi đi luôn hợp với mẫu của máy chủ; tiếng Việt giữ nguyên', () => {
  assert.equal(visible('TS.\tLê  Hoàng\r\nDuy'), 'TS. Lê  Hoàng Duy'); assert.equal(visible('Ng\u200buy\u00adễn\u200d V\ufeffăn\ufe0f'), 'Nguyễn Văn'); for (const x of ['Đỗ Thị Ngữ']) { assert.equal(visible(x), x); assert.equal(visible(x.normalize('NFD')), x); }
  /* Đang gõ thì giữ ký tự tạm của bộ gõ, chỉ đổi tab. */ assert.equal(oneLine('a\u200c\tb'), 'a\u200c b');
  const all = String.fromCodePoint(...Array.from({length: 0x3000}, (_, i) => i), 0x3164, 0xd800, 0xfe0f, 0xfeff, 0xe0041), rule = new RegExp((line() as {pattern?: string}).pattern!, 'u'), area = new RegExp((text(5000) as {pattern?: string}).pattern!, 'u'), file = new RegExp((FileName.properties.name as {pattern?: string}).pattern!, 'u');
  assert.equal(new RegExp((LoginName as {pattern?: string}).pattern!, 'u').test(visible(all)), true); assert.equal(rule.test(all), false); assert.equal(rule.test(visible(all)), true); assert.equal(area.test(all), false); assert.equal(area.test(plain(all)), true); assert.equal(plain('a\n\tb 👨\u200d👩'), 'a\n\tb 👨\u200d👩'); assert.equal(file.test(all), false); assert.equal(file.test(fileName(all)), true); assert.equal(fileName('ảnh 👨\u200d👩.pdf'), 'ảnh 👨\u200d👩.pdf');
});
