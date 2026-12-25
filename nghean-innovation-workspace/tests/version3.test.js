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
  assert.deepEqual([...new Set([...page.matchAll(/api\('(GET|POST)', '([^']+)'/g)].map(m => m[1] + ' ' + m[2]))].sort(), ['GET /demo-login', 'GET /me', 'POST /login', 'POST /register']);
  assert.match(page, /fetch\('\/api' \+ path/); assert.match(page, /wait > 0 \? Math\.ceil\(wait \/ 60\) : 0/); assert.match(page, /Hãy đợi ít phút rồi thử lại\./); assert.equal((page.match(/fetch\(/g) || []).length, 1);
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
  for (const id of ['vao-form', 'vao-loi', 'thu', 'thu-email', 'thu-mat-khau', 'thu-dien', 'ky', 'ky-form', 'ky-loi', 'ky-dong-y', 'sang-vao', 'sang-ky', 'moi-ky', 'tro', 'loi', 'loi-khung', 'goi-y', 'tro-form', 'tro-o', 'cho', 'dau-vao', 'dau-ky', 'dau-ten', 'dau-viec']) assert.ok(ids.has(id), id);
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
const shape = r => { assert.deepEqual(Object.keys(r).filter(k => k !== 'draft' && k !== 'tip').sort(), ['choices', 'sources', 'steps', 'text']); for (const s of r.sources) assert.deepEqual(Object.keys(s).sort(), ['href', 'line', 'open', 'title', 'type']); const cited = [...r.text.matchAll(/\[(\d+)\]/g)].map(m => +m[1]); assert.deepEqual([...new Set(cited)].sort(), r.sources.map((_, k) => k + 1), 'mỗi nguồn được nhắc trong lời và ngược lại'); for (const [, n] of r.text.matchAll(/“([^”]+)” \[(\d+)\]/g)) assert.ok(r.sources.some(s => s.title === n)); };
test('kịch bản khi có bài toán gần: nguồn có thật và đánh số đúng, bản nháp giữ nguyên lời người dùng, luôn có lối đi theo chuyện riêng', async () => {
  const {A, challenges} = assistant(), talk = talkWith(A);
  const evil = 'Hộ nuôi tôm <img src=x onerror=alert(1)>', [hello, found, angle, done, after] = await talk(['Nước ao tôm đổi bất thường mà không biết trước', evil, 'Đặt cụm đo trong ao', 'thêm nữa']);
  for (const r of [hello, found, angle, done, after]) shape(r);
  assert.match(hello.text, /^Chào Lam\./); assert.match(hello.text, /chưa có trong các bài toán đang mở cũng được/); assert.equal(hello.choices.length, 5); for (const c of hello.choices.slice(0, 4)) assert.ok(A.retrieve(c).challenges.length && A.retrieve(A.fold(c)).challenges.length, 'gợi ý mở đầu phải tra ra bài toán, có dấu và không dấu: ' + c);
  assert.deepEqual(found.steps, ['Tra Bài toán đang mở', 'Tra Kho tri thức', 'Tra Bảng vàng']); assert.equal(found.sources[0].href, '/#challenge/dn08');
  const dn08 = challenges.find(c => c.id === 'dn08'); assert.deepEqual(found.choices, [...dn08.beneficiary.split(';').map(x => x.trim()).slice(0, 3).map(x => x[0].toUpperCase() + x.slice(1)), A.OTHER]);
  assert.deepEqual(angle.choices, [...dn08.start.split(';').map(x => x.trim()).slice(0, 3), A.OTHER], 'hướng gợi ý lấy từ bài toán, không tự nghĩ ra');
  assert.deepEqual(done.steps, ['Tra bài toán liên quan', 'Đối chiếu Bảng vàng', 'Soạn bản nháp']);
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
  assert.match(first.text, /chưa tìm thấy bài toán đang mở nào gần với điều bạn kể/); assert.match(first.text, /bài toán do chính bạn nêu/); assert.match(first.text, /vẫn cùng phát triển nó thành ý tưởng/); assert.match(first.text, /xảy ra ở đâu\?$/); assert.deepEqual(first.steps, ['Tra Bài toán đang mở', 'Tra Kho tri thức', 'Tra Bảng vàng']);
  assert.match(who.text, /chịu ảnh hưởng/); assert.match(signal.text, /thường xuyên/); assert.match(tried.text, /thử làm gì/); assert.match(how.text, /hướng nào/);
  for (const r of [first, who, signal, tried, how]) { assert.equal(r.choices.length, 3); assert.equal(r.draft, undefined); assert.ok(!r.choices.includes(A.OTHER)); }
  const d = done.draft; assert.equal(d.fresh, true); assert.equal(d.challenge, ''); assert.equal(d.challengeTitle, ''); assert.equal(d.title, opener); assert.equal(d.users, answers[1]); assert.equal(d.solution, answers[4]);
  assert.equal(d.problem, [opener, 'Nơi xảy ra: ' + answers[0], 'Dấu hiệu và mức độ: ' + answers[2], 'Đã thử: ' + answers[3]].join('\n'));
  assert.deepEqual(d.rows, [['Vấn đề', opener], ['Nơi xảy ra', answers[0]], ['Người chịu ảnh hưởng', answers[1]], ['Dấu hiệu và mức độ', answers[2]], ['Đã thử', answers[3]], ['Hướng giải quyết', answers[4]]]);
  assert.deepEqual(Object.keys(d).sort(), ['challenge', 'challengeTitle', 'fresh', 'problem', 'rows', 'solution', 'title', 'users'], 'chỉ là bản nháp ý tưởng, không có đề xuất bài toán');
  // Không thêm dữ kiện: bỏ lời người dùng và nhãn đi thì bản nháp không còn chữ nào.
  let rest = d.problem; for (const t of [opener, ...answers, 'Nơi xảy ra:', 'Dấu hiệu và mức độ:', 'Đã thử:']) rest = rest.replace(t, ''); assert.equal(rest.trim(), '');
  for (const c of challenges) assert.ok(!JSON.stringify(done).includes(c.title), 'không nhắc bài toán có sẵn nào: ' + c.title);
  assert.equal(done.tip.title, 'Design Thinking'); assert.match(done.text, /không thêm dữ kiện/); assert.doesNotMatch(JSON.stringify(all), /[Đđ]ề xuất/, 'không còn lời mời đề xuất thành bài toán mới');
  assert.equal(after.draft, undefined);
  for (const q of ['asdf qwer zxcv', 'thực phẩm bẩn', 'giao thông kẹt xe giờ tan trường']) { const [, r] = await talk([q]); assert.match(r.text, /chưa tìm thấy bài toán đang mở nào gần/); assert.deepEqual(r.sources, []); }
});
test('có bài toán gần nhưng chuyện của người dùng khác: một lựa chọn để thôi gắn với bài toán có sẵn, giữ câu kể ban đầu', async () => {
  const {A} = assistant(), talk = talkWith(A), story = 'Rác thải sinh hoạt dồn ứ ở khu tôi ở';
  for (const before of [[], ['Người dân']]) {
    const all = await talk([story, ...before, A.OTHER, 'Ngõ 5', 'Cả xóm', 'Mỗi tuần', 'Chưa', 'Tự gom']), turned = all[before.length + 2], done = all.at(-1);
    assert.match(turned.text, /^Vậy ta đi theo chuyện của riêng bạn, không gắn với bài toán có sẵn\./); assert.deepEqual(turned.steps, []); assert.deepEqual(turned.sources, []); assert.match(turned.text, /xảy ra ở đâu\?$/);
    assert.equal(done.draft.fresh, true); assert.equal(done.draft.challenge, ''); assert.equal(done.draft.title, story); assert.equal(done.draft.users, 'Cả xóm'); assert.equal(done.draft.solution, 'Tự gom'); assert.deepEqual(done.sources, []);
    assert.ok(!done.draft.problem.includes('Người dân') && !done.draft.problem.includes(A.OTHER), 'câu trả lời của đường cũ và câu chuyển hướng không lẫn vào bản nháp');
  }
  assert.notEqual((await talk([A.OTHER])).at(-1).draft, null); assert.match((await talk([A.OTHER]))[1].text, /chưa tìm thấy/, 'gõ câu đó làm câu đầu tiên thì nó chỉ là một câu kể');
});
/* Chạy phần khung trợ lý của v3.js với trang, máy chủ và sessionStorage giả. */
function ui({me = null, register, login, demoLogin = {}} = {}) {
  const made = [], field = () => ({value: '', checked: false, focus() {}}), node = tag => { const n = {tag, children: [], attrs: {}, listeners: {}, className: '', hidden: false, value: '', disabled: false, style: {}, set textContent(v) { this.text = String(v); this.children = []; }, get textContent() { return this.text ?? ''; },
    append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.listeners[t] = f; }, focus() {}, reset() { this.wasReset = true; }, querySelector() { return this.button ??= node('button'); }, elements: {name: field(), email: field(), password: field(), consent: field()}, scrollTop: 0, scrollHeight: 0 }; made.push(n); return n; };
  const els = {}, $ = s => els[s] ??= node(s), store = {}, sent = [];
  for (const id of ['#cho', '#ky', '#vao', '#tro', '#thu', '#ky-loi', '#vao-loi', '#dau-ten', '#dau-viec']) $(id).hidden = true; // như thuộc tính hidden trong index.html
  const answer = (status, body, headers = {}) => ({ok: status < 400, status, headers: {get: k => headers[k] ?? null}, json: async () => body});
  const block = page.slice(page.indexOf('/* ---------- Khung trợ lý'), page.lastIndexOf('})();'));
  const ctx = vm.createContext({console, $, motion: false, setTimeout, document: {createElement: node}, location: {href: ''}, sessionStorage: {setItem: (k, v) => { store[k] = v; }}, fetch: async (url, o = {}) => {
    sent.push({call: (o.method || 'GET') + ' ' + url, body: o.body ? JSON.parse(o.body) : undefined});
    if (url === '/api/me') return answer(200, {user: me}); if (url === '/api/demo-login') return answer(200, demoLogin);
    const reply = url === '/api/register' ? register : login; if (reply === 'offline') throw new TypeError('mất mạng'); return answer(...reply);
  }});
  vm.runInContext(DATA.map(top).join('\n') + helper + block, ctx);
  const settle = () => new Promise(r => setTimeout(r, 150)), texts = n => [n.text, ...n.children.flatMap(texts)].filter(Boolean);
  return {made, els, store, sent, ctx, settle, texts, log: () => els['#loi'], send: async t => { els['#tro-o'].value = t; els['#tro-form'].listeners.submit({preventDefault() {}}); await settle(); },
    submit: async (id, values) => { for (const [k, v] of Object.entries(values)) Object.assign(els[id].elements[k], typeof v === 'boolean' ? {checked: v} : {value: v}); await els[id].listeners.submit({preventDefault() {}}); await settle(); }};
}
test('giao diện v3 đưa chữ của người dùng vào trang bằng textContent và chỉ gửi bản nháp qua sessionStorage', async () => {
  let focused = 0; const u = ui({me: {name: '<b>Lam</b>'}}), {made, els, store, ctx, settle, texts, send} = u;
  await settle(); assert.deepEqual(u.sent.map(x => x.call), ['GET /api/me']); assert.equal(els['#tro'].hidden, false); assert.equal(els['#vao'].hidden, true); assert.equal(els['#ky'].hidden, true); const log = u.log();
  assert.ok(texts(log).some(t => t.startsWith('Chào <b>Lam</b>.')), 'tên là chữ thường, không thành thẻ');
  const evil = '<img src=x onerror=alert(1)> ' + 'dài '.repeat(200); await send('Nước ao tôm đổi bất thường'); await send(evil); await send('Đặt cụm đo');
  const mine = log.children.filter(n => n.className === 'ban').map(n => n.text); assert.equal(mine.length, 3); assert.ok(mine[1].startsWith('<img src=x onerror=alert(1)> dài')); assert.ok(mine[1].length <= 300, 'cắt độ dài');
  for (const n of made) assert.equal(typeof n.innerHTML, 'undefined');
  const links = made.filter(n => n.tag === 'a' && n.href); assert.ok(links.length >= 3); for (const a of links) assert.match(a.href, /^\/#(challenge\/[\w-]+|records|knowledge|submit)$/);
  assert.equal(els['#dau-vao'].hidden, true); assert.equal(els['#dau-ky'].hidden, true); assert.equal(els['#dau-viec'].hidden, false); assert.equal(els['#dau-ten'].text, '<b>Lam</b>');
  const sourceLists = made.filter(n => n.className === 'nguon'); assert.ok(sourceLists.length >= 2); assert.ok(!texts({children: sourceLists}).includes('Design Thinking'), 'Design Thinking không nằm trong danh sách nguồn'); assert.ok(made.some(n => n.className === 'doc-them'));
  const other = made.find(n => n.className === 'nhap-khac'), actions = made.find(n => n.className === 'nhap-viec'); assert.ok(other.children.some(n => n.href === '/#submit')); assert.deepEqual(actions.children.map(n => n.text), ['Lưu thành bản nháp và soạn tiếp', 'Làm lại'], 'nộp hồ sơ có sẵn tách khỏi hai nút của bản nháp');
  assert.ok(!made.some(n => n.className === 'nhap-moi'));
  const keep = made.find(n => n.tag === 'button' && n.text === 'Lưu thành bản nháp và soạn tiếp'); assert.ok(keep); keep.listeners.click(); assert.equal(keep.disabled, true, 'bấm một lần là tắt nút');
  assert.deepEqual(Object.keys(store), ['iw-handoff']); const sentOver = JSON.parse(store['iw-handoff']); assert.deepEqual(Object.keys(sentOver).sort(), ['challenge', 'problem', 'solution', 'title', 'users']); assert.equal(ctx.location.href, '/#brainstorm');
  els['#tro-o'].focus = () => { focused++; }; made.find(n => n.tag === 'button' && n.text === 'Làm lại').listeners.click(); assert.equal(focused, 1, 'làm lại: con trỏ về ô nhập'); await settle(); assert.equal(log.children.length, 1, 'làm lại: chỉ còn lời chào');
});
test('thẻ bản nháp khi chưa có bài toán nào gần: ghi rõ là bài toán do người dùng nêu, một nút lưu vào không gian làm việc', async () => {
  const u = ui({me: {name: 'Lam'}}); await u.settle(); for (const t of ['Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường']) await u.send(t);
  const find = cls => u.made.find(n => n.className === cls);
  assert.equal(find('nhap-moi').text, 'Bài toán do bạn nêu'); assert.deepEqual(find('nhap-viec').children.map(n => n.text), ['Lưu thành bản nháp và soạn tiếp', 'Làm lại']);
  assert.deepEqual(u.made.filter(n => n.tag === 'dt').map(n => n.text), ['Vấn đề', 'Nơi xảy ra', 'Người chịu ảnh hưởng', 'Dấu hiệu và mức độ', 'Đã thử', 'Hướng giải quyết']); assert.ok(!u.made.some(n => n.className === 'nguon'), 'không có thẻ nguồn nào');
  assert.ok(!u.made.some(n => /[Đđ]ề xuất/.test(n.text || '')), 'không có nút hay lời nào về đề xuất bài toán mới'); assert.doesNotMatch(page + helper + html, /Đề xuất thành bài toán mới|kind: 'challenge'|proposal/);
  u.made.find(n => n.tag === 'button' && n.text === 'Lưu thành bản nháp và soạn tiếp').listeners.click(); const idea = JSON.parse(u.store['iw-handoff']);
  assert.deepEqual(Object.keys(idea).sort(), ['challenge', 'problem', 'solution', 'title', 'users']); assert.equal(idea.challenge, '', 'ý tưởng tự do, không gắn bài toán'); assert.equal(idea.problem, 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ\nNơi xảy ra: Ngõ 5\nDấu hiệu và mức độ: Hằng ngày\nĐã thử: Chưa'); assert.equal(u.ctx.location.href, '/#brainstorm');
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
  const ctx = vm.createContext({console, T: s => s, today: () => '25/12/2026', uid: () => 'moi-' + (ctx.n = (ctx.n || 0) + 1), go: r => went.push(r), notify: m => said.push(m), getChallenges: () => [{id: 'dn08'}], flags, ownsState: () => flags.owns, location: {reload: () => { flags.reloads++; }}, sessionStorage: {getItem: k => k in store ? store[k] : null, removeItem: k => { delete store[k]; }}});
  vm.runInContext('var saves=0,state={ideas:[],selected:null};var save=()=>{saves++};Object.defineProperty(globalThis,"accountsDown",{get:()=>flags.down});' + ['addIdea', 'HANDOFF_KEY', 'readHandoff', 'takeHandoff'].map(line).join('\n') + ';var peek=()=>({state,saves})', ctx);
  const take = raw => { if (raw !== undefined) store['iw-handoff'] = raw; ctx.takeHandoff(); return plain(ctx.peek()); };
  assert.equal(take().state.ideas.length, 0, 'không có gì thì không làm gì'); assert.equal(went.length, 0);
  for (const junk of ['', 'x', 'null', '[]', '"chữ"', '42', '{}', '{"title":""}', '{"title":"   "}', '{"title":5}', '{"title":["a"]}', '{"problem":"có vấn đề mà không có tên"}']) { assert.equal(take(junk).state.ideas.length, 0, junk); assert.equal('iw-handoff' in store, false, 'đọc xong là xóa'); }
  assert.equal(went.length, 0); assert.equal(said.length, 0);
  const good = JSON.stringify({title: 'Giữ lại', problem: 'p'});
  flags.down = true; assert.equal(take(good).state.ideas.length, 0, 'máy chủ tài khoản chưa trả lời: chưa tạo gì'); assert.equal(store['iw-handoff'], good, 'và giữ bản nháp cho lần sau'); assert.equal(flags.reloads, 0); flags.down = false;
  flags.owns = false; const kept = take(); assert.equal(kept.state.ideas.length, 0, 'tab đang giữ dữ liệu của tài khoản khác: không lưu vào đó'); assert.equal(kept.saves, 0); assert.equal(store['iw-handoff'], good, 'giữ bản nháp qua lần tải lại'); assert.equal(flags.reloads, 1); flags.owns = true;
  assert.equal(went.length, 0); delete store['iw-handoff'];
  const got = take(JSON.stringify({title: '  Ý <b>tưởng</b>\u0000 ' + 'a'.repeat(300), problem: 'p'.repeat(5000), solution: 'Cách làm', users: 7, challenge: 'dn08', type: 'Lạ', id: 'ke-gian', stage: 3, submitted: '1/1/2026', submission: {version: 9}, files: [{name: 'a.pdf', size: 1}], ai: {x: 1}, __proto__: {admin: true}}));
  assert.equal(got.state.ideas.length, 1); const i = got.state.ideas[0];
  assert.deepEqual(Object.keys(i).sort(), ['ai', 'challenge', 'id', 'mtime', 'problem', 'solution', 'stage', 'title', 'type', 'updated', 'users']);
  assert.equal(i.title.length, 120); assert.ok(i.title.startsWith('Ý <b>tưởng</b> a'), 'chữ giữ nguyên, cổng tự escape khi vẽ'); assert.equal(i.problem.length, 2000); assert.equal(i.users, ''); assert.equal(i.solution, 'Cách làm');
  assert.equal(i.challenge, 'dn08'); assert.equal(i.type, ''); assert.equal(i.stage, 0); assert.deepEqual(i.ai, {}); assert.match(i.id, /^moi-/); assert.equal(got.state.selected, i.id); assert.equal(got.saves, 1); assert.equal(flags.reloads, 1);
  assert.deepEqual(went, ['brainstorm']); assert.equal(said.length, 1); assert.equal('iw-handoff' in store, false);
  assert.equal(take().state.ideas.length, 1, 'tải lại trang không tạo thêm');
  assert.equal(take(JSON.stringify({title: 'Bài toán lạ', challenge: 'khong-co'})).state.ideas[0].challenge, '', 'bài toán không có trong danh mục thì bỏ');
  assert.deepEqual(Object.keys(take(JSON.stringify({kind: 'challenge', title: 'Có kind', desc: 'd'})).state.ideas[0]).sort(), ['ai', 'challenge', 'id', 'mtime', 'problem', 'solution', 'stage', 'title', 'type', 'updated', 'users'], 'cổng chỉ nhận bản nháp ý tưởng; ô lạ bị bỏ');
  assert.match(app, /\nstartAccounts\(\)\.then\(takeHandoff\);/, 'nhận sau khi đã biết tài khoản, để bản nháp vào đúng dữ liệu');
  assert.match(app, /if\(e\.target\.id==='idea-form'\)\{addIdea\(v\);/, 'cùng đường tạo ý tưởng với hộp thoại');
});

/* ---------- Số điện thoại chỉ hỏi khi gửi (bản minh họa, không có tin nhắn) ---------- */
function phonePortal({contact, demo = ''} = {}) {
  const line = name => { const m = new RegExp('^(?:const|let|function) ' + name + '\\b.*$', 'm').exec(app); assert.ok(m, 'thiếu ' + name); return m[0]; };
  const said = [], went = [], shown = [], els = {}, el = id => els[id] ??= {id, textContent: '', hidden: true, focused: 0, focus() { this.focused++; }};
  const ctx = vm.createContext({console, said, went, shown, setTimeout: () => {}, T: (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), escapeHTML: s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), uid: () => 'bt-1', today: () => '25/12/2026',
    notify: m => said.push(m), go: r => went.push(r), demoNote: () => demo, $: s => s === '#overlay' ? ctx.overlay : el(s), overlay: {hidden: true}, showModal: html => { shown.push(html); ctx.overlay.hidden = false; }});
  vm.runInContext('var saves=0,sent=[],reopened=[],challengeFilter="x",challengeQuery="y",previousFocus=null,state={ideas:[{id:"i1",title:"Ý"}],customChallenges:[],profile:{name:"Lam"},contact:' + JSON.stringify(contact ?? null) + '};if(!state.contact)delete state.contact;'
    + 'var save=()=>{saves++},maySend=()=>true,sendIdea=i=>{sent.push(i.id)},newChallengeModal=v=>{reopened.push(v)};' + ['PHONE_RE', 'cleanPhone', 'hasPhone', 'phoneThen', 'needPhone', 'phoneModal', 'phoneCheck', 'phoneConfirm', 'trySend', 'proposeChallenge', 'closeModal'].map(line).join('\n') + ';var peek=()=>({state,saves,sent,reopened})', ctx);
  return {ctx, said, went, shown, els, peek: () => plain(ctx.peek())};
}
test('số điện thoại: nhận số di động Việt Nam viết nhiều kiểu, từ chối số sai', () => {
  const {ctx} = phonePortal();
  for (const [typed, want] of [['0912345678', '0912345678'], ['0912 345 678', '0912345678'], ['091.234.5678', '0912345678'], ['+84 912 345 678', '0912345678'], ['84912345678', '0912345678'], ['(035) 123-4567', '0351234567'], ['0781234567', '0781234567'], ['0561234567', '0561234567'], ['0861234567', '0861234567']]) assert.equal(ctx.cleanPhone(typed), want, typed);
  for (const bad of ['', '   ', '091234567', '09123456789', '0212345678', '0112345678', '1912345678', '09a2345678', '0912345678 <b>', '+85912345678', null, undefined, 912345678, {}]) assert.equal(ctx.cleanPhone(bad), '', String(bad));
});
test('gửi hồ sơ: chưa có số thì hỏi trước, hủy thì không gửi và không mất gì, xác nhận xong mới gửi, lần sau không hỏi lại', () => {
  const p = phonePortal(), idea = () => vm.runInContext('state.ideas[0]', p.ctx);
  p.ctx.trySend(idea()); assert.deepEqual(p.peek().sent, [], 'chưa có số: chưa gửi'); assert.equal(p.shown.length, 1); assert.match(p.shown[0], /id="phone-form"/); assert.match(p.shown[0], /type="tel"/); assert.match(p.shown[0], /không hiện công khai/);
  p.ctx.closeModal(); assert.deepEqual(p.peek().sent, [], 'hủy: không gửi'); assert.equal(p.peek().state.contact, undefined); assert.equal(p.peek().saves, 0); assert.deepEqual(p.peek().state.ideas, [{id: 'i1', title: 'Ý'}], 'hủy không làm mất gì');
  p.ctx.trySend(idea()); p.ctx.phoneCheck('12345'); assert.match(p.els['#ph-error'].textContent, /10 chữ số/); assert.equal(p.els['#ph-number'].focused, 1); assert.equal(p.shown.length, 2, 'số sai: vẫn ở bước nhập'); assert.deepEqual(p.peek().sent, []);
  p.ctx.phoneCheck('+84 912 345 678'); assert.equal(p.shown.length, 3); const confirm = p.shown[2];
  assert.match(confirm, /0912 345 678/); assert.match(confirm, /Bản minh họa: hệ thống chưa gửi tin nhắn xác thực\./); assert.match(confirm, /data-action="phoneConfirm" data-id="0912345678"/); assert.match(confirm, /data-action="phoneEdit" data-id="0912345678"/);
  assert.doesNotMatch(p.shown.join(''), /mã xác thực|mã OTP|đã gửi (mã|tin)|name="code"|name="otp"/i, 'không giả vờ đã gửi mã'); assert.deepEqual(p.peek().sent, [], 'chưa bấm xác nhận thì chưa gửi'); assert.equal(p.peek().state.contact, undefined);
  p.ctx.phoneConfirm('0912345678'); const done = p.peek(); assert.deepEqual(done.sent, ['i1'], 'xác nhận xong thì gửi tiếp, người dùng không phải bấm lại'); assert.equal(done.state.contact.phone, '0912345678'); assert.match(done.state.contact.confirmedAt, /^\d{4}-\d\d-\d\dT/); assert.equal(done.saves, 1); assert.equal(p.ctx.overlay.hidden, true); assert.equal(p.els['#modal-content'].innerHTML, '', 'xác nhận xong thì số không còn nằm lại trong trang');
  p.ctx.trySend(idea()); assert.deepEqual(p.peek().sent, ['i1', 'i1']); assert.equal(p.shown.length, 3, 'đã có số: không hỏi lại');
  p.ctx.phoneConfirm('abc'); assert.equal(p.peek().state.contact.phone, '0912345678', 'số sai không ghi đè');
  const half = phonePortal({contact: {phone: '0912345678'}}); assert.equal(half.ctx.hasPhone(), false, 'có số nhưng chưa xác nhận thì vẫn hỏi'); assert.equal(phonePortal({contact: {phone: '123', confirmedAt: 'x'}}).ctx.hasPhone(), false);
});
test('đề xuất bài toán: cũng hỏi số điện thoại; hủy thì mở lại mẫu với nội dung đã nhập; tài khoản xem thử không gửi được', () => {
  const v = {title: 'Thiếu sân chơi', kind: 'inspiration', sector: 'Cộng đồng', org: 'Lam', desc: 'Mô tả', need: '', data: ''}, p = phonePortal();
  p.ctx.proposeChallenge(v); assert.equal(p.peek().state.customChallenges.length, 0); assert.match(p.shown[0], /id="phone-form"/);
  p.ctx.closeModal(); assert.deepEqual(p.peek().reopened, [v], 'hủy: trở lại mẫu đề xuất, nội dung còn nguyên'); assert.equal(p.peek().state.customChallenges.length, 0);
  p.ctx.proposeChallenge(v); p.ctx.phoneCheck('0351234567'); p.ctx.phoneConfirm('0351234567'); const done = p.peek();
  assert.equal(done.state.customChallenges.length, 1); assert.deepEqual(done.state.customChallenges[0], {...v, id: 'bt-1', mtime: done.state.customChallenges[0].mtime, need: 'Chờ bổ sung yêu cầu', data: 'Chờ xác nhận nguồn dữ liệu'}); assert.ok(!JSON.stringify(done.state.customChallenges).includes('0351234567'), 'số điện thoại không nằm trong bài toán, nơi mọi người đọc được');
  assert.equal(done.reopened.length, 1, 'xác nhận xong không mở lại mẫu'); assert.deepEqual(p.went, ['challenges']); assert.equal(p.said.at(-1), 'Đã gửi đề xuất bài toán');
  const demo = phonePortal({demo: 'Tài khoản xem thử chỉ để xem, không gửi được tới ban tổ chức.'}); demo.ctx.proposeChallenge(v); assert.equal(demo.shown.length, 0); assert.equal(demo.peek().state.customChallenges.length, 0); assert.match(demo.said[0], /xem thử/);
});
test('số điện thoại không hiện ở đâu trên cổng ngoài hộp thoại xác nhận, và đi kèm hồ sơ trong mục tác giả', () => {
  const uses = [...app.matchAll(/state\.contact\??\.(\w+)/g)].map(m => m[1]); assert.ok(uses.length >= 3);
  const lines = app.split('\n').filter(l => /state\.contact/.test(l) && !l.startsWith('/*')).map(l => l.slice(0, l.indexOf('(')).replace(/^function /, ''));
  assert.deepEqual([...new Set(lines)].sort(), ['hasPhone', 'phoneConfirm', 'sendDirect', 'sendIdea'].filter(n => n !== 'sendDirect').sort(), 'chỉ ba hàm này đụng tới số điện thoại; không hàm vẽ màn hình nào (Bảng vàng, trang chủ, tài khoản) đọc nó');
  assert.match(app, /author:\{\.\.\.state\.profile,\.\.\.\(hasPhone\(\)&&\{phone:state\.contact\.phone\}\)\}/);
  assert.doesNotMatch(top('account.js') + top('admin.js'), /state\.contact|contact\.phone/);
  assert.match(app, /if\(!maySend\(i\)\|\|!needPhone\(\(\)=>sendDirect\(form\)\)\)return;/, 'nộp hồ sơ có sẵn cũng qua bước này'); assert.match(app, /case'submitIdea':trySend\(i\);break;/); assert.match(app, /if\(e\.target\.id==='challenge-form'\)proposeChallenge\(v\)/);
  const en = top('i18n-en.js'); assert.match(en, /'Bản minh họa: hệ thống chưa gửi tin nhắn xác thực\. Bạn hãy tự kiểm tra số ở trên rồi bấm xác nhận\.': 'Illustration: no verification message is sent yet\./);
});
