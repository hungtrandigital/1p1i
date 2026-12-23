import {another, api, expect, fits, login, openCase, readyCase, test} from './help.ts';

test('một hồ sơ đi từ tiếp nhận tới quyết định', async ({page, browser}, info) => {
  await login(page, 'dieuphoi'); await fits(page);
  await page.getByRole('link', {name: 'Nhập hồ sơ trực tiếp'}).click();
  await page.getByRole('button', {name: 'Tiếp nhận hồ sơ'}).click(); await expect(page.getByLabel('Tác giả hoặc nhóm')).toBeFocused(); await expect(page.getByText('Hãy điền mục này.')).toHaveCount(2);
  const title = 'Trạm đo độ mặn ' + info.project.name;
  for (const [k, v] of [['Tác giả hoặc nhóm', 'Nhóm Cửa Lạch'], ['Tên sáng kiến', title], ['Vấn đề cần giải quyết', 'Nước mặn vào ruộng mà không biết trước.'], ['Hướng giải quyết', 'Trạm đo nhỏ báo về điện thoại.'], ['Đối tượng hưởng lợi', 'Hộ trồng lúa ven biển'], ['Sản phẩm bàn giao', 'Hai trạm mẫu']]) await page.getByRole('textbox', {name: k!, exact: true}).fill(v!);
  await fits(page); await page.getByRole('button', {name: 'Tiếp nhận hồ sơ'}).click();
  await expect(page.getByRole('heading', {level: 1, name: title})).toBeVisible(); const id = page.url().split('/').at(-1)!, next = page.locator('.next');

  await page.getByRole('button', {name: 'Bắt đầu rà soát'}).click(); await expect(next).toContainText('Mục tiêu, tiêu chí nghiệm thu'); await expect(page.getByRole('button', {name: 'Xác nhận đủ điều kiện'})).toHaveCount(0);
  await page.getByRole('button', {name: 'Yêu cầu bổ sung'}).click(); const box = page.getByRole('dialog'); await box.getByLabel('Nội dung tác giả').fill('ngắn'); await box.getByRole('button', {name: 'Gửi yêu cầu'}).click(); await expect(box.getByText('ít nhất 10 ký tự')).toBeVisible();
  await box.getByLabel('Nội dung tác giả').fill('Bổ sung mục tiêu đo được của trạm.'); await fits(page); await box.getByRole('button', {name: 'Gửi yêu cầu'}).click(); await expect(box).toBeHidden(); await expect(next).toContainText('Bổ sung mục tiêu đo được');
  await page.getByRole('button', {name: 'Nhập bản bổ sung'}).click(); await box.getByLabel('Mục tiêu, tiêu chí nghiệm thu').fill('Báo trước ít nhất 6 giờ'); await box.getByRole('button', {name: 'Lưu bản bổ sung'}).click();
  await expect(page.locator('.page-head')).toContainText('Phiên bản 2');

  await page.getByRole('tab', {name: 'Phân loại'}).click();
  for (const [k, v] of [['Lĩnh vực', 'Nông nghiệp'], ['Địa bàn', 'Khu vực ven biển'], ['Đối tượng hưởng lợi', 'Nông dân, hợp tác xã'], ['Loại giải pháp', 'Sản phẩm vật lý'], ['Mức độ hoàn thiện', 'Mẫu thử'], ['Mục đích hỗ trợ', 'Kiểm chứng, thử nghiệm']]) await page.getByRole('combobox', {name: k!}).selectOption({label: v!});
  await page.getByRole('button', {name: 'Xác nhận phân loại'}).click(); await page.getByRole('button', {name: 'Xác nhận đủ điều kiện'}).click();

  const experts = page.getByRole('group', {name: 'Chọn chuyên gia'}); await experts.getByRole('checkbox', {name: /Hoàng Khắc Duy/}).check(); await page.getByRole('button', {name: 'Phân công', exact: true}).click(); await expect(page.getByText('Chưa đủ số lượng tối thiểu.')).toBeVisible();
  await experts.getByRole('checkbox', {name: /Cao Thị Nhã Uyên/}).check(); await page.getByRole('button', {name: 'Phân công', exact: true}).click(); await expect(next).toContainText('Đã nhận 0/2 phiếu'); await fits(page);

  /* Chuyên gia nộp phiếu qua API vì màn hình chấm làm ở bước sau; người còn lại gửi phiếu giấy. */
  const expert = await another(browser, 'chuyengia1'), mine = (await api(expert, 'GET', '/my/assignments')).items.find((x: {title: string}) => x.title === title), m = await api(expert, 'POST', `/my/assignments/${mine.id}/accept`, {version: mine.version, noConflict: true});
  await api(expert, 'POST', `/my/assignments/${mine.id}/submit`, {version: m.version, scores: m.criteria.map((k: {id: string}) => ({criterion: k.id, score: 4, reason: 'Có cơ sở và cách kiểm chứng.'})), recommend: 'approved', comment: ''}); await expert.context().close();
  let uploads = 0; page.on('request', r => { if (r.method() === 'POST' && r.url().includes('/files')) uploads++; });
  await page.getByRole('button', {name: /Đính kèm phiếu giấy của PGS/}).click(); await box.getByRole('button', {name: 'Lưu phiếu giấy'}).click(); await expect(box.getByText('Hãy chọn tệp.')).toBeVisible();
  await box.getByLabel(/Bản quét phiếu/).setInputFiles({name: 'phieu.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 mau')}); await box.getByLabel('Khuyến nghị trên phiếu').selectOption('approved'); await box.getByRole('checkbox').check(); await box.getByRole('button', {name: 'Lưu phiếu giấy'}).click();
  /* Chuyên gia vừa nộp nên bản đang xem đã cũ: trang lấy bản mới, giữ lựa chọn, gửi lại là xong. */
  await expect(box.getByRole('alert')).toContainText('Trang đã lấy bản mới'); await expect(box.getByRole('checkbox')).not.toBeChecked(); await box.getByRole('checkbox').check(); await box.getByRole('button', {name: 'Lưu phiếu giấy'}).click(); await expect(box).toBeHidden(); expect(uploads).toBe(1);
  await expect(next).toContainText('có thể lập biên bản'); await expect(page.getByText('80/100').first()).toBeVisible();
  await page.getByRole('button', {name: 'Đến phần lập biên bản'}).click(); await expect(page.locator('#do-minutes')).toBeInViewport(); await expect(page.locator('#do-minutes')).toBeFocused();
  await page.getByLabel('Tổng hợp ý kiến').fill('Hai chuyên gia cùng đề nghị làm thử.'); await page.getByLabel('Đề xuất kết quả').selectOption('approved'); await page.getByRole('checkbox', {name: 'Tôi, Nguyễn Hoài An, xác nhận biên bản này'}).check(); await page.getByRole('button', {name: 'Lập biên bản, trình quyết định'}).click(); await expect(next).toContainText('chờ người có thẩm quyền');

  const boss = await another(browser, 'thamquyen'); await boss.setViewportSize(page.viewportSize()!); await boss.goto('/#case/' + id); await expect(boss.getByRole('heading', {name: 'Quyết định kết quả thẩm định'})).toBeVisible(); await fits(boss);
  await boss.getByRole('combobox', {name: 'Kết quả', exact: true}).selectOption('approved'); await boss.getByLabel('Căn cứ quyết định').fill('Thống nhất với biên bản thẩm định.'); await boss.getByRole('button', {name: 'Ghi nhận kết quả'}).click(); await expect(boss.getByText('Cần xác nhận mục này.')).toBeVisible(); await boss.getByRole('checkbox', {name: /xác nhận quyết định này/}).check(); await boss.getByRole('button', {name: 'Ghi nhận kết quả'}).click(); await expect(boss.locator('.next')).toContainText('Kết quả thẩm định: Chấp thuận'); await boss.context().close();
  await page.reload(); await expect(next).toContainText('Kết quả thẩm định: Chấp thuận'); await page.getByRole('tab', {name: 'Lịch sử'}).click(); await expect(page.getByText('Quyết định kết quả')).toBeVisible(); await fits(page);
});

