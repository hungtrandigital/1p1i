import {expect, test as base, type Browser, type Page} from '@playwright/test';

/* Mỗi test đều báo lỗi khi trang có lỗi JavaScript, vi phạm CSP, gọi ra ngoài hoặc tràn ngang. */
export const test = base.extend<{watch: void}>({watch: [async ({context, baseURL}, use) => {
  const bad: string[] = [];
  context.on('weberror', e => bad.push(e.error().message)); context.on('console', m => { if (/Content Security Policy|Warning:|React/i.test(m.text())) bad.push(m.text()); });
  context.on('request', r => { if (!r.url().startsWith(baseURL!) && !r.url().startsWith('blob:')) bad.push('gọi ra ngoài: ' + r.url()); });
  await use(); expect(bad).toEqual([]);
}, {auto: true}]});
export {expect};

/* Chuyên gia không cần có email. */
const LOGIN: Record<string, string> = {chuyengia2: '0912 000 002', chuyengia3: 'chuyengia3'};
export async function login(page: Page, name: string, path = '/') {
  await page.goto(path); await page.getByLabel('Tên đăng nhập').fill(LOGIN[name] ?? name + '@example.test'); await page.locator('#password').fill('mat-khau-thu'); await page.getByRole('button', {name: 'Đăng nhập'}).click();
  if (!name.startsWith('chuyengia')) { await page.getByLabel('Mã sáu số').fill('123456'); await page.getByRole('button', {name: 'Xác nhận'}).click(); }
  await expect(page.locator(name.startsWith('chuyengia') ? '.easy' : '.layout')).toBeVisible();
}
/* Người khác, ở trình duyệt khác. */
export async function another(browser: Browser, name: string) { const c = await browser.newContext(), p = await c.newPage(); await login(p, name); return p; }
type Any = any; // eslint-disable-line -- câu trả lời thô, chỉ dùng để dựng tình huống
export const api = (page: Page, method: string, path: string, body?: unknown): Promise<Any> => page.evaluate(async ([method, path, body]) => {
  const me = await (await fetch('/api/v1/me')).json() as {id: string}, r = await fetch('/api/v1' + path, {method, headers: {'X-Account': me.id, ...(body !== undefined && {'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID()})}, ...(body !== undefined && {body: JSON.stringify(body)})}), t = await r.text();
  if (!r.ok) throw new Error(path + ' ' + r.status + ' ' + t); return t ? JSON.parse(t) : null;
}, [method, path, body] as [string, string, unknown]);

export const CONTENT = {title: 'Sổ theo dõi máy bơm chung', problem: 'Máy bơm dùng chung hay hỏng, không ai ghi lại.', solution: 'Sổ ghi giờ chạy và lịch bảo dưỡng.', users: 'Tổ thủy nông', assumptions: '', evidence: '', risks: '', outcome: 'Giảm số lần hỏng giữa vụ', milestones: '', resources: '', deliverables: 'Mẫu sổ và hướng dẫn', tests: '', links: ''};
export async function newCase(page: Page, to: 'received' | 'review' | 'eligible' = 'received') {
  let c = await api(page, 'POST', '/cases', {problemId: null, author: {name: 'Tổ Thử nghiệm', org: '', email: null, phone: null}, content: CONTENT});
  if (to !== 'received') c = await api(page, 'POST', `/cases/${c.id}/start-review`, {version: c.version});
  if (to === 'eligible') { c = await api(page, 'POST', `/cases/${c.id}/classify`, {version: c.version, classes: {sector: 'agriculture', area: 'province', beneficiary: 'farmers', solution: 'process', maturity: 'plan', purpose: 'verify'}}); c = await api(page, 'POST', `/cases/${c.id}/mark-eligible`, {version: c.version}); }
  return c as {id: string; code: string; version: number};
}
/* Trên điện thoại, bộ lọc nằm sau nút "Lọc". */
export const openFilters = async (page: Page) => { const b = page.getByRole('button', {name: /^Lọc/}); if (await b.isVisible() && await b.getAttribute('aria-expanded') === 'false') await b.click(); };
export const pickStatus = async (page: Page, name: string) => { if ((page.viewportSize()?.width ?? 1440) < 800) { await openFilters(page); const s = page.getByRole('combobox', {name: 'Trạng thái'}); await s.selectOption({label: (await s.locator('option', {hasText: name}).first().textContent())!}); } else await page.locator('.chips').getByRole('button', {name}).click(); };
export const openCase = async (page: Page, id: string) => { await page.goto('/#case/' + id); await expect(page.locator('.next')).toBeVisible(); };
export const fits = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
/* Chrome không ẩn tab thật khi chạy tự động, nên báo ẩn đúng như trình duyệt sẽ báo. */
export const setHidden = (page: Page, hidden: boolean) => page.evaluate(h => { Object.defineProperty(document, 'hidden', {configurable: true, get: () => h}); document.dispatchEvent(new Event('visibilitychange')); return {away: document.documentElement.classList.contains('away'), title: document.title, seen: getComputedStyle(document.querySelector('#main')!).visibility}; }, hidden);

/* Hồ sơ đã đủ hai phiếu, chờ lập biên bản. */
export async function readyCase(page: Page, browser: Browser) {
  const c = await newCase(page, 'eligible'), experts = ['chuyengia1', 'chuyengia2'], ids = [1, 2].map(n => `019b0000-0003-7000-8000-${String(n).padStart(12, '0')}`);
  await api(page, 'POST', `/cases/${c.id}/assignments`, {version: c.version, roundVersion: null, expertIds: ids});
  for (const who of experts) { const p = await another(browser, who); for (const a of (await api(p, 'GET', '/my/assignments')).items.filter((x: {code: string}) => x.code === c.code)) { const m = await api(p, 'POST', `/my/assignments/${a.id}/accept`, {version: a.version, noConflict: true}); await api(p, 'POST', `/my/assignments/${a.id}/submit`, {version: m.version, scores: m.criteria.map((k: {id: string}) => ({criterion: k.id, score: 4, reason: 'Có cơ sở và cách kiểm chứng.'})), recommend: 'approved', comment: ''}); } await p.context().close(); }
  return c;
}
