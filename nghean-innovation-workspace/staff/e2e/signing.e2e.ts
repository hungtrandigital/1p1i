import {writeFileSync} from 'node:fs';
import type {Page} from '@playwright/test';
import {another, api, expect, login, newCase, openCase, readyCase, setHidden, test} from './help.ts';

/* Ký thì phải ký đúng thứ đang thấy, và đúng tên người ký. */
const roundOf = async (p: Page, id: string) => (await api(p, 'GET', `/cases/${id}/rounds`)).items[0];
const write = async (p: Page, id: string, summary: string, recommend: string) => { const r = await roundOf(p, id); await api(p, 'POST', `/rounds/${r.id}/minutes`, {version: r.version, summary, recommend}); };
const rewrite = async (p: Page, id: string) => { const r = await roundOf(p, id); await api(p, 'POST', `/rounds/${r.id}/return-minutes`, {version: r.version, reason: 'Cần viết lại phần này.'}); await write(p, id, 'Bản hai không đồng ý', 'rejected'); };
const back = async (p: Page) => { await setHidden(p, true); await setHidden(p, false); };
const EXPERTS = ['019b0000-0003-7000-8000-000000000001', '019b0000-0003-7000-8000-000000000002'];

for (const how of ['báo lỗi', 'treo']) test('biên bản bị viết lại mà tải bản mới ' + how + ': không ký được, tải được rồi mới ký', async ({page, browser}) => {
  await login(page, 'haivaitro'); const c = await readyCase(page, browser); await write(page, c.id, 'Bản một đồng ý hoàn toàn', 'approved'); const boss = await another(browser, 'thamquyen'); await openCase(boss, c.id); const form = boss.locator('#do-decide');
  await expect(boss.getByText('Bản một đồng ý')).toBeVisible(); await expect(form).toBeVisible(); await rewrite(page, c.id);
  await boss.route('**/rounds/*/minutes', r => { if (r.request().method() !== 'GET') return r.fallback(); if (how === 'báo lỗi') return r.fulfill({status: 500, json: {code: 'internal', message: 'Máy chủ gặp lỗi.', requestId: 'x', fields: []}}); });
  await back(boss); await expect(form).toBeHidden(); await expect(boss.getByText('Bản một đồng ý')).toHaveCount(0); await expect(boss.getByText(how === 'treo' ? 'Đang tải biên bản' : 'Cần xem biên bản rồi mới quyết định được')).toBeVisible();
  await boss.unroute('**/rounds/*/minutes'); if (how === 'treo') await back(boss); else await boss.getByRole('button', {name: 'Thử lại'}).click(); await expect(boss.getByText('Bản hai không đồng ý')).toBeVisible(); await expect(form).toBeVisible(); await boss.context().close();
});
test('mở hồ sơ mà biên bản chưa tải được thì chưa có ô quyết định', async ({page, browser}) => {
  await login(page, 'haivaitro'); const c = await readyCase(page, browser); await write(page, c.id, 'Bản một đồng ý hoàn toàn', 'approved'); const boss = await another(browser, 'thamquyen'); await boss.route('**/rounds/*/minutes', () => {}); await openCase(boss, c.id); await expect(boss.getByText('Đang tải biên bản')).toBeVisible(); await expect(boss.locator('#do-decide')).toBeHidden(); await boss.context().close();
});
test('phiếu đánh giá chưa tải lại được thì báo và chưa cho lập biên bản', async ({page, browser}) => {
  await login(page, 'dieuphoi'); const c = await readyCase(page, browser); await openCase(page, c.id); const go = page.getByRole('button', {name: 'Lập biên bản, trình quyết định'}); await expect(go).toBeEnabled();
  await page.route('**/rounds/*/reviews', r => r.fulfill({status: 500, json: {code: 'internal', message: 'Máy chủ gặp lỗi.', requestId: 'x', fields: []}})); await back(page); await expect(page.getByText('Chưa lấy được phiếu mới nhất')).toBeVisible(); await expect(go).toBeDisabled();
  await page.unroute('**/rounds/*/reviews'); await page.getByRole('button', {name: 'Thử lại'}).click(); await expect(go).toBeEnabled();
});

