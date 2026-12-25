import {api, expect, fits, login, newCase, openCase, openFilters, pickStatus, test} from './help.ts';

test('đăng nhập: báo thiếu, cài hai lớp, vào trang', async ({page}) => {
  await page.goto('/'); await fits(page); await page.getByRole('button', {name: 'Đăng nhập'}).click(); await expect(page.getByRole('alert')).toContainText('Hãy nhập tên đăng nhập'); await expect(page.getByLabel('Tên đăng nhập')).toBeFocused();
  await page.getByLabel('Tên đăng nhập').fill('khongco@example.test'); await page.locator('#password').fill('x'); await page.keyboard.press('Enter'); await expect(page.getByRole('alert')).toContainText('chưa đúng'); await expect(page.locator('#password')).toBeFocused();
  await page.route('**/auth/mfa/enroll', r => r.fulfill({json: {secret: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/InnovationWorks:mau?secret=JBSWY3DPEHPK3PXP&issuer=InnovationWorks'}}));
  await page.route('**/auth/login', async r => { const x = await r.fetch(), d = await x.json(); await r.fulfill({response: x, json: {...d, mfa: 'enroll'}}); });
  await page.getByLabel('Tên đăng nhập').fill('dieuphoi@example.test'); await page.keyboard.press('Enter'); await page.getByRole('button', {name: 'Bắt đầu cài'}).click(); await expect(page.getByRole('img', {name: /Mã QR/})).toBeVisible(); await expect(page.getByText('JBSWY3DPEHPK3PXP')).toBeVisible(); await fits(page);
  await page.getByLabel('Mã sáu số').fill('12'); await page.getByRole('button', {name: 'Xác nhận'}).click(); await expect(page.getByRole('alert')).toContainText('sáu chữ số'); await page.getByLabel('Mã sáu số').fill('123 456'); await page.keyboard.press('Enter'); await expect(page.locator('.layout')).toBeVisible();
});
test('nút theo quyền máy chủ trả về', async ({page}) => {
  await login(page, 'thamquyen'); await expect(page.locator('table.list tbody tr').first()).toBeVisible(); await expect(page.getByRole('link', {name: 'Nhập hồ sơ trực tiếp'})).toHaveCount(0); await expect(page.getByLabel('Cán bộ phụ trách')).toHaveCount(0);
  const c = (await api(page, 'GET', '/cases?q=SK-2026-0006')).items[0]; await openCase(page, c.id); await expect(page.locator('.next button')).toHaveCount(0); await expect(page.getByText('hiển thị sau khi điều phối viên lập biên bản')).toBeVisible();
  await page.goto('/#new-case'); await expect(page.getByRole('heading', {name: 'Không mở được trang này'})).toBeVisible();
});
test('ngoài đơn vị thì không thấy; quản trị kỹ thuật chưa có màn hình', async ({page, browser}) => {
  await login(page, 'donvikhac'); await expect(page.locator('.page-head')).toContainText('Trường Quản trị Sông Cả'); await expect(page.getByLabel('Đơn vị quản lý')).toHaveCount(0);
  await page.goto('/#case/019b0000-0005-7000-8000-000000000001'); await expect(page.getByRole('heading', {name: 'Không mở được hồ sơ'})).toBeVisible(); await page.goto('/#la-gi'); await expect(page.getByRole('heading', {name: 'Không có trang này'})).toBeVisible();
  const c = await browser.newContext(), p = await c.newPage(); await login(p, 'kythuat'); await expect(p.getByRole('heading', {name: /chưa có trên trang mới/})).toBeVisible(); await c.close();
});
test('danh sách: lọc, tìm, xem thêm, nhớ bộ lọc khi quay lại', async ({page}) => {
  await login(page, 'dieuphoi'); for (let i = 0; i < 18; i++) await newCase(page); await page.reload(); const rows = page.locator('table.list tbody tr'); await expect(rows).toHaveCount(25);
  await page.getByRole('button', {name: 'Xem thêm'}).click(); await expect.poll(() => rows.count()).toBeGreaterThan(25); await expect(rows.nth(25).getByRole('link')).toBeFocused(); const ids = await rows.locator('a').evaluateAll(x => x.map(a => (a as HTMLAnchorElement).hash)); expect(new Set(ids).size).toBe(ids.length);
  await page.getByLabel('Tìm hồ sơ').fill('than sinh học'); await expect(rows).toHaveCount(1); await expect(page.getByText('1 hồ sơ', {exact: true})).toBeVisible(); await rows.getByRole('link').click(); await expect(page.locator('.next')).toBeVisible(); await page.goBack(); await expect(page.getByLabel('Tìm hồ sơ')).toHaveValue('than sinh học'); await expect(rows).toHaveCount(1);
  await pickStatus(page, 'Kết thúc'); await expect(page.getByText('Không có hồ sơ phù hợp bộ lọc.')).toBeVisible(); await page.getByRole('button', {name: 'Bỏ lọc'}).click(); await expect(rows).toHaveCount(25);
  await pickStatus(page, 'Việc của tôi'); await expect(rows.first()).toBeVisible(); await expect(rows.filter({hasText: 'Kết thúc'})).toHaveCount(0); await openFilters(page); await page.getByRole('combobox', {name: 'Lĩnh vực'}).selectOption({label: 'Dịch vụ công'}); await expect(rows).toHaveCount(1); await fits(page);
});
test('dùng bằng bàn phím: tab, hộp thoại, Esc không làm mất chữ', async ({page}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'review'); await openCase(page, c.id);
  const tab = page.getByRole('tab', {name: 'Phân loại'}); await tab.focus(); await page.keyboard.press('ArrowRight'); await expect(page.getByRole('tab', {name: 'Thẩm định'})).toBeFocused(); await expect(page.getByRole('tab', {name: 'Thẩm định'})).toHaveAttribute('aria-selected', 'true'); await page.keyboard.press('Home'); await expect(page.getByRole('tab', {name: 'Hồ sơ'})).toBeFocused();
  const open = page.getByRole('button', {name: 'Gia hạn'}); await open.focus(); await page.keyboard.press('Enter'); const box = page.getByRole('dialog'); await expect(box).toBeVisible(); await expect(box.getByLabel('Thêm số ngày')).toBeFocused();
  await page.keyboard.press('Escape'); await expect(box).toHaveCount(0); await expect(open).toBeFocused();
  await page.keyboard.press('Enter'); await box.getByLabel('Lý do').fill('Chờ tác giả đi công tác về.'); page.once('dialog', d => d.dismiss()); await page.keyboard.press('Escape'); await expect(box.getByLabel('Lý do')).toHaveValue('Chờ tác giả đi công tác về.');
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await expect(box.getByRole('button', {name: 'Gia hạn'})).toBeFocused(); await page.keyboard.press('Enter'); await expect(box).toHaveCount(0); await expect(page.locator('#toast')).toContainText('Đã gia hạn'); await expect(open).toBeFocused();
});
