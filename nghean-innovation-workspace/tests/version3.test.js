/* Bản thử nghiệm /version3/: đăng nhập rồi trò chuyện với trợ lý theo kịch bản. Chạy: node --test tests/version3.test.js */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const dist = path.join(__dirname, '..', 'dist'), dir = path.join(dist, 'version3'), read = f => fs.readFileSync(path.join(dir, f), 'utf8'), top = f => fs.readFileSync(path.join(dist, f), 'utf8');
const html = read('index.html'), page = read('v3.js'), helper = read('assistant.js'), storeJs = read('store.js'), luotJs = read('luot.js'), css = read('v3.css'), app = top('app.js');
const plain = v => JSON.parse(JSON.stringify(v)), tick = () => new Promise(r => setTimeout(r, 15)); // chuyển sang cổng phải hỏi lại máy chủ trước, nên bấm xong cần đợi một nhịp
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
  assert.deepEqual(scripts, ['boot.js', ...DATA.map(f => '../' + f), 'assistant.js', 'store.js', 'luot.js', 'v3.js']);
  for (const f of fs.readdirSync(path.join(dir, 'assets'))) assert.ok(html.includes('assets/' + f), 'ảnh không dùng: ' + f);
});
test('v3 hợp chính sách bảo mật, không lập chỉ mục, chỉ gọi máy chủ của chính trang', () => {
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)/); assert.doesNotMatch(html, /\son[a-z]+=/i); assert.match(html, /name="robots" content="noindex/);
  assert.doesNotMatch(page + helper, /innerHTML|insertAdjacentHTML|outerHTML|document\.write|eval\(|new Function/, 'chữ chỉ vào trang bằng textContent');
  assert.deepEqual([...new Set([...page.matchAll(/api\('(GET|POST)', '([^']+)'/g)].map(m => m[1] + ' ' + m[2]))].sort(), ['GET /demo-login', 'GET /me', 'GET /state', 'POST /login', 'POST /register']);
  assert.match(page, /fetch\('\/api' \+ path/); assert.match(page, /wait > 0 \? Math\.ceil\(wait \/ 60\) : 0/); assert.match(page, /Hãy đợi ít phút rồi thử lại\./); assert.equal((page.match(/fetch\(/g) || []).length, 1);
  // Trang chỉ tự đọc một khóa của cổng (hồ sơ nào đã gửi); kho các chuyện và lượt hỏi đi qua hai mô-đun riêng, mỗi mô-đun chỉ đọc và ghi khóa của chính nó.
  assert.deepEqual(page.match(/localStorage\.\w+/g), ['localStorage.getItem']); assert.match(page, /localStorage\.getItem\('innovationworks-na-v1'/); assert.match(page, /const place = guest \? sessionStorage : localStorage; talks = V3Store\.open\(place, id\); allow = V3Allowance\.open\(place, id\);/, 'tài khoản xem thử: kho riêng của tab'); assert.equal(page.match(/localStorage(?![.\w])/g).length, 1);
  assert.doesNotMatch(page + helper + storeJs + luotJs, /localStorage\s*\[|\.(removeItem|clear)\(\)|PUT|PATCH|DELETE/, 'không ghi vào dữ liệu của cổng'); assert.doesNotMatch(helper + storeJs + luotJs, /sessionStorage|localStorage[.\[]|fetch\(|document\b|innerHTML/);
  for (const [src, prefix] of [[storeJs, 'iw-v3-chuyen:'], [luotJs, 'iw-v3-luot:']]) { assert.deepEqual([...new Set(src.match(/storage\.\w+\(\w+/g))].sort(), ['storage.getItem(key', 'storage.setItem(key']); assert.match(src, new RegExp("KEY = '" + prefix + "'")); assert.match(src, /\{ load\(\); /, 'đọc lại trước khi sửa'); assert.match(src, /const key = typeof account === 'string' && \/\^\[\\w-\]\{1,80\}\$\/\.test\(account\) \? KEY \+ account : ''/, 'khóa luôn gắn mã tài khoản'); }
  assert.deepEqual([...new Set(page.match(/sessionStorage\.\w+/g))].sort(), ['sessionStorage.getItem', 'sessionStorage.removeItem', 'sessionStorage.setItem']); assert.deepEqual([...new Set(page.match(/sessionStorage\.\w+\((\w+)/g).map(x => x.split('(')[1]))].sort(), ['DOING', 'HANDOFF_KEY', 'OLD_CHAT_KEY'], 'ba khóa của tab: bản chuyển sang cổng, chuyện đang mở, và cuộc trò chuyện của bản trước (chỉ đọc rồi bỏ)');
});
test('liên kết của v3 trỏ tới mục và trang có thật; không còn phần bốn cánh hoa', () => {
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(id), id);
  const {challenges} = assistant(), routes = new Set(['challenges', 'records', 'login', 'register', 'forgot', 'brainstorm', 'research', 'plan', 'production', 'submit', 'knowledge', 'account']);
  const local = [...(html + page + helper).matchAll(/["'](\/#?[^"'\s]*)["']/g)].map(m => m[1]).filter(h => h.startsWith('/#') || h === '/');
  assert.ok(local.length > 15);
  for (const h of local) { const r = h.slice(2); if (h === '/' || h === '/#challenge/') continue; if (h === '/#ideas') { assert.match(app, /\nfunction showIdeas\(\)\{if\(location\.hash!=='#ideas'\)return;/); continue; } if (r.startsWith('challenge/')) assert.ok(challenges.some(c => c.id === r.slice(10)), h); else assert.ok(routes.has(r), h); }
  for (const r of ['brainstorm', 'research', 'plan', 'production', 'submit', 'knowledge', 'records', 'challenges']) assert.ok(app.includes("'" + r + "'"), 'cổng thiếu màn ' + r);
  for (const id of ['vao-form', 'vao-loi', 'thu', 'thu-email', 'thu-mat-khau', 'thu-dien', 'ky', 'ky-form', 'ky-loi', 'ky-dong-y', 'sang-vao', 'sang-ky', 'moi-ky', 'tro', 'loi', 'loi-khung', 'goi-y', 'tro-form', 'tro-o', 'cho', 'dau-vao', 'dau-ky', 'ung', 'ben', 'moi', 'ds', 'de-danh', 'cat', 'cat-ds', 'bao', 'bao-lai', 'luot', 'ben-luot', 'ben-ten', 'mo-ben', 'man', 'ghi', 'ghi-form', 'ghi-o', 'nghi', 'nghi-viet', 'nghi-them', 'dong', 'dong-mo', 'dong-moi', 'to', 'to-muc', 'to-dong', 'luu', 'chang']) assert.ok(ids.has(id), id);
  assert.equal(html.split('Bản minh họa: trợ lý trả lời theo kịch bản và tra trong dữ liệu mẫu của trang, chưa nối mô hình AI; lượt hỏi và nạp thêm lượt cũng là minh họa.').length, 3, 'dòng báo bản minh họa có ở khung đăng ký và ở màn trò chuyện, nói cả về lượt');
  assert.match(html, /id="loi-khung" role="log" aria-live="polite"[^>]*><ol class="loi" id="loi"><\/ol><\/div>/, 'vùng log bọc ngoài, danh sách giữ nguyên nghĩa');
  const shell = html.slice(html.indexOf('<div class="ung" id="ung" hidden>'), html.indexOf('<main id="noi-dung">')), panel = html.indexOf('id="tro-ly"'), note = html.indexOf('class="tro-ghi"', panel), first = html.slice(panel, note);
  assert.ok(shell.length > 2000, 'màn sau đăng nhập đứng ngoài phần giới thiệu và ẩn sẵn'); assert.match(shell, /class="tro-ghi"/); assert.ok(note > panel && note < html.indexOf('class="lam"'), 'khách chưa đăng nhập cũng thấy dòng báo bản minh họa'); assert.match(first, /id="ky-form"/); assert.doesNotMatch(first, /id="tro-form"/);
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
function ui({me = null, register, login, demoLogin = {}, saved, device, kept = {}, local = {}, agree = true, lockDisk = false, blockHandoff = false, share} = {}) {
  const made = [], field = () => ({value: '', checked: false, focus() {}}), node = tag => { const n = {tag, children: [], attrs: {}, listeners: {}, className: '', classList: {add(c) { n.classes.add(c); }, remove(c) { n.classes.delete(c); }, contains(c) { return n.classes.has(c); }}, classes: new Set(), hidden: false, value: '', disabled: false, style: {}, set textContent(v) { this.text = String(v); this.children = []; }, get textContent() { return this.text ?? ''; },
    append(...c) { this.children.push(...c); }, prepend(...c) { this.children.unshift(...c); }, replaceChildren(...c) { this.children = c; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.listeners[t] = f; }, focus() {}, reset() { this.wasReset = true; }, querySelector() { return this.button ??= node('button'); }, elements: {name: field(), email: field(), password: field(), consent: field()}, scrollTop: 0, scrollHeight: 0 }; made.push(n); return n; };
  const els = {}, $ = s => els[s] ??= node(s), store = {...kept}, disk = share || {...local}, sent = [], read = [], win = {}, doc = {}, flags = {lockDisk, blockHandoff, reloads: 0};
  for (const id of ['#cho', '#ky', '#vao', '#ung', '#thu', '#ky-loi', '#vao-loi', '#luu', '#chang', '#tro-phu', '#nghi', '#dong', '#ghi', '#ghi-form', '#to', '#man', '#cat', '#bao']) $(id).hidden = true; // như thuộc tính hidden trong index.html
  const answer = (status, body, headers = {}) => ({ok: status < 400, status, headers: {get: k => headers[k] ?? null}, json: async () => body});
  const block = page.slice(page.indexOf('/* ---------- Khung trợ lý'), page.lastIndexOf('})();'));
  const asked = [], ctx = vm.createContext({console, $, motion: false, root: node('html'), setTimeout, clearTimeout, confirm: m => { asked.push(m); return agree; }, addEventListener: (t, f) => { win[t] = f; }, document: {createElement: node, addEventListener(t, f) { doc[t] = f; }, visibilityState: 'visible', activeElement: null}, location: {href: '', reload() { flags.reloads++; }}, sessionStorage: {getItem: k => store[k] ?? null, setItem: (k, v) => { if (flags.blockHandoff && k === 'iw-handoff') throw new Error('bị chặn'); store[k] = String(v); }, removeItem: k => { delete store[k]; }}, localStorage: {getItem: k => { if (/^iw-v3-(chuyen|luot):/.test(k)) return disk[k] ?? null; read.push(k); return device ?? null; }, setItem: (k, v) => { if (!/^iw-v3-(chuyen|luot):[\w-]+$/.test(k)) throw new Error('v3 không được ghi vào dữ liệu của cổng: ' + k); if (flags.lockDisk) throw new Error('máy đầy'); disk[k] = String(v); }, removeItem: () => { throw new Error('v3 không được xóa dữ liệu của cổng'); }}, fetch: async (url, o = {}) => {
    sent.push({call: (o.method || 'GET') + ' ' + url, body: o.body ? JSON.parse(o.body) : undefined});
    if (url === '/api/me') { if (flags.meOffline) throw new TypeError('mất mạng'); return answer(200, {user: me}); } if (url === '/api/demo-login') return answer(200, demoLogin); if (url === '/api/state') { const sv = flags.saved ?? saved; if (sv === 'offline') throw new TypeError('mất mạng'); return answer(...(sv || [200, {rev: 0, state: null}])); }
    const reply = url === '/api/register' ? register : login; if (reply === 'offline') throw new TypeError('mất mạng'); return answer(...reply);
  }});
  vm.runInContext(DATA.map(top).join('\n') + helper + storeJs + luotJs + block, ctx);
  const settle = () => new Promise(r => setTimeout(r, 150)), texts = n => [n.text, ...n.children.flatMap(texts)].filter(Boolean);
  const talks = id => JSON.parse(disk['iw-v3-chuyen:' + id] || store['iw-v3-chuyen:' + id] || '{"talks":[],"notes":[]}'), setMe = v => { me = v; }, mine = () => els['#loi'].children.filter(n => n.className === 'ban').map(n => n.text), click = async id => { await els[id].listeners.click(); await tick(); await settle(); };
  return {made, els, store, disk, win, doc, flags, setMe, talks, mine, click, sent, read, asked, ctx, settle, texts, log: () => els['#loi'], send: async t => { els['#tro-o'].value = t; els['#tro-form'].listeners.submit({preventDefault() {}}); await settle(); },
    submit: async (id, values) => { for (const [k, v] of Object.entries(values)) Object.assign(els[id].elements[k], typeof v === 'boolean' ? {checked: v} : {value: v}); await els[id].listeners.submit({preventDefault() {}}); await settle(); }};
}
test('giao diện v3 đưa chữ của người dùng vào trang bằng textContent và chỉ gửi bản nháp qua sessionStorage', async () => {
  let focused = 0; const u = ui({me: {name: '<b>Lam</b>'}}), {made, els, store, ctx, settle, texts, send} = u;
  await settle(); assert.deepEqual(u.sent.map(x => x.call), ['GET /api/me', 'GET /api/state']); assert.equal(els['#ung'].hidden, false); for (const part of ['#dau', '#noi-dung', '#cuoi']) assert.equal(els[part].hidden, true, 'đã đăng nhập: phần giới thiệu nhường chỗ cho màn trò chuyện'); assert.equal(els['#vao'].hidden, true); assert.equal(els['#ky'].hidden, true); const log = u.log();
  assert.ok(texts(log).some(t => t.startsWith('Chào <b>Lam</b>.')), 'tên là chữ thường, không thành thẻ');
  const evil = '<img src=x onerror=alert(1)> ' + 'dài '.repeat(200); await send('Nước ao tôm đổi bất thường'); await send(evil); await send('Đặt cụm đo');
  const mine = log.children.filter(n => n.className === 'ban').map(n => n.text); assert.equal(mine.length, 3); assert.ok(mine[1].startsWith('<img src=x onerror=alert(1)> dài')); assert.ok(mine[1].length <= 300, 'cắt độ dài');
  for (const n of made) assert.equal(typeof n.innerHTML, 'undefined');
  const links = made.filter(n => n.tag === 'a' && n.href); assert.ok(links.length >= 3); for (const a of links) assert.match(a.href, /^\/#(challenge\/[\w-]+|records|knowledge|submit)$/);
  assert.ok(!made.some(n => n.tag === 'a' && n.href === '/#ideas'), 'chưa có ý tưởng nào: không có lối xem ý tưởng');
  assert.equal(els['#ben-ten'].text, '<b>Lam</b>'); assert.equal(els['#tro-ten'].text, 'Nước ao tôm đổi bất thường', 'tên chuyện lấy từ câu đầu');
  const sourceLists = made.filter(n => n.className === 'nguon'); assert.ok(sourceLists.length >= 2); assert.ok(!texts({children: sourceLists}).includes('Design Thinking'), 'Design Thinking không nằm trong danh sách nguồn'); assert.ok(made.some(n => n.className === 'doc-them'));
  const other = made.find(n => n.className === 'nhap-khac'), actions = made.find(n => n.className === 'nhap-viec'); assert.ok(other.children.some(n => n.href === '/#submit')); assert.deepEqual(actions.children.map(n => n.text), ['Mở bản nháp để viết tiếp'], 'nộp hồ sơ có sẵn tách khỏi nút của bản nháp; không còn nút làm lại');
  assert.ok(!made.some(n => n.className === 'nhap-moi'));
  const keep = made.find(n => n.tag === 'button' && n.text === 'Mở bản nháp để viết tiếp'); assert.ok(keep); keep.listeners.click(); await tick(); assert.equal(keep.disabled, true, 'bấm một lần là tắt nút');
  assert.deepEqual(Object.keys(store).sort(), ['iw-handoff', 'iw-v3-dang']); const sentOver = JSON.parse(store['iw-handoff']); assert.deepEqual(Object.keys(sentOver).sort(), ['challenge', 'id', 'problem', 'solution', 'stage', 'title', 'users']); assert.match(sentOver.id, /^v3-[a-z0-9]{12}$/); assert.equal(ctx.location.href, '/#brainstorm');
  els['#tro-o'].focus = () => { focused++; }; els['#moi'].listeners.click(); await tick(); assert.equal(focused, 1, 'chuyện mới: con trỏ về ô nhập'); await settle(); assert.equal(log.children.length, 1, 'chuyện mới: chỉ có lời chào'); assert.equal(els['#tro-ten'].text, 'Chuyện mới'); assert.ok(els['#tro'].classes.has('chao'));
});
test('thẻ bản nháp khi chưa có bài toán nào gần: ghi rõ là bài toán do người dùng nêu, một nút lưu vào không gian làm việc', async () => {
  const u = ui({me: {name: 'Lam'}}); await u.settle(); for (const t of ['Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường']) await u.send(t);
  const find = cls => u.made.find(n => n.className === cls);
  assert.equal(find('nhap-moi').text, 'Chuyện do chính bạn nêu'); assert.deepEqual(find('nhap-viec').children.map(n => n.text), ['Mở bản nháp để viết tiếp']);
  assert.deepEqual(u.made.filter(n => n.tag === 'dt').map(n => n.text), ['Chuyện gì đang xảy ra', 'Ở đâu', 'Ai hay gặp', 'Có hay xảy ra không', 'Lâu nay xoay xở', 'Bạn muốn thử gì']); assert.ok(!u.made.some(n => n.className === 'nguon'), 'không có thẻ nguồn nào');
  assert.ok(!u.made.some(n => /[Đđ]ề xuất/.test(n.text || '')), 'không có nút hay lời nào về đề xuất bài toán mới'); assert.doesNotMatch(page + helper + html, /Đề xuất thành bài toán mới|kind: 'challenge'|proposal/);
  u.made.find(n => n.tag === 'button' && n.text === 'Mở bản nháp để viết tiếp').listeners.click(); await tick(); const idea = JSON.parse(u.store['iw-handoff']);
  assert.deepEqual(Object.keys(idea).sort(), ['challenge', 'id', 'problem', 'solution', 'stage', 'title', 'users']); assert.equal(idea.challenge, '', 'ý tưởng tự do, không gắn bài toán'); assert.equal(idea.problem, 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ\nỞ đâu: Ngõ 5\nCó hay xảy ra không: Hằng ngày\nLâu nay xoay xở: Chưa'); assert.equal(u.ctx.location.href, '/#brainstorm');
});
test('đăng ký ngay trên v3: mở trang là mẫu đăng ký; gửi đúng những gì máy chủ cần; lỗi báo như cổng', async () => {
  const good = {name: ' Lam ', email: ' lam@example.test ', password: 'mot cum tu dai', consent: true};
  const ok = ui({register: [200, {user: {id: 'u9', name: 'Lam'}}], demoLogin: {email: 'xem@example.test', password: 'cong-khai'}}); await ok.settle();
  assert.equal(ok.els['#ky'].hidden, false, 'chưa đăng nhập: thấy mẫu đăng ký trước'); assert.equal(ok.els['#vao'].hidden, true); assert.equal(ok.els['#ung'].hidden, true); assert.equal(ok.els['#thu'].hidden, false);
  ok.els['#sang-vao'].listeners.click(); await tick(); assert.equal(ok.els['#vao'].hidden, false); assert.equal(ok.els['#ky'].hidden, true); ok.els['#sang-ky'].listeners.click(); await tick(); assert.equal(ok.els['#ky'].hidden, false);
  ok.els['#dau-vao'].listeners.click(); await tick(); assert.equal(ok.els['#vao'].hidden, false); ok.els['#dau-ky'].listeners.click(); await tick(); assert.equal(ok.els['#ky'].hidden, false, 'Đăng ký trên đầu trang mở mẫu đăng ký tại chỗ');
  for (const [values, message] of [[{...good, name: 'L'}, /họ và tên/], [{...good, email: ''}, /Email chưa đúng định dạng/], [{...good, password: 'ngan'}, /từ 8 ký tự/], [{...good, consent: false}, /Cần đồng ý/]]) { await ok.submit('#ky-form', values); assert.match(ok.els['#ky-loi'].text, message); assert.equal(ok.els['#ky-loi'].hidden, false); }
  assert.ok(!ok.sent.some(x => x.call === 'POST /api/register'), 'thiếu thông tin thì chưa gọi máy chủ');
  await ok.submit('#ky-form', good); const call = ok.sent.find(x => x.call === 'POST /api/register');
  assert.deepEqual(call.body, {name: 'Lam', email: 'lam@example.test', password: 'mot cum tu dai', role: 'Nhà sáng tạo', org: '', consent: true, lang: 'vi'}, 'không có số điện thoại; vai trò là giá trị mặc định của mẫu đăng ký ở cổng');
  assert.match(top('../server/accounts.js'), /const ROLES = \['Nhà sáng tạo',/, 'giá trị mặc định phải là vai trò máy chủ nhận'); assert.match(top('account.js'), /roleSelect\(ROLES\[0\]\)/);
  assert.equal(ok.els['#ung'].hidden, false, 'đăng ký xong là vào trò chuyện'); assert.equal(ok.els['#ky'].hidden, true); assert.equal(ok.els['#ky-form'].wasReset, true); assert.ok(ok.texts(ok.log()).some(t => t.startsWith('Chào Lam.')));
  ok.els['#dau-ky'].listeners.click(); await tick(); assert.equal(ok.els['#ky'].hidden, true, 'đã vào rồi thì liên kết không mở lại mẫu');
  for (const [register, message] of [[[409, {error: 'email_taken'}], /Email này đã có tài khoản/], [[400, {error: 'password_weak'}], /quá dễ đoán/], [[400, {error: 'email'}], /Email chưa đúng định dạng/], [[429, {error: 'too_many'}, {'Retry-After': '600'}], /khoảng 10 phút/], [[429, {error: 'too_many'}], /Hãy đợi ít phút/], ['offline', /Chưa kết nối được máy chủ/], [[500, {error: 'server'}], /Có lỗi ở máy chủ/]]) {
    const bad = ui({register}); await bad.settle(); await bad.submit('#ky-form', good);
    assert.match(bad.els['#ky-loi'].text, message); assert.equal(bad.els['#ky-loi'].hidden, false); assert.equal(bad.els['#ung'].hidden, true, 'lỗi thì vẫn ở mẫu đăng ký'); assert.equal(bad.els['#ky'].hidden, false); assert.notEqual(bad.els['#ky-form'].wasReset, true, 'giữ nội dung đã nhập'); assert.equal(bad.els['#ky-form'].button.disabled, false);
  }
  const back = ui({login: [200, {user: {id: 'u1', name: 'Mai'}}]}); await back.settle(); back.els['#sang-vao'].listeners.click(); await tick(); await back.submit('#vao-form', {email: 'mai@example.test', password: 'mat khau cu'}); assert.equal(back.els['#ung'].hidden, false, 'đăng nhập vẫn chạy như trước');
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
  assert.match(html, /Bản minh họa: trợ lý trả lời theo kịch bản và tra trong dữ liệu mẫu của trang, chưa nối mô hình AI; lượt hỏi và nạp thêm lượt cũng là minh họa\./, 'dòng báo bản minh họa giữ nguyên nghĩa và nói cả về lượt');
  // Màn sau đăng nhập, các chuyện, ý để dành và lượt hỏi: lời thường ngày, không có chữ của phần mềm. "Bản nháp" chỉ dùng cho bản nháp ý tưởng, không dùng cho ý để dành.
  const APP = /token|credit|quota|(?<![\p{L}])(điểm|hạn mức|phiên|luồng|chủ đề|dự án|hội thoại|lưu trữ|session)(?![\p{L}])|không gian làm việc/iu;
  const shell = html.slice(html.indexOf('<div class="ung" id="ung" hidden>'), html.indexOf('<main id="noi-dung">')).replace(/<[^>]+>/g, ' '), chat = page.slice(page.indexOf('/* Sau khi đăng nhập'), page.indexOf("  form.addEventListener('submit'"));
  assert.ok(shell.length > 600 && chat.length > 8000); assert.doesNotMatch(shell, APP); assert.doesNotMatch(shell, STIFF); assert.doesNotMatch(shell, /bản nháp/i);
  const said = [...chat.matchAll(/'([^'\n]*[À-ỹ][^'\n]*)'/g), ...luotJs.matchAll(/'([^'\n]*[À-ỹ][^'\n]*)'/g), ...storeJs.matchAll(/'([^'\n]*[À-ỹ][^'\n]*)'/g)].map(m => m[1]); assert.ok(said.length > 40);
  for (const t of said) { assert.doesNotMatch(t, APP, 'chữ trên màn trò chuyện: ' + t); assert.doesNotMatch(t, STIFF, t); assert.doesNotMatch(t, /\b(Tôi|tôi) (đã|sẽ|chưa)\b/, t); }
  for (const t of said.filter(t => /để dành|Ghi rồi|ý khác/.test(t))) assert.doesNotMatch(t, /bản nháp/i, t);
  assert.match(shell, /Thêm lượt/); assert.match(shell, /Lượt miễn phí do nhà tài trợ của chương trình hỗ trợ\./); assert.match(shell, /Lưu và gửi hồ sơ không tốn lượt\./); assert.match(shell, /Bản minh họa: không trừ tiền thật, không hỏi thẻ hay tài khoản ngân hàng\./);
});

test('v3 không còn lối "Vào không gian làm việc" và không còn lời nhắc "N ý tưởng": các chuyện đã kể nằm ở thanh bên', async () => {
  assert.doesNotMatch(html + page + helper, /không gian làm việc/i); assert.doesNotMatch(html, /id="dau-viec"|id="dau-ten"/);
  assert.match(html, /<h1 id="tro-ten">Chuyện mới<\/h1>/); assert.match(html, /<button type="button" class="chu-nut" id="luu" hidden>Dừng ở đây, viết tiếp trong hồ sơ<\/button>/); assert.match(html, /<button type="button" class="ben-moi" id="moi">＋ Chuyện mới<\/button>/); assert.match(html, /<a class="ben-ten" id="ben-ten" href="\/#account"/);
  // Trợ lý vẫn biết nhắc nếu được cho biết số ý tưởng, nhưng trang không dùng tới nữa.
  const {A} = assistant(), fresh = await A.reply([], {name: 'Lam'}), back = await A.reply([], {name: 'Lam', ideas: 3});
  assert.equal(fresh.link, undefined); assert.doesNotMatch(fresh.text, /ý tưởng đã lưu/); assert.deepEqual(plain(back.link), {text: 'Xem ý tưởng của tôi (3)', href: '/#ideas'});
  assert.doesNotMatch(page, /ideas: /, 'trang không còn đưa số ý tưởng cho trợ lý'); assert.doesNotMatch(page, /Làm lại|confirm\('Bắt đầu lại/);
  // Tài khoản thường: bản lưu trên máy chủ chỉ được đọc để biết hồ sơ nào đã gửi; lời chào như người mới, tên ý tưởng không vào trang.
  const ideas = [{id: 'a', title: '<img src=x onerror=alert(1)>'}, {id: 'b', title: 'B'}, null, 'rác'];
  let u = ui({me: {id: 'u1', name: 'Lam'}, saved: [200, {rev: 4, state: {ideas}}]}); await u.settle();
  assert.ok(u.texts(u.log()).some(t => t.startsWith('Chào Lam. Quanh chỗ bạn ở'))); assert.ok(!u.made.some(n => n.tag === 'a' && n.href === '/#ideas')); assert.deepEqual(u.read, []); assert.ok(!u.texts({children: u.made}).some(t => t.includes('onerror')));
  assert.equal(u.els['#goi-y'].children.length, 5); assert.ok(u.els['#goi-y'].children.every(n => n.tag === 'button'));
  for (const saved of ['offline', [500, {error: 'server'}], [200, {rev: 0, state: null}], [200, {rev: 1, state: {ideas: 'x'}}]]) { u = ui({me: {id: 'u1', name: 'Lam'}, saved}); await u.settle(); assert.ok(u.texts(u.log()).some(t => t.startsWith('Chào Lam. Quanh chỗ bạn ở')), 'không đọc được bản lưu thì vẫn trò chuyện được'); }
  // Tài khoản xem thử: nháp nằm trên máy, chỉ đọc.
  u = ui({me: {id: 'd', name: 'Khách', demo: true}, device: JSON.stringify({ideas: [{id: 'x', title: 'X'}]}), saved: [200, {rev: 9, state: {ideas}}]}); await u.settle();
  assert.deepEqual(u.read, ['innovationworks-na-v1']); assert.ok(!u.sent.some(x => x.call === 'GET /api/state')); assert.match(top('account.js'), /const STATE_KEY = 'innovationworks-na-v1'/);
  u = ui({me: {id: 'd', name: 'Khách', demo: true}, device: '{hỏng'}); await u.settle(); assert.ok(u.texts(u.log()).some(t => t.startsWith('Chào Khách.')));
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
  assert.equal(u.els['#chang'].hidden, true); assert.equal(stop.hidden, true); assert.ok(u.els['#tro'].classes.has('chao'), 'chuyện mới: lời chào đứng giữa màn hình');
  for (const t of [story, 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường']) await u.send(t);
  assert.ok(!u.els['#tro'].classes.has('chao')); assert.equal(u.els['#chang'].hidden, false); assert.deepEqual(legs(), [['Kể chuyện', 'day'], ['Tìm hiểu thêm', ''], ['Lên kế hoạch', ''], ['Làm thử', ''], ['Gửi đi', '']]); assert.equal(stop.hidden, true, 'ở thẻ ý tưởng đã có nút mở bản nháp');
  assert.deepEqual(u.els['#goi-y'].children.map(n => n.text), ['Đi tiếp với mình']);
  for (const t of ['Đi tiếp với mình', '<i>Tôi thấy</i>', 'Để sau']) await u.send(t);
  assert.deepEqual(legs().map(x => x[1]), ['qua', 'day', '', '', '']); assert.equal(u.els['#chang'].children[1].attrs['aria-current'], 'step'); assert.equal(stop.hidden, false);
  assert.deepEqual(Object.keys(u.disk).sort(), ['iw-v3-chuyen:u1', 'iw-v3-luot:u1'], 'kho gắn với mã tài khoản'); assert.equal(u.talks('u1').talks.length, 1); assert.deepEqual(u.talks('u1').talks[0].said, [story, 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường', 'Đi tiếp với mình', '<i>Tôi thấy</i>', 'Để sau'], 'chỉ giữ lời người dùng'); assert.equal(u.talks('u1').talks[0].at, 1);
  // Dừng giữa chừng: mang theo mọi ô đã có, mở bước đang làm.
  stop.listeners.click(); await tick(); const mid = JSON.parse(u.store['iw-handoff']); assert.deepEqual(Object.keys(mid).sort(), ['challenge', 'evidence', 'id', 'problem', 'solution', 'stage', 'title', 'users']); assert.equal(mid.stage, 1); assert.equal(mid.evidence, '<i>Tôi thấy</i>'); assert.equal(u.ctx.location.href, '/#research'); assert.equal(stop.disabled, true); assert.equal(u.talks('u1').talks[0].ideaId, mid.id, 'chuyển sang cổng xong chuyện vẫn còn, và nhớ mã ý tưởng của nó'); assert.equal(u.talks('u1').talks[0].said.length, 9);
  // Đi tới cuối trên một trang khác.
  const v = ui({me: {id: 'u1', name: 'Lam'}}); await v.settle();
  for (const t of [story, 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường', 'Đi tiếp với mình', 'a', 'b', 'c', 'Để sau', 'e', 'f', 'g', 'h']) await v.send(t);
  assert.deepEqual(v.els['#chang'].children.map(n => n.className), ['qua', 'qua', 'qua', 'qua', 'day']);
  const sums = v.made.filter(n => n.className === 'tom'); assert.equal(sums.length, 2); assert.deepEqual(sums.map(s => s.children[0].text), ['Phần tìm hiểu của bạn', 'Kế hoạch ngắn của bạn']); assert.ok(v.made.some(n => n.tag === 'dd' && n.className === 'trong' && n.text === 'Để sau, chưa trả lời'), 'ô bỏ qua được nói rõ');
  const card = v.made.find(n => n.className === 'nhap ho-so'), texts = v.texts(card); assert.ok(card); assert.ok(texts.includes('Để gửi được thì còn thiếu: thế nào là được.')); assert.ok(texts.some(t => t.startsWith('Chưa có gì được gửi đi.'))); assert.equal(v.made.filter(n => n.tag === 'dt' && card.children.some(c => c.children.includes(n))).length, 14);
  assert.deepEqual(v.els['#goi-y'].children.map(n => n.text), ['Trả lời nốt bây giờ']);
  for (const t of ['Trả lời nốt bây giờ', 'Trẻ có chỗ chơi']) await v.send(t);
  const cards = v.made.filter(n => n.className === 'nhap ho-so'); assert.equal(cards.length, 2); assert.ok(v.texts(cards[1]).includes('Đã đủ các mục cần để gửi.'));
  const open = v.made.filter(n => n.tag === 'button' && n.text === 'Mở hồ sơ để xem lại và gửi').at(-1); open.listeners.click(); await tick();
  const sent = JSON.parse(v.store['iw-handoff']); assert.equal(sent.stage, 3); assert.equal(sent.outcome, 'Trẻ có chỗ chơi'); assert.equal(sent.deliverables, 'g'); assert.equal(v.ctx.location.href, '/#production'); assert.equal(open.disabled, true);
  assert.deepEqual(Object.keys(sent).sort(), ['assumptions', 'challenge', 'deliverables', 'evidence', 'id', 'milestones', 'outcome', 'problem', 'resources', 'risks', 'solution', 'stage', 'tests', 'title', 'users']);
  for (const n of [...u.made, ...v.made]) assert.equal(typeof n.innerHTML, 'undefined');
  assert.doesNotMatch(page, /\/api\/(submissions|submit)|'\/submissions'|'POST', '\/state'|'PUT'/, 'trang này không tự gửi hồ sơ, không ghi dữ liệu tài khoản');
});
test('tải lại giữa chừng: về đúng chuyện đang kể; cuộc trò chuyện của bản trước được đưa vào danh sách một lần; bản hỏng hay của người khác thì bỏ', async () => {
  const story = 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', said = [story, 'Ngõ 5', '<img src=x onerror=alert(1)>', 'Hằng ngày', 'Chưa', 'Mượn sân trường', 'Đi tiếp với mình', 'Tôi thấy'], keep = (user, list) => ({'iw-v3-chat': JSON.stringify({user, said: list})});
  // Bản trước giữ một cuộc trò chuyện trong sessionStorage của tab.
  let u = ui({me: {id: 'u1', name: 'Lam'}, kept: keep('u1', said)}); await u.settle();
  assert.equal('iw-v3-chat' in u.store, false, 'khóa cũ đọc một lần rồi bỏ'); assert.deepEqual(u.talks('u1').talks.map(t => t.said), [said]);
  assert.deepEqual(u.mine(), said, 'lời người dùng hiện lại đủ, là chữ thường'); assert.equal(u.log().children.filter(n => n.className === 'may-noi').length, said.length + 1); assert.ok(!u.els['#tro'].classes.has('chao'));
  assert.deepEqual(u.els['#chang'].children.map(n => n.className), ['qua', 'day', '', '', '']); assert.equal(u.els['#luu'].hidden, false); assert.equal(u.els['#goi-y'].children.at(-1).text, 'Để sau'); assert.equal(u.els['#tro-form'].button.disabled, false);
  assert.ok(u.texts(u.log()).some(t => t === 'Có điều gì bạn đang đoán mà chưa chắc, muốn hỏi lại cho rõ không?'), 'đứng lại đúng câu đang hỏi'); for (const n of u.made) assert.equal(typeof n.innerHTML, 'undefined');
  assert.equal(JSON.parse(u.disk['iw-v3-luot:u1'] || '{"used":0}').used, 0, 'dựng lại không tốn lượt');
  await u.send('Để sau'); assert.equal(u.talks('u1').talks[0].said.length, said.length + 1, 'nói tiếp được từ chỗ cũ'); assert.equal(JSON.parse(u.disk['iw-v3-luot:u1']).used, 1);
  // Tải lại: tab nhớ chuyện đang mở, kho trên máy giữ nội dung.
  const again = ui({me: {id: 'u1', name: 'Lam'}, local: u.disk, kept: {'iw-v3-dang': u.store['iw-v3-dang']}}); await again.settle();
  assert.deepEqual(again.mine(), [...said, 'Để sau']); assert.equal(again.els['#tro-ten'].text, u.talks('u1').talks[0].title); assert.equal(again.els['#ds'].children.length, 1);
  again.els['#luu'].listeners.click(); await tick(); assert.equal(JSON.parse(again.store['iw-handoff']).users, '<img src=x onerror=alert(1)>');
  // Không có gì để về (tab mới): chào như mới, chuyện cũ vẫn nằm ở thanh bên.
  const tab = ui({me: {id: 'u1', name: 'Lam'}, local: u.disk}); await tab.settle(); assert.deepEqual(tab.mine(), []); assert.equal(tab.els['#ds'].children.length, 1); assert.equal(tab.els['#tro-ten'].text, 'Chuyện mới');
  // Bản cũ không hợp lệ, hoặc của tài khoản khác: bỏ, chào như mới, không ghi gì vào kho.
  const fresh = async (me, kept) => { const x = ui({me, kept}); await x.settle(); assert.equal('iw-v3-chat' in x.store, false, JSON.stringify(kept).slice(0, 80)); assert.deepEqual(x.mine(), []); assert.equal(x.log().children.length, 1); assert.equal(x.els['#ds'].children.length, 0); assert.deepEqual(Object.keys(x.disk), []); return x; };
  await fresh({id: 'u2', name: 'An'}, keep('u1', said)); // tài khoản khác trên cùng tab
  for (const bad of [keep('u1', []), keep('u1', [story, 5]), keep('u1', [story, {text: 'x'}]), keep('u1', [story, '   ']), keep('u1', Array(201).fill('a')), keep('u1', 'chữ'), keep(['u1'], said), {'iw-v3-chat': '{hỏng'}, {'iw-v3-chat': 'null'}, {'iw-v3-chat': JSON.stringify(said)}]) await fresh({id: 'u1', name: 'Lam'}, bad);
  await fresh({name: 'Không mã'}, keep(undefined, said)); // không có mã tài khoản thì không lưu gì
  const out = ui({me: null, kept: keep('u1', said)}); await out.settle(); assert.equal(out.els['#ung'].hidden, true, 'chưa đăng nhập: không dựng gì'); assert.equal(out.log().children.length, 0); assert.deepEqual(out.read, []);
  // Tài khoản xem thử dùng chung: cũng lưu trên máy này, dưới mã của chính nó.
  const d = ui({me: {id: 'd', name: 'Khách', demo: true}}); await d.settle(); await d.send(story); assert.deepEqual(d.talks('d').talks.map(t => t.said), [[story]]);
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
test('mỗi chuyện một mã ý tưởng: bấm mấy lần cũng cùng mã; chuyện mới có mã khác; thẻ hồ sơ cũ bị tắt; nút mở bản nháp mang theo mọi thứ đã có', async () => {
  const story = 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', me = {id: 'u1', name: 'Lam'}, idea = [story, 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường'];
  const button = (x, text) => x.made.filter(n => n.tag === 'button' && n.text === text);
  // Nút mở bản nháp: trước khi đi tiếp thì bốn ô ở bước 1; sau đó thì mọi thứ đã có ở bước đang làm.
  let u = ui({me}); await u.settle(); for (const t of idea) await u.send(t); button(u, 'Mở bản nháp để viết tiếp')[0].listeners.click(); await tick();
  assert.deepEqual(Object.keys(JSON.parse(u.store['iw-handoff'])).sort(), ['challenge', 'id', 'problem', 'solution', 'stage', 'title', 'users']); assert.equal(u.ctx.location.href, '/#brainstorm');
  u = ui({me}); await u.settle(); for (const t of [...idea, 'Đi tiếp với mình', 'Tôi thấy', 'Để sau', 'Sợ bỏ dở', 'Trẻ có chỗ chơi']) await u.send(t);
  const keep = button(u, 'Mở bản nháp để viết tiếp')[0]; keep.listeners.click(); await tick(); const sent = JSON.parse(u.store['iw-handoff']);
  assert.equal(sent.stage, 2); assert.equal(sent.evidence, 'Tôi thấy'); assert.equal(sent.risks, 'Sợ bỏ dở'); assert.equal(sent.outcome, 'Trẻ có chỗ chơi'); assert.equal(u.ctx.location.href, '/#plan'); assert.equal(keep.disabled, true);
  // Trang được khôi phục khi bấm Quay lại: nút khác của cùng chuyện gửi cùng mã, nên cổng mở lại ý tưởng cũ chứ không tạo bản thứ hai.
  delete u.store['iw-handoff']; u.els['#luu'].listeners.click(); await tick(); assert.equal(JSON.parse(u.store['iw-handoff']).id, sent.id); assert.equal(u.talks('u1').talks[0].ideaId, sent.id); assert.match(sent.id, new RegExp(/HANDOFF_ID=\/(.+?)\/;/.exec(app)[1]), 'đúng dạng mã cổng nhận');
  // Chuyện mới: không hỏi lại gì, mã khác, chuyện cũ còn nguyên.
  await u.click('#moi'); assert.equal(u.asked.length, 0); assert.deepEqual(u.mine(), []); assert.equal(u.els['#luu'].disabled, false);
  for (const t of idea) await u.send(t); button(u, 'Mở bản nháp để viết tiếp').at(-1).listeners.click(); await tick(); const second = JSON.parse(u.store['iw-handoff']); assert.equal(second.stage, 0); assert.notEqual(second.id, sent.id);
  assert.deepEqual(u.talks('u1').talks.map(t => [t.said.length, t.ideaId]), [[11, sent.id], [6, second.id]]);
  // Thẻ hồ sơ cũ: khi có thẻ mới thì nút của thẻ cũ tắt.
  const w = ui({me}); await w.settle(); for (const t of [...idea, 'Đi tiếp với mình', '1', '2', '3', 'Để sau', '5', '6', '7', '8']) await w.send(t);
  const old = button(w, 'Mở hồ sơ để xem lại và gửi'); assert.equal(old.length, 1); assert.ok(!old[0].disabled);
  for (const t of ['Trả lời nốt bây giờ', 'Trẻ có chỗ chơi']) await w.send(t); const cards = button(w, 'Mở hồ sơ để xem lại và gửi'); assert.equal(cards.length, 2); assert.equal(cards[0].disabled, true); assert.ok(!cards[1].disabled);
  assert.equal(button(w, 'Làm lại').length, 0);
  cards[1].listeners.click(); await tick(); assert.equal(JSON.parse(w.store['iw-handoff']).outcome, 'Trẻ có chỗ chơi'); assert.equal(w.ctx.location.href, '/#production');
  // Chặng đã xong được đánh dấu bằng chữ, không chỉ bằng màu.
  assert.deepEqual(w.els['#chang'].children.map(li => li.children.map(c => c.className + ':' + c.text).join()), ['an: (đã xong)', 'an: (đã xong)', 'an: (đã xong)', 'an: (đã xong)', '']); assert.match(top('version3/v3.css'), /\.chang \.qua::after\{content:"✓"/);
  // Tài khoản xem thử: nút không hứa gửi được.
  const d = ui({me: {id: 'd', name: 'Khách', demo: true}}); await d.settle(); for (const t of [...idea, 'Đi tiếp với mình', '1', '2', '3', '4', '5', '6', '7', '8']) await d.send(t);
  assert.equal(button(d, 'Mở hồ sơ để xem lại').length, 1); assert.equal(button(d, 'Mở hồ sơ để xem lại và gửi').length, 0); assert.ok(d.texts(d.log()).some(t => /Tài khoản xem thử chỉ để xem/.test(t)));
});
test('cuộc trò chuyện dài vẫn dựng lại được; lúc dựng lại có báo đang bận', async () => {
  const story = 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', me = {id: 'u1', name: 'Lam'}, u = ui({me}); await u.settle();
  const long = [story, 'a', 'b', 'c', 'd', 'e', ...Array(120).fill('nói thêm')], id = 'v3-abcdefgh1234', local = {'iw-v3-chuyen:u1': JSON.stringify({talks: [{id, title: story, said: long, at: 0, made: 1, touched: 1, away: false, ideaId: ''}], notes: []})};
  const r = ui({me, local, kept: {'iw-v3-dang': id}}); await r.settle(); await r.settle();
  assert.equal(r.mine().length, long.length, 'hơn 60 lời vẫn dựng lại'); assert.equal(r.log().attrs['aria-busy'], 'false'); assert.match(page, /log\.setAttribute\('aria-busy', 'true'\)/);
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

/* ---------- Nhiều chuyện một lúc, ý để dành, lượt hỏi (bản minh họa, lưu trên máy theo từng tài khoản) ---------- */
const disk = (init = {}) => { const d = {...init}; return {d, getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = String(v); }}; };
const mod = (src, name) => new Function(src + '; return ' + name + ';')(); // chạy riêng từng lần, không đụng tới trang
test('kho các chuyện: mở, nói tiếp, xếp theo lúc mới nhất, cất, mở lại, xoá có điều kiện; đủ số thì không mở thêm và không tự xoá', () => {
  const S = mod(storeJs, 'V3Store'), box = disk(), s = S.open(box, 'u1');
  assert.deepEqual([S.TALKS, S.LINES, S.LINE, S.NOTES, S.NOTE], [40, 200, 300, 20, 120]);
  assert.equal(s.start('   ', 1), null, 'chưa nói gì thì chưa có chuyện'); assert.deepEqual(Object.keys(box.d), []);
  const a = s.start('  Rác thải   sinh hoạt\ndồn ứ ở khu tôi ở  ', 10), b = s.start('Người lớn tuổi khó dùng dịch vụ trên điện thoại, nhất là khi phải đăng nhập nhiều lần', 20);
  assert.match(a.id, S.ID); assert.notEqual(a.id, b.id); assert.equal(a.title, 'Rác thải sinh hoạt dồn ứ ở khu tôi ở'); assert.equal(a.said[0], 'Rác thải sinh hoạt dồn ứ ở khu tôi ở'); assert.ok(b.title.length <= 49 && b.title.endsWith('…') && !b.title.includes('  '), b.title); assert.equal(S.titleOf('ngắn'), 'ngắn');
  assert.deepEqual(s.list().map(t => t.id), [b.id, a.id], 'mới nhất đứng trên'); assert.equal(s.say(a.id, 'x'.repeat(400), 30), true); assert.equal(s.get(a.id).said[1].length, 300, 'cắt độ dài một lời'); assert.deepEqual(s.list().map(t => t.id), [a.id, b.id]);
  assert.equal(s.say('v3-khongcochuyen', 'a', 1), false); assert.equal(s.say(a.id, '  ', 1), false);
  s.leg(a.id, 2); s.leg(a.id, 9); s.leg(a.id, -1); assert.equal(s.get(a.id).at, 2);
  const idea = S.newId(); assert.match(idea, S.ID); assert.notEqual(S.newId(), idea); assert.equal(s.setIdea(a.id, 'ke-gian'), false); assert.equal(s.setIdea(a.id, idea), true); assert.equal(s.setIdea(a.id, S.newId()), false, 'mã ý tưởng đặt một lần'); assert.equal(s.get(a.id).ideaId, idea); assert.equal(s.setIdea('v3-khongcochuyen', idea), false); assert.match(idea, new RegExp(/HANDOFF_ID=\/(.+?)\/;/.exec(app)[1]));
  // Cất và xoá: chỉ xoá được chuyện đã cất, và không xoá chuyện có hồ sơ đã gửi.
  assert.equal(s.remove(a.id, false), false, 'chưa cất thì chưa xoá được'); assert.equal(s.putAway(a.id, true), true); assert.deepEqual(s.list().map(t => t.id), [b.id]); assert.deepEqual(s.away().map(t => t.id), [a.id]);
  assert.equal(s.remove(a.id, true), false, 'hồ sơ đã gửi: chỉ cất, không xoá'); assert.equal(s.putAway(a.id, false), true); assert.deepEqual(s.away(), []); s.putAway(a.id, true); assert.equal(s.remove(a.id, false), true); assert.equal(s.get(a.id), null);
  // Mở lại từ kho: đúng nội dung; tài khoản khác không thấy gì.
  const again = S.open(box, 'u1'); assert.deepEqual(plain(again.list()), plain(s.list())); assert.deepEqual(Object.keys(box.d), ['iw-v3-chuyen:u1']);
  const other = S.open(box, 'u2'); assert.deepEqual(other.list(), []); assert.deepEqual(other.notes(), []); other.start('chuyện của người khác', 5); assert.deepEqual(Object.keys(box.d).sort(), ['iw-v3-chuyen:u1', 'iw-v3-chuyen:u2']); assert.equal(S.open(box, 'u1').list().length, 1);
  // Không có mã tài khoản, hoặc mã lạ: dùng được trong lúc mở trang nhưng không ghi gì.
  for (const id of [undefined, null, '', 5, ['u1'], 'a b', '../x', 'u'.repeat(81)]) { const none = disk(), t = S.open(none, id); assert.ok(t.start('thử', 1)); assert.deepEqual(Object.keys(none.d), [], String(id)); }
  // Đủ số chuyện: không mở thêm, không tự xoá chuyện nào; lời thứ 201 không được ghi.
  const full = S.open(disk(), 'u3'); for (let k = 0; k < 40; k++) assert.ok(full.start('chuyện ' + k, k + 1)); assert.equal(full.full(), true); assert.equal(full.start('chuyện 41', 99), null); assert.equal(full.list().length, 40);
  const first = full.list().at(-1); for (let k = 1; k < 200; k++) assert.equal(full.say(first.id, 'lời ' + k, 100 + k), true); assert.equal(full.say(first.id, 'lời thừa', 999), false); assert.equal(full.get(first.id).said.length, 200);
  full.putAway(first.id, true); assert.equal(full.full(), true, 'chuyện đã cất vẫn tính'); full.remove(first.id, false); assert.equal(full.full(), false); assert.ok(full.start('có chỗ rồi', 1000));
  // Trình duyệt không cho ghi: không vỡ.
  const locked = S.open({getItem: () => null, setItem: () => { throw new Error('đầy'); }}, 'u1'); assert.ok(locked.start('vẫn kể được', 1)); assert.equal(locked.list().length, 1);
});
test('kho các chuyện đọc lại một cách dè dặt: phần nào hỏng thì bỏ riêng phần đó; bản trước được nhận một lần', () => {
  const S = mod(storeJs, 'V3Store'), ok = {id: 'v3-aaaaaaaa1111', title: 'Chuyện tốt', said: ['một', 'hai'], at: 1, made: 5, touched: 6, away: false, ideaId: 'v3-bbbbbbbb2222'};
  const read = v => S.open(disk({'iw-v3-chuyen:u1': typeof v === 'string' ? v : JSON.stringify(v)}), 'u1');
  for (const bad of ['', '{hỏng', 'null', '[]', '"chữ"', '5', '{}']) { const s = read(bad); assert.deepEqual(s.list(), []); assert.deepEqual(s.notes(), []); }
  assert.deepEqual(plain(read({talks: [ok], notes: ['ý một']}).list()), [ok]);
  // Ghi chú hỏng không kéo theo các chuyện, và ngược lại.
  assert.equal(read({talks: [ok], notes: 'x'}).list().length, 1); assert.deepEqual(read({talks: 'x', notes: ['ý một', 5, '  ', {a: 1}, 'ý hai']}).notes(), ['ý một', 'ý hai']);
  for (const [bad, why] of [[{...ok, id: 'ke-gian'}, 'mã lạ'], [{...ok, id: 5}, 'mã không phải chữ'], [{...ok, said: []}, 'không có lời nào'], [{...ok, said: 'x'}, 'lời không phải danh sách'], [{...ok, said: ['a', 5]}, 'lời không phải chữ'], [{...ok, said: ['a', '   ']}, 'lời rỗng'], [{...ok, said: Array(201).fill('a')}, 'quá dài'], [null, 'rỗng'], ['chữ', 'chữ'], [[ok], 'mảng']]) assert.deepEqual(plain(read({talks: [bad, {...ok, id: 'v3-cccccccc3333'}], notes: []}).list().map(t => t.id)), ['v3-cccccccc3333'], why);
  const fixed = read({talks: [{...ok, title: 5, at: 9, made: 'x', touched: -1, away: 'yes', ideaId: '<img>', said: ['<b>a</b>' + 'd'.repeat(400)], extra: {admin: true}}], notes: []}).list()[0];
  assert.deepEqual(Object.keys(fixed).sort(), ['at', 'away', 'id', 'ideaId', 'made', 'said', 'title', 'touched']); assert.equal(fixed.at, 0); assert.equal(fixed.away, false); assert.equal(fixed.ideaId, ''); assert.equal(fixed.made, 0); assert.equal(fixed.said[0].length, 300); assert.ok(fixed.title.startsWith('<b>a</b>'), 'chữ giữ nguyên; trang đưa vào bằng textContent');
  assert.equal(read({talks: [ok, ok, {...ok}], notes: []}).list().length, 1, 'mã trùng chỉ nhận một'); assert.equal(read({talks: Array.from({length: 60}, (_, k) => ({...ok, id: 'v3-' + String(k).padStart(8, '0')})), notes: Array(50).fill('ý')}).list().length, 40); assert.equal(read({talks: [], notes: Array(50).fill('ý')}).notes().length, 20);
  // Bản trước: {user, said} trong kho tạm của tab.
  const box = disk(), s = S.open(box, 'u1'), t = s.adopt({user: 'u1', said: ['Rác dồn ứ', 'Ngõ 5']}, 7); assert.deepEqual(t.said, ['Rác dồn ứ', 'Ngõ 5']); assert.equal(t.title, 'Rác dồn ứ'); assert.equal(S.open(box, 'u1').list().length, 1);
  for (const bad of [null, 'x', {user: 'u2', said: ['a']}, {user: ['u1'], said: ['a']}, {user: 'u1', said: []}, {user: 'u1', said: ['a', 5]}, {user: 'u1', said: 'a'}, {user: 'u1', said: Array(201).fill('a')}, {said: ['a']}]) assert.equal(s.adopt(bad, 8), null, JSON.stringify(bad).slice(0, 60));
  assert.equal(S.open(disk(), undefined).adopt({user: undefined, said: ['a']}, 1), null);
});
test('ý để dành: ghi một dòng, có giới hạn, lấy ra thì hết', () => {
  const S = mod(storeJs, 'V3Store'), box = disk(), s = S.open(box, 'u1');
  assert.equal(s.addNote('   '), false); assert.equal(s.addNote('  Làm sân chơi\ncho trẻ  '), true); assert.equal(s.addNote('d'.repeat(500)), true); assert.deepEqual(s.notes().map(n => n.length), [120, 20]); assert.equal(s.notes()[1], 'Làm sân chơi cho trẻ');
  assert.deepEqual(S.open(box, 'u1').notes(), s.notes()); assert.deepEqual(S.open(box, 'u2').notes(), []);
  for (const k of [-1, 2, 1.5, '0', null]) assert.equal(s.takeNote(k), '', String(k)); assert.equal(s.takeNote(1), 'Làm sân chơi cho trẻ'); assert.equal(s.notes().length, 1);
  for (let k = 0; k < 19; k++) assert.equal(s.addNote('ý ' + k), true); assert.equal(s.addNote('ý thứ 21'), false, 'đủ 20 thì không ghi thêm, không đẩy ý cũ đi'); assert.equal(s.notes().length, 20);
  assert.equal(s.list().length, 0, 'ghi ý không tạo ra chuyện nào');
});
test('lượt hỏi: 20 lượt cho mỗi 5 giờ tính từ lượt đầu; lượt miễn phí dùng trước, lượt thêm không mất khi sang khoảng mới', () => {
  const L = mod(luotJs, 'V3Allowance'), H = 3600e3, t0 = new Date(2026, 11, 25, 9, 30).getTime(), box = disk(), a = L.open(box, 'u1');
  assert.deepEqual([L.FREE, L.HOURS, L.LOW], [20, 5, 3]); assert.deepEqual(plain(L.TIERS), [{price: '9.000đ', turns: 30}, {price: '19.000đ', turns: 70}, {price: '49.000đ', turns: 200}]);
  assert.deepEqual(plain(a.look(t0)), {left: 20, free: 20, paid: 0, back: 0, low: false}); assert.equal(L.line(a.look(t0)), 'Còn 20 lượt', 'chưa dùng lượt nào thì chưa có giờ nào để báo'); assert.deepEqual(Object.keys(box.d), []);
  assert.equal(a.spend(t0), true); assert.deepEqual(plain(a.look(t0 + 1)), {left: 19, free: 19, paid: 0, back: t0 + 5 * H, low: false}); assert.equal(L.line(a.look(t0 + 1)), 'Còn 19 lượt · có lại lúc 14:30', 'giờ trên đồng hồ, không đếm ngược');
  for (let k = 0; k < 5; k++) a.spend(t0 + H); assert.equal(L.line(a.look(t0 + H)), 'Còn 14 lượt · có lại lúc 14:30', 'khoảng thời gian tính từ lượt đầu, không dời theo lượt sau');
  for (let k = 0; k < 11; k++) a.spend(t0 + 2 * H); assert.equal(a.look(t0 + 2 * H).left, 3); assert.equal(a.look(t0 + 2 * H).low, true);
  for (let k = 0; k < 3; k++) assert.equal(a.spend(t0 + 2 * H), true); assert.equal(a.look(t0 + 2 * H).left, 0); assert.equal(a.spend(t0 + 2 * H), false, 'hết thì không tiêu được nữa'); assert.equal(L.line(a.look(t0 + 2 * H)), 'Còn 0 lượt · có lại lúc 14:30');
  assert.equal(a.look(t0 + 5 * H - 1).left, 0); assert.deepEqual(plain(a.look(t0 + 5 * H)), {left: 20, free: 20, paid: 0, back: 0, low: false}, 'tới giờ thì có lại đủ');
  // Thêm lượt (minh họa): có ngay, dùng sau lượt miễn phí, không mất khi sang khoảng mới.
  const t1 = t0 + 6 * H; for (let k = 0; k < 20; k++) a.spend(t1); assert.equal(a.topUp(0), 30); assert.equal(a.topUp(7), 0); assert.equal(a.topUp(-1), 0); assert.deepEqual(plain(a.look(t1)), {left: 30, free: 0, paid: 30, back: t1 + 5 * H, low: false});
  assert.equal(a.spend(t1), true); assert.equal(a.look(t1).paid, 29); assert.deepEqual(plain(a.look(t1 + 5 * H)), {left: 49, free: 20, paid: 29, back: 0, low: false}); assert.equal(a.spend(t1 + 5 * H), true); assert.deepEqual([a.look(t1 + 5 * H).free, a.look(t1 + 5 * H).paid], [19, 29], 'lượt miễn phí dùng trước');
  assert.equal(a.topUp(1), 70); assert.equal(a.topUp(2), 200); assert.equal(a.look(t1 + 5 * H).paid, 299);
  // Lưu theo tài khoản trên máy này; tài khoản khác bắt đầu từ đầu.
  assert.deepEqual(Object.keys(box.d), ['iw-v3-luot:u1']); assert.deepEqual(plain(L.open(box, 'u1').look(t1 + 5 * H)), plain(a.look(t1 + 5 * H))); assert.equal(L.open(box, 'u2').look(t1).left, 20);
  // Dữ liệu bị sửa: không cho quá số lượt miễn phí, không nhận số âm hay số lẻ, không vỡ.
  const read = v => L.open(disk({'iw-v3-luot:u1': typeof v === 'string' ? v : JSON.stringify(v)}), 'u1').look(t0);
  for (const bad of ['', '{hỏng', 'null', '[]', '5', {used: -5, paid: -1, start: t0}, {used: 'x', paid: 1.5, start: 'y'}, {used: 3, paid: 0}]) assert.deepEqual(plain(read(bad)), {left: 20, free: 20, paid: 0, back: 0, low: false}, JSON.stringify(bad));
  assert.equal(read({used: 999, paid: 0, start: t0}).left, 0); assert.equal(read({used: 0, paid: 1e12, start: 0}).paid, 5000); assert.equal(read({used: 5, paid: 0, start: t0 + 9 * H}).left, 20, 'đồng hồ bị chỉnh lùi xa: tính lại từ đầu');
  for (const id of [undefined, '', 'a b']) { const none = disk(), x = L.open(none, id); assert.equal(x.spend(t0), true); assert.equal(x.look(t0).left, 19); assert.deepEqual(Object.keys(none.d), []); }
});
const STORY = 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ', ME = {id: 'u1', name: 'Lam'};
const rows = (u, id = '#ds') => u.els[id].children.map(li => ({title: li.children[0].children[0].text, status: li.children[0].children[1].text, here: li.children[0].attrs['aria-current'] === 'true', pick: li.children[0], acts: li.children[2].children}));
test('hai chuyện xen kẽ: mỗi chuyện đứng đúng câu đang hỏi khi quay lại; ghi ý để dành không làm trợ lý hỏi sang câu khác và không tốn lượt', async () => {
  const u = ui({me: ME}); await u.settle(); const used = () => JSON.parse(u.disk['iw-v3-luot:u1']).used, asked = () => u.texts(u.log()).at(-1);
  assert.equal(u.els['#ghi'].hidden, true, 'chưa kể gì thì chưa có chỗ ghi ý khác'); assert.deepEqual(rows(u), []); assert.equal(u.els['#ds-trong'].hidden, false);
  await u.send(STORY); await u.send('Ngõ 5'); assert.equal(used(), 2); assert.equal(u.els['#ghi'].hidden, false); assert.deepEqual(rows(u).map(r => [r.title, r.status, r.here]), [[STORY, 'Đang kể', true]]);
  const before = {lines: u.log().children.length, chips: u.els['#goi-y'].children.map(n => n.text), said: u.talks('u1').talks[0].said, question: u.texts(u.log().children.at(-1)).at(-1)};
  // Ghi một ý khác giữa chừng.
  await u.click('#ghi'); assert.equal(u.els['#ghi-form'].hidden, false); assert.equal(u.els['#ghi'].hidden, true); u.els['#ghi-o'].value = '  <b>Làm thư viện</b> cho xóm  '; u.els['#ghi-form'].listeners.submit({preventDefault() {}}); await u.settle();
  assert.equal(u.els['#ghi-form'].hidden, true); assert.equal(u.els['#ghi'].hidden, false); assert.equal(asked(), 'Ghi rồi. Mình quay lại chuyện “' + STORY + '” nhé.'); assert.equal(u.log().children.length, before.lines + 1);
  assert.deepEqual(u.talks('u1').notes, ['<b>Làm thư viện</b> cho xóm']); assert.deepEqual(u.talks('u1').talks[0].said, before.said, 'ý để dành không phải một lời của chuyện này'); assert.equal(used(), 2, 'ghi ý không tốn lượt'); assert.deepEqual(u.els['#goi-y'].children.map(n => n.text), before.chips);
  assert.deepEqual(u.els['#de-danh'].children.map(li => li.children[0].text), ['<b>Làm thư viện</b> cho xóm']); assert.equal(u.els['#de-danh-trong'].hidden, true); for (const n of u.made) assert.equal(typeof n.innerHTML, 'undefined');
  u.els['#ghi'].listeners.click(); await tick(); u.els['#ghi-o'].value = '   '; u.els['#ghi-form'].listeners.submit({preventDefault() {}}); assert.equal(u.talks('u1').notes.length, 1, 'dòng trống thì không ghi'); u.els['#ghi-thoi'].listeners.click(); await tick(); assert.equal(u.els['#ghi-form'].hidden, true);
  await u.send('Trẻ nhỏ'); const solo = ui({me: {id: 'u9', name: 'Lam'}}); await solo.settle(); for (const t of [STORY, 'Ngõ 5', 'Trẻ nhỏ']) await solo.send(t);
  assert.equal(u.texts(u.log().children.at(-1)).at(-1), solo.texts(solo.log().children.at(-1)).at(-1), 'trợ lý hỏi đúng câu kế tiếp, như khi không ghi ý nào');
  // Chuyện thứ hai, rồi quay lại chuyện thứ nhất.
  await u.click('#moi'); assert.equal(u.els['#tro-ten'].text, 'Chuyện mới'); assert.deepEqual(u.mine(), []); assert.equal(rows(u).length, 1, 'chưa nói gì thì chưa thành một chuyện'); assert.equal(used(), 3, 'mở chuyện mới không tốn lượt');
  await u.send('Rác thải sinh hoạt dồn ứ ở khu tôi ở'); assert.deepEqual(rows(u).map(r => [r.title, r.here]), [['Rác thải sinh hoạt dồn ứ ở khu tôi ở', true], [STORY, false]]); assert.equal(used(), 4);
  await rows(u)[1].pick.listeners.click(); await tick(); await u.settle(); assert.deepEqual(u.mine(), [STORY, 'Ngõ 5', 'Trẻ nhỏ']); assert.equal(u.els['#tro-ten'].text, STORY); assert.equal(used(), 4, 'đổi chuyện và dựng lại không tốn lượt');
  assert.equal(u.texts(u.log().children.at(-1)).at(-1), solo.texts(solo.log().children.at(-1)).at(-1), 'quay lại đúng câu đang hỏi'); assert.ok(!u.texts(u.log()).some(t => t.startsWith('Ghi rồi.')), 'lời báo đã ghi chỉ là lời của trang');
  await u.send('Hằng ngày'); assert.deepEqual(u.talks('u1').talks.map(t => t.said.length).sort(), [1, 4]); assert.deepEqual(rows(u).map(r => r.here), [true, false], 'chuyện vừa nói lên đầu');
  // Tải lại: cả hai còn, về đúng chuyện đang mở.
  const r = ui({me: ME, local: u.disk, kept: {'iw-v3-dang': u.store['iw-v3-dang']}}); await r.settle(); assert.deepEqual(r.mine(), [STORY, 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày']); assert.equal(rows(r).length, 2); assert.equal(r.els['#de-danh'].children.length, 1);
  // Bấm vào ý để dành: thành câu đầu của một chuyện mới, ý rời khỏi danh sách.
  await r.els['#de-danh'].children[0].children[0].listeners.click(); await tick(); await r.settle(); assert.deepEqual(r.mine(), ['<b>Làm thư viện</b> cho xóm']); assert.equal(r.els['#tro-ten'].text, '<b>Làm thư viện</b> cho xóm'); assert.deepEqual(r.talks('u1').notes, []); assert.equal(rows(r).length, 3); assert.equal(JSON.parse(r.disk['iw-v3-luot:u1']).used, 6, 'kể ý để dành là một lượt như mọi câu khác');
  // Tài khoản khác trên cùng máy: không thấy gì của người trước.
  const o = ui({me: {id: 'u2', name: 'An'}, local: r.disk, kept: {'iw-v3-dang': r.store['iw-v3-dang']}}); await o.settle(); assert.deepEqual(rows(o), []); assert.equal(o.els['#de-danh'].children.length, 0); assert.deepEqual(o.mine(), []); assert.equal(o.els['#ben-luot'].text, 'Còn 20 lượt'); assert.ok(!o.made.some(n => /Ngõ 5|Trẻ nhỏ|Hằng ngày|thư viện|Rác thải sinh hoạt dồn ứ ở khu tôi ở./.test(n.text || '')), 'không có chữ nào của người trước');
  assert.equal(o.made.filter(n => n.text === STORY).length, 1, 'chỉ còn gợi ý mở đầu có sẵn của trang');
});
test('lượt hỏi trên trang: báo trước khi sắp hết; hết thì lượt đang dở vẫn trả lời xong rồi mới nghỉ; tự viết tiếp hoặc thêm lượt để đi tiếp', async () => {
  const start = Date.now(), u = ui({me: ME, local: {'iw-v3-luot:u1': JSON.stringify({start, used: 16, paid: 0})}}); await u.settle();
  const pill = () => u.els['#luot'].children.map(n => n.text).join(''), state = () => JSON.parse(u.disk['iw-v3-luot:u1']), warn = 'Mình sắp hết lượt giúp. Chuyện của bạn đã lưu cả rồi, không mất gì.';
  assert.match(pill(), /^Còn 4 lượt · có lại lúc \d\d:\d\d$/); assert.equal(u.els['#ben-luot'].text, pill()); assert.equal(u.els['#luot'].children[1].className, 'luot-gio'); assert.equal(u.els['#nghi'].hidden, true);
  await u.send(STORY); assert.ok(u.texts(u.log()).includes(warn), 'còn 3 lượt: báo một câu'); assert.match(pill(), /^Còn 3 lượt/);
  await u.send('Ngõ 5'); await u.send('Trẻ nhỏ'); assert.equal(u.texts(u.log()).filter(t => t === warn).length, 1, 'chỉ báo một lần'); assert.equal(u.els['#nghi'].hidden, true); assert.equal(u.els['#tro-form'].hidden, false);
  u.talks('u1').notes.length; await u.click('#ghi'); u.els['#ghi-o'].value = 'Ý khác'; u.els['#ghi-form'].listeners.submit({preventDefault() {}}); await u.settle(); assert.equal(state().used, 19);
  const lines = u.log().children.length; await u.send('Hằng ngày');
  assert.equal(u.log().children.length, lines + 2, 'lượt cuối vẫn được trả lời đủ'); assert.equal(state().used, 20); assert.match(pill(), /^Còn 0 lượt · có lại lúc \d\d:\d\d$/);
  assert.equal(u.els['#nghi'].hidden, false); assert.match(u.els['#nghi-loi'].text, /^Mình nghỉ đến \d\d:\d\d rồi giúp tiếp, lúc đó bạn quay lại kể tiếp ở đây\. Muốn viết ngay thì mở hồ sơ ra tự viết; khi đó chuyện này dừng ở đây, mình không hỏi tiếp nữa\.$/, 'nói rõ: chờ thì kể tiếp được ở đây, mở hồ sơ thì chuyện này dừng'); assert.match(html, /id="nghi-viet">Mở hồ sơ, tự viết tiếp</); for (const id of ['#tro-form', '#goi-y', '#ghi']) assert.equal(u.els[id].hidden, true, id);
  assert.equal(u.els['#to'].hidden, true, 'không bật hộp thoại chặn nào'); assert.equal(u.asked.length, 0);
  await u.send('Chưa'); assert.equal(u.mine().length, 4, 'hết lượt thì không gửi thêm được'); assert.equal(u.talks('u1').talks[0].said.length, 4);
  // Bấm ý để dành lúc hết lượt: ý vẫn nằm đó.
  await u.els['#de-danh'].children[0].children[0].listeners.click(); await tick(); await u.settle(); assert.deepEqual(u.talks('u1').notes, ['Ý khác']); assert.equal(u.els['#nghi'].hidden, false);
  // Đổi chuyện, đọc lại thì vẫn được.
  await rows(u)[0].pick.listeners.click(); await tick(); await u.settle(); assert.equal(u.mine().length, 4); assert.equal(u.els['#nghi'].hidden, false);
  // Tự viết tiếp: mở ý tưởng trong cổng với những gì đã có, không tốn lượt.
  await u.click('#nghi-viet'); const sent = JSON.parse(u.store['iw-handoff']); assert.match(sent.id, /^v3-[a-z0-9]{12}$/); assert.equal(sent.title, STORY); assert.equal(sent.problem, STORY); assert.equal(sent.stage, 0); assert.equal(u.ctx.location.href, '/#brainstorm'); assert.equal(u.talks('u1').talks[0].ideaId, sent.id); assert.equal(state().used, 20);
  // Thêm lượt: tờ có ba mức, bấm là có ngay.
  const v = ui({me: ME, local: {'iw-v3-luot:u1': JSON.stringify({start, used: 20, paid: 0})}}); await v.settle(); assert.equal(v.els['#nghi'].hidden, false, 'vào lại lúc đang hết lượt: thấy ngay thẻ nghỉ'); assert.equal(v.els['#tro-form'].hidden, true);
  await v.click('#nghi-them'); assert.equal(v.els['#to'].hidden, false); assert.equal(v.els['#man'].hidden, false); const tiers = v.els['#to-muc'].children.map(li => li.children[0]); assert.deepEqual(tiers.map(b => b.text), ['9.000đ · thêm 30 lượt', '19.000đ · thêm 70 lượt', '49.000đ · thêm 200 lượt']);
  await v.click('#to-dong'); assert.equal(v.els['#to'].hidden, true); assert.equal(v.els['#man'].hidden, true); assert.equal(v.els['#nghi'].hidden, false);
  await v.click('#luot'); tiers[0].listeners.click(); await tick(); await v.settle(); assert.equal(v.els['#to'].hidden, true); assert.equal(v.els['#nghi'].hidden, true); assert.equal(v.els['#tro-form'].hidden, false); assert.equal(v.els['#goi-y'].hidden, false);
  assert.deepEqual(JSON.parse(v.disk['iw-v3-luot:u1']), {start, used: 20, paid: 30}); assert.equal(v.texts(v.log()).at(-1), 'Đã thêm 30 lượt. Mình giúp tiếp nhé.'); assert.match(v.els['#ben-luot'].text, /^Còn 30 lượt · có lại lúc/);
  await v.send(STORY); assert.deepEqual(v.mine(), [STORY]); assert.equal(JSON.parse(v.disk['iw-v3-luot:u1']).paid, 29);
  assert.equal(v.sent.filter(x => !/^GET \/api\/(me|state)$/.test(x.call)).length, 0, 'thêm lượt không gọi máy chủ, không có bước trả tiền'); assert.doesNotMatch(page + luotJs, /wallet|thẻ ngân hàng|số thẻ|\/api\/(pay|topup|wallet)/i);
});
test('cất, mở lại, xoá hẳn; chuyện đã mở trong hồ sơ thì đóng lại và dẫn về đúng ý tưởng đó; hồ sơ đã gửi thì không xoá được', async () => {
  const mk = (id, said, more = {}) => ({id, title: said[0], said, at: 0, made: 1, touched: 1, away: false, ideaId: '', ...more}), A = 'v3-aaaaaaaa1111', B = 'v3-bbbbbbbb2222', C = 'v3-cccccccc3333', IA = 'v3-dddddddd4444', IC = 'v3-eeeeeeee5555';
  const local = {'iw-v3-chuyen:u1': JSON.stringify({talks: [mk(A, [STORY, 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường'], {ideaId: IA, touched: 3}), mk(B, ['Rác thải sinh hoạt dồn ứ ở khu tôi ở'], {touched: 2}), mk(C, ['Nghề dệt thổ cẩm ít người trẻ theo'], {ideaId: IC, touched: 1})], notes: []})};
  const saved = [200, {rev: 3, state: {ideas: [{id: IC, title: 'x', submitted: '24/12/2026'}, {id: IA, title: 'y'}, {id: 'khac', submitted: '1/1/2026'}]}}];
  const u = ui({me: ME, local, saved, kept: {'iw-v3-dang': B}}); await u.settle();
  assert.deepEqual(rows(u).map(r => [r.title, r.status, r.here]), [[STORY, 'Đã mở trong hồ sơ', false], ['Rác thải sinh hoạt dồn ứ ở khu tôi ở', 'Đang kể', true], ['Nghề dệt thổ cẩm ít người trẻ theo', 'Đã gửi', false]]); assert.equal(u.els['#cat'].hidden, true);
  for (const r of rows(u)) assert.deepEqual(r.acts.map(b => b.text), ['Cất đi']);
  // Cất chuyện đang mở: về chuyện mới, có lời báo kèm nút lấy lại.
  rows(u)[1].acts[0].listeners.click(); await tick(); await u.settle(); assert.equal(u.els['#tro-ten'].text, 'Chuyện mới'); assert.equal(rows(u).length, 2); assert.deepEqual(rows(u, '#cat-ds').map(r => r.title), ['Rác thải sinh hoạt dồn ứ ở khu tôi ở']); assert.equal(u.els['#cat'].hidden, false); assert.equal(u.els['#cat-so'].text, '(1)');
  assert.equal(u.els['#bao'].hidden, false); assert.equal(u.els['#bao-loi'].text, 'Đã cất “Rác thải sinh hoạt dồn ứ ở khu tôi ở”.'); u.els['#bao-lai'].listeners.click(); await tick(); assert.equal(rows(u).length, 3); assert.equal(u.els['#cat'].hidden, true); assert.equal(u.els['#bao'].hidden, true);
  // Đã cất: mở lại hoặc xoá hẳn (hỏi một lần).
  rows(u)[1].acts[0].listeners.click(); await tick(); await u.settle(); let away = rows(u, '#cat-ds'); assert.deepEqual(away[0].acts.map(b => b.text), ['Mở lại', 'Xoá hẳn']);
  const no = ui({me: ME, local: u.disk, saved, agree: false}); await no.settle(); rows(no, '#cat-ds')[0].acts[1].listeners.click(); await tick(); assert.equal(no.asked.length, 1); assert.match(no.asked[0], /^Xoá hẳn chuyện “Rác thải sinh hoạt dồn ứ ở khu tôi ở”\? Xoá rồi không lấy lại được\.$/); assert.equal(rows(no, '#cat-ds').length, 1, 'không đồng ý thì còn nguyên');
  away[0].acts[0].listeners.click(); await tick(); await u.settle(); assert.equal(u.els['#tro-ten'].text, 'Rác thải sinh hoạt dồn ứ ở khu tôi ở'); assert.equal(rows(u).length, 3); assert.equal(u.els['#cat'].hidden, true);
  rows(u).find(r => r.here).acts[0].listeners.click(); await tick(); await u.settle(); rows(u, '#cat-ds')[0].acts[1].listeners.click(); await tick(); assert.equal(u.asked.length, 1); assert.deepEqual(u.talks('u1').talks.map(t => t.id).sort(), [A, C]); assert.equal(u.els['#cat'].hidden, true); assert.equal(u.els['#bao-lai'].hidden, true, 'xoá hẳn thì không có nút lấy lại');
  // Chuyện có hồ sơ đã gửi: cất được, không có nút xoá.
  rows(u)[1].acts[0].listeners.click(); await tick(); await u.settle(); assert.deepEqual(rows(u, '#cat-ds')[0].acts.map(b => b.text), ['Mở lại']); assert.equal(u.talks('u1').talks.find(t => t.id === C).away, true);
  // Chuyện đã mở trong hồ sơ: xem lại được, ô nhập nhường chỗ cho thẻ dẫn về hồ sơ; bấm là mở đúng ý tưởng đó.
  await rows(u)[0].pick.listeners.click(); await tick(); await u.settle(); assert.equal(u.mine().length, 6); assert.equal(u.els['#dong'].hidden, false); for (const id of ['#tro-form', '#goi-y', '#ghi']) assert.equal(u.els[id].hidden, true, id); assert.equal(u.els['#luu'].hidden, true); assert.ok(u.log().classes.has('da-mo'));
  assert.match(u.els['#dong-loi'].text, /^Chuyện này đã nằm trong hồ sơ của bạn\./); await u.send('thêm một câu'); assert.equal(u.mine().length, 6, 'viết tiếp thì ở cổng'); assert.equal(u.disk['iw-v3-luot:u1'], undefined, 'xem lại không tốn lượt');
  await u.click('#dong-mo'); const sent = JSON.parse(u.store['iw-handoff']); assert.equal(sent.id, IA); assert.equal(sent.title, STORY); assert.equal(u.ctx.location.href, '/#brainstorm');
  await u.click('#dong-moi'); assert.equal(u.els['#dong'].hidden, true); assert.equal(u.els['#tro-form'].hidden, false); assert.equal(u.els['#tro-ten'].text, 'Chuyện mới'); assert.ok(!u.log().classes.has('da-mo'));
  // Hồ sơ đã gửi: lời trên thẻ nói đúng tình trạng.
  await rows(u, '#cat-ds')[0].pick.listeners.click(); await tick(); await u.settle(); assert.match(u.els['#dong-loi'].text, /^Hồ sơ của chuyện này đã gửi đi rồi\./);
  // Đủ 40 chuyện: nói rõ, không mở thêm, không tự xoá.
  const many = {'iw-v3-chuyen:u1': JSON.stringify({talks: Array.from({length: 40}, (_, k) => mk('v3-' + String(k).padStart(8, '0'), ['chuyện ' + k])), notes: []})}, f = ui({me: ME, local: many}); await f.settle(); await f.send('chuyện thứ 41');
  assert.deepEqual(f.mine(), []); assert.match(f.texts(f.log()).at(-1), /^Bạn đang có 40 chuyện, mình chưa mở thêm được\./); assert.equal(f.talks('u1').talks.length, 40); assert.equal(f.disk['iw-v3-luot:u1'], undefined, 'không mất lượt cho câu không gửi được');
});
test('cổng mở lại đúng ý tưởng của chuyện: không tạo bản thứ hai, không ghi đè thứ đã sửa hay đã gửi; mã lạ thì bỏ', () => {
  const line = name => { const m = new RegExp('^(?:const|let|function) ' + name + '\\b.*$', 'm').exec(app); assert.ok(m, 'thiếu ' + name); return m[0]; };
  const store = {}, went = [], said = [], flags = {down: false, owns: true, reloads: 0};
  const ctx = vm.createContext({console, T: s => s, stages: STEPS, today: () => '25/12/2026', uid: () => 'moi-' + (ctx.n = (ctx.n || 0) + 1), go: r => went.push(r), notify: m => said.push(m), getChallenges: () => [{id: 'dn08'}], flags, ownsState: () => flags.owns, location: {reload: () => { flags.reloads++; }}, sessionStorage: {getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; }}});
  vm.runInContext(app.slice(app.indexOf('const fieldConfig={'), app.indexOf('\n};', app.indexOf('const fieldConfig={')) + 3) + '\nvar saves=0,state={ideas:[{id:"cu",title:"Của tôi",problem:"từ trước",stage:1}],selected:"cu"};var save=()=>{saves++};var ideaFiles=()=>[],SEND_FIELDS=["problem","solution","outcome","deliverables"];Object.defineProperty(globalThis,"account",{get:()=>flags.account||null});Object.defineProperty(globalThis,"accountsDown",{get:()=>flags.down});' + ['addIdea', 'HANDOFF_KEY', 'readHandoff', 'takeHandoff', 'canSend'].map(line).join('\n') + ';var peek=()=>({state,saves});var edit=(id,v)=>Object.assign(state.ideas.find(i=>i.id===id),v)', ctx);
  const take = raw => { if (raw !== undefined) store['iw-handoff'] = typeof raw === 'string' ? raw : JSON.stringify(raw); ctx.takeHandoff(); return plain(ctx.peek()); }, ID = 'v3-abcdefgh1234';
  // Lần đầu: tạo ý tưởng mang mã của chuyện.
  let got = take({id: ID, title: 'Sân chơi', problem: 'Không có sân chơi', stage: 0}); assert.deepEqual(got.state.ideas.map(i => i.id), [ID, 'cu']); assert.equal(got.state.selected, ID); assert.deepEqual(went, ['brainstorm']); assert.equal(said.length, 1); assert.ok(got.saves >= 1); assert.equal('iw-handoff' in store, false);
  // Người dùng sửa trong cổng và đi tới bước 3; chuyện gửi lại bản cũ hơn: chỉ mở, không đụng vào chữ nào.
  ctx.edit(ID, {title: 'Sân chơi ngõ 5', problem: 'Tôi đã viết lại', outcome: 'Có chỗ chơi', stage: 2, mtime: 77});
  got = take({id: ID, title: 'Sân chơi', problem: 'Không có sân chơi', evidence: 'lời từ cuộc trò chuyện', stage: 1}); const kept = got.state.ideas.find(i => i.id === ID);
  assert.equal(got.state.ideas.length, 2, 'không có bản thứ hai'); assert.equal(kept.title, 'Sân chơi ngõ 5'); assert.equal(kept.problem, 'Tôi đã viết lại'); assert.equal(kept.outcome, 'Có chỗ chơi'); assert.equal(kept.evidence, undefined); assert.equal(kept.stage, 2); assert.equal(kept.mtime, 77, 'không đổi cả dấu thời gian');
  assert.equal(went.at(-1), 'plan', 'mở ở bước ý tưởng đang đứng'); assert.equal(said.length, 1, 'không báo "đã lưu" vì không lưu gì mới'); assert.equal(got.state.selected, ID); assert.equal('iw-handoff' in store, false);
  // Đã gửi rồi cũng vậy.
  ctx.edit(ID, {submitted: '25/12/2026', submission: {version: 1}, stage: 3}); got = take({id: ID, title: 'Khác hẳn', deliverables: 'x', stage: 0}); const done = got.state.ideas.find(i => i.id === ID);
  assert.equal(done.title, 'Sân chơi ngõ 5'); assert.equal(done.submitted, '25/12/2026'); assert.deepEqual(done.submission, {version: 1}); assert.equal(done.deliverables, undefined); assert.equal(went.at(-1), 'production'); assert.equal(got.state.ideas.length, 2);
  // Máy chủ tài khoản chưa trả lời, hoặc tab đang giữ dữ liệu của người khác: như trước, chưa làm gì.
  flags.down = true; const raw = JSON.stringify({id: 'v3-zzzzzzzz9999', title: 'Chờ'}); assert.equal(take(raw).state.ideas.length, 2); assert.equal(store['iw-handoff'], raw); flags.down = false; flags.owns = false; assert.equal(take().state.ideas.length, 2); assert.equal(flags.reloads, 1); flags.owns = true;
  got = take(); assert.deepEqual(got.state.ideas.map(i => i.id), ['v3-zzzzzzzz9999', ID, 'cu']);
  // Mã không đúng dạng: coi như không có mã, tạo ý tưởng mới với mã của cổng; không bao giờ trỏ được vào ý tưởng có sẵn bằng mã lạ.
  for (const id of ['cu', 'v3-ngan', 'V3-ABCDEFGH1234', 'v3-abcdefgh1234 ', 5, null, ['v3-abcdefgh1234'], {}, 'v3-' + 'a'.repeat(33), '__proto__']) { const before = ctx.peek().state.ideas.length, s = take({id, title: 'Mã lạ', problem: 'p'}); assert.equal(s.state.ideas.length, before + 1, String(id)); assert.match(s.state.ideas[0].id, /^moi-/, String(id)); }
  assert.equal(ctx.peek().state.ideas.find(i => i.id === 'cu').problem, 'từ trước');
  assert.match(app, /HANDOFF_ID=\/\^v3-\[a-z0-9\]\{8,32\}\$\//);
});

/* ---------- Sau lượt rà soát các chuyện và lượt hỏi ---------- */
const IDEA = [STORY, 'Ngõ 5', 'Trẻ nhỏ', 'Hằng ngày', 'Chưa', 'Mượn sân trường'];
test('lượt cuối cùng: đang trả lời thì thẻ nghỉ chưa hiện và chưa bấm được; trả lời xong, mở hồ sơ mang theo cả câu vừa nói', async () => {
  const u = ui({me: ME, local: {'iw-v3-luot:u1': JSON.stringify({start: Date.now(), used: 12, paid: 0})}}); await u.settle();
  for (const t of [...IDEA, 'Đi tiếp với mình']) await u.send(t); assert.equal(u.els['#nghi'].hidden, true);
  u.els['#tro-o'].value = 'Tôi thấy tận mắt'; u.els['#tro-form'].listeners.submit({preventDefault() {}});
  assert.equal(JSON.parse(u.disk['iw-v3-luot:u1']).used, 20); assert.equal(u.els['#nghi'].hidden, true, 'lượt đang dở: thẻ nghỉ chưa hiện'); assert.equal(u.els['#tro-form'].hidden, false);
  for (const id of ['#nghi-viet', '#dong-mo', '#luu']) u.els[id].listeners.click(); // bấm ngay trong lúc trợ lý đang trả lời
  await u.settle(); assert.equal('iw-handoff' in u.store, false, 'đang trả lời thì chưa nút nào chuyển sang cổng'); assert.equal(u.ctx.location.href, ''); assert.equal(u.els['#nghi'].hidden, false); assert.equal(u.els['#tro-form'].hidden, true);
  await u.click('#nghi-viet'); const sent = JSON.parse(u.store['iw-handoff']); assert.equal(sent.evidence, 'Tôi thấy tận mắt', 'câu trả lời cuối không bị rơi'); assert.equal(sent.stage, 1); assert.equal(u.ctx.location.href, '/#research'); assert.equal(u.talks('u1').talks[0].ideaId, sent.id);
  assert.match(page, /ready\(false\); \/\/ bận trước khi vẽ lại/); assert.match(html, /id="luu" hidden>Dừng ở đây, viết tiếp trong hồ sơ</, 'nút dừng nói rõ viết tiếp ở đâu');
});
test('máy không lưu được: trang nói rõ một dòng và không câu nào bảo là đã lưu; lưu lại được thì dòng đó mất', async () => {
  const S = mod(storeJs, 'V3Store'), L = mod(luotJs, 'V3Allowance'), d = {}, box = {full: true, getItem: k => d[k] ?? null, setItem(k, v) { if (this.full) throw new Error('đầy'); d[k] = String(v); }};
  const s = S.open(box, 'u1'); assert.equal(s.ok(), true, 'chưa ghi gì thì chưa có gì sai'); const t = s.start('Chuyện một', 1); assert.equal(s.ok(), false); assert.equal(s.addNote('ý'), true); assert.equal(s.say(t.id, 'lời hai', 2), true); assert.deepEqual(Object.keys(d), []);
  assert.equal(s.list().length, 1, 'trong lúc trang còn mở thì vẫn giữ'); assert.equal(s.get(t.id).said.length, 2); box.full = false; s.leg(t.id, 1); assert.equal(s.ok(), true); assert.deepEqual(JSON.parse(d['iw-v3-chuyen:u1']).talks[0].said, ['Chuyện một', 'lời hai'], 'ghi lại được thì ghi đủ'); assert.deepEqual(JSON.parse(d['iw-v3-chuyen:u1']).notes, ['ý']);
  box.full = true; const a = L.open(box, 'u1'); assert.equal(a.ok(), true); a.spend(5); assert.equal(a.ok(), false); assert.equal(a.look(6).left, 19); box.full = false; a.spend(7); assert.equal(a.ok(), true); assert.equal(JSON.parse(d['iw-v3-luot:u1']).used, 2);
  assert.equal(S.open(disk(), undefined).ok(), false, 'không có mã tài khoản thì không lưu được gì');
  // Trên trang.
  const u = ui({me: ME, lockDisk: true, local: {'iw-v3-luot:u1': JSON.stringify({start: Date.now(), used: 16, paid: 0})}}); await u.settle(); assert.equal(u.els['#chua-luu'].hidden, true);
  await u.send(STORY); assert.equal(u.els['#chua-luu'].hidden, false); assert.match(html, /id="chua-luu" role="status" hidden>Máy này chưa lưu được chuyện của bạn, đóng trang là mất\./);
  assert.ok(u.texts(u.log()).includes('Mình sắp hết lượt giúp.')); assert.ok(!u.texts(u.log()).some(t => /đã lưu/.test(t)), 'không bảo là đã lưu');
  await u.click('#ghi'); u.els['#ghi-o'].value = 'Ý khác'; u.els['#ghi-form'].listeners.submit({preventDefault() {}}); await u.settle();
  assert.ok(!u.texts(u.log()).some(t => t.startsWith('Ghi rồi'))); assert.equal(u.texts(u.log()).at(-1), 'Mình nhớ ý này trong lúc trang còn mở, nhưng máy này chưa lưu được. Mình quay lại chuyện “' + STORY + '” nhé.'); assert.equal(u.els['#de-danh'].children.length, 1);
  assert.equal(u.disk['iw-v3-chuyen:u1'], undefined); u.flags.lockDisk = false; await u.send('Ngõ 5'); assert.equal(u.els['#chua-luu'].hidden, true); assert.deepEqual(u.talks('u1').talks[0].said, [STORY, 'Ngõ 5']); assert.deepEqual(u.talks('u1').notes, ['Ý khác']);
  const none = ui({me: {name: 'Không mã'}}); await none.settle(); await none.send(STORY); assert.equal(none.els['#chua-luu'].hidden, false);
});
test('hai tab cùng tài khoản: tab này không ghi đè chuyện, ý và lượt của tab kia; thanh bên và số lượt được làm mới', async () => {
  const S = mod(storeJs, 'V3Store'), L = mod(luotJs, 'V3Allowance'), box = disk(), a = S.open(box, 'u1'), b = S.open(box, 'u1');
  const ta = a.start('Chuyện ở tab một', 1), tb = b.start('Chuyện ở tab hai', 2); a.addNote('ý tab một'); b.addNote('ý tab hai'); a.say(ta.id, 'nói tiếp', 3); b.putAway(tb.id, true);
  const both = S.open(box, 'u1'); assert.deepEqual(both.list().map(t => t.said), [['Chuyện ở tab một', 'nói tiếp']]); assert.deepEqual(both.away().map(t => t.title), ['Chuyện ở tab hai']); assert.deepEqual(both.notes(), ['ý tab hai', 'ý tab một']);
  assert.equal(a.away().length, 0, 'chưa đọc lại thì chưa thấy'); a.refresh(); assert.equal(a.away().length, 1); assert.equal(a.say(tb.id, 'tab một nói vào chuyện của tab hai', 4), true); assert.equal(S.open(box, 'u1').get(tb.id).said.length, 2);
  const x = L.open(box, 'u1'), y = L.open(box, 'u1'); x.spend(10); y.spend(11); x.spend(12); y.topUp(0); assert.deepEqual(plain(x.look(13)), {left: 47, free: 17, paid: 30, back: 10 + 5 * 3600e3, low: false}); assert.deepEqual(plain(y.look(13)), plain(x.look(13)));
  // Trên trang: hai tab dùng chung một kho.
  const shared = {}, one = ui({me: ME, share: shared}), two = ui({me: ME, share: shared}); await one.settle(); await two.settle();
  await one.send(STORY); await two.send('Rác thải sinh hoạt dồn ứ ở khu tôi ở'); assert.equal(one.talks('u1').talks.length, 2, 'cả hai chuyện đều còn'); assert.equal(JSON.parse(shared['iw-v3-luot:u1']).used, 2);
  assert.equal(rows(one).length, 1); assert.equal(typeof one.win.storage, 'function'); one.win.storage({key: 'iw-v3-chuyen:u1'}); one.win.storage({key: 'iw-v3-luot:u1'});
  assert.deepEqual(rows(one).map(r => [r.title, r.here]), [['Rác thải sinh hoạt dồn ứ ở khu tôi ở', false], [STORY, true]]); assert.match(one.els['#ben-luot'].text, /^Còn 18 lượt/); assert.deepEqual(one.mine(), [STORY], 'chuyện đang mở không bị đụng tới');
  one.win.storage({key: 'khoa-khac'}); one.win.storage({key: null}); assert.equal(rows(one).length, 2);
  // Tab kia nói thêm vào chính chuyện đang mở ở đây: dựng lại; tab kia xoá nó: về chuyện mới.
  const id = one.store['iw-v3-dang'], s2 = S.open({getItem: k => shared[k] ?? null, setItem: (k, v) => { shared[k] = v; }}, 'u1'); s2.say(id, 'Ngõ 5', Date.now()); one.win.storage({key: 'iw-v3-chuyen:u1'}); await one.settle(); assert.deepEqual(one.mine(), [STORY, 'Ngõ 5']);
  s2.putAway(id, true); s2.remove(id, false); one.win.storage({key: 'iw-v3-chuyen:u1'}); await one.settle(); assert.equal(one.els['#tro-ten'].text, 'Chuyện mới'); assert.deepEqual(one.mine(), []); assert.equal(rows(one).length, 1);
});
test('tài khoản xem thử: chuyện, ý và lượt nằm trong kho riêng của tab; tab mới bắt đầu trống với đủ lượt', async () => {
  const demo = {id: 'd', name: 'Khách', demo: true}, d = ui({me: demo}); await d.settle(); await d.send(STORY); await d.click('#ghi'); d.els['#ghi-o'].value = 'Ý của người trình bày trước'; d.els['#ghi-form'].listeners.submit({preventDefault() {}}); await d.settle();
  assert.deepEqual(Object.keys(d.disk), [], 'không ghi gì vào kho dùng chung của máy'); assert.deepEqual(Object.keys(d.store).sort(), ['iw-v3-chuyen:d', 'iw-v3-dang', 'iw-v3-luot:d']); assert.equal(JSON.parse(d.store['iw-v3-luot:d']).used, 1); assert.equal(d.els['#chua-luu'].hidden, true);
  const same = ui({me: demo, kept: d.store}); await same.settle(); assert.deepEqual(same.mine(), [STORY], 'tải lại trong cùng tab thì còn'); assert.equal(same.els['#de-danh'].children.length, 1);
  const next = ui({me: demo, local: d.disk}); await next.settle(); assert.deepEqual(rows(next), []); assert.equal(next.els['#de-danh'].children.length, 0); assert.equal(next.els['#ben-luot'].text, 'Còn 20 lượt'); assert.deepEqual(next.mine(), []);
  assert.equal(typeof d.win.storage, 'function'); d.win.storage({key: 'iw-v3-chuyen:d'}); assert.equal(rows(d).length, 1, 'tin từ tab khác không áp vào tài khoản xem thử');
  const real = ui({me: ME}); await real.settle(); await real.send(STORY); assert.deepEqual(Object.keys(real.disk).sort(), ['iw-v3-chuyen:u1', 'iw-v3-luot:u1'], 'tài khoản thường vẫn lưu lâu dài trên máy'); assert.deepEqual(Object.keys(real.store), ['iw-v3-dang']);
});
test('chuyển sang cổng không thành: chuyện vẫn mở và nói rõ; tài khoản đã đổi thì tải lại chứ không chuyển; mất mạng lúc hỏi lại thì vẫn đi', async () => {
  const button = (x, text) => x.made.filter(n => n.tag === 'button' && n.text === text).at(-1);
  // Trình duyệt chặn kho tạm.
  let u = ui({me: ME, blockHandoff: true}); await u.settle(); for (const t of IDEA) await u.send(t); let keep = button(u, 'Mở bản nháp để viết tiếp'); await keep.listeners.click(); await tick();
  assert.equal('iw-handoff' in u.store, false); assert.equal(u.ctx.location.href, ''); assert.equal(keep.disabled, false); assert.equal(u.talks('u1').talks[0].ideaId, '', 'chưa chuyển được thì chưa ghi mã ý tưởng'); assert.match(u.texts(u.log()).at(-1), /^Trình duyệt đang chặn lưu tạm nên chưa mở được hồ sơ\. Chuyện này vẫn mở, bạn kể tiếp được/);
  assert.equal(u.els['#dong'].hidden, true); assert.deepEqual(rows(u).map(r => r.status), ['Đang kể']); await u.send('Đi tiếp với mình'); assert.equal(u.mine().length, 7, 'kể tiếp được');
  u.flags.blockHandoff = false; await u.click('#luu'); const sent = JSON.parse(u.store['iw-handoff']); assert.equal(u.talks('u1').talks[0].ideaId, sent.id); assert.equal(u.ctx.location.href, '/#research');
  // Tab đã bị đăng nhập sang tài khoản khác, hoặc đã đăng xuất.
  for (const now of [{id: 'u2', name: 'An'}, null, {name: 'Không mã'}]) {
    u = ui({me: ME}); await u.settle(); for (const t of IDEA) await u.send(t); u.setMe(now); keep = button(u, 'Mở bản nháp để viết tiếp'); await keep.listeners.click(); await tick();
    assert.equal('iw-handoff' in u.store, false, JSON.stringify(now)); assert.equal(u.ctx.location.href, ''); assert.equal(u.flags.reloads, 1); assert.equal(u.talks('u1').talks[0].ideaId, '');
  }
  // Không hỏi lại được (mất mạng): vẫn chuyển, cổng tự kiểm lần nữa.
  u = ui({me: ME}); await u.settle(); for (const t of IDEA) await u.send(t); u.flags.meOffline = true; await button(u, 'Mở bản nháp để viết tiếp').listeners.click(); await tick(); assert.equal(JSON.parse(u.store['iw-handoff']).title.length > 0, true); assert.equal(u.flags.reloads, 0);
  assert.match(app, /if\(!ownsState\(\)\)\{location\.reload\(\);return\}/);
  // Bấm hai nút liền nhau: chỉ một lần chuyển.
  u = ui({me: ME}); await u.settle(); for (const t of [...IDEA, 'Đi tiếp với mình', 'a']) await u.send(t); const calls = () => u.sent.filter(x => x.call === 'GET /api/me').length, before = calls(); u.els['#luu'].listeners.click(); button(u, 'Mở bản nháp để viết tiếp').listeners.click(); await tick(); assert.equal(calls(), before + 1);
});
test('chưa tra được hồ sơ nào đã gửi thì chuyện đã có hồ sơ chưa xoá được; quay lại tab thì tra lại', async () => {
  const mk = (id, title, more = {}) => ({id, title, said: [title], at: 0, made: 1, touched: 1, away: true, ideaId: '', ...more}), I = 'v3-dddddddd4444';
  const local = {'iw-v3-chuyen:u1': JSON.stringify({talks: [mk('v3-aaaaaaaa1111', 'Đã có hồ sơ', {ideaId: I, touched: 2}), mk('v3-bbbbbbbb2222', 'Chưa có hồ sơ')], notes: []})};
  const u = ui({me: ME, local, saved: 'offline'}); await u.settle(); assert.deepEqual(rows(u, '#cat-ds').map(r => [r.title, r.acts.map(b => b.text)]), [['Đã có hồ sơ', ['Mở lại']], ['Chưa có hồ sơ', ['Mở lại', 'Xoá hẳn']]]);
  const S = mod(storeJs, 'V3Store'); assert.match(page, /talks\.remove\(t\.id, !!t\.ideaId && \(!sentKnown \|\| sent\.has\(t\.ideaId\)\)\)/, 'lúc xoá cũng kiểm lại');
  // Có mạng lại, người dùng quay lại tab: hồ sơ chưa gửi thì xoá được.
  u.flags.saved = [200, {rev: 2, state: {ideas: [{id: I, title: 'x'}]}}]; assert.equal(typeof u.doc.visibilitychange, 'function'); await u.doc.visibilitychange(); await u.settle(); assert.deepEqual(rows(u, '#cat-ds')[0].acts.map(b => b.text), ['Mở lại', 'Xoá hẳn']); assert.equal(rows(u, '#cat-ds')[0].status, 'Đã mở trong hồ sơ');
  u.flags.saved = [200, {rev: 3, state: {ideas: [{id: I, title: 'x', submitted: '25/12/2026'}]}}]; await u.doc.visibilitychange(); await u.settle(); assert.deepEqual(rows(u, '#cat-ds')[0].acts.map(b => b.text), ['Mở lại']); assert.equal(rows(u, '#cat-ds')[0].status, 'Đã gửi');
  u.ctx.document.visibilityState = 'hidden'; const calls = u.sent.length; await u.doc.visibilitychange(); assert.equal(u.sent.length, calls, 'tab đang ẩn thì không tra');
});
test('thêm lượt chỉ nhận đúng ba mức; dòng chỉ có ký tự lạ không tốn lượt; bấm ý để dành lúc đã đủ 40 chuyện thì nói rõ', async () => {
  const L = mod(luotJs, 'V3Allowance'), a = L.open(disk(), 'u1');
  for (const k of ['length', 'constructor', '__proto__', '0', 1.5, -1, 3, null, undefined, NaN, Infinity, [0], {}]) { assert.equal(a.topUp(k), 0, String(k)); assert.deepEqual(plain(a.look(1)), {left: 20, free: 20, paid: 0, back: 0, low: false}, String(k)); }
  assert.equal(a.topUp(2), 200); assert.equal(a.look(1).paid, 200);
  const u = ui({me: ME}); await u.settle(); for (const junk of ['\u0000\u0007', '   ', '\u001f \u007f']) await u.send(junk); assert.deepEqual(u.mine(), []); assert.deepEqual(Object.keys(u.disk), [], 'không tốn lượt, không thành chuyện');
  await u.send('a\u0000b'); assert.deepEqual(u.mine(), ['a b']); assert.equal(JSON.parse(u.disk['iw-v3-luot:u1']).used, 1);
  const mk = k => ({id: 'v3-' + String(k).padStart(8, '0'), title: 'chuyện ' + k, said: ['chuyện ' + k], at: 0, made: 1, touched: 1, away: false, ideaId: ''});
  const f = ui({me: ME, local: {'iw-v3-chuyen:u1': JSON.stringify({talks: Array.from({length: 40}, (_, k) => mk(k)), notes: ['Ý để dành']})}}); await f.settle();
  await f.els['#de-danh'].children[0].children[0].listeners.click(); await f.settle(); assert.match(f.texts(f.log()).at(-1), /^Bạn đang có 40 chuyện, mình chưa mở thêm được\./); assert.deepEqual(f.talks('u1').notes, ['Ý để dành'], 'ý vẫn nằm đó'); assert.equal(f.disk['iw-v3-luot:u1'], undefined);
});
test('màn trò chuyện cho người dùng bàn phím và trình đọc màn hình: vùng chính, ngăn kéo che phần sau, dựng lại không đọc lại, vẽ lại không mất thực đơn đang mở', async () => {
  assert.match(html, /<main class="tro" id="tro" aria-labelledby="tro-ten">/); assert.equal(html.match(/<main\b/g).length, 2, 'hai vùng chính, mỗi lúc chỉ một vùng hiện'); assert.match(html, /<div class="ung" id="ung" hidden>/);
  assert.doesNotMatch(html, /phiên đăng nhập/); assert.match(html, /id="cho" role="status" hidden>Đang xem bạn đã đăng nhập chưa…</);
  assert.match(html, /name="viewport" content="width=device-width, initial-scale=1"/, 'trang giới thiệu giữ nguyên cách co theo bàn phím'); assert.match(page, /visualViewport\.addEventListener\('resize', fit\)/); assert.match(css, /\.ung\{[^}]*height:var\(--cao,100dvh\)/);
  const u = ui({me: ME}); await u.settle(); await u.send(STORY); await u.click('#moi'); await u.send('Rác thải sinh hoạt dồn ứ ở khu tôi ở');
  // Ngăn kéo và tờ thêm lượt: phần phía sau không bấm, không đọc được.
  await u.click('#mo-ben'); assert.equal(u.els['#tro'].inert, true); assert.equal(u.els['#ben'].inert, false); assert.equal(u.els['#man'].hidden, false); await u.click('#man'); assert.equal(u.els['#tro'].inert, false); assert.equal(u.els['#man'].hidden, true);
  await u.click('#luot'); assert.equal(u.els['#tro'].inert, true); assert.equal(u.els['#ben'].inert, true); let focused = ''; u.els['#tro-o'].focus = () => { focused = 'tro-o'; }; u.els['#nghi'].hidden = true; u.els['#luot'].focus = () => { focused = 'luot'; };
  await u.click('#to-dong'); assert.equal(u.els['#tro'].inert, false); assert.equal(u.els['#ben'].inert, false); assert.equal(focused, 'luot', 'con trỏ về nút đã mở tờ');
  // Dựng lại một chuyện: vùng đọc tự động tắt trong lúc dựng.
  const live = []; u.els['#loi-khung'].setAttribute = (k, v) => { if (k === 'aria-live') live.push(v); }; await rows(u)[1].pick.listeners.click(); await u.settle(); assert.deepEqual(live, ['off', 'polite']);
  // Vẽ lại thanh bên (ví dụ sau một câu trả lời): thực đơn đang mở vẫn mở, con trỏ vẫn ở nút đó.
  const second = rows(u)[1]; await u.els['#ds'].children[1].children[1].listeners.click(); assert.equal(u.els['#ds'].children[1].children[2].hidden, false); u.ctx.document.activeElement = u.els['#ds'].children[1].children[1];
  await u.send('Ngõ 5'); const moved = u.els['#ds'].children.find(li => li.children[0].children[0].text === second.title); assert.equal(moved.children[2].hidden, false, 'thực đơn còn mở sau khi vẽ lại'); assert.equal(moved.children[1].attrs['aria-expanded'], 'true');
  assert.match(page, /if \(w\.focus\) p\[w\.focus\]\.focus\(\{preventScroll: true\}\)/);
});