const paper = async (page: Page) => { await login(page, 'dieuphoi'); const c = await newCase(page, 'eligible'); await api(page, 'POST', `/cases/${c.id}/assignments`, {version: c.version, roundVersion: null, expertIds: EXPERTS}); await openCase(page, c.id); return c; };
/* Tệp thật trên đĩa: chọn lại thì trình duyệt thấy đúng ngày sửa cũ. */
const scan = () => { const path = test.info().outputPath('phieu.pdf'); writeFileSync(path, '%PDF-1.4 mau'); return path; };
const upload = async (page: Page, file: string) => { await page.getByRole('button', {name: /Đính kèm phiếu giấy của PGS/}).click(); const box = page.getByRole('dialog'); await box.getByLabel(/Bản quét phiếu/).setInputFiles(file); await box.getByRole('checkbox').check(); await box.getByRole('button', {name: 'Lưu phiếu giấy'}).click(); return box; };
/* Máy chủ đã nhận tệp nhưng câu trả lời tới chậm. */
const slow = async (page: Page) => { const x = {release: () => {}, ids: [] as string[]}; await page.route('**/files?**', async r => { const reply = await r.fetch(), first = !x.ids.length; x.ids.push((await reply.json()).id); if (first) await new Promise<void>(f => { x.release = f; }); await r.fulfill({response: reply}).catch(() => {}); }); return x; };

