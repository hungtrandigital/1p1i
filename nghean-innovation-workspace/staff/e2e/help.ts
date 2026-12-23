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
/* Lệnh ký phải kèm thứ người ký đang thấy. Ở đây chỉ dựng tình huống nên lấy bản mới nhất. */
export async function api(page: Page, method: string, path: string, body?: Any): Promise<Any> {
  const [, round, what] = /^\/rounds\/([^/]+)\/(minutes|return-minutes|decision)$/.exec(path) ?? [], [, task] = /^\/my\/assignments\/([^/]+)\/submit$/.exec(path) ?? [];
  if (method !== 'POST') return raw(page, method, path, body);
  if (what === 'minutes') body = {reviewIds: (await raw(page, 'GET', `/rounds/${round}/reviews`)).items.filter((r: Any) => !r.excluded).map((r: Any) => r.id), ...body}; else if (what) body = {minutesId: (await raw(page, 'GET', `/rounds/${round}/minutes`)).items[0].id, ...body};
  if (task) { const {caseVersion, rulesId} = await raw(page, 'GET', '/my/assignments/' + task); body = {caseVersion, rulesId, ...body}; }
  return raw(page, method, path, body);
}
const raw = (page: Page, method: string, path: string, body?: unknown): Promise<Any> => page.evaluate(async ([method, path, body]) => {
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
export async function readyCase(page: Page, browser: Browser, count = 2) {
  const c = await newCase(page, 'eligible'), numbers = [1, 2, 3].slice(0, count), experts = numbers.map(n => 'chuyengia' + n), ids = numbers.map(n => `019b0000-0003-7000-8000-${String(n).padStart(12, '0')}`);
  await api(page, 'POST', `/cases/${c.id}/assignments`, {version: c.version, roundVersion: null, expertIds: ids});
  for (const who of experts) { const p = await another(browser, who); for (const a of (await api(p, 'GET', '/my/assignments')).items.filter((x: {code: string}) => x.code === c.code)) { const m = await api(p, 'POST', `/my/assignments/${a.id}/accept`, {version: a.version, noConflict: true}); await api(p, 'POST', `/my/assignments/${a.id}/submit`, {version: m.version, scores: m.criteria.map((k: {id: string}) => ({criterion: k.id, score: 4, reason: 'Có cơ sở và cách kiểm chứng.'})), recommend: 'approved', comment: ''}); } await p.context().close(); }
  return c;
}

/* ---------- Chuyên gia ---------- */
let serial = 0; export const SHOTS = process.env.SHOTS;
export const shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(250); await page.screenshot({path: `${SHOTS}/${page.viewportSize()!.width}-${name}.png`}); } };
/* Mỗi test có chuyên gia riêng để danh sách việc không lẫn nhau. */
export async function setup(page: Page, cases = 1) {
  const tag = `${Date.now() % 1e7}${++serial}`, phone = '09' + tag.padStart(8, '0').slice(-8), e = await api(page, 'POST', '/experts', {name: 'TS. Lương Bá Khôi' + (SHOTS ? '' : ' ' + tag), title: 'Giảng viên', org: 'Trường Kỹ thuật Lam Thành', field: 'Cơ khí', sectors: ['agriculture'], email: null, phone, allowDuplicate: true}), ids: string[] = [];
  const work = async () => { const c = await newCase(page, 'eligible'); await api(page, 'POST', `/cases/${c.id}/assignments`, {version: c.version, roundVersion: null, expertIds: [e.id, '019b0000-0003-7000-8000-000000000005']}); ids.push(c.id); };
  for (let i = 0; i < cases; i++) await work(); return {e, phone, ids};
}
export async function enter(browser: Browser, page: Page, who: string) { const c = await browser.newContext({viewport: page.viewportSize()!}), p = await c.newPage(); await p.goto('/'); await p.getByLabel('Tên đăng nhập').fill(who); await p.locator('#password').fill('x'); await p.getByRole('button', {name: 'Đăng nhập'}).click(); await expect(p.locator('.easy')).toBeVisible(); return p; }
export const account = async (page: Page, e: {id: string; version: number}, phone: string) => api(page, 'POST', `/experts/${e.id}/account`, {version: e.version, login: phone});
export const answer = async (p: Page, n: number) => { await expect(p.getByText(`Câu ${n} trên 6`)).toBeVisible(); await p.getByRole('radio', {name: /4 điểm/}).check(); await p.getByLabel('Lý do chọn mức này').fill('Có cơ sở và cách kiểm chứng ' + n); await p.getByRole('button', {name: 'Tiếp tục'}).click(); };
/* Một chuyên gia mới có một hồ sơ, đã nhận chấm và đang ở câu 1. */
export async function begin(page: Page, browser: Browser) {
  await login(page, 'dieuphoi'); const s = await setup(page); await account(page, s.e, s.phone); const p = await enter(browser, page, s.phone); await p.getByRole('button', {name: 'Không, tôi chấm được'}).click(); await p.getByRole('button', {name: 'Đọc xong, bắt đầu chấm'}).click(); await expect(p.getByText('Câu 1 trên 6')).toBeVisible();
  const id = (await api(p, 'GET', '/my/assignments')).items[0].id as string, read = () => api(p, 'GET', '/my/assignments/' + id);
  /* Cùng tài khoản, ở máy khác. */
  const elsewhere = async (change: (d: Any) => Any) => { const t = await read(), blank = {scores: t.criteria.map((k: {id: string}) => ({criterion: k.id, score: null, reason: ''})), recommend: null, comment: ''}, {scores, recommend, comment} = t.draft ?? blank; return api(p, 'PUT', `/my/assignments/${id}/draft`, {version: t.version, ...change({scores, recommend, comment})}); };
  return {...s, p, id, read, elsewhere};
}
export const saved = (p: Page) => expect(p.getByRole('status').filter({hasText: 'Đã lưu.'})).toBeVisible();
