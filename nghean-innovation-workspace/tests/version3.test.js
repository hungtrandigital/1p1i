/* Bản thử nghiệm /version3/: đăng nhập rồi trò chuyện với trợ lý theo kịch bản. Chạy: node --test tests/version3.test.js */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const dist = path.join(__dirname, '..', 'dist'), dir = path.join(dist, 'version3'), read = f => fs.readFileSync(path.join(dir, f), 'utf8'), top = f => fs.readFileSync(path.join(dist, f), 'utf8');
const html = read('index.html'), page = read('v3.js'), helper = read('assistant.js'), css = read('v3.css'), app = top('app.js');
const plain = v => JSON.parse(JSON.stringify(v));
const DATA = ['data-province.js', 'data-business.js', 'data-heritage.js', 'data.js'];
function assistant() {
  const ctx = vm.createContext({console});
  vm.runInContext(DATA.map(top).join('\n') + helper + ';globalThis.out={A:V3Assistant,challenges:baseChallenges,heritage:[...HERITAGE.past,...HERITAGE.recent]}', ctx);
  return ctx.out;
}

test('v3 nạp file có thật, có ?v=, đúng thứ tự dữ liệu trước trợ lý', () => {
  const links = [...html.matchAll(/(?:src|href|srcset)="([^"]+)"/g)].flatMap(m => m[1].startsWith('data:') ? [] : m[1].split(', ')).map(s => s.split(' ')[0]).filter(s => /\.(?:js|css|webp|png|svg)(?:\?|$)/.test(s));
  assert.ok(links.length > 15);
  for (const l of links) { assert.match(l, /^(?:\.\.\/)?[a-z0-9/-]+\.[a-z0-9]+\?v=[\w.-]+$/i, l); assert.ok(fs.existsSync(path.join(dir, l.split('?')[0])), l); }
  const scripts = [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]);
  assert.deepEqual(scripts, ['boot.js', ...DATA.map(f => '../' + f), 'assistant.js', 'v3.js']);
  for (const f of fs.readdirSync(path.join(dir, 'assets'))) assert.ok(html.includes('assets/' + f), 'ảnh không dùng: ' + f);
});
test('v3 hợp chính sách bảo mật, không lập chỉ mục, chỉ gọi máy chủ của chính trang', () => {
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)/); assert.doesNotMatch(html, /\son[a-z]+=/i); assert.match(html, /name="robots" content="noindex/);
  assert.doesNotMatch(page + helper, /innerHTML|insertAdjacentHTML|outerHTML|document\.write|eval\(|new Function/, 'chữ chỉ vào trang bằng textContent');
  assert.deepEqual([...new Set([...page.matchAll(/api\('(GET|POST)', '([^']+)'/g)].map(m => m[1] + ' ' + m[2]))].sort(), ['GET /demo-login', 'GET /me', 'POST /login']);
  assert.match(page, /fetch\('\/api' \+ path/); assert.equal((page.match(/fetch\(/g) || []).length, 1);
  assert.doesNotMatch(page + helper, /localStorage/, 'không ghi vào dữ liệu của cổng'); assert.doesNotMatch(helper, /sessionStorage|fetch\(|document\b/);
  assert.equal((page.match(/sessionStorage\.\w+/g) || []).join(), 'sessionStorage.setItem');
});
test('liên kết của v3 trỏ tới mục và trang có thật; không còn phần bốn cánh hoa', () => {
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(id), id);
  const {challenges} = assistant(), routes = new Set(['challenges', 'records', 'login', 'register', 'forgot', 'brainstorm', 'research', 'plan', 'production', 'submit', 'knowledge']);
  const local = [...(html + page + helper).matchAll(/["'](\/#?[^"'\s]*)["']/g)].map(m => m[1]).filter(h => h.startsWith('/#') || h === '/');
  assert.ok(local.length > 15);
  for (const h of local) { const r = h.slice(2); if (h === '/' || h === '/#challenge/') continue; if (r.startsWith('challenge/')) assert.ok(challenges.some(c => c.id === r.slice(10)), h); else assert.ok(routes.has(r), h); }
  for (const r of ['brainstorm', 'research', 'plan', 'production', 'submit', 'knowledge', 'records', 'challenges']) assert.ok(app.includes("'" + r + "'"), 'cổng thiếu màn ' + r);
  for (const id of ['vao-form', 'vao-loi', 'thu', 'thu-email', 'thu-mat-khau', 'thu-dien', 'tro', 'loi', 'goi-y', 'tro-form', 'tro-o', 'cho']) assert.ok(ids.has(id), id);
  assert.match(html, /Bản minh họa: trợ lý trả lời theo kịch bản và tra trong dữ liệu mẫu của trang, chưa nối mô hình AI\./);
  assert.match(html, /id="loi" role="log" aria-live="polite"/); assert.match(html, /id="tro-o" maxlength="300"/);
  assert.doesNotMatch(html + page + css, /data-canh|data-chi|Tấm vải|tam-vai|vai-hinh|class="theo"|\.theo\b|moi-hoa|-o\.webp|finish\(|watchEnd/);
});
test('Kho tri thức của trợ lý khớp nguyên văn với Kho tri thức của cổng', () => {
  const {A} = assistant(); assert.equal(A.KNOWLEDGE.length, 8);
  for (const [id, title, desc] of A.KNOWLEDGE) assert.ok(app.includes(`{id:'${id}',title:'${title}',`) && app.includes(`desc:'${desc}'`), title);
});
test('tra cứu chỉ trả mục có thật, đúng chủ đề, và không trả gì cho câu vô nghĩa', () => {
  const {A, challenges, heritage} = assistant(), real = new Set([...challenges.map(c => c.title), ...heritage.map(h => h.name[0]), ...A.KNOWLEDGE.map(k => k[1])]);
  const ids = q => plain(A.retrieve(q).challenges.map(d => d.id)), all = q => { const r = A.retrieve(q); return [...r.challenges, ...r.heritage, ...r.knowledge]; };
  assert.deepEqual(ids('Nước ao tôm đổi bất thường mà không biết trước'), ['dn08']); assert.deepEqual(ids('nuoc ao tom doi bat thuong'), ['dn08'], 'viết không dấu vẫn tìm được');
  assert.equal(ids('Rác thải sinh hoạt dồn ứ ở khu tôi ở')[0], 'na2'); assert.equal(ids('sạt lở ở bản mỗi mùa mưa')[0], 'na15'); assert.equal(ids('Nghề dệt thổ cẩm ít người trẻ theo')[0], 'na20');
  assert.equal(A.retrieve('Nghề dệt thổ cẩm ít người trẻ theo').heritage[0].title, 'Thổ cẩm người Thái ở Hoa Tiến');
  for (const q of ['asdf qwer zxcv', 'tôi muốn làm gì đó', '', '   ', '!!! ???', '<img src=x onerror=alert(1)>', 'toi muon lam']) assert.equal(all(q).length, 0, q);
  for (const q of ['Rác thải sinh hoạt', 'học sinh đi học bằng xe buýt', 'du lịch', 'giá cam rớt', 'người lớn tuổi khó dùng điện thoại', 'nuôi cá lồng trên hồ']) for (const d of all(q)) { assert.ok(real.has(d.title), d.title); assert.match(d.href, /^\/#(challenge\/[\w-]+|records|knowledge)$/); }
  assert.ok(A.retrieve('du lịch').challenges.length <= 2);
});
test('kịch bản bốn lượt: nguồn có thật và đánh số đúng, bản nháp giữ nguyên lời người dùng, không khớp thì nói rõ', async () => {
  const {A, challenges} = assistant(), talk = async said => { const c = []; let r = await A.reply(c, {name: 'Lam'}); const out = [r]; for (const t of said) { c.push({role: 'assistant', text: r.text}, {role: 'user', text: t}); r = await A.reply(c, {name: 'Lam'}); out.push(r); } return plain(out); };
  const shape = r => { assert.deepEqual(Object.keys(r).filter(k => k !== 'draft').sort(), ['choices', 'sources', 'steps', 'text']); for (const s of r.sources) assert.deepEqual(Object.keys(s).sort(), ['href', 'line', 'title', 'type']); const cited = [...r.text.matchAll(/\[(\d+)\]/g)].map(m => +m[1]); assert.deepEqual([...new Set(cited)].sort(), r.sources.map((_, k) => k + 1), 'mỗi nguồn được nhắc trong lời và ngược lại'); for (const [, n] of r.text.matchAll(/“([^”]+)” \[(\d+)\]/g)) assert.ok(r.sources.some(s => s.title === n)); };
  const evil = 'Hộ nuôi tôm <img src=x onerror=alert(1)>', [hello, found, angle, done, after] = await talk(['Nước ao tôm đổi bất thường mà không biết trước', evil, 'Đặt cụm đo trong ao', 'thêm nữa']);
  for (const r of [hello, found, angle, done, after]) shape(r);
  assert.match(hello.text, /^Chào Lam\./); assert.equal(hello.choices.length, 4); for (const c of hello.choices) assert.ok(A.retrieve(c).challenges.length, 'gợi ý mở đầu phải tra ra bài toán: ' + c);
  assert.deepEqual(found.steps, ['Tra Bài toán đang mở', 'Tra Kho tri thức', 'Tra Bảng vàng']); assert.equal(found.sources[0].href, '/#challenge/dn08');
  const dn08 = challenges.find(c => c.id === 'dn08'); assert.deepEqual(found.choices, dn08.beneficiary.split(';').map(x => x.trim()).slice(0, 3).map(x => x[0].toUpperCase() + x.slice(1)));
  assert.deepEqual(angle.choices, dn08.start.split(';').map(x => x.trim()).slice(0, 3), 'hướng gợi ý lấy từ bài toán, không tự nghĩ ra');
  assert.deepEqual(done.steps, ['Tra bài toán liên quan', 'Đối chiếu Bảng vàng', 'Soạn bản nháp']);
  assert.deepEqual(done.draft, {title: 'Nước ao tôm đổi bất thường mà không biết trước', problem: 'Nước ao tôm đổi bất thường mà không biết trước', users: evil, solution: 'Đặt cụm đo trong ao', challenge: 'dn08', challengeTitle: dn08.title});
  assert.equal(after.draft, undefined); assert.equal(after.sources.length, 0);
  const [, none, free, open] = await talk(['asdf qwer zxcv', 'Ai đó', 'Cách nào đó']);
  assert.match(none.text, /chưa tìm thấy bài toán đang mở nào khớp/); assert.equal(none.sources.length, 0); assert.equal(none.choices.length, 3); assert.equal(free.sources.length, 0); assert.equal(free.choices.length, 3);
  assert.equal(open.draft.challenge, ''); assert.deepEqual(open.sources.map(s => s.title), ['Design Thinking']);
  const long = (await talk(['a'.repeat(50) + ' ' + 'b'.repeat(60) + '. Câu hai', 'x', 'y']))[3]; assert.ok(long.draft.title.length <= 81 && long.draft.title.endsWith('…'));
});
test('giao diện v3 đưa chữ của người dùng vào trang bằng textContent và chỉ gửi bản nháp qua sessionStorage', async () => {
  const made = [], node = (tag) => { const n = {tag, children: [], attrs: {}, listeners: {}, className: '', hidden: false, value: '', disabled: false, style: {}, set textContent(v) { this.text = String(v); this.children = []; }, get textContent() { return this.text ?? ''; },
    append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.listeners[t] = f; }, focus() {}, reset() {}, querySelector() { return this.button ??= node('button'); }, elements: {email: {value: ''}, password: {value: ''}}, scrollTop: 0, scrollHeight: 0 }; made.push(n); return n; };
  const els = {}, $ = s => els[s] ??= node(s), store = {}, sent = [];
  const block = page.slice(page.indexOf('/* ---------- Khung trợ lý'), page.lastIndexOf('})();'));
  const ctx = vm.createContext({console, $, motion: false, setTimeout, document: {createElement: node}, location: {href: ''}, sessionStorage: {setItem: (k, v) => { store[k] = v; }}, fetch: async (url, o = {}) => { sent.push((o.method || 'GET') + ' ' + url); return {ok: true, status: 200, headers: {get: () => null}, json: async () => url === '/api/me' ? {user: {name: '<b>Lam</b>'}} : {}}; }});
  vm.runInContext(DATA.map(top).join('\n') + helper + block, ctx);
  const settle = () => new Promise(r => setTimeout(r, 150)), log = els['#loi'], send = async t => { els['#tro-o'].value = t; els['#tro-form'].listeners.submit({preventDefault() {}}); await settle(); };
  await settle(); assert.deepEqual(sent, ['GET /api/me']); assert.equal(els['#tro'].hidden, false); assert.equal(els['#vao'].hidden, true);
  const texts = n => [n.text, ...n.children.flatMap(texts)].filter(Boolean);
  assert.ok(texts(log).some(t => t.startsWith('Chào <b>Lam</b>.')), 'tên là chữ thường, không thành thẻ');
  const evil = '<img src=x onerror=alert(1)> ' + 'dài '.repeat(200); await send('Nước ao tôm đổi bất thường'); await send(evil); await send('Đặt cụm đo');
  const mine = log.children.filter(n => n.className === 'ban').map(n => n.text); assert.equal(mine.length, 3); assert.ok(mine[1].startsWith('<img src=x onerror=alert(1)> dài')); assert.ok(mine[1].length <= 300, 'cắt độ dài');
  for (const n of made) assert.equal(typeof n.innerHTML, 'undefined');
  const links = made.filter(n => n.tag === 'a' && n.href); assert.ok(links.length >= 3); for (const a of links) assert.match(a.href, /^\/#(challenge\/[\w-]+|records|knowledge|submit)$/);
  const keep = made.find(n => n.tag === 'button' && n.text === 'Lưu thành bản nháp và soạn tiếp'); assert.ok(keep); keep.listeners.click();
  assert.deepEqual(Object.keys(store), ['iw-handoff']); assert.deepEqual(Object.keys(JSON.parse(store['iw-handoff'])).sort(), ['challenge', 'problem', 'solution', 'title', 'users']); assert.equal(ctx.location.href, '/#brainstorm');
  made.find(n => n.tag === 'button' && n.text === 'Làm lại').listeners.click(); await settle(); assert.equal(log.children.length, 1, 'làm lại: chỉ còn lời chào');
});
test('cổng nhận bản nháp của trợ lý một lần: lấy ô chữ đã biết, cắt độ dài, bỏ thứ lạ', () => {
  const line = name => { const m = new RegExp('^(?:const|let|function) ' + name + '\\b.*$', 'm').exec(app); assert.ok(m, 'thiếu ' + name); return m[0]; };
  const store = {}, went = [], said = [];
  const ctx = vm.createContext({console, T: s => s, today: () => '25/12/2026', uid: () => 'moi-' + (ctx.n = (ctx.n || 0) + 1), go: r => went.push(r), notify: m => said.push(m), getChallenges: () => [{id: 'dn08'}], sessionStorage: {getItem: k => k in store ? store[k] : null, removeItem: k => { delete store[k]; }}});
  vm.runInContext('var saves=0,state={ideas:[],selected:null};var save=()=>{saves++};' + ['addIdea', 'HANDOFF_KEY', 'readHandoff', 'takeHandoff'].map(line).join('\n') + ';var peek=()=>({state,saves})', ctx);
  const take = raw => { if (raw !== undefined) store['iw-handoff'] = raw; ctx.takeHandoff(); return plain(ctx.peek()); };
  assert.equal(take().state.ideas.length, 0, 'không có gì thì không làm gì'); assert.equal(went.length, 0);
  for (const junk of ['', 'x', 'null', '[]', '"chữ"', '42', '{}', '{"title":""}', '{"title":"   "}', '{"title":5}', '{"title":["a"]}', '{"problem":"có vấn đề mà không có tên"}']) { assert.equal(take(junk).state.ideas.length, 0, junk); assert.equal('iw-handoff' in store, false, 'đọc xong là xóa'); }
  assert.equal(went.length, 0); assert.equal(said.length, 0);
  const got = take(JSON.stringify({title: '  Ý <b>tưởng</b>\u0000 ' + 'a'.repeat(300), problem: 'p'.repeat(5000), solution: 'Cách làm', users: 7, challenge: 'dn08', type: 'Lạ', id: 'ke-gian', stage: 3, submitted: '1/1/2026', submission: {version: 9}, files: [{name: 'a.pdf', size: 1}], ai: {x: 1}, __proto__: {admin: true}}));
  assert.equal(got.state.ideas.length, 1); const i = got.state.ideas[0];
  assert.deepEqual(Object.keys(i).sort(), ['ai', 'challenge', 'id', 'mtime', 'problem', 'solution', 'stage', 'title', 'type', 'updated', 'users']);
  assert.equal(i.title.length, 120); assert.ok(i.title.startsWith('Ý <b>tưởng</b> a'), 'chữ giữ nguyên, cổng tự escape khi vẽ'); assert.equal(i.problem.length, 2000); assert.equal(i.users, ''); assert.equal(i.solution, 'Cách làm');
  assert.equal(i.challenge, 'dn08'); assert.equal(i.type, ''); assert.equal(i.stage, 0); assert.deepEqual(i.ai, {}); assert.match(i.id, /^moi-/); assert.equal(got.state.selected, i.id); assert.equal(got.saves, 1);
  assert.deepEqual(went, ['brainstorm']); assert.equal(said.length, 1); assert.equal('iw-handoff' in store, false);
  assert.equal(take().state.ideas.length, 1, 'tải lại trang không tạo thêm');
  assert.equal(take(JSON.stringify({title: 'Bài toán lạ', challenge: 'khong-co'})).state.ideas[0].challenge, '', 'bài toán không có trong danh mục thì bỏ');
  assert.match(app, /\nstartAccounts\(\)\.then\(takeHandoff\);/, 'nhận sau khi đã biết tài khoản, để bản nháp vào đúng dữ liệu');
  assert.match(app, /if\(e\.target\.id==='idea-form'\)\{addIdea\(v\);/, 'cùng đường tạo ý tưởng với hộp thoại');
});
