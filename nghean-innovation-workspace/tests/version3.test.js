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
  assert.deepEqual([...new Set([...page.matchAll(/api\('(GET|POST)', '([^']+)'/g)].map(m => m[1] + ' ' + m[2]))].sort(), ['GET /demo-login', 'GET /me', 'GET /state', 'POST /login', 'POST /register']);
  assert.match(page, /fetch\('\/api' \+ path/); assert.match(page, /wait > 0 \? Math\.ceil\(wait \/ 60\) : 0/); assert.match(page, /Hãy đợi ít phút rồi thử lại\./); assert.equal((page.match(/fetch\(/g) || []).length, 1);
  assert.deepEqual((page + helper).match(/localStorage\.?\w*/g), ['localStorage.getItem'], 'chỉ đọc một lần (đếm nháp của tài khoản xem thử)'); assert.doesNotMatch(page + helper, /localStorage\s*\[|localStorage\.(setItem|removeItem|clear)|PUT|PATCH|DELETE/, 'không ghi vào dữ liệu của cổng'); assert.doesNotMatch(helper, /sessionStorage|fetch\(|document\b/);
  assert.deepEqual([...new Set(page.match(/sessionStorage\.\w+/g))].sort(), ['sessionStorage.getItem', 'sessionStorage.removeItem', 'sessionStorage.setItem']); assert.deepEqual([...new Set(page.match(/sessionStorage\.\w+\((\w+)/g).map(x => x.split('(')[1]))].sort(), ['CHAT_KEY', 'HANDOFF_KEY'], 'chỉ hai khóa: bản chuyển sang cổng và cuộc trò chuyện của tab');
});
test('liên kết của v3 trỏ tới mục và trang có thật; không còn phần bốn cánh hoa', () => {
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(id), id);
  const {challenges} = assistant(), routes = new Set(['challenges', 'records', 'login', 'register', 'forgot', 'brainstorm', 'research', 'plan', 'production', 'submit', 'knowledge']);
  const local = [...(html + page + helper).matchAll(/["'](\/#?[^"'\s]*)["']/g)].map(m => m[1]).filter(h => h.startsWith('/#') || h === '/');
  assert.ok(local.length > 15);
  for (const h of local) { const r = h.slice(2); if (h === '/' || h === '/#challenge/') continue; if (h === '/#ideas') { assert.match(app, /\nfunction showIdeas\(\)\{if\(location\.hash!=='#ideas'\)return;/); continue; } if (r.startsWith('challenge/')) assert.ok(challenges.some(c => c.id === r.slice(10)), h); else assert.ok(routes.has(r), h); }
  for (const r of ['brainstorm', 'research', 'plan', 'production', 'submit', 'knowledge', 'records', 'challenges']) assert.ok(app.includes("'" + r + "'"), 'cổng thiếu màn ' + r);
  for (const id of ['vao-form', 'vao-loi', 'thu', 'thu-email', 'thu-mat-khau', 'thu-dien', 'ky', 'ky-form', 'ky-loi', 'ky-dong-y', 'sang-vao', 'sang-ky', 'moi-ky', 'tro', 'loi', 'loi-khung', 'goi-y', 'tro-form', 'tro-o', 'cho', 'dau-vao', 'dau-ky', 'dau-ten']) assert.ok(ids.has(id), id);
  assert.match(html, /Bản minh họa: trợ lý trả lời theo kịch bản và tra trong dữ liệu mẫu của trang, chưa nối mô hình AI\./);
  assert.match(html, /id="loi-khung" role="log" aria-live="polite"[^>]*><ol class="loi" id="loi"><\/ol><\/div>/, 'vùng log bọc ngoài, danh sách giữ nguyên nghĩa');
  const note = html.indexOf('class="tro-ghi"'), chatEnd = html.indexOf('</section>', html.indexOf('id="tro-form"')); assert.ok(note > chatEnd && note < html.indexOf('</section>', chatEnd + 1), 'dòng "bản minh họa" nằm ngoài khung trò chuyện, hiện cả khi chưa đăng nhập');
  assert.doesNotMatch(html, /Mỗi gợi ý đều kèm nguồn/);
  assert.match(html, /<a href="#tro-ly" id="dau-vao">Đăng nhập<\/a><a class="nut nut-cham" href="#tro-ly" id="dau-ky">Đăng ký<\/a>/, 'Đăng ký, Đăng nhập trên đầu trang đưa về khung của trang này');
  const signup = html.slice(html.indexOf('id="ky-form"'), html.indexOf('</form>', html.indexOf('id="ky-form"'))); assert.deepEqual([...signup.matchAll(/ name="(\w+)"/g)].map(m => m[1]), ['name', 'email', 'password', 'consent'], 'mẫu đăng ký chỉ hỏi tên, email, mật khẩu và lời đồng ý'); assert.doesNotMatch(signup, /phone|điện thoại|type="tel"/i); assert.ok(html.indexOf('id="ky"') < html.indexOf('id="vao"') && html.indexOf('id="thu"') > html.indexOf('id="vao"'), 'đăng ký đứng trước; khung xem thử nằm ở mẫu đăng nhập'); assert.match(html, /id="tro-o" maxlength="300"/);
  assert.doesNotMatch(html + page + css, /data-canh|data-chi|Tấm vải|tam-vai|vai-hinh|class="theo"|\.theo\b|moi-hoa|-o\.webp|finish\(|watchEnd/);
});
test('Kho tri thức của trợ lý khớp nguyên văn với Kho tri thức của cổng', () => {
  const {A} = assistant(); assert.equal(A.KNOWLEDGE.length, 8);
  for (const [id, title, desc] of A.KNOWLEDGE) assert.ok(app.includes(`{id:'${id}',title:'${title}',`) && app.includes(`desc:'${desc}'`), title);
});
test('tra cứu: đúng chủ đề thì ra, lạc chủ đề thì không, gõ không dấu cho cùng kết quả', async () => {
  const {A, challenges, heritage} = assistant(), real = new Set([...challenges.map(c => c.title), ...heritage.map(h => h.name[0]), ...A.KNOWLEDGE.map(k => k[1])]);
  const ids = q => plain(A.retrieve(q).challenges.map(d => d.id)), all = q => { const r = A.retrieve(q); return plain([...r.challenges, ...r.heritage, ...r.knowledge]); }, names = q => all(q).map(d => d.id);
  const openers = (await A.reply([], {})).choices, want = [['na2'], ['dn08'], ['in2', 'na23'], ['na20'], []];
  assert.deepEqual(names(openers[4]), [], 'gợi ý thứ năm cố ý không có trong dữ liệu, để trình bày đường bài toán mới');
  openers.forEach((q, k) => { assert.deepEqual(ids(q), want[k], q); assert.deepEqual(names(A.fold(q)), names(q), 'không dấu: ' + q); });
  for (const [q, id] of [['rac thai sinh hoat', 'na2'], ['Rác thải sinh hoạt', 'na2'], ['đường nhà tôi cứ mưa là ngập', 'na5'], ['duong ngap', 'na5'], ['lũ lụt ở miền núi', 'na15'], ['lu lut', 'na15'], ['sạt lở ở bản mỗi mùa mưa', 'na15'], ['học sinh đi học bằng xe buýt rất bất tiện', 'na6'], ['bệnh viện quá tải', 'na24'], ['thủ tục hành chính rườm rà', 'na3'], ['nước sạch ở vùng cao', 'na17'], ['tôi thất nghiệp', 'na21'], ['làm gạch không nung', 'dn32'], ['nuoc ao tom doi bat thuong', 'dn08']]) assert.deepEqual(ids(q), [id], q);
  assert.deepEqual(ids('du lịch'), ['na18', 'dn26']);
  assert.equal(A.retrieve('Nghề dệt thổ cẩm ít người trẻ theo').heritage[0].title, 'Thổ cẩm người Thái ở Hoa Tiến');
  assert.deepEqual(names('nuôi cá lồng trên hồ'), ['h11'], 'chỉ câu chuyện lồng nuôi cá, không kéo theo bài toán nào');
  // Những câu từng trả về bài lạc chủ đề (trùng một tiếng ở tên): giờ không được trả gì.
  for (const q of ['trẻ em đuối nước', 'hàng giả', 'thực phẩm bẩn', 'an toan thuc pham', 'an toàn thực phẩm', 'giao thông kẹt xe giờ tan trường', 'nông dân bán lúa bị ép giá', 'học sinh nghiện điện thoại', 'ô nhiễm không khí', 'an toàn', 'tiền', 'nước', 'asdf qwer zxcv', 'tôi muốn làm gì đó', 'toi muon lam', '', '   ', '!!! ???', '<img src=x onerror=alert(1)>']) assert.deepEqual(names(q), [], q);
  const wrong = {'bệnh viện quá tải': ['na10', 'dn41'], 'thủ tục hành chính rườm rà': ['dn15'], 'nuôi cá lồng trên hồ': ['na3', 'na13'], 'nước sạch ở vùng cao': ['na9', 'in2'], 'tôi thất nghiệp': ['na22', 'dn44']};
  for (const [q, bad] of Object.entries(wrong)) for (const id of bad) assert.ok(!names(q).includes(id), q + ' không được ra ' + id);
  for (const c of challenges) assert.equal(ids(c.title)[0], c.id, 'tên bài toán phải tìm ra chính nó: ' + c.title);
  for (const q of [...openers, 'du lịch', 'làm gạch không nung', 'nuôi cá lồng']) for (const d of all(q)) { assert.ok(real.has(d.title), d.title); assert.match(d.href, /^\/#(challenge\/[\w-]+|records|knowledge)$/); assert.equal(d.open, d.kind === 'challenge' ? 'Mở bài toán' : d.kind === 'heritage' ? 'Mở Bảng vàng' : 'Mở Kho tri thức'); }
  for (const id of Object.keys(A.KEYWORDS)) assert.ok(challenges.some(c => c.id === id) || /^h\d+$/.test(id) && heritage[+id.slice(1)], 'từ khóa cho mục không có: ' + id);
});
const talkWith = A => async said => { const c = []; let r = await A.reply(c, {name: 'Lam'}); const out = [r]; for (const t of said) { c.push({role: 'assistant', text: r.text}, {role: 'user', text: t}); r = await A.reply(c, {name: 'Lam'}); out.push(r); } return plain(out); };
const shape = r => { assert.deepEqual(Object.keys(r).filter(k => !['draft', 'tip', 'progress', 'carry', 'summary', 'dossier'].includes(k)).sort(), ['choices', 'sources', 'steps', 'text']); for (const s of r.sources) assert.deepEqual(Object.keys(s).sort(), ['href', 'line', 'open', 'title', 'type']); const cited = [...r.text.matchAll(/\[(\d+)\]/g)].map(m => +m[1]); assert.deepEqual([...new Set(cited)].sort(), r.sources.map((_, k) => k + 1), 'mỗi nguồn được nhắc trong lời và ngược lại'); for (const [, n] of r.text.matchAll(/“([^”]+)” \[(\d+)\]/g)) assert.ok(r.sources.some(s => s.title === n)); };
test('kịch bản khi có bài toán gần: nguồn có thật và đánh số đúng, bản nháp giữ nguyên lời người dùng, luôn có lối đi theo chuyện riêng', async () => {
  const {A, challenges} = assistant(), talk = talkWith(A);
  const evil = 'Hộ nuôi tôm <img src=x onerror=alert(1)>', [hello, found, angle, done, after] = await talk(['Nước ao tôm đổi bất thường mà không biết trước', evil, 'Đặt cụm đo trong ao', 'thêm nữa']);
  for (const r of [hello, found, angle, done, after]) shape(r);
  assert.match(hello.text, /^Chào Lam\./); assert.match(hello.text, /chưa có trong các bài toán đang mở cũng được/); assert.equal(hello.choices.length, 5); for (const c of hello.choices.slice(0, 4)) assert.ok(A.retrieve(c).challenges.length && A.retrieve(A.fold(c)).challenges.length, 'gợi ý mở đầu phải tra ra bài toán, có dấu và không dấu: ' + c);
  assert.deepEqual(found.steps, ['Tìm trong Bài toán đang mở', 'Tìm trong Kho tri thức', 'Tìm trong Bảng vàng']); assert.equal(found.sources[0].href, '/#challenge/dn08');
  const dn08 = challenges.find(c => c.id === 'dn08'); assert.deepEqual(found.choices, [...dn08.beneficiary.split(';').map(x => x.trim()).slice(0, 3).map(x => x[0].toUpperCase() + x.slice(1)), A.OTHER]);
  assert.deepEqual(angle.choices, [...dn08.start.split(';').map(x => x.trim()).slice(0, 3), A.OTHER], 'hướng gợi ý lấy từ bài toán, không tự nghĩ ra');
  assert.deepEqual(done.steps, ['Xem lại bài toán', 'Tìm chuyện gần giống trên Bảng vàng', 'Viết bản nháp']);
  assert.deepEqual(done.draft, {title: 'Nước ao tôm đổi bất thường mà không biết trước', problem: 'Nước ao tôm đổi bất thường mà không biết trước', users: evil, solution: 'Đặt cụm đo trong ao', challenge: 'dn08', challengeTitle: dn08.title});
  assert.deepEqual(done.sources.map(s => s.href), ['/#challenge/dn08']); assert.equal(done.tip.title, 'Design Thinking'); assert.equal(done.tip.open, 'Mở Kho tri thức'); assert.doesNotMatch(done.text, /Design Thinking/, 'gợi ý đọc thêm không được trình bày như nguồn đã tra');
  assert.equal(after.draft, undefined); assert.equal(after.sources.length, 0);
  const long = (await talk(['a'.repeat(50) + ' ' + 'b'.repeat(60) + '. Nước ao tôm đổi bất thường', 'x', 'y'])).at(-1); assert.ok(long.draft.title.length <= 81 && long.draft.title.endsWith('…'));
});
test('bài toán chưa có trong dữ liệu: trợ lý nói rõ, hỏi cho đủ, soạn bằng lời người dùng, không bịa nguồn', async () => {
  const {A, challenges} = assistant(), talk = talkWith(A), opener = (await A.reply([], {})).choices[4];
  const answers = ['Phường Vinh Tân <b>', 'Trẻ dưới 10 tuổi', 'Chiều nào trẻ cũng chơi dưới lòng đường', 'Chưa thấy ai làm gì', 'Mượn sân trường ngoài giờ học'];
  const all = await talk([opener, ...answers, 'thêm nữa']), [, first, who, signal, tried, how, done, after] = all;
  for (const r of all) { shape(r); assert.deepEqual(r.sources, [], 'đường bài toán mới không dẫn nguồn nào'); assert.doesNotMatch(r.text, /\[\d+\]/); }
  assert.match(first.text, /chưa tìm thấy bài toán đang mở nào gần với chuyện bạn kể/); assert.match(first.text, /chuyện do chính bạn nêu/); assert.match(first.text, /cứ nghĩ tiếp cho thành ý tưởng/); assert.match(first.text, /bạn gặp ở đâu vậy\?$/); assert.deepEqual(first.steps, ['Tìm trong Bài toán đang mở', 'Tìm trong Kho tri thức', 'Tìm trong Bảng vàng']);
  assert.equal(who.text, 'Ai hay gặp cảnh này nhất, bạn hay bà con quanh đó?'); assert.equal(signal.text, 'Chuyện này có hay xảy ra không, bạn thấy rõ nhất là lúc nào?'); assert.equal(tried.text, 'Lâu nay mọi người xoay xở thế nào?'); assert.equal(how.text, 'Nếu được làm một việc để đỡ hơn, bạn muốn thử gì trước?');
  for (const r of [first, who, signal, tried, how]) assert.equal(r.text.split('?').length, 2, 'mỗi lượt một câu hỏi');
  for (const r of [first, who, signal, tried, how]) { assert.equal(r.choices.length, 3); assert.equal(r.draft, undefined); assert.ok(!r.choices.includes(A.OTHER)); }
  const d = done.draft; assert.equal(d.fresh, true); assert.equal(d.challenge, ''); assert.equal(d.challengeTitle, ''); assert.equal(d.title, opener); assert.equal(d.users, answers[1]); assert.equal(d.solution, answers[4]);
  assert.equal(d.problem, [opener, 'Ở đâu: ' + answers[0], 'Có hay xảy ra không: ' + answers[2], 'Lâu nay xoay xở: ' + answers[3]].join('\n'));
  assert.deepEqual(d.rows, [['Chuyện gì đang xảy ra', opener], ['Ở đâu', answers[0]], ['Ai hay gặp', answers[1]], ['Có hay xảy ra không', answers[2]], ['Lâu nay xoay xở', answers[3]], ['Bạn muốn thử gì', answers[4]]]);
  assert.deepEqual(Object.keys(d).sort(), ['challenge', 'challengeTitle', 'fresh', 'problem', 'rows', 'solution', 'title', 'users'], 'chỉ là bản nháp ý tưởng, không có đề xuất bài toán');
  // Không thêm dữ kiện: bỏ lời người dùng và nhãn đi thì bản nháp không còn chữ nào.
  let rest = d.problem; for (const t of [opener, ...answers, 'Ở đâu:', 'Có hay xảy ra không:', 'Lâu nay xoay xở:']) rest = rest.replace(t, ''); assert.equal(rest.trim(), '');
  for (const c of challenges) assert.ok(!JSON.stringify(done).includes(c.title), 'không nhắc bài toán có sẵn nào: ' + c.title);
  assert.equal(done.tip.title, 'Design Thinking'); assert.match(done.text, /mình không thêm gì vào/); assert.doesNotMatch(JSON.stringify(all), /[Đđ]ề xuất/, 'không còn lời mời đề xuất thành bài toán mới');
  assert.equal(after.draft, undefined);
  for (const q of ['asdf qwer zxcv', 'thực phẩm bẩn', 'giao thông kẹt xe giờ tan trường']) { const [, r] = await talk([q]); assert.match(r.text, /chưa tìm thấy bài toán đang mở nào gần/); assert.deepEqual(r.sources, []); }
});
test('có bài toán gần nhưng chuyện của người dùng khác: một lựa chọn để thôi gắn với bài toán có sẵn, giữ câu kể ban đầu', async () => {
  const {A} = assistant(), talk = talkWith(A), story = 'Rác thải sinh hoạt dồn ứ ở khu tôi ở';
  for (const before of [[], ['Người dân']]) {
    const all = await talk([story, ...before, A.OTHER, 'Ngõ 5', 'Cả xóm', 'Mỗi tuần', 'Chưa', 'Tự gom']), turned = all[before.length + 2], done = all.at(-1);
    assert.match(turned.text, /^Vậy mình theo chuyện của riêng bạn, không gắn với bài toán có sẵn nữa\./); assert.deepEqual(turned.steps, []); assert.deepEqual(turned.sources, []); assert.match(turned.text, /bạn gặp ở đâu vậy\?$/);
    assert.equal(done.draft.fresh, true); assert.equal(done.draft.challenge, ''); assert.equal(done.draft.title, story); assert.equal(done.draft.users, 'Cả xóm'); assert.equal(done.draft.solution, 'Tự gom'); assert.deepEqual(done.sources, []);
    assert.ok(!done.draft.problem.includes('Người dân') && !done.draft.problem.includes(A.OTHER), 'câu trả lời của đường cũ và câu chuyển hướng không lẫn vào bản nháp');
  }
  assert.notEqual((await talk([A.OTHER])).at(-1).draft, null); assert.match((await talk([A.OTHER]))[1].text, /chưa tìm thấy/, 'gõ câu đó làm câu đầu tiên thì nó chỉ là một câu kể');
});
/* Chạy phần khung trợ lý của v3.js với trang, máy chủ và sessionStorage giả. */
function ui({me = null, register, login, demoLogin = {}, saved, device, kept = {}, agree = true} = {}) {
  const made = [], field = () => ({value: '', checked: false, focus() {}}), node = tag => { const n = {tag, children: [], attrs: {}, listeners: {}, className: '', classList: {add(c) { n.classes.add(c); }, remove(c) { n.classes.delete(c); }}, classes: new Set(), hidden: false, value: '', disabled: false, style: {}, set textContent(v) { this.text = String(v); this.children = []; }, get textContent() { return this.text ?? ''; },
    append(...c) { this.children.push(...c); }, prepend(...c) { this.children.unshift(...c); }, replaceChildren(...c) { this.children = c; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.listeners[t] = f; }, focus() {}, reset() { this.wasReset = true; }, querySelector() { return this.button ??= node('button'); }, elements: {name: field(), email: field(), password: field(), consent: field()}, scrollTop: 0, scrollHeight: 0 }; made.push(n); return n; };
  const els = {}, $ = s => els[s] ??= node(s), store = {...kept}, sent = [], read = [];
  for (const id of ['#cho', '#ky', '#vao', '#tro', '#thu', '#ky-loi', '#vao-loi', '#dau-ten', '#luu', '#chang']) $(id).hidden = true; // như thuộc tính hidden trong index.html
  const answer = (status, body, headers = {}) => ({ok: status < 400, status, headers: {get: k => headers[k] ?? null}, json: async () => body});
  const block = page.slice(page.indexOf('/* ---------- Khung trợ lý'), page.lastIndexOf('})();'));
  const asked = [], ctx = vm.createContext({console, $, motion: false, setTimeout, confirm: m => { asked.push(m); return agree; }, document: {createElement: node}, location: {href: ''}, sessionStorage: {getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; }}, localStorage: {getItem: k => { read.push(k); return device ?? null; }, setItem: () => { throw new Error('v3 không được ghi vào dữ liệu của cổng'); }, removeItem: () => { throw new Error('v3 không được xóa dữ liệu của cổng'); }}, fetch: async (url, o = {}) => {
    sent.push({call: (o.method || 'GET') + ' ' + url, body: o.body ? JSON.parse(o.body) : undefined});
    if (url === '/api/me') return answer(200, {user: me}); if (url === '/api/demo-login') return answer(200, demoLogin); if (url === '/api/state') { if (saved === 'offline') throw new TypeError('mất mạng'); return answer(...(saved || [200, {rev: 0, state: null}])); }
    const reply = url === '/api/register' ? register : login; if (reply === 'offline') throw new TypeError('mất mạng'); return answer(...reply);
  }});
  vm.runInContext(DATA.map(top).join('\n') + helper + block, ctx);
  const settle = () => new Promise(r => setTimeout(r, 150)), texts = n => [n.text, ...n.children.flatMap(texts)].filter(Boolean);
  return {made, els, store, sent, read, asked, ctx, settle, texts, log: () => els['#loi'], send: async t => { els['#tro-o'].value = t; els['#tro-form'].listeners.submit({preventDefault() {}}); await settle(); },
    submit: async (id, values) => { for (const [k, v] of Object.entries(values)) Object.assign(els[id].elements[k], typeof v === 'boolean' ? {checked: v} : {value: v}); await els[id].listeners.submit({preventDefault() {}}); await settle(); }};
}
test('giao diện v3 đưa chữ của người dùng vào trang bằng textContent và chỉ gửi bản nháp qua sessionStorage', async () => {
  let focused = 0; const u = ui({me: {name: '<b>Lam</b>'}}), {made, els, store, ctx, settle, texts, send} = u;
  await settle(); assert.deepEqual(u.sent.map(x => x.call), ['GET /api/me', 'GET /api/state']); assert.equal(els['#tro'].hidden, false); assert.equal(els['#vao'].hidden, true); assert.equal(els['#ky'].hidden, true); const log = u.log();
  assert.ok(texts(log).some(t => t.startsWith('Chào <b>Lam</b>.')), 'tên là chữ thường, không thành thẻ');
  const evil = '<img src=x onerror=alert(1)> ' + 'dài '.repeat(200); await send('Nước ao tôm đổi bất thường'); await send(evil); await send('Đặt cụm đo');
  const mine = log.children.filter(n => n.className === 'ban').map(n => n.text); assert.equal(mine.length, 3); assert.ok(mine[1].startsWith('<img src=x onerror=alert(1)> dài')); assert.ok(mine[1].length <= 300, 'cắt độ dài');
  for (const n of made) assert.equal(typeof n.innerHTML, 'undefined');
  const links = made.filter(n => n.tag === 'a' && n.href); assert.ok(links.length >= 3); for (const a of links) assert.match(a.href, /^\/#(challenge\/[\w-]+|records|knowledge|submit)$/);
  assert.ok(!made.some(n => n.tag === 'a' && n.href === '/#ideas'), 'chưa có ý tưởng nào: không có lối xem ý tưởng');
  assert.equal(els['#dau-vao'].hidden, true); assert.equal(els['#dau-ky'].hidden, true); assert.equal(els['#dau-ten'].hidden, false); assert.equal(els['#dau-ten'].text, '<b>Lam</b>');
  const sourceLists = made.filter(n => n.className === 'nguon'); assert.ok(sourceLists.length >= 2); assert.ok(!texts({children: sourceLists}).includes('Design Thinking'), 'Design Thinking không nằm trong danh sách nguồn'); assert.ok(made.some(n => n.className === 'doc-them'));
  const other = made.find(n => n.className === 'nhap-khac'), actions = made.find(n => n.className === 'nhap-viec'); assert.ok(other.children.some(n => n.href === '/#submit')); assert.deepEqual(actions.children.map(n => n.text), ['Mở bản nháp để viết tiếp', 'Làm lại'], 'nộp hồ sơ có sẵn tách khỏi hai nút của bản nháp');
  assert.ok(!made.some(n => n.className === 'nhap-moi'));
  const keep = made.find(n => n.tag === 'button' && n.text === 'Mở bản nháp để viết tiếp'); assert.ok(keep); keep.listeners.click(); assert.equal(keep.disabled, true, 'bấm một lần là tắt nút');
  assert.deepEqual(Object.keys(store), ['iw-handoff']); const sentOver = JSON.parse(store['iw-handoff']); assert.deepEqual(Object.keys(sentOver).sort(), ['challenge', 'problem', 'solution', 'stage', 'title', 'users']); assert.equal(ctx.location.href, '/#brainstorm');
  els['#tro-o'].focus = () => { focused++; }; made.find(n => n.tag === 'button' && n.text === 'Làm lại').listeners.click(); assert.equal(focused, 1, 'làm lại: con trỏ về ô nhập'); await settle(); assert.equal(log.children.length, 1, 'làm lại: chỉ còn lời chào');
});
test('thẻ bản nháp khi chưa có bài toán nào gần: ghi rõ là bài toán do người dùng nêu, một nút lưu vào không gian làm việc', async () => {
  const u = ui({me: {name: 'Lam'}}); await u.settle(); for (const t of ['Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường']) await u.send(t);
  const find = cls => u.made.find(n => n.className === cls);
  assert.equal(find('nhap-moi').text, 'Chuyện do chính bạn nêu'); assert.deepEqual(find('nhap-viec').children.map(n => n.text), ['Mở bản nháp để viết tiếp', 'Làm lại']);
  assert.deepEqual(u.made.filter(n => n.tag === 'dt').map(n => n.text), ['Chuyện gì đang xảy ra', 'Ở đâu', 'Ai hay gặp', 'Có hay xảy ra không', 'Lâu nay xoay xở', 'Bạn muốn thử gì']); assert.ok(!u.made.some(n => n.className === 'nguon'), 'không có thẻ nguồn nào');
  assert.ok(!u.made.some(n => /[Đđ]ề xuất/.test(n.text || '')), 'không có nút hay lời nào về đề xuất bài toán mới'); assert.doesNotMatch(page + helper + html, /Đề xuất thành bài toán mới|kind: 'challenge'|proposal/);
  u.made.find(n => n.tag === 'button' && n.text === 'Mở bản nháp để viết tiếp').listeners.click(); const idea = JSON.parse(u.store['iw-handoff']);
  assert.deepEqual(Object.keys(idea).sort(), ['challenge', 'problem', 'solution', 'stage', 'title', 'users']); assert.equal(idea.challenge, '', 'ý tưởng tự do, không gắn bài toán'); assert.equal(idea.problem, 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ\nỞ đâu: Ngõ 5\nCó hay xảy ra không: Hằng ngày\nLâu nay xoay xở: Chưa'); assert.equal(u.ctx.location.href, '/#brainstorm');
});
test('đăng ký ngay trên v3: mở trang là mẫu đăng ký; gửi đúng những gì máy chủ cần; lỗi báo như cổng', async () => {
  const good = {name: ' Lam ', email: ' lam@example.test ', password: 'mot cum tu dai', consent: true};
  const ok = ui({register: [200, {user: {id: 'u9', name: 'Lam'}}], demoLogin: {email: 'xem@example.test', password: 'cong-khai'}}); await ok.settle();
  assert.equal(ok.els['#ky'].hidden, false, 'chưa đăng nhập: thấy mẫu đăng ký trước'); assert.equal(ok.els['#vao'].hidden, true); assert.equal(ok.els['#tro'].hidden, true); assert.equal(ok.els['#thu'].hidden, false);
  ok.els['#sang-vao'].listeners.click(); assert.equal(ok.els['#vao'].hidden, false); assert.equal(ok.els['#ky'].hidden, true); ok.els['#sang-ky'].listeners.click(); assert.equal(ok.els['#ky'].hidden, false);
  ok.els['#dau-vao'].listeners.click(); assert.equal(ok.els['#vao'].hidden, false); ok.els['#dau-ky'].listeners.click(); assert.equal(ok.els['#ky'].hidden, false, 'Đăng ký trên đầu trang mở mẫu đăng ký tại chỗ');
  for (const [values, message] of [[{...good, name: 'L'}, /họ và tên/], [{...good, email: ''}, /Email chưa đúng định dạng/], [{...good, password: 'ngan'}, /từ 8 ký tự/], [{...good, consent: false}, /Cần đồng ý/]]) { await ok.submit('#ky-form', values); assert.match(ok.els['#ky-loi'].text, message); assert.equal(ok.els['#ky-loi'].hidden, false); }
  assert.ok(!ok.sent.some(x => x.call === 'POST /api/register'), 'thiếu thông tin thì chưa gọi máy chủ');
  await ok.submit('#ky-form', good); const call = ok.sent.find(x => x.call === 'POST /api/register');
  assert.deepEqual(call.body, {name: 'Lam', email: 'lam@example.test', password: 'mot cum tu dai', role: 'Nhà sáng tạo', org: '', consent: true, lang: 'vi'}, 'không có số điện thoại; vai trò là giá trị mặc định của mẫu đăng ký ở cổng');
  assert.match(top('../server/accounts.js'), /const ROLES = \['Nhà sáng tạo',/, 'giá trị mặc định phải là vai trò máy chủ nhận'); assert.match(top('account.js'), /roleSelect\(ROLES\[0\]\)/);
  assert.equal(ok.els['#tro'].hidden, false, 'đăng ký xong là vào trò chuyện'); assert.equal(ok.els['#ky'].hidden, true); assert.equal(ok.els['#ky-form'].wasReset, true); assert.ok(ok.texts(ok.log()).some(t => t.startsWith('Chào Lam.')));
  ok.els['#dau-ky'].listeners.click(); assert.equal(ok.els['#ky'].hidden, true, 'đã vào rồi thì liên kết không mở lại mẫu');
  for (const [register, message] of [[[409, {error: 'email_taken'}], /Email này đã có tài khoản/], [[400, {error: 'password_weak'}], /quá dễ đoán/], [[400, {error: 'email'}], /Email chưa đúng định dạng/], [[429, {error: 'too_many'}, {'Retry-After': '600'}], /khoảng 10 phút/], [[429, {error: 'too_many'}], /Hãy đợi ít phút/], ['offline', /Chưa kết nối được máy chủ/], [[500, {error: 'server'}], /Có lỗi ở máy chủ/]]) {
    const bad = ui({register}); await bad.settle(); await bad.submit('#ky-form', good);
    assert.match(bad.els['#ky-loi'].text, message); assert.equal(bad.els['#ky-loi'].hidden, false); assert.equal(bad.els['#tro'].hidden, true, 'lỗi thì vẫn ở mẫu đăng ký'); assert.equal(bad.els['#ky'].hidden, false); assert.notEqual(bad.els['#ky-form'].wasReset, true, 'giữ nội dung đã nhập'); assert.equal(bad.els['#ky-form'].button.disabled, false);
  }
  const back = ui({login: [200, {user: {id: 'u1', name: 'Mai'}}]}); await back.settle(); back.els['#sang-vao'].listeners.click(); await back.submit('#vao-form', {email: 'mai@example.test', password: 'mat khau cu'}); assert.equal(back.els['#tro'].hidden, false, 'đăng nhập vẫn chạy như trước');
});
test('cổng nhận bản nháp của trợ lý một lần: lấy ô chữ đã biết, cắt độ dài, bỏ thứ lạ', () => {
  const line = name => { const m = new RegExp('^(?:const|let|function) ' + name + '\\b.*$', 'm').exec(app); assert.ok(m, 'thiếu ' + name); return m[0]; };
  const store = {}, went = [], said = [], flags = {down: false, owns: true, reloads: 0};
  const ctx = vm.createContext({console, T: s => s, today: () => '25/12/2026', uid: () => 'moi-' + (ctx.n = (ctx.n || 0) + 1), go: r => went.push(r), notify: m => said.push(m), getChallenges: () => [{id: 'dn08'}], flags, T: s => s, stages: ['brainstorm', 'research', 'plan', 'production'], ownsState: () => flags.owns, location: {reload: () => { flags.reloads++; }}, sessionStorage: {getItem: k => k in store ? store[k] : null, removeItem: k => { delete store[k]; }}});
  vm.runInContext(app.slice(app.indexOf('const fieldConfig={'), app.indexOf('\n};', app.indexOf('const fieldConfig={')) + 3) + '\nvar saves=0,state={ideas:[],selected:null};var save=()=>{saves++};var ideaFiles=()=>[],SEND_FIELDS=["problem","solution","outcome","deliverables"];Object.defineProperty(globalThis,"account",{get:()=>flags.account||null});Object.defineProperty(globalThis,"accountsDown",{get:()=>flags.down});' + ['addIdea', 'HANDOFF_KEY', 'readHandoff', 'takeHandoff', 'canSend'].map(line).join('\n') + ';var peek=()=>({state,saves})', ctx);
  const take = raw => { if (raw !== undefined) store['iw-handoff'] = raw; ctx.takeHandoff(); return plain(ctx.peek()); };
  assert.equal(take().state.ideas.length, 0, 'không có gì thì không làm gì'); assert.equal(went.length, 0);
  for (const junk of ['', 'x', 'null', '[]', '"chữ"', '42', '{}', '{"title":""}', '{"title":"   "}', '{"title":5}', '{"title":["a"]}', '{"problem":"có vấn đề mà không có tên"}']) { assert.equal(take(junk).state.ideas.length, 0, junk); assert.equal('iw-handoff' in store, false, 'đọc xong là xóa'); }
  assert.equal(went.length, 0); assert.equal(said.length, 0);
  const good = JSON.stringify({title: 'Giữ lại', problem: 'p'});
  flags.down = true; assert.equal(take(good).state.ideas.length, 0, 'máy chủ tài khoản chưa trả lời: chưa tạo gì'); assert.equal(store['iw-handoff'], good, 'và giữ bản nháp cho lần sau'); assert.equal(flags.reloads, 0); flags.down = false;
  flags.owns = false; const kept = take(); assert.equal(kept.state.ideas.length, 0, 'tab đang giữ dữ liệu của tài khoản khác: không lưu vào đó'); assert.equal(kept.saves, 0); assert.equal(store['iw-handoff'], good, 'giữ bản nháp qua lần tải lại'); assert.equal(flags.reloads, 1); flags.owns = true;
  assert.equal(went.length, 0); delete store['iw-handoff'];
  const got = take(JSON.stringify({title: '  Ý <b>tưởng</b>\u0000 ' + 'a'.repeat(300), problem: 'p'.repeat(5000), solution: 'Cách làm', users: 7, challenge: 'dn08', type: 'Lạ', id: 'ke-gian', stage: '3', submitted: '1/1/2026', submission: {version: 9}, files: [{name: 'a.pdf', size: 1}], ai: {x: 1}, __proto__: {admin: true}}));
  assert.equal(got.state.ideas.length, 1); const i = got.state.ideas[0];
  assert.deepEqual(Object.keys(i).sort(), ['ai', 'challenge', 'id', 'mtime', 'problem', 'solution', 'stage', 'title', 'type', 'updated', 'users']);
  assert.equal(i.title.length, 120); assert.ok(i.title.startsWith('Ý <b>tưởng</b> a'), 'chữ giữ nguyên, cổng tự escape khi vẽ'); assert.equal(i.problem.length, 2000); assert.equal(i.users, ''); assert.equal(i.solution, 'Cách làm');
  assert.equal(i.challenge, 'dn08'); assert.equal(i.type, ''); assert.equal(i.stage, 0); assert.deepEqual(i.ai, {}); assert.match(i.id, /^moi-/); assert.equal(got.state.selected, i.id); assert.equal(got.saves, 1); assert.equal(flags.reloads, 1);
  assert.deepEqual(went, ['brainstorm']); assert.equal(said.length, 1); assert.equal('iw-handoff' in store, false);
  assert.equal(take().state.ideas.length, 1, 'tải lại trang không tạo thêm');
  assert.equal(take(JSON.stringify({title: 'Bài toán lạ', challenge: 'khong-co'})).state.ideas[0].challenge, '', 'bài toán không có trong danh mục thì bỏ');
  assert.deepEqual(Object.keys(take(JSON.stringify({kind: 'challenge', title: 'Có kind', desc: 'd'})).state.ideas[0]).sort(), ['ai', 'challenge', 'id', 'mtime', 'problem', 'solution', 'stage', 'title', 'type', 'updated', 'users'], 'cổng chỉ nhận bản nháp ý tưởng; ô lạ bị bỏ');
  assert.match(app, /\nstartAccounts\(\)\.then\(takeHandoff\)\.then\(showIdeas\);/, 'nhận sau khi đã biết tài khoản, để bản nháp vào đúng dữ liệu');
  assert.match(app, /if\(e\.target\.id==='idea-form'\)\{addIdea\(v\);/, 'cùng đường tạo ý tưởng với hộp thoại');
});

/* ---------- Số điện thoại chỉ hỏi khi gửi (bản minh họa, không có tin nhắn) ---------- */
function phonePortal({contact, demo = '', account = {id: 'u1'}} = {}) {
  const line = name => { const m = new RegExp('^(?:const|let|function) ' + name + '\\b.*$', 'm').exec(app); assert.ok(m, 'thiếu ' + name); return m[0]; };
  const said = [], went = [], shown = [], starter = {tag: 'button', focused: 0, focus() { this.focused++; }}, els = {}, el = id => els[id] ??= {id, textContent: '', hidden: true, focused: 0, focus() { this.focused++; }};
  const ctx = vm.createContext({console, said, went, shown, setTimeout: () => {}, T: (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), escapeHTML: s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), uid: () => 'bt-1', today: () => '25/12/2026', document: {activeElement: starter}, btn: (label, action) => '<button data-action="' + action + '">' + label + '</button>', render: () => { ctx.renders = (ctx.renders || 0) + 1; },
    notify: m => said.push(m), go: r => went.push(r), demoNote: () => demo, $: s => s === '#overlay' ? ctx.overlay : el(s), overlay: {hidden: true}, showModal: html => { shown.push(html); ctx.overlay.hidden = false; }});
  vm.runInContext('var account=' + JSON.stringify(account) + ',saves=0,sent=[],reopened=[],challengeFilter="x",challengeQuery="y",previousFocus=null,state={ideas:[{id:"i1",title:"Ý"}],customChallenges:[],profile:{name:"Lam"},contact:' + JSON.stringify(contact ?? null) + '};if(!state.contact)delete state.contact;'
    + 'var save=()=>{saves++},maySend=()=>true,sendIdea=i=>{sent.push(i.id)},newChallengeModal=v=>{reopened.push(v)};' + ['PHONE_RE', 'cleanPhone', 'hasPhone', 'phoneThen', 'needPhone', 'phonePanel', 'phoneChange', 'phoneEyebrow', 'phoneModal', 'phoneCheck', 'phoneConfirm', 'trySend', 'proposeChallenge', 'closeModal'].map(line).join('\n') + ';var peek=()=>({state,saves,sent,reopened}),focusBack=()=>previousFocus', ctx);
  return {ctx, said, went, shown, els, starter, peek: () => plain(ctx.peek())};
}
test('số điện thoại: nhận số di động Việt Nam viết nhiều kiểu, từ chối số sai', () => {
  const {ctx} = phonePortal();
  for (const [typed, want] of [['0912345678', '0912345678'], ['0912 345 678', '0912345678'], ['091.234.5678', '0912345678'], ['+84 912 345 678', '0912345678'], ['84912345678', '0912345678'], ['+84 (0)912 345 678', '0912345678'], ['0084912345678', '0912345678'], ['0084 0912 345 678', '0912345678'], ['(035) 123-4567', '0351234567'], ['0781234567', '0781234567'], ['0561234567', '0561234567'], ['0861234567', '0861234567']]) assert.equal(ctx.cleanPhone(typed), want, typed);
  for (const bad of ['', '   ', '091234567', '09123456789', '0212345678', '0112345678', '1912345678', '09a2345678', '0912345678 <b>', '+85912345678', '008412345', '+84 (0)212 345 678', '8491234567', null, undefined, 912345678, {}]) assert.equal(ctx.cleanPhone(bad), '', String(bad));
});
test('gửi hồ sơ: chưa có số thì hỏi trước, hủy thì không gửi và không mất gì, xác nhận xong mới gửi, lần sau không hỏi lại', () => {
  const p = phonePortal(), idea = () => vm.runInContext('state.ideas[0]', p.ctx);
  p.ctx.trySend(idea()); assert.deepEqual(p.peek().sent, [], 'chưa có số: chưa gửi'); assert.equal(p.shown.length, 1); assert.match(p.shown[0], /id="phone-form"/); assert.match(p.shown[0], /type="tel"/); assert.match(p.shown[0], /Bản minh họa ghi số này cùng tài khoản của bạn; bản chính thức sẽ xác thực số và chuyển cho ban tổ chức\./); assert.doesNotMatch(p.shown.join(''), /Ban tổ chức cần|để liên hệ/, 'không hứa ban tổ chức đã nhận được số'); assert.equal(p.ctx.focusBack(), p.starter);
  p.ctx.closeModal(); assert.deepEqual(p.peek().sent, [], 'hủy: không gửi'); assert.equal(p.peek().state.contact, undefined); assert.equal(p.peek().saves, 0); assert.deepEqual(p.peek().state.ideas, [{id: 'i1', title: 'Ý'}], 'hủy không làm mất gì');
  p.ctx.trySend(idea()); p.ctx.phoneCheck('12345'); assert.match(p.els['#ph-error'].textContent, /10 chữ số/); assert.equal(p.els['#ph-number'].focused, 1); assert.equal(p.shown.length, 2, 'số sai: vẫn ở bước nhập'); assert.deepEqual(p.peek().sent, []);
  p.ctx.phoneCheck('+84 912 345 678'); assert.equal(p.shown.length, 3); const confirm = p.shown[2];
  assert.match(confirm, /0912 345 678/); assert.match(confirm, /Bản minh họa: hệ thống chưa gửi tin nhắn xác thực\./); assert.match(confirm, /data-action="phoneConfirm" data-id="0912345678"/); assert.match(confirm, /data-action="phoneEdit" data-id="0912345678"/);
  assert.doesNotMatch(p.shown.join(''), /mã xác thực|mã OTP|đã gửi (mã|tin)|name="code"|name="otp"/i, 'không giả vờ đã gửi mã'); assert.deepEqual(p.peek().sent, [], 'chưa bấm xác nhận thì chưa gửi'); assert.equal(p.peek().state.contact, undefined); assert.equal(p.ctx.focusBack(), p.starter, 'qua bước xác nhận, con trỏ vẫn sẽ về nút đã bắt đầu việc gửi');
  p.ctx.phoneConfirm('0912345678'); const done = p.peek(); assert.deepEqual(done.sent, ['i1'], 'xác nhận xong thì gửi tiếp, người dùng không phải bấm lại'); assert.equal(done.state.contact.phone, '0912345678'); assert.match(done.state.contact.confirmedAt, /^\d{4}-\d\d-\d\dT/); assert.equal(done.saves, 1); assert.equal(p.ctx.overlay.hidden, true); assert.equal(p.els['#modal-content'].innerHTML, '', 'xác nhận xong thì số không còn nằm lại trong trang');
  p.ctx.trySend(idea()); assert.deepEqual(p.peek().sent, ['i1', 'i1']); assert.equal(p.shown.length, 3, 'đã có số: không hỏi lại');
  p.ctx.phoneConfirm('abc'); assert.equal(p.peek().state.contact.phone, '0912345678', 'số sai không ghi đè');
  const again = phonePortal(); vm.runInContext('state.ideas[0].submitted=true', again.ctx); again.ctx.trySend(vm.runInContext('state.ideas[0]', again.ctx)); assert.equal(again.shown.length, 1, 'gửi lại hồ sơ đã gửi mà chưa có số: vẫn hỏi'); assert.deepEqual(again.peek().sent, []);
  const half = phonePortal({contact: {phone: '0912345678'}}); assert.equal(half.ctx.hasPhone(), false, 'có số nhưng chưa xác nhận thì vẫn hỏi'); assert.equal(phonePortal({contact: {phone: '123', confirmedAt: 'x'}}).ctx.hasPhone(), false);
});
test('đề xuất bài toán: cũng hỏi số điện thoại; hủy thì mở lại mẫu với nội dung đã nhập; tài khoản xem thử không gửi được', () => {
  const v = {title: 'Thiếu sân chơi', kind: 'inspiration', sector: 'Cộng đồng', org: 'Lam', desc: 'Mô tả', need: '', data: ''}, p = phonePortal();
  p.ctx.proposeChallenge(v); assert.equal(p.peek().state.customChallenges.length, 0); assert.match(p.shown[0], /id="phone-form"/);
  p.ctx.closeModal(); assert.deepEqual(p.peek().reopened, [v], 'hủy: trở lại mẫu đề xuất, nội dung còn nguyên'); assert.equal(p.peek().state.customChallenges.length, 0);
  p.ctx.proposeChallenge(v); p.ctx.phoneCheck('0351234567'); p.ctx.phoneConfirm('0351234567'); const done = p.peek();
  assert.equal(done.state.customChallenges.length, 1); assert.deepEqual(done.state.customChallenges[0], {...v, id: 'bt-1', mtime: done.state.customChallenges[0].mtime, need: 'Chờ bổ sung yêu cầu', data: 'Chờ xác nhận nguồn dữ liệu'}); assert.ok(!JSON.stringify(done.state.customChallenges).includes('0351234567'), 'số điện thoại không nằm trong bài toán, nơi mọi người đọc được');
  assert.equal(done.reopened.length, 1, 'xác nhận xong không mở lại mẫu'); assert.deepEqual(p.went, ['challenges']); assert.equal(p.said.at(-1), 'Đã gửi đề xuất bài toán');
  // Khách chưa có tài khoản: mẫu đề xuất chạy như trước khi có bước số điện thoại, không hỏi và không ghi số.
  const guest = phonePortal({account: null}); guest.ctx.proposeChallenge(v); assert.equal(guest.shown.length, 0, 'khách không bị hỏi số'); assert.equal(guest.peek().state.customChallenges.length, 1); assert.equal(guest.peek().state.contact, undefined);
  guest.ctx.phoneConfirm('0912345678'); assert.equal(guest.peek().state.contact, undefined, 'khách không ghi được số'); guest.ctx.phoneChange(); assert.equal(guest.shown.length, 0);
  const demo = phonePortal({demo: 'Tài khoản xem thử chỉ để xem, không gửi được tới ban tổ chức.'}); demo.ctx.proposeChallenge(v); assert.equal(demo.shown.length, 0); assert.equal(demo.peek().state.customChallenges.length, 0); assert.match(demo.said[0], /xem thử/);
});
test('số điện thoại không hiện ở đâu trên cổng ngoài hộp thoại xác nhận, và đi kèm hồ sơ trong mục tác giả', () => {
  const uses = [...app.matchAll(/state\.contact\??\.(\w+)/g)].map(m => m[1]); assert.ok(uses.length >= 3);
  const lines = app.split('\n').filter(l => /state\.contact/.test(l) && !l.startsWith('/*')).map(l => l.slice(0, l.indexOf('(')).replace(/^function /, ''));
  assert.deepEqual([...new Set(lines)].sort(), ['hasPhone', 'phoneChange', 'phoneConfirm', 'phonePanel', 'sendIdea'], 'chỉ các hàm này đụng tới số điện thoại; ngoài trang Tài khoản của chính người đó, không màn hình nào (Bảng vàng, trang chủ) đọc nó');
  assert.match(top('account.js'), /function renderAccount\(\) \{[\s\S]{0,4000}phonePanel\(\)/, 'chỉ trang Tài khoản gọi phonePanel'); assert.equal(app.split('phonePanel(').length + top('account.js').split('phonePanel(').length, 4);
  assert.match(app, /if\(el\.dataset\.route\)\{phoneThen=phoneCancel=null;closeModal\(\);/, 'bấm một liên kết đổi trang trong hộp thoại: không mở lại mẫu đề xuất đè lên trang mới');
  const core = top('admin-core.js'), pick = new Function(/^const pickAuthor = .*$/m.exec(core)[0] + ';return pickAuthor')(); assert.deepEqual(pick({name: 'Lam', org: '', role: 'Sinh viên', email: 'lam@example.com', phone: '0912345678', la: 1}), {name: 'Lam', org: '', role: 'Sinh viên', email: 'lam@example.com'}); assert.deepEqual(pick({name: 'Lam'}), {name: 'Lam'}); assert.equal(pick(undefined), undefined); assert.match(core, /author: pickAuthor\(s\.author\)/, 'trang quản trị đọc từ trình duyệt không nhận số điện thoại');
  assert.match(app, /author:\{\.\.\.state\.profile,\.\.\.\(hasPhone\(\)&&\{phone:state\.contact\.phone\}\)\}/);
  assert.doesNotMatch(top('account.js') + top('admin.js'), /state\.contact|contact\.phone/);
  assert.match(app, /if\(!maySend\(i\)\|\|!needPhone\(\(\)=>sendDirect\(form\)\)\)return;/, 'nộp hồ sơ có sẵn cũng qua bước này'); assert.match(app, /case'submitIdea':trySend\(i\);break;/); assert.match(app, /if\(e\.target\.id==='challenge-form'\)proposeChallenge\(v\)/);
  const en = top('i18n-en.js'); assert.match(en, /'Bản minh họa: hệ thống chưa gửi tin nhắn xác thực\. Bạn hãy tự kiểm tra số ở trên rồi bấm xác nhận\.': 'Illustration: no verification message is sent yet\./);
});

test('trang Tài khoản: người đã xác nhận thấy số của mình và đổi được; chưa có số thì không có mục này', () => {
  assert.equal(phonePortal().ctx.phonePanel(), ''); assert.equal(phonePortal({contact: {phone: '0912345678'}}).ctx.phonePanel(), '');
  const p = phonePortal({contact: {phone: '0912345678', confirmedAt: '2026-12-25T00:00:00.000Z'}}), panel = p.ctx.phonePanel();
  assert.match(panel, /0912 345 678/); assert.match(panel, /Chỉ bạn thấy số này ở đây/); assert.match(panel, /data-action="phoneChange"/);
  p.ctx.phoneChange(); assert.match(p.shown[0], /id="phone-form"/); assert.match(p.shown[0], /value="0912345678"/);
  p.ctx.closeModal(); assert.equal(p.peek().state.contact.phone, '0912345678', 'hủy: giữ số cũ');
  p.ctx.phoneChange(); p.ctx.phoneCheck('035 123 4567'); p.ctx.phoneConfirm('0351234567'); assert.equal(p.peek().state.contact.phone, '0351234567'); assert.equal(p.ctx.renders, 1); assert.equal(p.said.at(-1), 'Đã đổi số điện thoại'); assert.deepEqual(p.peek().sent, [], 'đổi số không gửi hồ sơ nào');
  assert.match(app, /case'phoneChange':phoneChange\(\);break;/);
});
test('tra cứu sau lượt rà soát thứ hai: cụm chỉ nhóm người không làm nên kết quả; cụm từ khóa gồm từ chung vẫn tìm ra bài', () => {
  const {A} = assistant(), ids = q => plain(A.retrieve(q).challenges.map(c => c.id)), both = (q, want) => { assert.deepEqual(ids(q), want, q); assert.deepEqual(ids(A.fold(q)), want, 'không dấu: ' + q); };
  for (const q of ['Học sinh bị bắt nạt ở trường', 'Học sinh vùng cao thiếu máy tính để học', 'Nông dân trồng lúa thiếu nước tưới mùa khô', 'Nông dân bán cam bị ép giá', 'Chuyển đổi số cho hợp tác xã', 'Điện mặt trời cho hộ nghèo', 'Giáo viên vùng sâu thiếu nhà công vụ', 'Người dân bức xúc vì tiếng ồn karaoke']) both(q, []);
  both('Sinh viên ra trường không tìm được việc', ['na21']); both('Đường làng tôi tối om không có đèn', ['na4']); both('Mỗi lần mưa to là đường trước nhà ngập', ['na5']); both('Dịch tả lợn châu Phi làm chết cả đàn', ['na13']);
  assert.equal(ids('Người già sống một mình không ai chăm')[0], 'na9'); assert.equal(ids('nguoi gia song mot minh khong ai cham')[0], 'na9');
  assert.equal(ids('Người dân không biết nộp hồ sơ trực tuyến')[0], 'na3'); assert.equal(ids('nguoi dan khong biet nop ho so truc tuyen')[0], 'na3');
  both('Mạng yếu nên con tôi học qua mạng hay bị mất mạng', ['na7']); both('Nông dân trồng cam bị sâu bệnh', ['na10']); both('Học sinh đi học bằng xe buýt phải chờ lâu', ['na6']);
  assert.ok(A.KEYWORDS.na4.includes('tối om') && A.KEYWORDS.na5.includes('mưa to') && A.KEYWORDS.na5.includes('nhà ngập') && A.KEYWORDS.na13.includes('dịch tả lợn') && A.KEYWORDS.na21.includes('tìm được việc') && !A.KEYWORDS.na7.includes('trực tuyến'));
});

/* Lời trợ lý và chữ trên trang: nói như trò chuyện thường ngày, không dùng chữ của báo cáo. */
const STIFF = /đối tượng|chịu ảnh hưởng|bị ảnh hưởng|ảnh hưởng nhiều|hưởng lợi|thụ hưởng|hướng giải quyết|giải pháp|bối cảnh|nhận diện|nhu cầu thực tiễn|kiểm chứng|giả định|thực trạng|triển khai|tối ưu|đề xuất phương án|mức độ|dấu hiệu|hiệu quả|phát triển ý tưởng của bạn|tuyệt vời|rất hay|[!]{1}|[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/iu;
test('lời trợ lý và chữ trên trang v3 không dùng chữ của báo cáo, không khen suông, không hứa', async () => {
  const {A, challenges} = assistant(), talk = talkWith(A), opener = (await A.reply([], {})).choices, lines = [];
  // Lời của trợ lý: bỏ phần lấy từ dữ liệu (tên bài toán trong ngoặc kép, lựa chọn lấy từ bài toán, thẻ nguồn) và lời người dùng.
  const own = r => { lines.push(r.text.replace(/“[^”]*”/g, ''), ...r.steps, ...(r.draft?.rows || []).map(x => x[0]), ...(r.summary ? [r.summary.title, ...r.summary.rows.map(x => x[0])] : []), ...(r.dossier ? [r.dossier.note, ...r.dossier.missing, ...r.dossier.rows.map(x => x[0])] : []), ...(r.progress?.legs || [])); };
  const scripts = [[opener[4], 'a', 'b', 'c', 'd', 'e', 'f'], [opener[0], 'a', 'b', 'c'], [opener[3], 'a', 'b', 'c'], [opener[0], A.OTHER, 'a', 'b', 'c', 'd', 'e'], ['asdf qwer zxcv'],
    [opener[4], 'a', 'b', 'c', 'd', 'e', 'chưa', A.CONTINUE, 'a', A.SKIP, 'c', A.SKIP, 'e', 'f', A.SKIP, 'h', 'gì đó', A.FILL, 'x', 'y', 'z'], [opener[0], 'a', 'b', A.CONTINUE, '1', '2', '3', '4', '5', '6', '7', '8', '9'], [opener[3], 'a', 'b', A.CONTINUE, '1', '2', '3', '4']];
  for (const s of scripts) for (const r of await talk(s)) own(r);
  const data = new Set(challenges.flatMap(c => [...String(c.beneficiary || '').split(';'), ...String(c.start || '').split(';')]).map(x => x.trim().toLowerCase()));
  for (const s of [[opener[4], 'a', 'b', 'c', 'd'], ['asdf qwer zxcv'], [], [opener[4], 'a', 'b', 'c', 'd', 'e', A.CONTINUE, '1', '2', '3', '4', '5', '6', '7', A.SKIP, A.FILL]]) for (const r of await talk(s)) lines.push(...r.choices.filter(c => !data.has(c.toLowerCase())));
  assert.ok(lines.length > 200); assert.ok(lines.includes('Đi tiếp với mình') && lines.includes('Để sau') && lines.includes('Thế nào là được') && lines.includes('Gửi đi'), 'các chặng sau cũng được soát');
  for (const l of lines) assert.doesNotMatch(l, STIFF, 'lời trợ lý: ' + l);
  assert.doesNotMatch(lines.join(' '), /\b(Tôi|tôi) (đã|sẽ|tìm|chưa)\b/, 'trợ lý xưng "mình" cho gần gũi'); assert.doesNotMatch(lines.join(' '), /ban tổ chức sẽ|chắc chắn|sẽ được (duyệt|chọn|trả lời)|cam kết/, 'không hứa kết quả hay phản hồi');
  // Chữ trong v3.js (nhãn thẻ, nút, thông báo) và chữ trên trang. "Giải pháp hữu ích" là tên một loại văn bằng trong các câu chuyện Bảng vàng, không phải lời của trang.
  for (const [, s] of page.matchAll(/'([^'\n]*[À-ỹ][^'\n]*)'/g)) assert.doesNotMatch(s, STIFF, 'v3.js: ' + s);
  const words = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/giải pháp hữu ích/gi, ' ').split(/(?<=[.?:])\s+/);
  for (const s of words) assert.doesNotMatch(s, STIFF, 'trang: ' + s.trim().slice(0, 120));
  // Nhãn trên thẻ khác tên ô của cổng; khi chuyển sang cổng, câu trả lời vẫn vào đúng ô.
  const done = (await talk([opener[4], 'a', 'b', 'c', 'd', 'e'])).at(-1).draft; assert.deepEqual(done.rows.map(x => x[0]), ['Chuyện gì đang xảy ra', 'Ở đâu', 'Ai hay gặp', 'Có hay xảy ra không', 'Lâu nay xoay xở', 'Bạn muốn thử gì']); assert.equal(done.users, 'b'); assert.equal(done.solution, 'e');
  assert.match(html, /Bản minh họa: trợ lý trả lời theo kịch bản và tra trong dữ liệu mẫu của trang, chưa nối mô hình AI\./, 'dòng báo bản minh họa giữ nguyên nghĩa');
});

test('v3 không còn lối "Vào không gian làm việc": trò chuyện là chính, người quay lại được nhắc tới ý tưởng đã lưu', async () => {
  assert.doesNotMatch(html + page + helper, /không gian làm việc/i); assert.doesNotMatch(html, /id="dau-viec"/);
  assert.match(html, /<a class="dau-ten" href="\/#ideas" id="dau-ten" title="Ý tưởng của tôi" hidden><\/a><\/nav>/, 'đã đăng nhập: đầu trang chỉ còn tên, dẫn tới ý tưởng của người đó'); assert.match(html, /<div class="tro-dau"><h2 id="tro-ten">Trợ lý ý tưởng<\/h2><button type="button" class="chu-nut" id="luu" hidden>Dừng ở đây và lưu lại<\/button><\/div>/);
  const {A} = assistant(), fresh = await A.reply([], {name: 'Lam'}), back = await A.reply([], {name: 'Lam', ideas: 3});
  assert.equal(fresh.link, undefined); assert.doesNotMatch(fresh.text, /ý tưởng đã lưu/);
  assert.deepEqual(plain(back.link), {text: 'Xem ý tưởng của tôi (3)', href: '/#ideas'}); assert.match(back.text, /^Chào Lam\. Bạn đang có 3 ý tưởng đã lưu, muốn xem lại thì bấm “Xem ý tưởng của tôi \(3\)”\. Còn nếu có chuyện mới/); assert.equal(back.choices.length, 5);
  for (const bad of [0, -2, 1.5, '3', null, NaN, {}]) assert.equal((await A.reply([], {ideas: bad})).link, undefined, String(bad));
  assert.equal((await A.reply([{role: 'assistant', text: 'x'}, {role: 'user', text: 'Rác thải sinh hoạt dồn ứ ở khu tôi ở'}], {ideas: 3})).link, undefined, 'chỉ lời chào mới nhắc');
  // Tài khoản thường: đếm từ bản lưu trên máy chủ, không đọc và không ghi dữ liệu trên máy.
  const ideas = [{id: 'a', title: '<img src=x onerror=alert(1)>'}, {id: 'b', title: 'B'}, null, 'rác'];
  let u = ui({me: {id: 'u1', name: 'Lam'}, saved: [200, {rev: 4, state: {ideas}}]}); await u.settle();
  const link = u.made.find(n => n.tag === 'a' && n.href === '/#ideas'); assert.equal(link.text, 'Xem ý tưởng của tôi (2)'); assert.equal(u.els['#goi-y'].children[0], link, 'lối xem ý tưởng đứng đầu các gợi ý'); assert.deepEqual(u.read, []);
  assert.ok(u.texts(u.log()).some(t => t.includes('Bạn đang có 2 ý tưởng đã lưu'))); assert.ok(!u.texts({children: u.made}).some(t => t.includes('onerror')), 'tên ý tưởng không được đưa vào trang');
  await u.send('Rác thải sinh hoạt dồn ứ ở khu tôi ở'); assert.ok(!u.els['#goi-y'].children.some(n => n.tag === 'a'), 'sau lời chào, gợi ý chỉ còn câu trả lời');
  // Không đọc được, hoặc chưa có gì: chào như người mới.
  for (const saved of ['offline', [500, {error: 'server'}], [200, {rev: 0, state: null}], [200, {rev: 1, state: {ideas: 'x'}}]]) { u = ui({me: {id: 'u1', name: 'Lam'}, saved}); await u.settle(); assert.ok(!u.made.some(n => n.href === '/#ideas')); assert.ok(u.texts(u.log()).some(t => t.startsWith('Chào Lam. Quanh chỗ bạn ở'))); }
  // Tài khoản xem thử: nháp nằm trên máy, chỉ đọc.
  u = ui({me: {id: 'd', name: 'Khách', demo: true}, device: JSON.stringify({ideas: [{id: 'x', title: 'X'}]}), saved: [200, {rev: 9, state: {ideas}}]}); await u.settle();
  assert.deepEqual(u.read, ['innovationworks-na-v1']); assert.ok(!u.sent.some(x => x.call === 'GET /api/state')); assert.equal(u.made.find(n => n.href === '/#ideas').text, 'Xem ý tưởng của tôi (1)'); assert.match(top('account.js'), /const STATE_KEY = 'innovationworks-na-v1'/);
  u = ui({me: {id: 'd', name: 'Khách', demo: true}, device: '{hỏng'}); await u.settle(); assert.ok(!u.made.some(n => n.href === '/#ideas'));
  // Đăng ký xong: tài khoản mới, chào như người mới.
  u = ui({register: [200, {user: {id: 'u9', name: 'Lam'}}]}); await u.settle(); await u.submit('#ky-form', {name: 'Lam', email: 'lam@example.test', password: 'mot cum tu dai', consent: true}); assert.ok(!u.made.some(n => n.href === '/#ideas'));
});

/* ---------- Trợ lý đi cùng từ đầu tới cuối: năm chặng, mỗi câu hỏi ứng với một ô của cổng ---------- */
const portalFields = () => { const ctx = vm.createContext({T: s => s}); vm.runInContext(app.slice(app.indexOf('const fieldConfig={'), app.indexOf('\n};', app.indexOf('const fieldConfig={')) + 3) + ';globalThis.out=fieldConfig', ctx); return plain(ctx.out); };
const STEPS = ['brainstorm', 'research', 'plan', 'production'];
test('các chặng sau: mỗi câu hỏi ứng với một ô có thật của đúng bước trong cổng; mục bắt buộc trùng với luật gửi của cổng', () => {
  const {A} = assistant(), cfg = portalFields(); assert.match(app, /const stages=\['brainstorm','research','plan','production'\]/);
  assert.deepEqual(plain(A.LEGS), ['Kể chuyện', 'Tìm hiểu thêm', 'Lên kế hoạch', 'Làm thử', 'Gửi đi']); assert.equal(A.LATER.length, 8);
  for (const [field, step, leg, label, ask, chips] of A.LATER) {
    assert.ok(cfg[STEPS[step]].some(f => f[0] === field), field + ' phải là ô của bước ' + STEPS[step]); assert.equal(leg, step, 'chặng 1-3 ứng với bước 2-4 của cổng');
    assert.equal(ask.split('?').length, 2, 'một câu hỏi: ' + ask); assert.ok(ask.endsWith('?')); assert.equal(chips.length, 3); assert.ok(label && label.length <= 30);
  }
  for (const leg of [1, 2, 3]) { const n = A.LATER.filter(q => q[2] === leg).length; assert.ok(n >= 2 && n <= 3, 'mỗi chặng hai hoặc ba câu'); }
  assert.equal(new Set(A.LATER.map(q => q[0])).size, 8);
  assert.deepEqual(plain(A.REQUIRED), JSON.parse(/SEND_FIELDS=(\[[^\]]+\])/.exec(app)[1].replace(/'/g, '"')), 'trợ lý kiểm đủ theo đúng các ô cổng bắt buộc');
  for (const k of A.REQUIRED) assert.ok(['problem', 'solution'].includes(k) || A.LATER.some(q => q[0] === k), k + ' phải có câu hỏi');
});
test('đi hết năm chặng với chuyện chưa có trong dữ liệu: bỏ qua thì ô để trống và được gọi tên, trả lời nốt thì đủ; không bịa nguồn, không thêm chữ', async () => {
  const {A, challenges, heritage} = assistant(), talk = talkWith(A), story = 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ';
  const said = [story, 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa ai làm', 'Mượn sân trường', 'gì cơ', A.CONTINUE, 'Tôi thấy <b>tận mắt</b>', A.SKIP, 'Sợ bỏ dở', A.SKIP, 'Hỏi tổ trưởng trước', 'Cần phường đồng ý', A.SKIP, 'Thử ở ngõ 5', 'nói linh tinh', A.FILL, 'Trẻ có chỗ chơi mỗi chiều', 'Một bản quy ước mượn sân', 'hỏi nữa'];
  const all = await talk(said), at = k => all[k + 1]; // at(k): câu trả lời sau lời thứ k của người dùng
  const real = new Set([...challenges.map(c => c.title), ...heritage.map(h => Array.isArray(h.name) ? h.name[0] : h.name), ...A.KNOWLEDGE.map(k => k[1])]);
  for (const r of all) { shape(r); for (const s of r.sources) assert.ok(real.has(s.title)); if (r.tip) assert.ok(real.has(r.tip.title)); assert.deepEqual(r.sources, [], 'chuyện này không có gì gần trong dữ liệu, nên không chặng nào được dẫn nguồn'); }
  assert.deepEqual(all.map(r => r.progress?.at), [undefined, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 4, 4, 4]);
  // Sau thẻ ý tưởng: mời đi tiếp; nói gì khác thì nhắc lại, không tự đi tiếp.
  assert.deepEqual(at(5).choices, [A.CONTINUE]); assert.ok(at(5).draft); assert.match(at(5).text, /bấm “Đi tiếp với mình”\. Còn muốn dừng ở đây thì bạn mở bản nháp ra viết tiếp\.$/); assert.deepEqual(plain(at(5).carry), {title: story, problem: story + '\nỞ đâu: Ngõ 5\nCó hay xảy ra không: Hằng ngày\nLâu nay xoay xở: Chưa ai làm', users: 'Trẻ nhỏ', solution: 'Mượn sân trường', challenge: '', stage: 0});
  assert.equal(at(6).draft, undefined); assert.deepEqual(at(6).choices, [A.CONTINUE]); assert.match(at(6).text, /^Bản nháp ở trên vẫn còn nguyên/);
  // Tìm hiểu thêm: có làm việc tra cứu thật, nói rõ là không thấy gì; có gợi ý đọc thêm.
  assert.equal(at(7).steps.length, 2); assert.match(at(7).text, /chưa thấy ai làm gần giống chuyện của bạn/); assert.equal(at(7).tip.title, 'SWOT & kiểm tra giả định'); assert.match(at(7).text, /Bạn biết chuyện này qua đâu, tự thấy hay nghe ai kể\?$/);
  for (const k of [7, 8, 9, 10, 11, 12, 13, 14]) { assert.equal(at(k).choices.at(-1), A.SKIP, 'câu nào cũng để sau được'); assert.equal(at(k).choices.length, 4); assert.equal(at(k).text.split('?').length, 2, 'mỗi lượt một câu hỏi'); assert.ok(at(k).text.endsWith(A.LATER[k - 7][4])); }
  // Dừng giữa chừng mang theo mọi thứ đã có, mở đúng bước; ô bỏ qua không có mặt.
  assert.deepEqual(plain(at(9).carry), {...plain(at(5).carry), evidence: 'Tôi thấy <b>tận mắt</b>', stage: 1}); assert.equal(at(12).carry.stage, 2); assert.equal(at(12).carry.milestones, 'Hỏi tổ trưởng trước'); assert.ok(!('outcome' in at(12).carry) && !('assumptions' in at(12).carry));
  // Thẻ tóm tắt từng chặng: đúng lời người dùng, ô bỏ qua để trống.
  assert.deepEqual(plain(at(10).summary), {title: 'Phần tìm hiểu của bạn', rows: [['Bạn biết chuyện này qua đâu', 'Tôi thấy <b>tận mắt</b>'], ['Điều còn chưa chắc', ''], ['Chỗ dễ vướng', 'Sợ bỏ dở']]}); assert.equal(at(10).tip.title, 'Lập kế hoạch theo mốc nghiệm thu');
  assert.deepEqual(plain(at(13).summary), {title: 'Kế hoạch ngắn của bạn', rows: [['Thế nào là được', ''], ['Việc làm trước, làm sau', 'Hỏi tổ trưởng trước'], ['Cần ai, cần gì', 'Cần phường đồng ý']]}); assert.match(at(13).text, /mình không thêm con số, ngày tháng hay tên ai vào/);
  // Gửi đi: hồ sơ đủ mọi ô, gọi tên mục còn thiếu bằng lời thường, mời trả lời nốt.
  const first = at(15); assert.deepEqual(plain(first.dossier.missing), ['thế nào là được', 'có gì trong tay khi xong']); assert.deepEqual(first.choices, [A.FILL]); assert.match(first.text, /còn thiếu thế nào là được, có gì trong tay khi xong\..*Mình chưa gửi gì đi cả\.$/); assert.match(first.dossier.note, /^Chưa có gì được gửi đi\./);
  assert.deepEqual(first.dossier.rows.map(x => x[0]), ['Tên ý tưởng', 'Chuyện gì đang xảy ra', 'Ở đâu', 'Ai hay gặp', 'Có hay xảy ra không', 'Lâu nay xoay xở', 'Bạn muốn thử gì', ...A.LATER.map(q => q[3])]); assert.equal(first.carry.stage, 3); assert.equal(first.dossier.fresh, true);
  assert.equal(at(16).dossier, undefined); assert.match(at(16).text, /^Hồ sơ ở trên vẫn còn nguyên.*Còn thiếu thế nào là được, có gì trong tay khi xong/); assert.deepEqual(at(16).choices, [A.FILL]);
  assert.match(at(17).text, /^Được, mình hỏi lại nhé\. Làm tới đâu thì bạn thấy là được rồi\?$/); assert.equal(at(18).text, 'Làm xong thì bạn có cái gì trong tay để đưa cho người khác dùng?');
  const done = at(19); assert.deepEqual(plain(done.dossier.missing), []); assert.deepEqual(done.choices, []); assert.match(done.text, /đã đủ các mục cần để gửi\. Mình chưa gửi gì đi cả/);
  assert.deepEqual(plain(done.carry), {...plain(at(5).carry), evidence: 'Tôi thấy <b>tận mắt</b>', risks: 'Sợ bỏ dở', outcome: 'Trẻ có chỗ chơi mỗi chiều', milestones: 'Hỏi tổ trưởng trước', resources: 'Cần phường đồng ý', deliverables: 'Một bản quy ước mượn sân', tests: 'Thử ở ngõ 5', stage: 3});
  for (const k of Object.keys(done.carry)) assert.ok(k === 'challenge' || k === 'stage' || Object.values(portalFields()).flat().some(f => f[0] === k), k + ' là ô của cổng');
  // Không thêm chữ: mọi giá trị trên thẻ hồ sơ là lời người dùng (hoặc để trống).
  const typed = new Set(said); for (const [label, value] of done.dossier.rows) assert.ok(value === '' || typed.has(value), label + ': ' + value);
  assert.equal(at(20).dossier, undefined); assert.deepEqual(at(20).choices, []); assert.match(at(20).text, /^Hồ sơ ở trên vẫn còn nguyên\. Bạn bấm “Mở hồ sơ để xem lại và gửi”/);
  // Bấm trả lời nốt rồi lại để sau: vẫn thiếu, và vẫn nói rõ.
  const still = (await talk([...said.slice(0, 16), A.FILL, A.SKIP, 'Một bản quy ước'])).at(-1); assert.deepEqual(plain(still.dossier.missing), ['thế nào là được']); assert.ok(!('outcome' in still.carry));
});
test('đi tiếp với chuyện có bài toán gần: chặng tìm hiểu dẫn nguồn có thật, hồ sơ giữ bài toán đã gắn', async () => {
  const {A, challenges, heritage} = assistant(), talk = talkWith(A), real = new Set([...challenges.map(c => c.title), ...heritage.map(h => Array.isArray(h.name) ? h.name[0] : h.name)]);
  const all = await talk(['Nghề dệt thổ cẩm ít người trẻ theo', 'Người dệt', 'Mở lớp dạy dệt cho học sinh', A.CONTINUE, '1', '2', '3', '4', '5', '6', '7', '8']), look = all[4], done = all.at(-1);
  for (const r of all) { shape(r); for (const s of r.sources) assert.ok(real.has(s.title), s.title); }
  assert.ok(look.sources.length >= 1, 'có chuyện gần giống trên Bảng vàng'); assert.equal(look.sources[0].type, 'Bảng vàng'); assert.match(look.text, /Mình tìm thấy trên Bảng vàng “[^”]+” \[1\]/); assert.ok(!look.sources.some(s => s.href === '/#challenge/na20'), 'không dẫn lại bài toán đang gắn như một phát hiện mới');
  assert.equal(done.carry.challenge, 'na20'); assert.equal(done.dossier.fresh, false); assert.ok(done.dossier.rows.some(x => x[0] === 'Gắn với bài toán' && real.has(x[1]))); assert.deepEqual(plain(done.dossier.missing), []);
  const none = (await talk(['Rác thải sinh hoạt dồn ứ ở khu tôi ở', 'Người dân', 'Gom rác theo giờ', A.CONTINUE]))[4]; assert.deepEqual(none.sources, []); assert.match(none.text, /Ngoài bài toán bạn đang gắn, mình tìm trên Bảng vàng và trong các bài toán đang mở rồi, chưa thấy ai làm gần giống/);
});
test('cổng nhận cả hồ sơ từ trợ lý: một ý tưởng mới với mọi ô, mở đúng bước có nút Gửi hồ sơ; rác thì bỏ', () => {
  const line = name => { const m = new RegExp('^(?:const|let|function) ' + name + '\\b.*$', 'm').exec(app); assert.ok(m, 'thiếu ' + name); return m[0]; };
  const store = {}, went = [], said = [], flags = {down: false, owns: true, reloads: 0};
  const ctx = vm.createContext({console, T: s => s, stages: STEPS, today: () => '25/12/2026', uid: () => 'moi-' + (ctx.n = (ctx.n || 0) + 1), go: r => went.push(r), notify: m => said.push(m), getChallenges: () => [{id: 'dn08'}], flags, ownsState: () => flags.owns, location: {reload: () => { flags.reloads++; }}, sessionStorage: {getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; }}});
  vm.runInContext(app.slice(app.indexOf('const fieldConfig={'), app.indexOf('\n};', app.indexOf('const fieldConfig={')) + 3) + '\nvar saves=0,state={ideas:[{id:"cu",title:"Hồ sơ",problem:"của tôi từ trước",stage:1}],selected:"cu"};var save=()=>{saves++};var ideaFiles=()=>[],SEND_FIELDS=["problem","solution","outcome","deliverables"];Object.defineProperty(globalThis,"account",{get:()=>flags.account||null});Object.defineProperty(globalThis,"accountsDown",{get:()=>flags.down});' + ['addIdea', 'HANDOFF_KEY', 'readHandoff', 'takeHandoff', 'canSend'].map(line).join('\n') + ';var peek=()=>({state,saves})', ctx);
  const take = raw => { if (raw !== undefined) store['iw-handoff'] = raw; ctx.takeHandoff(); return plain(ctx.peek()); };
  const every = Object.values(portalFields()).flat().map(f => f[0]), full = Object.fromEntries(every.map(k => [k, 'Lời của tôi về ' + k])); assert.equal(every.length, 13);
  const sent = JSON.stringify({...full, title: 'Hồ sơ', challenge: 'dn08', stage: 3});
  flags.down = true; assert.equal(take(sent).state.ideas.length, 1); assert.equal(store['iw-handoff'], sent, 'máy chủ tài khoản chưa trả lời: giữ hồ sơ'); flags.down = false;
  flags.owns = false; assert.equal(take().state.ideas.length, 1); assert.equal(store['iw-handoff'], sent); assert.equal(flags.reloads, 1); flags.owns = true;
  const got = take(); assert.equal(got.state.ideas.length, 2, 'luôn tạo ý tưởng mới'); assert.deepEqual(got.state.ideas[1], {id: 'cu', title: 'Hồ sơ', problem: 'của tôi từ trước', stage: 1}, 'ý tưởng cũ trùng tên không bị ghi đè');
  const i = got.state.ideas[0]; for (const k of every) assert.equal(i[k], k === 'title' ? 'Hồ sơ' : full[k], k);
  assert.equal(i.stage, 3); assert.equal(i.challenge, 'dn08'); assert.equal(got.state.selected, i.id, 'ý tưởng mới được chọn sẵn'); assert.deepEqual(went, ['production'], 'mở bước có nút Gửi hồ sơ'); assert.equal(said[0], 'Đã lưu hồ sơ trợ lý soạn cùng bạn. Chưa có gì được gửi đi: bạn đọc lại rồi bấm Gửi hồ sơ.'); assert.equal('iw-handoff' in store, false);
  assert.ok(!('submitted' in i) && !('submission' in i), 'nhận hồ sơ không có nghĩa là đã gửi'); assert.equal(take().state.ideas.length, 2, 'tải lại không tạo thêm');
  // Bước lạ thì về bước đầu; ô không phải chuỗi, ô lạ thì bỏ; từng ô có giới hạn độ dài.
  for (const stage of [9, -1, 1.5, '3', null, [3], {}]) { const n = went.length; const s = take(JSON.stringify({title: 'Bước lạ', stage})); assert.equal(s.state.ideas[0].stage, 0, JSON.stringify(stage)); assert.equal(went[n], 'brainstorm'); }
  for (const [stage, route] of [[1, 'research'], [2, 'plan']]) { take(JSON.stringify({title: 'Dừng giữa chừng', evidence: 'e', stage})); assert.equal(ctx.peek().state.ideas[0].stage, stage); assert.equal(went.at(-1), route); assert.equal(said.at(-1), 'Đã lưu bản nháp trợ lý soạn. Bạn hãy đọc lại và sửa cho đúng ý mình.'); }
  const odd = take(JSON.stringify({title: 'Ô lạ', outcome: 5, milestones: ['a'], resources: {a: 1}, deliverables: 'd'.repeat(5000), tests: ' t\u0000 ', users: 'u'.repeat(900), submitted: 'x', submission: {}, files: [{name: 'a.pdf', size: 1}], ai: {x: 1}, id: 'cu', mtime: 1, stage: 3, __proto__: {evidence: 'lén'}})).state.ideas[0];
  assert.deepEqual(Object.keys(odd).sort(), ['ai', 'challenge', 'deliverables', 'id', 'mtime', 'problem', 'solution', 'stage', 'tests', 'title', 'type', 'updated', 'users']); assert.equal(odd.deliverables.length, 2000); assert.equal(odd.tests, 't'); assert.equal(odd.users.length, 500); assert.deepEqual(odd.ai, {}); assert.notEqual(odd.id, 'cu');
  assert.equal(ctx.peek().state.ideas.at(-1).problem, 'của tôi từ trước');
});
test('giao diện các chặng sau: dòng tiến độ, dừng và lưu ở bất cứ đâu, thẻ hồ sơ mở cổng ở bước gửi', async () => {
  const story = 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', u = ui({me: {id: 'u1', name: 'Lam'}}); await u.settle();
  const legs = () => u.els['#chang'].children.map(n => [n.text, n.className]), stop = u.els['#luu'];
  assert.equal(u.els['#chang'].hidden, true); assert.equal(stop.hidden, true); assert.ok(!u.els['#mo'].classes.has('dang-noi'));
  for (const t of [story, 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường']) await u.send(t);
  assert.ok(u.els['#mo'].classes.has('dang-noi'), 'đã trò chuyện: phần chữ lớn nhường chỗ'); assert.deepEqual(legs(), [['Kể chuyện', 'day'], ['Tìm hiểu thêm', ''], ['Lên kế hoạch', ''], ['Làm thử', ''], ['Gửi đi', '']]); assert.equal(stop.hidden, true, 'ở thẻ ý tưởng đã có nút mở bản nháp');
  assert.deepEqual(u.els['#goi-y'].children.map(n => n.text), ['Đi tiếp với mình']);
  for (const t of ['Đi tiếp với mình', '<i>Tôi thấy</i>', 'Để sau']) await u.send(t);
  assert.deepEqual(legs().map(x => x[1]), ['qua', 'day', '', '', '']); assert.equal(u.els['#chang'].children[1].attrs['aria-current'], 'step'); assert.equal(stop.hidden, false);
  assert.deepEqual(JSON.parse(u.store['iw-v3-chat']), {user: 'u1', said: [story, 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường', 'Đi tiếp với mình', '<i>Tôi thấy</i>', 'Để sau']}, 'chỉ giữ lời người dùng, gắn với mã tài khoản');
  // Dừng giữa chừng: mang theo mọi ô đã có, mở bước đang làm.
  stop.listeners.click(); const mid = JSON.parse(u.store['iw-handoff']); assert.deepEqual(Object.keys(mid).sort(), ['challenge', 'evidence', 'problem', 'solution', 'stage', 'title', 'users']); assert.equal(mid.stage, 1); assert.equal(mid.evidence, '<i>Tôi thấy</i>'); assert.equal(u.ctx.location.href, '/#research'); assert.equal(stop.disabled, true); assert.equal('iw-v3-chat' in u.store, false, 'chuyển sang cổng xong thì không giữ cuộc trò chuyện nữa');
  // Đi tới cuối trên một trang khác.
  const v = ui({me: {id: 'u1', name: 'Lam'}}); await v.settle();
  for (const t of [story, 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường', 'Đi tiếp với mình', 'a', 'b', 'c', 'Để sau', 'e', 'f', 'g', 'h']) await v.send(t);
  assert.deepEqual(v.els['#chang'].children.map(n => n.className), ['qua', 'qua', 'qua', 'qua', 'day']);
  const sums = v.made.filter(n => n.className === 'tom'); assert.equal(sums.length, 2); assert.deepEqual(sums.map(s => s.children[0].text), ['Phần tìm hiểu của bạn', 'Kế hoạch ngắn của bạn']); assert.ok(v.made.some(n => n.tag === 'dd' && n.className === 'trong' && n.text === 'Để sau, chưa trả lời'), 'ô bỏ qua được nói rõ');
  const card = v.made.find(n => n.className === 'nhap ho-so'), texts = v.texts(card); assert.ok(card); assert.ok(texts.includes('Để gửi được thì còn thiếu: thế nào là được.')); assert.ok(texts.some(t => t.startsWith('Chưa có gì được gửi đi.'))); assert.equal(v.made.filter(n => n.tag === 'dt' && card.children.some(c => c.children.includes(n))).length, 14);
  assert.deepEqual(v.els['#goi-y'].children.map(n => n.text), ['Trả lời nốt bây giờ']);
  for (const t of ['Trả lời nốt bây giờ', 'Trẻ có chỗ chơi']) await v.send(t);
  const cards = v.made.filter(n => n.className === 'nhap ho-so'); assert.equal(cards.length, 2); assert.ok(v.texts(cards[1]).includes('Đã đủ các mục cần để gửi.'));
  const open = v.made.filter(n => n.tag === 'button' && n.text === 'Mở hồ sơ để xem lại và gửi').at(-1); open.listeners.click();
  const sent = JSON.parse(v.store['iw-handoff']); assert.equal(sent.stage, 3); assert.equal(sent.outcome, 'Trẻ có chỗ chơi'); assert.equal(sent.deliverables, 'g'); assert.equal(v.ctx.location.href, '/#production'); assert.equal(open.disabled, true);
  assert.deepEqual(Object.keys(sent).sort(), ['assumptions', 'challenge', 'deliverables', 'evidence', 'milestones', 'outcome', 'problem', 'resources', 'risks', 'solution', 'stage', 'tests', 'title', 'users']);
  for (const n of [...u.made, ...v.made]) assert.equal(typeof n.innerHTML, 'undefined');
  assert.doesNotMatch(page, /\/api\/(submissions|submit)|'\/submissions'|'POST', '\/state'|'PUT'/, 'trang này không tự gửi hồ sơ, không ghi dữ liệu tài khoản');
});
test('tải lại giữa chừng: cuộc trò chuyện của đúng tài khoản được dựng lại; bản bị sửa, của người khác, của khách thì bỏ', async () => {
  const story = 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', said = [story, 'Ngõ 5', '<img src=x onerror=alert(1)>', 'Hằng ngày', 'Chưa', 'Mượn sân trường', 'Đi tiếp với mình', 'Tôi thấy'], keep = (user, list) => ({'iw-v3-chat': JSON.stringify({user, said: list})});
  const mine = l => l.children.filter(n => n.className === 'ban').map(n => n.text);
  let u = ui({me: {id: 'u1', name: 'Lam'}, kept: keep('u1', said)}); await u.settle();
  assert.deepEqual(mine(u.log()), said, 'lời người dùng hiện lại đủ, là chữ thường'); assert.equal(u.log().children.filter(n => n.className === 'may-noi').length, said.length + 1); assert.ok(u.els['#mo'].classes.has('dang-noi'));
  assert.deepEqual(u.els['#chang'].children.map(n => n.className), ['qua', 'day', '', '', '']); assert.equal(u.els['#luu'].hidden, false); assert.equal(u.els['#goi-y'].children.at(-1).text, 'Để sau'); assert.equal(u.els['#tro-form'].button.disabled, false);
  assert.ok(u.texts(u.log()).some(t => t === 'Có điều gì bạn đang đoán mà chưa chắc, muốn hỏi lại cho rõ không?'), 'đứng lại đúng câu đang hỏi'); for (const n of u.made) assert.equal(typeof n.innerHTML, 'undefined');
  await u.send('Để sau'); assert.equal(JSON.parse(u.store['iw-v3-chat']).said.length, said.length + 1, 'nói tiếp được từ chỗ cũ');
  u.els['#luu'].listeners.click(); assert.equal(JSON.parse(u.store['iw-handoff']).users, '<img src=x onerror=alert(1)>');
  // "Làm lại" xóa cuộc trò chuyện đã giữ.
  u = ui({me: {id: 'u1', name: 'Lam'}, kept: keep('u1', said.slice(0, 6))}); await u.settle(); u.made.find(n => n.tag === 'button' && n.text === 'Làm lại').listeners.click(); await u.settle();
  assert.equal('iw-v3-chat' in u.store, false); assert.deepEqual(mine(u.log()), []); assert.equal(u.els['#chang'].hidden, true); assert.ok(!u.els['#mo'].classes.has('dang-noi'));
  // Bản không hợp lệ: bỏ và chào như mới.
  const fresh = async (me, kept) => { const x = ui({me, kept}); await x.settle(); assert.equal('iw-v3-chat' in x.store, false, JSON.stringify(kept).slice(0, 80)); if (me) { assert.deepEqual(mine(x.log()), []); assert.equal(x.log().children.length, 1); } return x; };
  await fresh({id: 'u2', name: 'An'}, keep('u1', said)); // tài khoản khác trên cùng tab
  for (const bad of [keep('u1', []), keep('u1', [story, 5]), keep('u1', [story, {text: 'x'}]), keep('u1', [story, '   ']), keep('u1', [story, 'd'.repeat(301)]), keep('u1', Array(201).fill('a')), keep('u1', 'chữ'), keep(['u1'], said), {'iw-v3-chat': '{hỏng'}, {'iw-v3-chat': 'null'}, {'iw-v3-chat': JSON.stringify(said)}]) await fresh({id: 'u1', name: 'Lam'}, bad);
  await fresh({id: 'd', name: 'Khách', demo: true}, keep('d', said)); // tài khoản xem thử dùng chung: không giữ, không dựng lại
  await fresh({name: 'Không mã'}, keep(undefined, said));
  await fresh(null, keep('u1', said)); // chưa đăng nhập
  const d = ui({me: {id: 'd', name: 'Khách', demo: true}}); await d.settle(); await d.send(story); assert.equal('iw-v3-chat' in d.store, false);
});

/* ---------- Sau lượt rà soát thứ ba ---------- */
test('trả lời nốt nhiều lần: để sau giữa chừng không làm kẹt, câu vừa trả lời được mang theo ngay', async () => {
  const {A} = assistant(), talk = talkWith(A), story = 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', skipAll = [story, 'a', 'b', 'c', 'd', 'Mượn sân trường', A.CONTINUE, ...Array(8).fill(A.SKIP)];
  const last = async extra => (await talk([...skipAll, ...extra])).at(-1);
  const first = await last([]); assert.deepEqual(plain(first.dossier.missing), ['thế nào là được', 'có gì trong tay khi xong']); assert.deepEqual(first.choices, [A.FILL]);
  assert.match((await last([A.FILL])).text, /^Được, mình hỏi lại nhé\. Làm tới đâu/);
  // Đang trả lời nốt mà dừng và lưu: câu vừa trả lời đã nằm trong phần mang theo.
  const mid = await last([A.FILL, 'Trẻ có chỗ chơi']); assert.equal(mid.text, 'Làm xong thì bạn có cái gì trong tay để đưa cho người khác dùng?'); assert.equal(mid.carry.outcome, 'Trẻ có chỗ chơi'); assert.equal(mid.carry.stage, 3);
  const half = await last([A.FILL, 'Trẻ có chỗ chơi', A.SKIP]); assert.deepEqual(plain(half.dossier.missing), ['có gì trong tay khi xong']); assert.deepEqual(half.choices, [A.FILL]); assert.equal(half.carry.outcome, 'Trẻ có chỗ chơi');
  // Bấm lần hai: chỉ hỏi mục còn thiếu, không lặp vô tận.
  const again = await last([A.FILL, 'Trẻ có chỗ chơi', A.SKIP, A.FILL]); assert.match(again.text, /^Được, mình hỏi lại nhé\. Làm xong thì bạn có cái gì trong tay/); assert.equal(again.dossier, undefined); assert.equal(again.choices.at(-1), A.SKIP);
  const done = await last([A.FILL, 'Trẻ có chỗ chơi', A.SKIP, A.FILL, 'Một bản quy ước']); assert.deepEqual(plain(done.dossier.missing), []); assert.deepEqual(done.choices, []); assert.equal(done.carry.deliverables, 'Một bản quy ước'); assert.equal(done.carry.outcome, 'Trẻ có chỗ chơi');
  // Để sau cả hai lần, rồi lần ba mới trả lời; lời chen ngang không làm lệch.
  const third = await last([A.FILL, A.SKIP, A.SKIP, 'nói chen', A.FILL, A.SKIP, 'Một mẫu thử', A.FILL, 'Có chỗ chơi']); assert.deepEqual(plain(third.dossier.missing), []); assert.equal(third.carry.outcome, 'Có chỗ chơi'); assert.equal(third.carry.deliverables, 'Một mẫu thử');
  assert.match((await last([A.FILL, 'x', 'y', A.FILL])).text, /^Hồ sơ ở trên vẫn còn nguyên/, 'đã đủ thì nút trả lời nốt không còn nghĩa');
});
test('cả chặng để sau thì không dựng thẻ tóm tắt rỗng; chặng tìm hiểu nói đúng về bài toán đang mở; tài khoản xem thử không được bảo là gửi được', async () => {
  const {A} = assistant(), talk = talkWith(A), story = 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', all = await talk([story, 'a', 'b', 'c', 'd', 'Mượn sân trường', A.CONTINUE, A.SKIP, A.SKIP, A.SKIP, A.SKIP, A.SKIP, A.SKIP, 'x', 'y']);
  assert.equal(all[10].summary, undefined); assert.deepEqual(all[10].steps, []); assert.match(all[10].text, /^Phần tìm hiểu bạn để sau cả, mình ghi là chưa có gì\. Giờ mình với bạn lên kế hoạch nhé\. /);
  assert.equal(all[13].summary, undefined); assert.match(all[13].text, /^Phần kế hoạch bạn để sau cả, mình ghi là chưa có gì\. Giờ tới phần làm thử\. /); assert.doesNotMatch(all[10].text + all[13].text, /toàn bằng lời của bạn/);
  const one = (await talk([story, 'a', 'b', 'c', 'd', 'Mượn sân trường', A.CONTINUE, A.SKIP, 'đoán thôi', A.SKIP]))[10]; assert.equal(one.summary.rows.filter(r => r[1]).length, 1, 'có một câu trả lời thì vẫn có thẻ');
  // Tìm ra một bài toán đang mở: mời xem người ta đang cần gì, không nói "xem người ta làm thế nào".
  const look = (await talk([story, 'a', 'b', 'c', 'd', 'Gom rác thải sinh hoạt về một chỗ', A.CONTINUE]))[7]; assert.equal(look.sources.length, 1); assert.equal(look.sources[0].href, '/#challenge/na2');
  assert.match(look.text, /Mình tìm thấy trong các bài toán đang mở “[^”]+” \[1\], gần với chuyện của bạn\. Bạn mở ra xem người ta đang cần gì\. Xem xong mình nói tiếp\./); assert.doesNotMatch(look.text, /làm thế nào/);
  const told = (await talk(['Nghề dệt thổ cẩm ít người trẻ theo', 'Người dệt', 'Mở lớp dạy dệt cho học sinh', A.CONTINUE]))[4]; assert.match(told.text, /Mình tìm thấy trên Bảng vàng “[^”]+” \[1\]\. Bạn mở ra xem người ta làm thế nào\. Xem xong mình nói tiếp\./);
  // Tài khoản xem thử.
  const said = [story, 'a', 'b', 'c', 'd', 'e', A.CONTINUE, '1', '2', '3', '4', '5', '6', '7', '8'], c = []; let r = await A.reply(c, {demo: true}); for (const t of said) { c.push({role: 'assistant', text: r.text}, {role: 'user', text: t}); r = await A.reply(c, {demo: true}); }
  assert.deepEqual(plain(r.dossier.missing), []); assert.equal(r.dossier.open, 'Mở hồ sơ để xem lại'); assert.match(r.dossier.note, /Tài khoản xem thử chỉ để xem, không gửi được hồ sơ/); assert.match(r.text, /Tài khoản xem thử chỉ để xem/); assert.doesNotMatch(r.text + r.dossier.note, /tự bấm “Gửi hồ sơ”/);
  const real = (await talk(said)).at(-1); assert.equal(real.dossier.open, 'Mở hồ sơ để xem lại và gửi'); assert.match(real.dossier.note, /tự bấm “Gửi hồ sơ”/);
});
test('tra cứu sau lượt rà soát thứ ba: mùa và "nguồn gốc" không làm nên kết quả; từ khóa hai tiếng bị chen giữa vẫn tìm ra', () => {
  const {A} = assistant(), ids = q => { const r = A.retrieve(q); return [...r.challenges, ...r.heritage, ...r.knowledge].map(d => d.id); }, both = q => { const a = ids(q), b = ids(A.fold(q)); assert.deepEqual(b, a, 'không dấu: ' + q); return a; };
  for (const q of ['Mất điện liên tục vào mùa hè', 'Nông dân trồng lúa thiếu nước tưới mùa khô', 'Mùa mưa đường làng lầy lội', 'Nhà tôi hay bị cháy cầu chì', 'Tối nào đường về nhà cũng kẹt xe']) assert.deepEqual(both(q), [], q);
  assert.deepEqual(both('Rừng quê tôi hay bị cháy vào mùa khô'), ['na16']); assert.deepEqual(both('Cháy rừng năm nào cũng xảy ra'), ['na16']);
  assert.ok(!both('Chợ gần nhà tôi bán thực phẩm bẩn không rõ nguồn gốc').includes('na12')); assert.deepEqual(both('Sản phẩm OCOP quê tôi chưa kể được nguồn gốc'), ['na12']);
  assert.ok(!both('nhà vệ sinh công cộng ở khu du lịch biển').includes('dn27')); assert.deepEqual(both('Cụm homestay hay bị trùng phòng'), ['dn27']); assert.deepEqual(both('Biển vắng khách ngoài mùa hè'), ['dn26']);
  for (const q of ['Bố mẹ tôi già rồi, không biết nộp hồ sơ', 'Bố mẹ tôi già không biết nộp hồ sơ trên mạng']) for (const form of [q, A.fold(q)]) assert.deepEqual(ids(form).sort(), ['in2', 'na3'], form); assert.deepEqual(both('Nước ở giếng nhà tôi không sạch'), ['na17']);
});
test('một trang chỉ chuyển sang cổng một lần; thẻ hồ sơ cũ bị tắt; nút mở bản nháp mang theo mọi thứ đã có; làm lại thì hỏi trước', async () => {
  const story = 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', me = {id: 'u1', name: 'Lam'}, idea = [story, 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường'];
  const button = (x, text) => x.made.filter(n => n.tag === 'button' && n.text === text);
  // Nút mở bản nháp: trước khi đi tiếp thì bốn ô ở bước 1; sau đó thì mọi thứ đã có ở bước đang làm.
  let u = ui({me}); await u.settle(); for (const t of idea) await u.send(t); button(u, 'Mở bản nháp để viết tiếp')[0].listeners.click();
  assert.deepEqual(Object.keys(JSON.parse(u.store['iw-handoff'])).sort(), ['challenge', 'problem', 'solution', 'stage', 'title', 'users']); assert.equal(u.ctx.location.href, '/#brainstorm');
  u = ui({me}); await u.settle(); for (const t of [...idea, 'Đi tiếp với mình', 'Tôi thấy', 'Để sau', 'Sợ bỏ dở', 'Trẻ có chỗ chơi']) await u.send(t);
  const keep = button(u, 'Mở bản nháp để viết tiếp')[0]; keep.listeners.click(); const sent = JSON.parse(u.store['iw-handoff']);
  assert.equal(sent.stage, 2); assert.equal(sent.evidence, 'Tôi thấy'); assert.equal(sent.risks, 'Sợ bỏ dở'); assert.equal(sent.outcome, 'Trẻ có chỗ chơi'); assert.equal(u.ctx.location.href, '/#plan'); assert.equal(keep.disabled, true);
  // Đã chuyển rồi thì nút khác trên cùng trang không ghi bản thứ hai (trang được khôi phục khi bấm Quay lại).
  delete u.store['iw-handoff']; u.ctx.location.href = ''; u.els['#luu'].listeners.click(); assert.equal('iw-handoff' in u.store, false); assert.equal(u.ctx.location.href, '');
  // Bắt đầu lại thì chuyển được lần nữa; nút dừng không còn bị tắt.
  button(u, 'Làm lại')[0].listeners.click(); await u.settle(); assert.equal(u.asked.length, 1, 'đã qua thẻ ý tưởng: hỏi một lần trước khi xóa'); assert.match(u.asked[0], /cuộc trò chuyện này sẽ mất/); assert.equal(u.els['#luu'].disabled, false);
  for (const t of idea) await u.send(t); button(u, 'Mở bản nháp để viết tiếp').at(-1).listeners.click(); assert.equal(JSON.parse(u.store['iw-handoff']).stage, 0);
  // Không đồng ý thì giữ nguyên; trước thẻ ý tưởng thì không hỏi.
  const v = ui({me, agree: false}); await v.settle(); for (const t of idea) await v.send(t); button(v, 'Làm lại')[0].listeners.click(); await v.settle(); assert.equal(v.asked.length, 0); assert.equal(v.log().children.filter(n => n.className === 'ban').length, 0, 'chưa đi tiếp thì làm lại ngay');
  for (const t of [...idea, 'Đi tiếp với mình', 'a']) await v.send(t); button(v, 'Làm lại').at(-1).listeners.click(); await v.settle(); assert.equal(v.asked.length, 1); assert.equal(v.log().children.filter(n => n.className === 'ban').length, 8, 'không đồng ý: cuộc trò chuyện còn nguyên'); assert.ok('iw-v3-chat' in v.store);
  // Thẻ hồ sơ cũ: khi có thẻ mới thì nút của thẻ cũ tắt.
  const w = ui({me}); await w.settle(); for (const t of [...idea, 'Đi tiếp với mình', '1', '2', '3', 'Để sau', '5', '6', '7', '8']) await w.send(t);
  const old = button(w, 'Mở hồ sơ để xem lại và gửi'); assert.equal(old.length, 1); assert.ok(!old[0].disabled);
  for (const t of ['Trả lời nốt bây giờ', 'Trẻ có chỗ chơi']) await w.send(t); const cards = button(w, 'Mở hồ sơ để xem lại và gửi'); assert.equal(cards.length, 2); assert.equal(cards[0].disabled, true); assert.ok(!cards[1].disabled);
  const again = w.made.filter(n => n.tag === 'button' && n.text === 'Làm lại' && w.made.some(c => c.className === 'nhap ho-so' && c.children.some(a => a.children.includes(n)))); assert.deepEqual(again.map(b => !!b.disabled), [true, false]);
  cards[1].listeners.click(); assert.equal(JSON.parse(w.store['iw-handoff']).outcome, 'Trẻ có chỗ chơi'); assert.equal(w.ctx.location.href, '/#production');
  // Chặng đã xong được đánh dấu bằng chữ, không chỉ bằng màu.
  assert.deepEqual(w.els['#chang'].children.map(li => li.children.map(c => c.className + ':' + c.text).join()), ['an: (đã xong)', 'an: (đã xong)', 'an: (đã xong)', 'an: (đã xong)', '']); assert.match(top('version3/v3.css'), /\.chang \.qua::after\{content:"✓"/);
  // Tài khoản xem thử: nút không hứa gửi được.
  const d = ui({me: {id: 'd', name: 'Khách', demo: true}}); await d.settle(); for (const t of [...idea, 'Đi tiếp với mình', '1', '2', '3', '4', '5', '6', '7', '8']) await d.send(t);
  assert.equal(button(d, 'Mở hồ sơ để xem lại').length, 1); assert.equal(button(d, 'Mở hồ sơ để xem lại và gửi').length, 0); assert.ok(d.texts(d.log()).some(t => /Tài khoản xem thử chỉ để xem/.test(t)));
});
test('cuộc trò chuyện dài vẫn dựng lại được; lúc dựng lại có báo đang bận', async () => {
  const story = 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', me = {id: 'u1', name: 'Lam'}, u = ui({me}); await u.settle();
  assert.match(page, /TURNS = 200\b/); assert.match(page, /\.map\(m => m\.text\)\.slice\(0, TURNS\)/, 'ghi và đọc cùng một giới hạn');
  const long = [story, 'a', 'b', 'c', 'd', 'e', ...Array(120).fill('nói thêm')], r = ui({me, kept: {'iw-v3-chat': JSON.stringify({user: 'u1', said: long})}}); await r.settle(); await r.settle();
  assert.equal(r.log().children.filter(n => n.className === 'ban').length, long.length, 'hơn 60 lời vẫn dựng lại'); assert.equal(r.log().attrs['aria-busy'], 'false'); assert.match(page, /log\.setAttribute\('aria-busy', 'true'\)/);
  assert.match(top('version3/v3.css'), /\.goi-y\{[^}]*scroll-padding-inline:8px 96px/, 'gợi ý đang được chọn không nằm dưới nút "Để sau" ghim bên phải');
});
test('cổng: #ideas thay chứ không thêm vào lịch sử; thông báo sau khi nhận hồ sơ nói đúng tình trạng; đổi số từ trang tài khoản không ghi "trước khi gửi"', () => {
  const line = name => { const m = new RegExp('^(?:const|let|function) ' + name + '\\b.*$', 'm').exec(app); assert.ok(m, 'thiếu ' + name); return m[0]; };
  // showIdeas
  const run = hash => { const log = [], ctx = vm.createContext({location: {hash}, history: {replaceState: (...a) => { log.push(['replace', a[2]]); ctx.location.hash = a[2]; }}, go: r => log.push(['go', r, ctx.location.hash]), state: {selected: 'x'}}); vm.runInContext('var currentHash="ideas";' + line('showIdeas') + '\n;showIdeas();var out={selected:state.selected,currentHash}', ctx); return {log, ...plain(ctx.out)}; };
  assert.deepEqual(run('#ideas'), {log: [['replace', '#brainstorm'], ['go', 'brainstorm', '#brainstorm']], selected: null, currentHash: 'brainstorm'}, 'mục #ideas được thay bằng danh sách ý tưởng, nên Quay lại là về trang trước');
  assert.deepEqual(run('#records'), {log: [], selected: 'x', currentHash: 'ideas'}); assert.match(app, /const go=\(r\)=>\{if\(location\.hash\.slice\(1\)===r\)\{render\(\)\}/, 'go() chỉ vẽ lại khi địa chỉ đã đúng, không thêm mục lịch sử');
  // Thông báo sau khi nhận hồ sơ.
  const take = (payload, account) => { const store = {'iw-handoff': JSON.stringify(payload)}, said = [], flags = {down: false, account};
    const ctx = vm.createContext({T: s => s, stages: STEPS, today: () => '', uid: () => 'moi', go() {}, notify: m => said.push(m), getChallenges: () => [], flags, ownsState: () => true, location: {reload() {}}, sessionStorage: {getItem: k => store[k] ?? null, removeItem: k => { delete store[k]; }}});
    vm.runInContext(app.slice(app.indexOf('const fieldConfig={'), app.indexOf('\n};', app.indexOf('const fieldConfig={')) + 3) + '\nvar state={ideas:[],selected:null},save=()=>{},ideaFiles=()=>[],SEND_FIELDS=["problem","solution","outcome","deliverables"];Object.defineProperty(globalThis,"account",{get:()=>flags.account||null});Object.defineProperty(globalThis,"accountsDown",{get:()=>false});' + ['addIdea', 'HANDOFF_KEY', 'readHandoff', 'takeHandoff', 'canSend'].map(line).join('\n') + ';takeHandoff()', ctx); return said[0]; };
  const full = {title: 'T', problem: 'p', solution: 's', outcome: 'o', deliverables: 'd', stage: 3}, ready = 'Đã lưu hồ sơ trợ lý soạn cùng bạn. Chưa có gì được gửi đi: bạn đọc lại rồi bấm Gửi hồ sơ.', draft = 'Đã lưu bản nháp trợ lý soạn. Bạn hãy đọc lại và sửa cho đúng ý mình.';
  assert.equal(take(full, {id: 'u1'}), ready); assert.equal(take({...full, outcome: ''}, {id: 'u1'}), draft, 'còn thiếu mục bắt buộc: không bảo bấm Gửi hồ sơ'); assert.equal(take({...full, stage: 2}, {id: 'u1'}), draft); assert.equal(take(full, {id: 'd', demo: true}), draft, 'tài khoản xem thử không gửi được');
  // Hộp thoại số điện thoại.
  const p = phonePortal({contact: {phone: '0912345678', confirmedAt: '2026-12-25T00:00:00.000Z'}}); p.ctx.phoneChange(); assert.doesNotMatch(p.shown[0], /TRƯỚC KHI GỬI/); p.ctx.phoneCheck('0351234567'); assert.doesNotMatch(p.shown[1], /TRƯỚC KHI GỬI/);
  const q = phonePortal(); q.ctx.needPhone(() => {}); assert.match(q.shown[0], /<div class="eyebrow">TRƯỚC KHI GỬI<\/div>/); q.ctx.phoneCheck('0351234567'); assert.match(q.shown[1], /TRƯỚC KHI GỬI/);
});
test('trang quản trị đọc hồ sơ từ trình duyệt: số điện thoại cổng ghi kèm không vào kho quản trị', () => {
  const idea = {id: 'i-phone', title: 'Sân chơi cho trẻ', problem: 'p', solution: 's', outcome: 'o', deliverables: 'd', stage: 3, submitted: '25/12/2026'};
  const portal = {ideas: [{...idea, submission: {version: 1, at: '2026-12-25T03:00:00.000Z', author: {name: 'Lam', org: '', role: 'Nhà sáng tạo', email: 'lam@example.test', phone: '0912345678'}, data: idea}}], profile: {name: 'Lam'}, contact: {phone: '0912345678', confirmedAt: '2026-12-25T03:00:00.000Z'}};
  const api = vm.runInNewContext(['data-province.js', 'data-business.js', 'data.js', 'admin-core.js'].map(top).join('') + ';loadStore();({changes:syncPortal(),get db(){return db}})', {console, TextEncoder, localStorage: {getItem: k => k === 'innovationworks-na-v1' ? JSON.stringify(portal) : null, setItem() {}}});
  const got = api.db.cases.find(c => JSON.stringify(c).includes('Sân chơi cho trẻ')); assert.ok(got); assert.equal(got.author.email, 'lam@example.test'); assert.equal(got.author.name, 'Lam');
  assert.equal(JSON.stringify(api.db).includes('0912345678'), false, 'không ô nào trong kho quản trị chứa số điện thoại');
});