test('một người có hai vai trò làm liền biên bản rồi quyết định; bật quy tắc tách người thì không', async ({page, browser}) => {
  await login(page, 'haivaitro'); const c = await readyCase(page, browser); await openCase(page, c.id);
  await page.getByLabel('Tổng hợp ý kiến').fill('Hai chuyên gia cùng đề nghị làm thử.'); await page.getByLabel('Đề xuất kết quả').selectOption('approved'); await page.getByRole('checkbox', {name: /xác nhận biên bản này/}).check(); await page.getByRole('button', {name: 'Lập biên bản, trình quyết định'}).click();
  await page.getByRole('button', {name: 'Đến phần quyết định'}).click(); await expect(page.locator('#do-decide')).toBeInViewport(); await expect(page.getByText('Bạn cũng là người lập biên bản này')).toBeVisible();
  /* Máy chủ không cho quyết định thì trang không mời quyết định. */
  await page.route('**/cases/*/rounds', async r => { const x = await r.fetch(), d = await x.json(); d.items.forEach((y: {actions: string[]}) => { y.actions = y.actions.filter(a => a !== 'decision.create'); }); await r.fulfill({response: x, json: d}); });
  await page.reload(); await expect(page.locator('.next')).toContainText('chờ người có thẩm quyền'); await expect(page.locator('#do-decide')).toHaveCount(0); await page.unroute('**/cases/*/rounds'); await page.reload();
  await page.getByRole('combobox', {name: 'Kết quả', exact: true}).selectOption('approved'); await page.getByLabel('Căn cứ quyết định').fill('Thống nhất với biên bản thẩm định.'); await page.getByRole('checkbox', {name: /xác nhận quyết định này/}).check(); await page.getByRole('button', {name: 'Ghi nhận kết quả'}).click();
  await expect(page.getByText('cũng là người lập biên bản')).toBeVisible(); await page.getByRole('tab', {name: 'Lịch sử'}).click(); await expect(page.getByText('Một người vừa lập biên bản vừa quyết định')).toBeVisible();
});
