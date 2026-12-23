import type {Page} from '@playwright/test';
import {another, api, expect, login, newCase, openCase, readyCase, setHidden, test} from './help.ts';

const ask = async (page: Page, text: string) => { await page.getByRole('button', {name: 'Yêu cầu bổ sung'}).click(); await page.getByRole('dialog').getByLabel('Nội dung tác giả').fill(text); };
const TEXT = 'Bổ sung số liệu về giờ chạy máy.';

test('người khác sửa trước: lấy bản mới, giữ chữ, gửi lại được', async ({page, browser}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'review'); await openCase(page, c.id); await ask(page, TEXT);
  const other = await another(browser, 'haivaitro'); await api(other, 'POST', `/cases/${c.id}/set-handler`, {version: c.version, handlerId: null, urgent: true}); await other.context().close();
  const box = page.getByRole('dialog'); await box.getByRole('button', {name: 'Gửi yêu cầu'}).click(); await expect(box.getByRole('alert')).toContainText('phần đã gõ vẫn còn'); await expect(box.getByLabel('Nội dung tác giả')).toHaveValue(TEXT);
  await box.getByRole('button', {name: 'Gửi yêu cầu'}).click(); await expect(page.locator('.next')).toContainText(TEXT); await expect(page.getByText('Ưu tiên', {exact: true})).toBeVisible();
});
test('hồ sơ đã sang bước khác: chữ hiện ra để chép lại', async ({page, browser}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'review'); await openCase(page, c.id); await ask(page, TEXT);
  const other = await another(browser, 'haivaitro'); await api(other, 'POST', `/cases/${c.id}/close`, {version: c.version, reason: 'Tác giả nộp trùng hồ sơ.'}); await other.context().close();
  await page.getByRole('button', {name: 'Gửi yêu cầu'}).click(); await expect(page.getByRole('dialog')).toBeHidden(); await expect(page.locator('.rescue')).toHaveValue(TEXT); await expect(page.locator('.next')).toContainText('Đã kết thúc');
  await page.getByRole('button', {name: 'Bỏ phần này'}).click(); await expect(page.locator('.rescue')).toHaveCount(0); await expect(page.locator('#main')).toBeFocused();
});
test('đứt mạng sau khi máy chủ đã nhận: gửi lại không tạo hai lần', async ({page}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page); await openCase(page, c.id); const keys: string[] = [];
  await page.route('**/notes', async r => { if (r.request().method() !== 'POST') return r.fallback(); keys.push(r.request().headers()['idempotency-key']!); if (keys.length === 1) { await r.fetch(); return r.abort(); } return r.fallback(); });
  const note = page.getByLabel(/Thêm ghi chú/); await note.fill('Đã gọi điện cho nhóm.'); await page.getByRole('button', {name: 'Thêm ghi chú'}).click(); await expect(page.getByRole('alert')).toContainText('Phần đã gõ vẫn còn'); await expect(note).toHaveValue('Đã gọi điện cho nhóm.');
  await page.getByRole('button', {name: 'Thêm ghi chú'}).click(); await expect(note).toHaveValue(''); expect(keys[0]).toBe(keys[1]); expect((await api(page, 'GET', `/cases/${c.id}/notes`)).items).toHaveLength(1);
});
test('rời tab thì che cả nội dung lẫn tiêu đề; mất mạng thì vẫn che và giữ chữ', async ({page}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'review'); await openCase(page, c.id); await ask(page, TEXT); await expect(page).toHaveTitle(/Sổ theo dõi máy bơm/);
  const x = await setHidden(page, true); expect(x.away).toBe(true); expect(x.seen).toBe('hidden'); expect(x.title).toBe('Quản trị · Quản trị InnovationWorks');
  await page.route('**/api/v1/me', r => r.abort()); await setHidden(page, false); await expect(page.getByText('Chưa kiểm tra được phiên đăng nhập')).toBeVisible(); await expect(page.getByRole('button', {name: 'Thử lại'})).toBeFocused(); await expect(page.locator('h1')).toBeHidden();
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await expect(page.locator('h1')).toBeHidden();
  await page.unroute('**/api/v1/me'); await page.getByRole('button', {name: 'Thử lại'}).click(); await expect(page.getByRole('dialog').getByLabel('Nội dung tác giả')).toHaveValue(TEXT); await expect(page).toHaveTitle(/Sổ theo dõi máy bơm/);
});
test('hết phiên khi đang gõ: đúng người đăng nhập lại thì chữ trở lại, người khác thì không', async ({page, context}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'review'); await openCase(page, c.id); await ask(page, TEXT);
  const again = async (name: string) => { await context.clearCookies(); await setHidden(page, true); await setHidden(page, false); await expect(page.getByText('Phiên đăng nhập đã kết thúc.')).toBeVisible(); expect(await page.content()).not.toContain('Sổ theo dõi'); await page.getByLabel('Tên đăng nhập').fill(name + '@example.test'); await page.locator('#password').fill('x'); await page.getByRole('button', {name: 'Đăng nhập'}).click(); await page.getByLabel('Mã sáu số').fill('123456'); await page.getByRole('button', {name: 'Xác nhận'}).click(); await expect(page.locator('.layout')).toBeAttached(); };
  await again('dieuphoi'); await expect(page.getByRole('dialog').getByLabel('Nội dung tác giả')).toHaveValue(TEXT);
  await again('haivaitro'); await expect(page.getByRole('dialog')).toHaveCount(0);
  /* Người khác vào thì về trang đầu, không mở tiếp hồ sơ của người trước. */ expect(new URL(page.url()).hash).toBe(''); await expect(page.locator('.next')).toHaveCount(0); await openCase(page, c.id); await page.getByRole('button', {name: 'Yêu cầu bổ sung'}).click(); await expect(page.getByRole('dialog').getByLabel('Nội dung tác giả')).toHaveValue('');
});
test('đăng xuất: mọi tab thoát, bấm Back không thấy hồ sơ', async ({page, context}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page); await openCase(page, c.id); const two = await context.newPage(); await two.goto('/#case/' + c.id); await expect(two.locator('.next')).toBeVisible();
  const button = page.locator('#signout'), size = (await button.boundingBox())!; expect(size.height).toBeGreaterThanOrEqual(44); await button.click();
  for (const p of [page, two]) { await expect(p.getByRole('heading', {name: 'Đăng nhập'})).toBeVisible(); expect(await p.content()).not.toContain('Sổ theo dõi'); }
  await page.goBack(); await expect(page.getByRole('heading', {name: 'Đăng nhập'})).toBeVisible(); expect(await page.content()).not.toContain('Sổ theo dõi');
  await two.goto('about:blank'); await two.goBack(); await expect(two.getByRole('heading', {name: 'Đăng nhập'})).toBeVisible(); expect(await two.content()).not.toContain('Sổ theo dõi');
});
test('đăng xuất khi còn chữ: hỏi lại; mất mạng thì không giả vờ đã thoát', async ({page}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page); await openCase(page, c.id); await page.getByLabel(/Thêm ghi chú/).fill('Chưa gửi');
  page.once('dialog', d => d.dismiss()); await page.locator('#signout').click(); await expect(page.locator('.next')).toBeVisible();
  await page.route('**/auth/logout', r => r.abort()); page.once('dialog', d => d.accept()); await page.locator('#signout').click(); await expect(page.locator('#toast')).toContainText('Chưa đăng xuất được'); await expect(page.getByLabel(/Thêm ghi chú/)).toHaveValue('Chưa gửi');
});
test('tab cũ sau khi trình duyệt đổi tài khoản: không hiện, không ghi nhầm người', async ({page, context}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page); await openCase(page, c.id); const two = await context.newPage(); await two.goto('/'); await two.locator('#signout').waitFor();
  /* Đăng nhập người khác mà không báo cho tab kia, như khi tab kia đang bị trình duyệt cho ngủ. */
  await two.evaluate(async () => { const h = {'Content-Type': 'application/json'}; const me = await (await fetch('/api/v1/auth/login', {method: 'POST', headers: h, body: JSON.stringify({login: 'haivaitro@example.test', password: 'x'})})).json(); await fetch('/api/v1/auth/mfa', {method: 'POST', headers: {...h, 'X-Account': me.id}, body: '{"code":"123456"}'}); });
  await page.getByRole('button', {name: 'Bắt đầu rà soát'}).click(); await expect(page.getByRole('heading', {name: 'Trình duyệt đã chuyển sang tài khoản khác'})).toBeVisible(); expect(await page.content()).not.toContain('Sổ theo dõi');
  await page.getByRole('button', {name: 'Tiếp tục với tài khoản mới'}).click(); await expect(page.locator('.who')).toContainText('Đậu Thị Minh Châu'); expect(new URL(page.url()).hash).toBe(''); await openCase(page, c.id); await expect(page.locator('.next')).toContainText('chờ rà soát');
});
test('hai người sửa hai ô khác nhau: không ghi đè việc của nhau', async ({page, browser}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'review'); await openCase(page, c.id); await page.getByRole('button', {name: 'Giao phụ trách'}).click(); const box = page.getByRole('dialog'); await box.getByLabel('Cán bộ phụ trách').selectOption({label: 'Nguyễn Hoài An'});
  const other = await another(browser, 'haivaitro'); await api(other, 'POST', `/cases/${c.id}/set-handler`, {version: c.version, handlerId: null, urgent: true}); await other.context().close();
  await box.getByRole('button', {name: 'Lưu'}).click(); await expect(box.getByRole('alert')).toContainText('Đã cập nhật theo bản mới: Mức ưu tiên'); await expect(box.getByLabel('Mức ưu tiên')).toHaveValue('yes'); await expect(box.getByLabel('Cán bộ phụ trách').locator('option:checked')).toHaveText('Nguyễn Hoài An');
  await box.getByRole('button', {name: 'Lưu'}).click(); await expect(box).toHaveCount(0); const now = await api(page, 'GET', '/cases/' + c.id); expect([now.urgent, now.handler.name]).toEqual([true, 'Nguyễn Hoài An']);
});
test('người khác phân công trước cùng một chuyên gia: báo rõ, chọn lại và gửi được', async ({page, browser}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'eligible'); await openCase(page, c.id); const form = page.locator('#do-assign'), tick = (n: RegExp) => form.getByRole('checkbox', {name: n}); await tick(/Hoàng Khắc Duy/).check(); await tick(/Cao Thị Nhã Uyên/).check();
  const other = await another(browser, 'haivaitro'); await api(other, 'POST', `/cases/${c.id}/assignments`, {version: c.version, roundVersion: null, expertIds: ['019b0000-0003-7000-8000-000000000001', '019b0000-0003-7000-8000-000000000003']}); await other.context().close();
  const go = form.getByRole('button', {name: 'Phân công', exact: true}); await go.click(); await expect(form.getByRole('alert')).toContainText('không còn trong danh sách'); await expect(tick(/Hoàng Khắc Duy/)).toHaveCount(0); await expect(tick(/Cao Thị Nhã Uyên/)).toBeChecked();
  await go.click(); await expect(form.locator('.plain li')).toHaveCount(3);
});
test('phân công đứt mạng rồi tải lại dữ liệu: gửi lại y nguyên và xong', async ({page}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'eligible'); await openCase(page, c.id); const form = page.locator('#do-assign'), sent: string[] = [];
  await page.route('**/cases/*/assignments', async r => { sent.push(`${r.request().headers()['idempotency-key']} ${r.request().postData()}`); if (sent.length === 1) { await r.fetch(); return r.abort(); } return r.fallback(); });
  await form.getByRole('checkbox', {name: /Hoàng Khắc Duy/}).check(); await form.getByRole('checkbox', {name: /Cao Thị Nhã Uyên/}).check(); const go = form.getByRole('button', {name: 'Phân công', exact: true}); await go.click(); await expect(form.getByRole('alert')).toBeVisible();
  await setHidden(page, true); await setHidden(page, false); await expect(form.locator('.plain li')).toHaveCount(2); await go.click(); await expect(page.locator('#toast')).toContainText('Đã phân công'); expect(sent[1]).toBe(sent[0]);
});
test('lệnh đã chạy nhưng mất câu trả lời: không nói là chưa gửi được', async ({page}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'review'); await openCase(page, c.id); await ask(page, TEXT); await page.route('**/request-supplement', async r => { await r.fetch(); await r.abort(); });
  await page.getByRole('button', {name: 'Gửi yêu cầu'}).click(); await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible(); await setHidden(page, true); await setHidden(page, false); await expect(page.getByText('Chưa rõ đã gửi được chưa')).toBeVisible(); await expect(page.getByText('không gửi được nữa')).toHaveCount(0);
});
test('Esc trong lúc đang lưu không đóng hộp thoại', async ({page}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'review'); await openCase(page, c.id); await ask(page, TEXT); await page.route('**/request-supplement', async r => { await new Promise(f => setTimeout(f, 800)); await r.abort(); });
  await page.getByRole('button', {name: 'Gửi yêu cầu'}).click(); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); const box = page.getByRole('dialog'); await expect(box.getByRole('alert')).toContainText('Phần đã gõ vẫn còn'); await expect(box.getByLabel('Nội dung tác giả')).toHaveValue(TEXT);
});
test('không tải được danh sách cán bộ: vẫn hiện đúng người phụ trách, chưa cho lưu', async ({page}) => {
  await login(page, 'dieuphoi'); await page.route('**/handlers', r => r.abort()); await openCase(page, '019b0000-0005-7000-8000-000000000002'); await page.getByRole('button', {name: /^Phụ trách:/}).click(); const box = page.getByRole('dialog');
  await expect(box.getByLabel('Cán bộ phụ trách').locator('option:checked')).toHaveText('Nguyễn Hoài An'); await expect(box.getByText('Chưa tải được danh sách cán bộ')).toBeVisible(); await expect(box.getByRole('button', {name: 'Lưu'})).toBeDisabled(); await page.unroute('**/handlers'); await box.getByRole('button', {name: 'Thử lại'}).click(); await expect(box.getByRole('button', {name: 'Lưu'})).toBeEnabled();
});
test('rời trang khi đang nhập hồ sơ mới thì không bị kéo trở lại; email sai báo đúng ô', async ({page}) => {
  await login(page, 'dieuphoi', '/#new-case'); await page.getByRole('textbox', {name: 'Tác giả hoặc nhóm'}).fill('Tổ Thử'); await page.getByRole('textbox', {name: 'Tên sáng kiến', exact: true}).fill('Hồ sơ gửi chậm'); await page.getByLabel('Email liên hệ').fill('abc'); const go = page.getByRole('button', {name: 'Tiếp nhận hồ sơ'}); await go.click(); await expect(page.getByLabel('Email liên hệ')).toBeFocused(); await expect(page.getByText('Email chưa đúng')).toBeVisible(); await page.getByLabel('Email liên hệ').fill('');
  await page.route('**/api/v1/cases', async r => { if (r.request().method() !== 'POST') return r.fallback(); await new Promise(f => setTimeout(f, 900)); return r.fallback(); }); await go.click(); await page.locator('.back').click(); await expect(page.locator('#toast')).toContainText('Đã tiếp nhận'); await expect(page).toHaveURL(/#cases$/);
});
test('biên bản đổi trong lúc đang quyết định: báo rõ và phải xác nhận lại', async ({page, browser}) => {
  await login(page, 'haivaitro'); const c = await readyCase(page, browser), round = async () => (await api(page, 'GET', `/cases/${c.id}/rounds`)).items[0], write = async (recommend: string) => { const r = await round(); await api(page, 'POST', `/rounds/${r.id}/minutes`, {version: r.version, summary: 'Tổng hợp ý kiến của hai chuyên gia.', recommend}); }; await write('approved');
  const boss = await another(browser, 'thamquyen'); await openCase(boss, c.id); await boss.getByRole('combobox', {name: 'Kết quả', exact: true}).selectOption('approved'); await boss.getByLabel('Căn cứ quyết định').fill('Thống nhất với biên bản thẩm định.'); const sign = boss.getByRole('checkbox', {name: /xác nhận quyết định này/}); await sign.check();
  const r = await round(); await api(page, 'POST', `/rounds/${r.id}/return-minutes`, {version: r.version, reason: 'Cần viết lại phần tổng hợp.'}); await write('rejected');
  await boss.getByRole('button', {name: 'Ghi nhận kết quả'}).click(); await expect(boss.locator('#do-decide').getByRole('alert')).toContainText('biên bản có thể đã đổi'); await expect(sign).not.toBeChecked(); await expect(boss.getByLabel('Căn cứ quyết định')).toHaveValue('Thống nhất với biên bản thẩm định.'); await boss.context().close();
});
test('gặp xung đột mà chưa có gì mới: thay đổi đến sau vẫn được báo, không gộp lặng lẽ', async ({page, browser}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'review'); await openCase(page, c.id); await ask(page, TEXT); const box = page.getByRole('dialog'), send = box.getByRole('button', {name: 'Gửi yêu cầu'});
  await page.route('**/request-supplement', r => r.fulfill({status: 409, json: {code: 'state_conflict', message: 'Hồ sơ đang ở bước khác.', requestId: 'x', fields: []}})); await send.click(); await expect(box.getByRole('alert')).toBeVisible(); await page.unroute('**/request-supplement');
  const other = await another(browser, 'haivaitro'); await api(other, 'POST', `/cases/${c.id}/set-handler`, {version: c.version, handlerId: null, urgent: true}); await other.context().close(); await setHidden(page, true); await setHidden(page, false); await expect(page.getByText('Ưu tiên', {exact: true})).toBeVisible();
  await send.click(); await expect(box.getByRole('alert')).toContainText('Trang đã lấy bản mới'); await send.click(); await expect(box).toHaveCount(0);
});
test('tải tệp lên bị treo thì hủy được', async ({page}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'eligible'); await api(page, 'POST', `/cases/${c.id}/assignments`, {version: c.version, roundVersion: null, expertIds: ['019b0000-0003-7000-8000-000000000001', '019b0000-0003-7000-8000-000000000002']}); await openCase(page, c.id); await page.route('**/files?**', () => {});
  await page.getByRole('button', {name: /Đính kèm phiếu giấy của PGS/}).click(); const box = page.getByRole('dialog'); await box.getByLabel(/Bản quét phiếu/).setInputFiles({name: 'phieu.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 mau')}); await box.getByRole('checkbox').check(); await box.getByRole('button', {name: 'Lưu phiếu giấy'}).click();
  await box.getByRole('button', {name: 'Hủy tải lên'}).click(); await expect(box).toHaveCount(0); await expect(page.locator('#toast')).toContainText('Đã hủy tải tệp');
});
