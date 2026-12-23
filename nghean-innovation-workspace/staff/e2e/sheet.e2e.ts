import type {Page} from '@playwright/test';
import {account, answer, api, begin, expect, fits, login, openCase, newCase, saved, setHidden, setup, test} from './help.ts';

/* Mỗi test là một cách làm mất chữ, lộ chữ hoặc nộp nhầm đã từng xảy ra. */
const WHY = 'Lý do chọn mức này';
test('mở trang báo không chấm rồi quay lại: chữ đã lưu còn nguyên, báo không chấm được ngay lần đầu', async ({page, browser}) => {
  const {p, id, read} = await begin(page, browser); await p.getByLabel(WHY).fill('Lý do dài đã được lưu'); await saved(p); await p.getByRole('button', {name: 'Quay lại'}).click(); await p.getByRole('link', {name: /không chấm được/}).click(); await p.getByRole('link', {name: 'Quay lại'}).click();
  await p.getByRole('button', {name: 'Chấm tiếp'}).click(); await expect(p.getByLabel(WHY)).toHaveValue('Lý do dài đã được lưu'); expect((await read()).draft.scores[0].reason).toBe('Lý do dài đã được lưu');
  await p.goto(`/#review/${id}/conflict`); await p.getByLabel('Lý do').fill('Tác giả là đồng nghiệp cùng phòng.'); await p.getByRole('button', {name: 'Gửi'}).click(); await expect(p.getByText('Hiện không có hồ sơ nào cần chấm.')).toBeVisible(); await p.context().close();
});
test('hai máy viết khác nhau cùng một câu: không đè, hỏi người dùng giữ câu nào', async ({page, browser}) => {
  const {p, read, elsewhere} = await begin(page, browser); await elsewhere(d => { d.scores[0].reason = 'Câu viết ở máy kia'; return d; }); await p.getByLabel(WHY).fill('Câu viết ở máy này'); await expect(p.getByText('Cần giữ câu nào?')).toBeVisible(); await expect(p.getByText('Máy kia: Câu viết ở máy kia')).toBeVisible(); await fits(p);
  await p.waitForTimeout(1500); expect((await read()).draft.scores[0].reason).toBe('Câu viết ở máy kia'); 
  /* Rời trang rồi mở lại mà chưa chọn: vẫn phải hỏi, và bản của máy kia còn nguyên. */
  await p.locator('header .brand').click(); await p.waitForTimeout(2000); expect((await read()).draft.scores[0].reason).toBe('Câu viết ở máy kia'); await p.goto('/#review/' + (await api(p, 'GET', '/my/assignments')).items[0].id); await expect(p.getByText('Cần giữ câu nào?')).toBeVisible(); await expect(p.getByText('Máy kia: Câu viết ở máy kia')).toBeVisible();
  await p.getByRole('button', {name: 'Giữ của máy này'}).click(); await saved(p); expect((await read()).draft.scores[0].reason).toBe('Câu viết ở máy này'); await p.context().close();
});
test('đang lưu chậm thì đăng xuất, người khác vào: chữ của người trước không bao giờ gửi đi', async ({page, browser}) => {
  const one = await begin(page, browser), {p} = one, two = await setup(page); await account(page, two.e, two.phone); const bodies: string[] = []; let release = () => {};
  await p.route('**/draft', async r => { bodies.push(r.request().postData()!); const x = await r.fetch(); await new Promise<void>(f => { release = f; }); await r.fulfill({response: x}).catch(() => {}); }); await p.getByLabel(WHY).fill('Phần một của A'); await expect.poll(() => bodies.length).toBe(1); await p.getByLabel(WHY).fill('Phần một của A và phần riêng'); p.on('dialog', d => void d.accept()); await p.locator('#signout').click(); await expect(p.getByLabel('Tên đăng nhập')).toBeVisible();
  await p.getByLabel('Tên đăng nhập').fill(two.phone); await p.locator('#password').fill('x'); await p.getByRole('button', {name: 'Đăng nhập'}).click(); await expect(p.getByRole('heading', {name: /quen biết hoặc liên quan/})).toBeVisible(); release(); await p.waitForTimeout(1500); expect(bodies.filter(b => b.includes('phần riêng'))).toEqual([]); await p.context().close();
});
test('máy khác đã nộp trong lúc đang gõ: không xóa trắng, báo đã nộp và cho chép phần đang gõ', async ({page, browser}) => {
  const {p, id, read} = await begin(page, browser), t = await read(); await api(p, 'POST', `/my/assignments/${id}/submit`, {version: t.version, scores: t.criteria.map((k: {id: string}) => ({criterion: k.id, score: 3, reason: 'Nộp từ máy khác rồi.'})), recommend: 'approved', comment: ''}); await p.getByLabel(WHY).fill('Chữ gõ sau khi đã nộp');
  await expect(p.getByRole('heading', {name: 'Đã nộp phiếu'})).toBeVisible(); await expect(p.locator('.rescue')).toHaveValue(/Chữ gõ sau khi đã nộp/); await p.context().close();
});
test('phân công bị thu hồi trong lúc đang gõ: nói đúng, không đổ cho mạng', async ({page, browser}) => {
  const {p, id, ids} = await begin(page, browser), r = (await api(page, 'GET', `/cases/${ids[0]}/rounds`)).items[0]; await api(page, 'POST', `/assignments/${id}/withdraw`, {version: r.version, reason: 'Đổi người chấm cho phù hợp.'}); await p.getByLabel(WHY).fill('Chữ gõ sau khi bị thu hồi');
  await expect(p.getByRole('heading', {name: 'Hồ sơ này không còn được giao để chấm.'})).toBeVisible(); await expect(p.locator('.rescue')).toHaveValue(/bị thu hồi/); await expect(p.getByText('mất kết nối')).toHaveCount(0); await p.context().close();
});
test('đang nộp thì không sửa thêm được; rời tab thì lưu ngay', async ({page, browser}) => {
  const {p, read} = await begin(page, browser); for (let n = 1; n <= 5; n++) await answer(p, n); await p.getByRole('radio').first().check(); await p.getByLabel(/Góp ý thêm/).fill('Vừa gõ xong'); await setHidden(p, true); await expect.poll(async () => (await read()).draft.comment).toBe('Vừa gõ xong'); await setHidden(p, false);
  await p.getByRole('button', {name: 'Xem lại phiếu'}).click(); await p.getByRole('checkbox').check(); let release = () => {}; await p.route('**/submit', async r => { await new Promise<void>(f => { release = f; }); await r.fallback(); }); await p.getByRole('button', {name: 'Nộp phiếu'}).click(); await expect(p.getByText('Đang nộp…')).toBeVisible(); expect(await p.locator('main button').first().evaluate(b => !!b.closest('[inert]'))).toBe(true); release(); await expect(p.getByRole('heading', {name: 'Đã nộp phiếu'})).toBeVisible(); await p.context().close();
});
test('hộp thoại đang mở, kể cả có mật khẩu, cũng bị che khi rời tab', async ({page}) => {
  await login(page, 'dieuphoi'); const {e} = await setup(page); await page.goto('/#expert/' + e.id); const box = page.locator('dialog:not(#cover)'), seen = () => page.evaluate(() => [...document.querySelectorAll('dialog:not(#cover), dialog:not(#cover) *')].filter(x => getComputedStyle(x).visibility === 'visible').length);
  await page.getByRole('button', {name: 'Tạo tài khoản'}).click(); await box.getByRole('button', {name: 'Tạo tài khoản'}).click(); await expect(box.getByText('Mật khẩu chỉ hiện một lần.')).toBeVisible(); expect(await seen()).toBeGreaterThan(0); 
  /* Chỉ chuyển sang cửa sổ khác, trang vẫn nằm cạnh bên. */
  const password = (await box.locator('.secret').nth(1).textContent())!; await page.evaluate(() => { dispatchEvent(new Event('blur')); }); await expect(box.getByText('Đang che mật khẩu')).toBeVisible(); await expect(box.locator('.secret').nth(1)).not.toHaveText(password); expect(await box.locator('textarea').evaluate(t => getComputedStyle(t).color)).toBe('rgba(0, 0, 0, 0)'); await page.evaluate(() => { dispatchEvent(new Event('focus')); }); await expect(box.locator('.secret').nth(1)).toHaveText(password);
  await page.route('**/api/v1/me', r => r.abort()); await setHidden(page, true); expect(await seen()).toBe(0);
  await setHidden(page, false); await expect(page.locator('#cover')).toContainText('Chưa kiểm tra được phiên'); expect(await seen()).toBe(0); await page.unroute('**/api/v1/me'); await page.locator('#cover').getByRole('button', {name: 'Thử lại'}).click(); await expect(box.getByText('Mật khẩu chỉ hiện một lần.')).toBeVisible();
});
test('rời trang khi đang tạo tài khoản: nói rõ phải cấp lại mật khẩu', async ({page}) => {
  await login(page, 'dieuphoi'); const {e} = await setup(page); await page.goto('/#experts'); await page.goto('/#expert/' + e.id); let release = () => {}, got = false; await page.route('**/account', async r => { const x = await r.fetch(); got = true; await new Promise<void>(f => { release = f; }); await r.fulfill({response: x}); }); await page.getByRole('button', {name: 'Tạo tài khoản'}).click(); await page.getByRole('dialog').getByRole('button', {name: 'Tạo tài khoản'}).click(); await expect.poll(() => got).toBe(true); await page.goBack(); await expect(page.getByLabel('Tìm chuyên gia')).toBeVisible(); release(); await expect(page.locator('#toast')).toContainText('cấp lại mật khẩu');
});
test('máy dùng chung: chuyên gia vào sau cán bộ vẫn tới thẳng việc của mình', async ({page}) => {
  await login(page, 'dieuphoi'); const {e, phone} = await setup(page); await account(page, e, phone); const c = await newCase(page); await openCase(page, c.id); await page.locator('#signout').click(); await expect(page.getByLabel('Tên đăng nhập')).toBeVisible(); expect(new URL(page.url()).hash).toBe('');
  await page.getByLabel('Tên đăng nhập').fill(phone); await page.locator('#password').fill('x'); await page.getByRole('button', {name: 'Đăng nhập'}).click(); await expect(page.getByRole('heading', {name: /quen biết hoặc liên quan/})).toBeVisible();
});
test('tải lại hồ sơ bị lỗi: báo đang hiện bản cũ, thử lại được, phiếu đang gõ còn nguyên', async ({page, browser}) => {
  const {p} = await begin(page, browser); await p.getByLabel(WHY).fill('Đang gõ dở'); await saved(p); await p.route(/my\/assignments\/[^/]+$/, r => r.abort()); await setHidden(p, true); await setHidden(p, false); await expect(p.getByText('Chưa cập nhật được hồ sơ này.')).toBeVisible(); await expect(p.getByLabel(WHY)).toHaveValue('Đang gõ dở'); await fits(p);
  await p.unroute(/my\/assignments\/[^/]+$/); await p.getByRole('button', {name: 'Thử lại'}).click(); await expect(p.getByText('Chưa cập nhật được hồ sơ này.')).toHaveCount(0); await expect(p.getByLabel(WHY)).toHaveValue('Đang gõ dở'); await p.context().close();
});
test('dán chữ có dấu dạng tách rời, kèm ký tự ép chiều: lưu đúng một lần, bản lưu sạch', async ({page, browser}) => {
  const {p, read} = await begin(page, browser); let saves = 0; p.on('request', r => { if (r.method() === 'PUT' && r.url().endsWith('/draft')) saves++; });
  await p.getByLabel(WHY).fill('Đề tài có cơ sở \u202evà cách kiểm chứng'.normalize('NFD')); await saved(p); await p.waitForTimeout(2500); expect(saves).toBe(1); expect((await read()).draft.scores[0].reason).toBe('Đề tài có cơ sở và cách kiểm chứng'); await expect(p.getByText('Cần giữ câu nào?')).toHaveCount(0); await p.context().close();
});
test('đang lưu chậm thì máy khác sửa cùng câu: chữ của máy này không bị thay, chọn giữ thì lưu đúng chữ đó', async ({page, browser}) => {
  const {p, read, elsewhere} = await begin(page, browser); let release = () => {}, held = 0; await p.route('**/my/assignments/*/draft', async r => { const reply = await r.fetch(); if (!held++) await new Promise<void>(f => { release = f; }); await r.fulfill({response: reply}); });
  await p.getByLabel(WHY).fill('CHU CUA TOI'); await expect.poll(async () => (await read()).draft?.scores[0].reason).toBe('CHU CUA TOI'); await page.waitForTimeout(100);
  /* Máy kia: cùng tài khoản, không đi qua route đang giữ của trang này. */
  await elsewhere(d => { d.scores[0].reason = 'CHU MAY KIA'; return d; }); await setHidden(p, true); await setHidden(p, false); await expect(p.getByText('Máy kia: CHU MAY KIA')).toBeVisible(); release(); await p.waitForTimeout(1500);
  await expect(p.getByLabel(WHY)).toHaveValue('CHU CUA TOI'); await expect(p.getByText('Máy này: CHU CUA TOI')).toBeVisible(); await p.getByRole('button', {name: 'Giữ của máy này'}).click(); await saved(p); expect((await read()).draft.scores[0].reason).toBe('CHU CUA TOI'); await p.context().close();
});
test('dán chữ dài có dấu tách rời: không bị cắt lặng lẽ; quá dài thì báo và không lưu', async ({page, browser}) => {
  const {p, read} = await begin(page, browser), box = p.getByLabel(WHY); await box.fill('ệ'.repeat(3000).normalize('NFD')); await saved(p); expect((await read()).draft.scores[0].reason).toBe('ệ'.repeat(3000));
  await box.fill('ệ'.repeat(5001).normalize('NFD')); await expect(p.getByText('Câu này dài 5001 ký tự, tối đa 5000. Xin viết ngắn lại.')).toBeVisible(); await expect(p.getByRole('status').filter({hasText: 'Chưa lưu được'})).toBeVisible(); expect((await read()).draft.scores[0].reason).toHaveLength(3000);
  await box.fill('Câu \u202eđã viết lại'); await expect(box).toHaveValue('Câu đã viết lại'); await saved(p); expect((await read()).draft.scores[0].reason).toBe('Câu đã viết lại'); await p.context().close();
});
/* Giữ câu trả lời của lần lưu đầu tiên cho tới khi gọi release(). */
const slowSave = async (p: Page) => { const x = {release: () => {}, held: 0}; await p.route('**/my/assignments/*/draft', async r => { const reply = await r.fetch(); if (!x.held++) await new Promise<void>(f => { x.release = f; }); await r.fulfill({response: reply}); }); return x; };
const leave = async (p: Page) => { await p.getByRole('button', {name: 'Quay lại'}).click(); await p.getByRole('link', {name: /không chấm được/}).click(); await p.getByRole('link', {name: 'Quay lại'}).click(); await p.getByRole('button', {name: /Chấm tiếp|Đọc xong, bắt đầu chấm/}).click(); };
test('câu trả lời lưu tới muộn, rời trang rồi quay lại khi chưa chọn: bảng chọn và chữ còn nguyên', async ({page, browser}) => {
  const {p, read, elsewhere} = await begin(page, browser), slow = await slowSave(p); await p.getByLabel(WHY).fill('CHU CUA TOI'); await expect.poll(async () => (await read()).draft?.scores[0].reason).toBe('CHU CUA TOI');
  await elsewhere(d => { d.scores[0].reason = 'CHU MAY KIA'; return d; }); await setHidden(p, true); await setHidden(p, false); await expect(p.getByText('Máy kia: CHU MAY KIA')).toBeVisible(); slow.release(); await p.waitForTimeout(500);
  await leave(p); await expect(p.getByText('Máy kia: CHU MAY KIA')).toBeVisible(); await expect(p.getByLabel(WHY)).toHaveValue('CHU CUA TOI'); await setHidden(p, true); await setHidden(p, false); await p.waitForTimeout(800); await expect(p.getByText('Máy này: CHU CUA TOI')).toBeVisible(); expect((await read()).draft.scores[0].reason).toBe('CHU MAY KIA');
  await p.getByRole('button', {name: 'Giữ của máy này'}).click(); await saved(p); expect((await read()).draft.scores[0].reason).toBe('CHU CUA TOI'); await p.context().close();
});
test('rời trang lúc đang lưu, máy khác sửa, rồi câu trả lời cũ mới tới: vẫn hỏi, không mất chữ nào', async ({page, browser}) => {
  const {p, id, read, elsewhere} = await begin(page, browser), slow = await slowSave(p); await p.getByLabel(WHY).fill('CHU CUA TOI'); await expect.poll(async () => (await read()).draft?.scores[0].reason).toBe('CHU CUA TOI');
  await p.locator('header .brand').click(); await elsewhere(d => { d.scores[0].reason = 'CHU MAY KIA'; return d; }); await p.goto('/#review/' + id + '/1'); await expect(p.getByText('Máy kia: CHU MAY KIA')).toBeVisible(); slow.release(); await p.waitForTimeout(1500);
  await expect(p.getByText('Máy kia: CHU MAY KIA')).toBeVisible(); await expect(p.getByLabel(WHY)).toHaveValue('CHU CUA TOI'); expect((await read()).draft.scores[0].reason).toBe('CHU MAY KIA'); await p.context().close();
});
test('một máy, mạng chậm: rời trang lúc đang lưu, quay lại gõ tiếp thì không bị hỏi vô cớ', async ({page, browser}) => {
  const {p, read} = await begin(page, browser), slow = await slowSave(p); await p.getByLabel(WHY).fill('Câu thứ nhất.'); await expect.poll(async () => (await read()).draft?.scores[0].reason).toBe('Câu thứ nhất.');
  await leave(p); await p.getByLabel(WHY).fill('Câu thứ nhất. Câu thứ hai.'); await p.waitForTimeout(1500); slow.release(); await saved(p); await expect(p.getByText('Cần giữ câu nào?')).toHaveCount(0); await expect(p.getByLabel(WHY)).toHaveValue('Câu thứ nhất. Câu thứ hai.'); expect((await read()).draft.scores[0].reason).toBe('Câu thứ nhất. Câu thứ hai.'); await p.context().close();
});
test('đã xóa câu mà máy khác vừa sửa: rời trang rồi quay lại vẫn hỏi', async ({page, browser}) => {
  const {p, id, read, elsewhere} = await begin(page, browser); await p.getByLabel(WHY).fill('Chữ ban đầu'); await saved(p); await elsewhere(d => { d.scores[0].reason = 'CHU MAY KIA'; return d; }); await p.getByLabel(WHY).fill(''); await expect(p.getByText('Máy kia: CHU MAY KIA')).toBeVisible();
  await p.locator('header .brand').click(); await expect(p.getByRole('heading', {level: 1})).not.toHaveText('Ý kiến chung'); await p.waitForTimeout(500); await p.goto('/#review/' + id + '/1'); await expect(p.getByText('Máy này: chưa viết')).toBeVisible(); await expect(p.getByLabel(WHY)).toHaveValue(''); expect((await read()).draft.scores[0].reason).toBe('CHU MAY KIA');
  await p.getByRole('button', {name: 'Giữ của máy này'}).click(); await expect.poll(async () => (await read()).draft.scores[0].reason).toBe(''); await p.context().close();
});
test('dán giữa câu chữ có ký tự ép chiều: con trỏ ở ngay sau chữ vừa dán', async ({page, browser}) => {
  const {p} = await begin(page, browser), box = p.getByLabel(WHY); await box.fill('Đầu cuối'); await box.evaluate((t: HTMLTextAreaElement) => { t.focus(); t.setSelectionRange(4, 4); document.execCommand('insertText', false, '\u202egiữa\u202c '); }); await expect(box).toHaveValue('Đầu giữa cuối'); await p.keyboard.type('đây '); await expect(box).toHaveValue('Đầu giữa đây cuối'); await p.context().close();
});