test('đổi người ngay trong tab đang tải tệp: phiếu cũng không được gửi', async ({page, context}) => {
  const c = await paper(page), held = await slow(page), sent: string[] = []; page.on('request', r => { if (r.url().includes('paper-review')) sent.push(r.headers()['x-account']!); }); await upload(page, scan()); await expect.poll(() => held.ids.length).toBe(1);
  const tab = await context.newPage(); await tab.goto('/'); await tab.locator('#signout').click(); await expect(page.getByLabel('Tên đăng nhập')).toBeVisible(); await tab.close();
  await page.getByLabel('Tên đăng nhập').fill('haivaitro@example.test'); await page.locator('#password').fill('x'); await page.getByRole('button', {name: 'Đăng nhập'}).click(); await page.getByLabel('Mã sáu số').fill('123456'); await page.getByRole('button', {name: 'Xác nhận'}).click(); await expect(page.locator('.layout')).toBeVisible();
  held.release(); await page.waitForTimeout(800); expect(sent).toEqual([]); expect((await roundOf(page, c.id)).assignments.every((a: {state: string}) => a.state === 'pending')).toBe(true);
});
test('hủy tải tệp rồi chọn lại đúng tệp: máy chủ chỉ có một bản', async ({page}) => {
  const c = await paper(page), held = await slow(page), file = scan(); let box = await upload(page, file); await expect.poll(() => held.ids.length).toBe(1); await box.getByRole('button', {name: 'Hủy tải lên'}).click(); await expect(box).toHaveCount(0); held.release();
  box = await upload(page, file); await expect(box).toHaveCount(0); expect(held.ids).toHaveLength(2); expect(held.ids[1]).toBe(held.ids[0]); expect((await roundOf(page, c.id)).assignments.filter((a: {state: string}) => a.state === 'submitted')).toHaveLength(1);
});
test('xung đột nói rõ người kia đã đổi gì; con trỏ về nút gửi', async ({page, browser}) => {
  await login(page, 'dieuphoi'); const c = await newCase(page, 'review'); await openCase(page, c.id); const other = await another(browser, 'haivaitro'), get = () => api(other, 'GET', '/cases/' + c.id), box = page.getByRole('dialog');
  await page.getByRole('button', {name: 'Gia hạn', exact: true}).click(); await box.getByLabel('Lý do').fill('Cần thêm thời gian rà soát.'); await api(other, 'POST', `/cases/${c.id}/extend-due`, {version: (await get()).version, days: 7, reason: 'Người kia cũng đã gia hạn.'}); const go = box.getByRole('button', {name: 'Gia hạn'}); await go.click();
  await expect(box.getByRole('alert')).toContainText('người khác có thể đã gia hạn'); await expect(go).toBeFocused(); await box.getByRole('button', {name: 'Hủy'}).focus(); page.once('dialog', d => d.accept()); await page.keyboard.press('Enter'); await expect(box).toHaveCount(0);
  const people = (await api(page, 'GET', '/handlers')).items as {id: string; name: string}[]; await page.getByRole('button', {name: 'Giao phụ trách'}).click(); await box.getByLabel('Cán bộ phụ trách').selectOption(people[0]!.id); await api(other, 'POST', `/cases/${c.id}/set-handler`, {version: (await get()).version, handlerId: people[1]!.id, urgent: false}); await box.getByRole('button', {name: 'Lưu'}).click(); await expect(box.getByRole('alert')).toContainText(`Cán bộ phụ trách thành “${people[1]!.name}”`); await other.context().close();
});
test('lệnh ký gửi đúng mã của biên bản và các phiếu đang hiện; máy chủ báo đã khác thì phải xác nhận lại', async ({page, browser}) => {
  await login(page, 'haivaitro'); const c = await readyCase(page, browser), r = await roundOf(page, c.id), shown = (await api(page, 'GET', `/rounds/${r.id}/reviews`)).items.map((x: {id: string}) => x.id).sort(); await openCase(page, c.id);
  const sent: Record<string, any>[] = []; page.on('request', q => { if (q.method() === 'POST' && /\/rounds\/[^/]+\/(minutes|decision)$/.test(q.url())) sent.push(q.postDataJSON()); });
  await page.getByLabel('Tổng hợp ý kiến').fill('Hai chuyên gia thống nhất ý kiến.'); await page.getByLabel('Đề xuất kết quả').selectOption('approved'); const sign = page.getByRole('checkbox', {name: /xác nhận biên bản này/}); await sign.check();
  /* Máy chủ thấy danh sách phiếu đã khác dù version chưa đổi. */
  await page.route('**/rounds/*/minutes', q => q.request().method() === 'POST' ? q.fulfill({status: 409, json: {code: 'version_conflict', message: 'Mục này vừa được người khác thay đổi.', requestId: 'x', fields: [{path: 'body/reviewIds', code: 'stale'}]}}) : q.fallback()); const go = page.getByRole('button', {name: 'Lập biên bản, trình quyết định'}); await go.click(); await expect(page.locator('#do-minutes').getByRole('alert')).toContainText('Xem lại các phiếu đánh giá'); await expect(sign).not.toBeChecked(); await page.unroute('**/rounds/*/minutes');
  await sign.check(); await go.click(); await expect(page.locator('#toast')).toContainText('Đã lập biên bản'); expect([...sent.at(-1)!.reviewIds].sort()).toEqual(shown);
  const boss = await another(browser, 'thamquyen'), body: Record<string, any>[] = []; await openCase(boss, c.id); const id = (await api(boss, 'GET', `/rounds/${r.id}/minutes`)).items[0].id; boss.on('request', q => { if (q.method() === 'POST' && q.url().endsWith('/decision')) body.push(q.postDataJSON()); });
  await boss.getByRole('combobox', {name: 'Kết quả', exact: true}).selectOption('approved'); await boss.getByLabel('Căn cứ quyết định').fill('Thống nhất với biên bản thẩm định.'); await boss.getByRole('checkbox', {name: /xác nhận quyết định này/}).check(); await boss.getByRole('button', {name: 'Ghi nhận kết quả'}).click(); await expect(boss.locator('#toast')).toContainText('Đã ghi nhận'); expect(body[0]!.minutesId).toBe(id); await boss.context().close();
});
test('trang tự lấy biên bản mới: dấu xác nhận bị bỏ, chữ còn nguyên, ký lại thì gửi đúng biên bản mới ngay lần đầu', async ({page, browser}) => {
  await login(page, 'haivaitro'); const c = await readyCase(page, browser); await write(page, c.id, 'Bản một đồng ý hoàn toàn', 'approved'); const boss = await another(browser, 'thamquyen'); await openCase(boss, c.id); const sign = boss.getByRole('checkbox', {name: /xác nhận quyết định này/}), reason = boss.getByLabel('Căn cứ quyết định');
  await boss.getByRole('combobox', {name: 'Kết quả', exact: true}).selectOption('rejected'); await reason.fill('Căn cứ theo biên bản thẩm định.'); await sign.check(); await rewrite(page, c.id); await back(boss); await expect(boss.getByText('Bản hai không đồng ý')).toBeVisible(); await expect(sign).not.toBeChecked(); await expect(reason).toHaveValue('Căn cứ theo biên bản thẩm định.'); await expect(boss.locator('#do-decide').getByRole('alert')).toContainText('đánh dấu xác nhận lại');
  const codes: number[] = []; boss.on('response', r => { if (r.url().endsWith('/decision')) codes.push(r.status()); }); await sign.check(); await boss.getByRole('button', {name: 'Ghi nhận kết quả'}).click(); await expect(boss.locator('#toast')).toContainText('Đã ghi nhận'); expect(codes).toEqual([200]); await boss.context().close();
});
for (const how of ['phiếu tới trước vòng', 'vòng tới trước phiếu', 'lần đầu tải phiếu bị lỗi']) test('một phiếu vừa bị loại, ' + how + ': bỏ dấu xác nhận, ký lại thì được nhận ngay', async ({page, browser}) => {
  await login(page, 'haivaitro'); const c = await readyCase(page, browser, 3), other = await another(browser, 'dieuphoi'); await openCase(page, c.id); await expect(page.locator('article.review')).toHaveCount(3);
  const sign = page.getByRole('checkbox', {name: /xác nhận biên bản này/}), summary = page.getByLabel('Tổng hợp ý kiến'), go = page.getByRole('button', {name: 'Lập biên bản, trình quyết định'}), notice = page.locator('#do-minutes').getByRole('alert'); await summary.fill('Các chuyên gia thống nhất ý kiến.'); await page.getByLabel('Đề xuất kết quả').selectOption('approved'); await sign.check();
  const r = await roundOf(other, c.id), list = (await api(other, 'GET', `/rounds/${r.id}/reviews`)).items; await api(other, 'POST', `/reviews/${list[0].id}/exclude`, {version: r.version, reason: 'Có quan hệ với tác giả.'});
  const late = how === 'phiếu tới trước vòng' ? '**/cases/*/rounds' : '**/rounds/*/reviews', broken = how === 'lần đầu tải phiếu bị lỗi'; await page.route(late, async q => { if (broken) return q.fulfill({status: 500, json: {code: 'internal', message: 'Máy chủ gặp lỗi.', requestId: 'x', fields: []}}); await new Promise(f => setTimeout(f, 700)); await q.fallback(); });
  await back(page); if (broken) { await expect(page.getByText('Chưa lấy được phiếu mới nhất')).toBeVisible(); await expect(go).toBeDisabled(); await page.unroute(late); /* Trang có thể tự tải lại xong trước khi kịp bấm. */ await page.getByRole('button', {name: 'Thử lại'}).click({timeout: 2000}).catch(() => {}); }
  await expect(page.locator('article.review').getByText('Đã loại', {exact: true})).toBeVisible(); await expect(sign).not.toBeChecked(); await page.waitForTimeout(1800); await expect(sign).not.toBeChecked(); await expect(notice).toContainText('đánh dấu xác nhận lại'); await expect(summary).toHaveValue('Các chuyên gia thống nhất ý kiến.');
  const codes: number[] = []; page.on('response', x => { if (x.request().method() === 'POST' && x.url().endsWith('/minutes')) codes.push(x.status()); }); await sign.check(); await go.click(); await expect(page.locator('#toast')).toContainText('Đã lập biên bản'); expect(codes).toEqual([200]); await other.context().close();
});
test('đánh dấu khi phiếu chưa tải được: tải xong thì phải đánh dấu lại', async ({page, browser}) => {
  await login(page, 'haivaitro'); const c = await readyCase(page, browser); await page.route('**/rounds/*/reviews', q => q.fulfill({status: 500, json: {code: 'internal', message: 'Máy chủ gặp lỗi.', requestId: 'x', fields: []}})); await openCase(page, c.id); const sign = page.getByRole('checkbox', {name: /xác nhận biên bản này/}); await sign.check();
  await page.unroute('**/rounds/*/reviews'); await page.getByRole('button', {name: 'Thử lại'}).click(); await expect(page.locator('article.review')).toHaveCount(2); await expect(sign).not.toBeChecked(); await expect(page.locator('#do-minutes').getByRole('alert')).toContainText('đánh dấu xác nhận lại');
});
test('gửi lúc mất mạng, rồi một phiếu bị loại: bỏ dấu xác nhận và lần gửi cũ, ký lại thì được nhận ngay', async ({page, browser}) => {
  await login(page, 'haivaitro'); const c = await readyCase(page, browser, 3), other = await another(browser, 'dieuphoi'); await openCase(page, c.id); await expect(page.locator('article.review')).toHaveCount(3);
  const sign = page.getByRole('checkbox', {name: /xác nhận biên bản này/}), summary = page.getByLabel('Tổng hợp ý kiến'), go = page.getByRole('button', {name: 'Lập biên bản, trình quyết định'}), notice = page.locator('#do-minutes').getByRole('alert'); await summary.fill('Các chuyên gia thống nhất ý kiến.'); await page.getByLabel('Đề xuất kết quả').selectOption('approved'); await sign.check();
  await page.route('**/rounds/*/minutes', q => q.request().method() === 'POST' ? q.abort() : q.fallback()); await go.click(); await expect(notice).toBeVisible(); await expect(sign).toBeChecked(); await page.unroute('**/rounds/*/minutes');
  /* Chưa có gì đổi thì lần gửi cũ và dấu xác nhận còn nguyên. */ await back(page); await page.waitForTimeout(800); await expect(sign).toBeChecked();
  const r = await roundOf(other, c.id), list = (await api(other, 'GET', `/rounds/${r.id}/reviews`)).items; await api(other, 'POST', `/reviews/${list[0].id}/exclude`, {version: r.version, reason: 'Có quan hệ với tác giả.'}); await back(page);
  await expect(page.locator('article.review').getByText('Đã loại', {exact: true})).toBeVisible(); await expect(sign).not.toBeChecked(); await expect(notice).toContainText('đánh dấu xác nhận lại'); await expect(summary).toHaveValue('Các chuyên gia thống nhất ý kiến.');
  const codes: number[] = []; page.on('response', x => { if (x.request().method() === 'POST' && x.url().endsWith('/minutes')) codes.push(x.status()); }); await sign.check(); await go.click(); await expect(page.locator('#toast')).toContainText('Đã lập biên bản'); expect(codes).toEqual([200]); await other.context().close();
});
