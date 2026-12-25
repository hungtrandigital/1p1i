/* Nộp hồ sơ có sẵn và tài liệu đính kèm (bản minh họa: chỉ tên và dung lượng tệp, không có nội dung). Chạy: node --test tests/direct-submit.test.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const {createServer} = require('../server/server.js');
const read = f => fs.readFileSync(path.join(__dirname, '../dist', f), 'utf8'), app = read('app.js');
const MB = 1024 * 1024, long = 'Nội dung đủ dài để hợp lệ';

/* ---------- Cổng: các hàm của app.js chạy với phần còn lại của trang được thay bằng hàm giả ---------- */
const line = name => { const m = new RegExp('^(?:const|let|function) ' + name + '\\b.*$', 'm').exec(app); assert.ok(m, 'thiếu ' + name); return m[0]; };
const LOGIC = ['xpInfo', 'FILE_TYPES', 'FILE_JUNK', 'ideaFiles', 'pickFiles', 'canSend', 'fileSize', 'fileWhy', 'filesList', 'filesBox', 'freshDirect', 'direct', 'clearDirect', 'filesNow', 'setFiles', 'showFiles', 'addFiles', 'dropFile', 'maySend', 'PHONE_RE', 'cleanPhone', 'hasPhone', 'phoneThen', 'needPhone', 'phoneConfirm', 'closeModal', 'sendIdea', 'sendDirect', 'fieldConfig'];
function portal({account = {id: 'u1'}, demo = '', route = 'submit', ideas = [], contact = {phone: '0912345678', confirmedAt: '2026-12-25T00:00:00.000Z'}} = {}) {
  const said = [], went = [], els = {}, el = id => els[id] ??= {id, textContent: '', innerHTML: '', hidden: true, focused: 0, disabled: false, focus() { this.focused++; }, querySelector: () => els.send ??= {disabled: false}};
  const start = app.indexOf('const fieldConfig={'), fields = app.slice(start, app.indexOf('\n};', start) + 3);
  const page = vm.createContext({console, said, went, T: (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), LOCALE: 'vi-VN', fmt: n => Number(n).toLocaleString('vi-VN'), escapeHTML: s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'),
    today: () => '24/12/2026', uid: () => 'moi-1', notify: m => said.push(m), go: r => went.push(r), requireAccount: () => !!account || (went.push('login'), false), demoNote: () => demo, $: s => el(s), document: {activeElement: null}});
  vm.runInContext(`var account=${JSON.stringify(account)},previousFocus=null,route=${JSON.stringify(route)},saves=0,state={ideas:${JSON.stringify(ideas)},selected:${JSON.stringify(ideas[0]?.id ?? null)},notifs:[],profile:{name:'Lam'},contact:${JSON.stringify(contact)}};var phoneAsked=0,phoneModal=()=>{phoneAsked++};
    var save=()=>{saves++},touch=i=>{i.mtime=1},getIdea=()=>state.ideas.find(x=>x.id===state.selected);` + fields + '\n' + LOGIC.filter(n => n !== 'fieldConfig').map(line).join('\n') + '\n;var peek=()=>({direct,state,saves})', page);
  return {page, said, went, els, run: js => vm.runInContext(js, page), get direct() { return vm.runInContext('direct', page); }, get state() { return vm.runInContext('state', page); }, get saves() { return vm.runInContext('saves', page); }};
}
const plain = v => JSON.parse(JSON.stringify(v));

test('chọn tệp: chỉ ghi tên và dung lượng, từ chối sai loại, rỗng, quá 20 MB, trùng và quá 5 tệp', () => {
  const p = portal(), pick = (have, picked) => plain(p.page.pickFiles(have, picked));
  const secret = {name: ' Đề án.PDF ', size: 1200, type: 'application/pdf', text: () => 'nội dung', arrayBuffer: () => new ArrayBuffer(4)};
  assert.deepEqual(pick([], [secret]), {files: [{name: 'Đề án.PDF', size: 1200}], refused: []});
  const r = pick([{name: 'a.pdf', size: 5}], [{name: 'a.pdf', size: 5}, {name: 'a.pdf', size: 6}, {name: 'virus.exe', size: 9}, {name: 'khong-duoi', size: 9}, {name: 'rong.docx', size: 0}, {name: 'to.pptx', size: 20 * MB + 1}, {name: 'vua.xlsx', size: 20 * MB}, {name: 'anh.JPeG', size: 3}]);
  assert.deepEqual(r.files.map(f => f.name), ['a.pdf', 'a.pdf', 'vua.xlsx', 'anh.JPeG']);
  assert.deepEqual(r.refused, [{name: 'a.pdf', why: 'same'}, {name: 'virus.exe', why: 'type'}, {name: 'khong-duoi', why: 'type'}, {name: 'rong.docx', why: 'empty'}, {name: 'to.pptx', why: 'size'}]);
  const six = pick([], [1, 2, 3, 4, 5, 6].map(n => ({name: n + '.png', size: n})));
  assert.equal(six.files.length, 5); assert.deepEqual(six.refused, [{name: '6.png', why: 'count'}]);
  assert.equal(pick([], [{name: 'a\u202eb\u0007.pdf', size: 1}]).files[0].name, 'ab.pdf', 'bỏ ký tự điều khiển và ký tự ép chiều chữ');
  assert.equal(pick([], [{name: '\u200ea\u200f\u061cb\u2028c\u2029d\u200b\u200c\u200d\u2060\ufeffe\u0080\u009f.pdf', size: 1}]).files[0].name, 'abcde.pdf', 'bỏ dấu chiều chữ, dấu xuống dòng, ký tự vô hình và ký tự điều khiển C1');
  assert.deepEqual(pick([], [{name: 'le.pdf', size: 1.5}, {name: 'chu.pdf', size: 'abc'}, {name: 'am.pdf', size: -4}]), {files: [], refused: [{name: 'le.pdf', why: 'empty'}, {name: 'chu.pdf', why: 'empty'}, {name: 'am.pdf', why: 'empty'}]}, 'dung lượng phải là số nguyên dương');
  assert.deepEqual(plain(p.run('ideaFiles')({files: [null, 'a.pdf', [1], {name: ' a\u200f.pdf ', size: 7, id: 'thua'}, {name: 'b.pdf', size: 1.5}, {name: 'c.pdf', size: 20 * MB + 1}, {name: 'd.pdf', size: -1}, {name: '\u200b', size: 3}, {name: 5, size: 2 ** 60}, {name: '6.pdf', size: 6}, {name: '7.pdf', size: 7}]})), [{name: 'a.pdf', size: 7}, {name: 'b.pdf', size: 0}, {name: 'c.pdf', size: 0}, {name: 'd.pdf', size: 0}, {name: '5', size: 0}], 'danh sách đã lưu cũng được làm sạch như ở trang quản trị');
  assert.deepEqual(Object.keys(plain(p.run('fileWhy()'))).sort(), ['count', 'empty', 'same', 'size', 'type']);
});
test('trang không đọc nội dung tệp và không gọi máy chủ để gửi tệp', () => {
  assert.ok(!/FileReader|arrayBuffer|\.stream\(|FormData\([^e]|\/api\/files|\/files/.test(app));
  assert.match(line('filesBox'), /Bản minh họa: trang chỉ ghi tên và dung lượng tệp\. Tài liệu chưa được tải lên và chưa gửi tới ban tổ chức\./);
  assert.ok(!/name="/.test(line('filesBox')), 'ô chọn tệp không có name nên không vào FormData của biểu mẫu');
});
test('điều kiện gửi: luôn cần tên; rồi có tài liệu, hoặc đủ bốn mục như trước', () => {
  const {page} = portal(), four = {problem: 'P', solution: 'S', outcome: 'O', deliverables: 'D'}, files = [{name: 'a.pdf', size: 1}];
  assert.equal(page.canSend({title: 'T', ...four}), true); assert.equal(page.canSend({title: 'T', files}), true);
  assert.equal(page.canSend({title: ' ', files, ...four}), false); assert.equal(page.canSend({files}), false);
  assert.equal(page.canSend({title: 'T', ...four, outcome: '  '}), false); assert.equal(page.canSend({title: 'T', files: []}), false);
  assert.equal(page.canSend({title: 'T', files: [null, {size: 3}, {name: ''}]}), false, 'mục hỏng không tính là tài liệu');
});
test('gửi từ bước 4: cần tài khoản, tài khoản xem thử không gửi được, thiếu nội dung thì báo', () => {
  const draft = {id: 'i1', title: 'T', stage: 3};
  let p = portal({account: null, route: 'production', ideas: [draft]}); assert.equal(p.run('maySend(getIdea())'), false); assert.deepEqual(p.went, ['login']); assert.deepEqual(p.said, []);
  p = portal({demo: 'Tài khoản xem thử chỉ để xem', route: 'production', ideas: [{...draft, files: [{name: 'a.pdf', size: 1}]}]}); assert.equal(p.run('maySend(getIdea())'), false); assert.deepEqual(p.said, ['Tài khoản xem thử chỉ để xem']);
  p = portal({route: 'production', ideas: [draft]}); assert.equal(p.run('maySend(getIdea())'), false); assert.match(p.said[0], /^Cần có tên; rồi đính kèm tài liệu, hoặc bổ sung/); assert.equal(p.state.ideas[0].submitted, undefined);
});
test('gửi hồ sơ có tài liệu: bản gửi kèm danh sách tên và dung lượng, thông báo không nói tài liệu đã tới nơi', () => {
  const p = portal({route: 'production', ideas: [{id: 'i1', title: 'T', links: 'https://vi-du.example', files: [{name: 'a.pdf', size: 1200, id: 'thua', data: 'thừa'}], stage: 1}]});
  assert.equal(p.run('maySend(getIdea())'), true); p.run('sendIdea(getIdea())');
  const i = plain(p.state.ideas[0]);
  assert.equal(i.submitted, '24/12/2026'); assert.equal(i.stage, 3); assert.equal(i.submission.version, 1); assert.deepEqual(i.submission.author, {name: 'Lam', phone: '0912345678'});
  assert.deepEqual(i.submission.data.files, [{name: 'a.pdf', size: 1200}]); assert.equal(i.submission.data.title, 'T'); assert.equal(i.submission.data.links, 'https://vi-du.example'); assert.equal(i.submission.data.problem, '');
  assert.deepEqual(p.went, ['records']); assert.equal(p.saves, 1); assert.equal(p.said.length, 1);
  assert.match(p.said[0], /^Đã gửi hồ sơ, bạn nhận 100 XP\. Bản minh họa: tài liệu đính kèm chưa được tải lên\.$/);
  p.run('sendIdea(getIdea())'); assert.equal(p.state.ideas[0].submission.version, 2); assert.match(p.said[1], /^Đã cập nhật hồ sơ chờ thẩm định\. Bản minh họa/);
});
test('gửi hồ sơ soạn đủ bốn mục như trước: bản gửi không có mục files, thông báo như cũ', () => {
  const p = portal({route: 'production', ideas: [{id: 'i1', title: 'T', problem: 'P', solution: 'S', outcome: 'O', deliverables: 'D', stage: 3}]});
  assert.equal(p.run('maySend(getIdea())'), true); p.run('sendIdea(getIdea())');
  assert.equal('files' in p.state.ideas[0].submission.data, false); assert.deepEqual(p.said, ['Đã gửi hồ sơ, bạn nhận 100 XP']);
  assert.deepEqual(Object.keys(plain(p.state.ideas[0].submission.data)), ['title', 'challenge', 'type', 'problem', 'solution', 'users', 'assumptions', 'evidence', 'risks', 'outcome', 'milestones', 'resources', 'deliverables', 'tests', 'links']);
});
test('màn nộp hồ sơ có sẵn: thiếu tên hoặc thiếu tài liệu thì báo tại chỗ, chưa tạo gì', () => {
  const p = portal(), form = {querySelector: () => p.els.send ??= {disabled: false}};
  p.page.form = form; p.run('sendDirect(form)');
  assert.equal(p.els['#direct-error'].textContent, 'Hãy nhập tên sáng kiến.'); assert.equal(p.els['#direct-error'].hidden, false); assert.equal(p.els['#direct-title'].focused, 1);
  p.run('direct.title="  Lò sấy nông sản  "'); p.run('sendDirect(form)');
  assert.equal(p.els['#direct-error'].textContent, 'Hãy đính kèm ít nhất một tài liệu.'); assert.equal(p.els['#f-files'].focused, 1);
  assert.equal(p.state.ideas.length, 0); assert.equal(p.saves, 0); assert.deepEqual(p.went, []);
});
test('màn nộp hồ sơ có sẵn: chưa đăng nhập thì đi đăng nhập và giữ nội dung đang nhập; đăng nhập rồi thì gửi một lần', () => {
  const fill = p => { p.page.form = {querySelector: () => p.els.send ??= {disabled: false}}; p.run('direct.title=" Lò sấy nông sản ";direct.challenge="na1";direct.links=" https://vi-du.example ";addFiles([{name:"de-an.pdf",size:2048},{name:"x.exe",size:1}])'); };
  let p = portal({account: null}); fill(p); p.run('sendDirect(form)');
  assert.deepEqual(p.went, ['login']); assert.equal(p.state.ideas.length, 0); assert.equal(p.direct.title, ' Lò sấy nông sản '); assert.deepEqual(plain(p.direct.files), [{name: 'de-an.pdf', size: 2048}]);
  p = portal({demo: 'Tài khoản xem thử chỉ để xem'}); fill(p); p.run('sendDirect(form)'); assert.equal(p.state.ideas.length, 0); assert.deepEqual(p.said, ['Tài khoản xem thử chỉ để xem']);
  p = portal(); fill(p);
  p.run('state.ideas=[{id:"cu",title:"Nháp cũ",stage:1}]'); // đã có 125 XP từ một ý tưởng khác
  assert.match(p.els['#files-status'].textContent, /^Đã thêm 1 tệp vào danh sách\. Chưa thêm “x\.exe”: không thuộc loại tệp được nhận\.$/); assert.match(p.els['#files-list'].innerHTML, /de-an\.pdf.*2 KB/);
  p.run('sendDirect(form)');
  const i = plain(p.state.ideas[0]);
  assert.deepEqual({id: i.id, title: i.title, challenge: i.challenge, type: i.type, links: i.links, stage: i.stage, files: i.files}, {id: 'moi-1', title: 'Lò sấy nông sản', challenge: 'na1', type: '', links: 'https://vi-du.example', stage: 3, files: [{name: 'de-an.pdf', size: 2048}]});
  assert.deepEqual(i.submission.data.files, [{name: 'de-an.pdf', size: 2048}]); assert.equal(i.submission.data.challenge, 'na1'); assert.equal(i.submission.version, 1);
  assert.deepEqual(p.went, ['records']); assert.equal(p.els.send.disabled, true); assert.deepEqual(plain(p.direct), {title: '', challenge: '', links: '', files: []});
  assert.deepEqual(p.said, ['Đã gửi hồ sơ, bạn nhận 375 XP. Bản minh họa: tài liệu đính kèm chưa được tải lên.'], 'hồ sơ mới ở bước cuối: 50 + 3 × 75 + 100, đúng số điểm vừa cộng');
  assert.equal(p.run('xpInfo().xp'), 125 + 375);
  p.run('sendDirect(form)'); assert.equal(p.state.ideas.length, 2, 'bấm lần nữa không tạo hồ sơ thứ hai');
});
test('bước 4: thêm và bỏ tệp ghi vào ý tưởng đang mở, danh sách cập nhật tại chỗ', () => {
  const p = portal({route: 'production', ideas: [{id: 'i1', title: 'T', files: [{name: 'cu.pdf', size: 10}]}]});
  p.run('addFiles([{name:"moi.docx",size:3*1024*1024}])');
  assert.deepEqual(plain(p.state.ideas[0].files), [{name: 'cu.pdf', size: 10}, {name: 'moi.docx', size: 3 * MB}]); assert.equal(p.saves, 1); assert.match(p.els['#files-list'].innerHTML, /moi\.docx<\/span><small>3 MB/);
  p.run('dropFile(0)'); assert.deepEqual(plain(p.state.ideas[0].files), [{name: 'moi.docx', size: 3 * MB}]); assert.equal(p.els['#files-status'].textContent, 'Đã bỏ “cu.pdf” khỏi danh sách.'); assert.equal(p.els['#f-files'].focused, 1);
  p.run('dropFile(7)'); assert.equal(p.saves, 2, 'số thứ tự lạ thì không làm gì');
  p.run('addFiles([{name:"x.exe",size:1}])'); assert.equal(p.saves, 2, 'không thêm được gì thì không lưu');
  assert.match(p.page.filesBox([{name: '<b>.pdf', size: 1}], true), /&#60;b&#62;\.pdf.*\(tùy chọn\)|\(tùy chọn\).*&#60;b&#62;\.pdf/s);
});

/* ---------- Trang quản trị ---------- */
const core = read('data-province.js') + read('data-business.js') + read('data.js') + read('admin-core.js'), admin = read('admin.js');
function staff(portalState) {
  const store = new Map(); if (portalState) store.set('innovationworks-na-v1', JSON.stringify(portalState));
  const localStorage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k)};
  const pieces = ['esc', 'day', 'moment', 'num', 'lines', 'fileSize', 'facts'].map(n => new RegExp('^const ' + n + ' = .*$', 'm').exec(admin)[0]).join('\n') + '\n' + /^function dossier\(c\) \{[\s\S]*?^\}/m.exec(admin)[0];
  const api = vm.runInNewContext(core + ';loadStore();let actor=OFFICERS[0];' + pieces + ';({get db(){return db},pickData,listedFiles,requiredFor,missingFields,aiFindings,indicators,execute,findCase,findActor,syncPortal,current,DIMS,dossier,as:id=>{actor=findActor(id)}})', {localStorage, console});
  return {api, store, ok(who, cmd, id, p) { const r = api.execute(cmd, id, p, api.findActor(who)); assert.equal(r.error, undefined, cmd + ': ' + r.error); }, no(who, cmd, id, p) { assert.ok(api.execute(cmd, id, p, api.findActor(who)).error, cmd + ' phải bị từ chối'); }};
}
const sent = (data, version = 1) => ({id: 'x1', submitted: '24/12/2026', submission: {version, at: new Date().toISOString(), author: {name: 'A'}, data}});
const classes = api => Object.fromEntries(Object.entries(api.DIMS).map(([k, v]) => [k, v[1][0]]));

test('trang quản trị chỉ giữ tên và dung lượng của tối đa 5 tệp, bỏ mục hỏng', () => {
  const {api} = staff(), pick = d => plain(api.pickData(d));
  assert.equal('files' in pick({title: 'T'}), false); assert.equal('files' in pick({title: 'T', files: 'a.pdf'}), false); assert.equal('files' in pick({title: 'T', files: [null, 7, {size: 3}, {name: '  '}]}), false);
  assert.deepEqual(pick({title: 'T', files: [{name: ' a\u202e.pdf ', size: 12, id: 'x', url: 'https://la.example'}, {name: 'b.docx', size: -1}, {name: 'c.png', size: '9'}, {name: 5, size: 1.5}]}).files, [{name: 'a.pdf', size: 12}, {name: 'b.docx', size: 0}, {name: 'c.png', size: 0}, {name: '5', size: 0}]);
  assert.deepEqual(pick({files: [{name: '\u200ea\u200f\u061cb\u2028c\u2029d\u200b\u200c\u200d\u2060\ufeffe\u0080\u009f.pdf', size: 20 * MB}, {name: 'to.pdf', size: 20 * MB + 1}, {name: 'vo-cuc.pdf', size: Infinity}, {name: 'qua-lon.pdf', size: 2 ** 60}, {name: '\u200b\ufeff', size: 4}]}).files, [{name: 'abcde.pdf', size: 20 * MB}, {name: 'to.pdf', size: 0}, {name: 'vo-cuc.pdf', size: 0}, {name: 'qua-lon.pdf', size: 0}], 'tên bỏ ký tự vô hình và dấu chiều chữ; dung lượng là số nguyên từ 0 đến 20 MB');
  assert.equal(pick({files: [1, 2, 3, 4, 5, 6, 7].map(n => ({name: n + '.pdf', size: n}))}).files.length, 5);
  assert.equal(pick({files: [{name: 'x'.repeat(500) + '.pdf', size: 1}]}).files[0].name.length, 200);
});
test('bản có tài liệu đính kèm chỉ bắt buộc có tên; bản không có thì như trước', () => {
  const {api} = staff(), of = data => ({versions: [{n: 1, data: api.pickData(data)}]}), files = [{name: 'a.pdf', size: 1}];
  assert.deepEqual(plain(api.missingFields(of({title: 'T', files}))), []); assert.deepEqual(plain(api.missingFields(of({files}))), ['title']);
  assert.deepEqual(plain(api.missingFields(of({title: 'T'}))), ['problem', 'solution', 'users', 'outcome', 'deliverables']);
  assert.deepEqual(plain(api.requiredFor({files: []})), ['title', 'problem', 'solution', 'users', 'outcome', 'deliverables']); assert.deepEqual(plain(api.requiredFor(undefined)).length, 6);
  const keys = data => plain(api.aiFindings(of(data)).map(f => f.key));
  assert.deepEqual(keys({title: 'T', files}), []); assert.deepEqual(keys({files}), ['missing-title']);
  assert.ok(keys({title: 'T'}).includes('missing-problem')); assert.ok(keys({title: 'T'}).includes('optional-evidence'));
});
test('hồ sơ nộp bằng tài liệu từ cổng: được xác nhận đủ điều kiện, còn hồ sơ trống thì không', () => {
  let t = staff({ideas: [sent({title: 'Lò sấy', files: [{name: 'de-an.pdf', size: 2048}]})], customChallenges: [], profile: {}});
  assert.deepEqual(plain(t.api.current(t.api.findCase('p-x1')).data.files), [{name: 'de-an.pdf', size: 2048}]);
  assert.equal(t.api.indicators(t.api.db.cases.filter(c => c.id === 'p-x1')).find(r => r.key === 'valid').value, 1);
  t.ok('coord', 'startReview', 'p-x1'); t.ok('coord', 'classify', 'p-x1', classes(t.api)); t.ok('coord', 'markEligible', 'p-x1');
  t = staff({ideas: [sent({title: 'Lò sấy'})], customChallenges: [], profile: {}});
  t.ok('coord', 'startReview', 'p-x1'); t.ok('coord', 'classify', 'p-x1', classes(t.api)); t.no('coord', 'markEligible', 'p-x1');
});
test('mỗi phiên bản giữ danh sách tài liệu của riêng nó', () => {
  const t = staff({ideas: [sent({title: 'Lò sấy', files: [{name: 'ban-1.pdf', size: 10}]})], customChallenges: [], profile: {}}), names = () => t.api.findCase('p-x1').versions.map(v => (v.data.files || []).map(f => f.name).join());
  t.ok('coord', 'startReview', 'p-x1');
  t.store.set('innovationworks-na-v1', JSON.stringify({ideas: [sent({title: 'Lò sấy', files: [{name: 'ban-2.pdf', size: 20}, {name: 'phu-luc.xlsx', size: 30}]}, 2)], customChallenges: [], profile: {}}));
  assert.equal(t.api.syncPortal(), 1); assert.deepEqual(plain(names()), ['ban-1.pdf', 'ban-2.pdf,phu-luc.xlsx']);
  t.store.set('innovationworks-na-v1', JSON.stringify({ideas: [sent({title: 'Lò sấy', problem: 'P'}, 3)], customChallenges: [], profile: {}}));
  assert.equal(t.api.syncPortal(), 1); assert.deepEqual(plain(names()), ['ban-1.pdf', 'ban-2.pdf,phu-luc.xlsx', '']); assert.deepEqual(plain(t.api.missingFields(t.api.findCase('p-x1'))), ['solution', 'users', 'outcome', 'deliverables']);
});
test('màn hồ sơ: liệt kê tên và dung lượng tài liệu, nói rõ chưa lưu tài liệu, không có liên kết tải', () => {
  let t = staff({ideas: [sent({title: 'Lò sấy', files: [{name: '<img src=x>.pdf', size: 3 * MB}, {name: 'nho.docx', size: 0}]})], customChallenges: [], profile: {}}), html = t.api.dossier(t.api.findCase('p-x1')).join('');
  assert.match(html, /<h3>Tài liệu đính kèm<\/h3><ul class="plain"><li>&lt;img src=x&gt;\.pdf<small>3 MB<\/small><\/li><li>nho\.docx<small><\/small><\/li><\/ul>/);
  assert.match(html, /Hệ thống chưa lưu tài liệu nên chưa mở được tại đây\./); assert.ok(!/<a [^>]*href="[^#]/.test(html), 'không có liên kết tải'); assert.ok(!html.includes('/api/files'));
  assert.equal(html.match(/Tác giả khai có trong tài liệu \(chưa lưu trên hệ thống\)/g).length, 5); assert.ok(!html.includes('Xem trong tài liệu'), 'không gợi ý rằng cán bộ mở được tài liệu'); assert.ok(!html.includes('Còn thiếu')); assert.match(html, /1\/1 mục bắt buộc · 2 tài liệu đính kèm/);
  t = staff({ideas: [sent({title: 'Lò sấy', problem: 'P'})], customChallenges: [], profile: {}}); html = t.api.dossier(t.api.findCase('p-x1')).join('');
  assert.ok(!html.includes('Tài liệu đính kèm')); assert.equal(html.match(/Còn thiếu/g).length, 4); assert.match(html, /2\/6 mục bắt buộc<br>/);
});

/* ---------- Máy chủ: danh sách tệp đi theo bản gửi tới cán bộ. Phần chuyên gia nhận danh sách đã làm sạch được thử ở tests/experts.test.js ---------- */
test('danh sách tài liệu trong bản gửi tới được sổ nhận của cán bộ', async t => {
  const server = createServer({dbFile: ':memory:'}); await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => { server.close(); server.closeAllConnections(); });
  const base = 'http://127.0.0.1:' + server.address().port, client = () => { let jar = ''; return async (method, url, body) => {
    const r = await fetch(base + url, {method, headers: {...(body && {'Content-Type': 'application/json', Origin: base}), ...(jar && {Cookie: jar})}, body: body && JSON.stringify(body)}), set = r.headers.get('set-cookie'); if (set) jar = set.split(';')[0]; return {status: r.status, data: await r.json()}; }; };
  const a = client(), s = client(), person = {name: 'Nguyễn Thị Lam', email: 'lam@example.com', password: 'song-lam-xanh', role: 'Sinh viên', org: '', lang: 'vi', consent: true};
  const {user} = (await a('POST', '/api/register', person)).data, data = {title: 'Lò sấy', files: [{name: 'de-an.pdf', size: 2048}]};
  assert.equal((await a('PUT', '/api/state', {user: user.id, rev: 0, state: {ideas: [{id: 'gui', title: 'Lò sấy', files: data.files, submitted: '24/12/2026', submission: {version: 1, data}}], customChallenges: []}})).status, 200);
  await s('POST', '/api/register', {...person, email: 'btc@example.com'}); server.accounts.setStaff('btc@example.com', true);
  const got = (await s('GET', '/api/submissions')).data.submissions[0].ideas[0];
  assert.deepEqual(got.submission.data, data);
  assert.ok(!require('../server/experts.js').CASE_FIELDS.includes('files'), 'files không phải ô chữ: máy chủ làm sạch riêng rồi mới trả cho chuyên gia');
});

test('màn nộp hồ sơ có sẵn qua bước số điện thoại: xác nhận thì tạo đúng một hồ sơ và xóa nội dung đang nhập; đóng hộp thoại thì không tạo gì', () => {
  const p = portal({contact: null}); p.page.form = {querySelector: () => p.els.send ??= {disabled: false}};
  p.run('direct.title="Lò sấy nông sản";addFiles([{name:"de-an.pdf",size:2048}])'); p.run('sendDirect(form)');
  assert.equal(p.run('phoneAsked'), 1); assert.equal(p.state.ideas.length, 0, 'chưa có số: chưa tạo hồ sơ'); assert.equal(p.direct.title, 'Lò sấy nông sản');
  p.run('$("#overlay").hidden=false'); p.run('closeModal()'); assert.equal(p.state.ideas.length, 0, 'Escape hoặc Hủy: không tạo hồ sơ nào'); assert.equal(p.direct.title, 'Lò sấy nông sản'); assert.deepEqual(plain(p.direct.files), [{name: 'de-an.pdf', size: 2048}]); assert.equal(p.state.contact, null);
  p.run('phoneConfirm("0912345678")'); assert.equal(p.state.ideas.length, 0, 'đã hủy thì xác nhận muộn không gửi gì');
  p.run('state.contact=null;sendDirect(form)'); assert.equal(p.run('phoneAsked'), 2); p.run('$("#overlay").hidden=false'); p.run('phoneConfirm("0912345678")');
  assert.equal(p.state.ideas.length, 1, 'đúng một hồ sơ'); assert.ok(p.state.ideas[0].submitted); assert.equal(p.state.ideas[0].submission.author.phone, '0912345678'); assert.deepEqual(plain(p.direct), {title: '', challenge: '', links: '', files: []}); assert.deepEqual(p.went, ['records']);
  p.run('sendDirect(form)'); assert.equal(p.state.ideas.length, 1, 'mẫu đã trống: bấm lại không tạo thêm'); assert.equal(p.run('phoneAsked'), 2);
});
/* ---------- Tài khoản thật (account.js) với máy chủ thật: nội dung đang nhập ở màn nộp hồ sơ có sẵn ---------- */
async function signedPage(t) {
  const server = createServer({dbFile: ':memory:'}); await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => { server.close(); server.closeAllConnections(); });
  const base = 'http://127.0.0.1:' + server.address().port, store = new Map(), said = [], noop = () => {}; let jar = '';
  const localStorage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)};
  const fetchIt = async (url, o = {}) => { const r = await fetch(base + url, {method: o.method, body: o.body, headers: {...o.headers, Cookie: jar, Origin: base}}), text = await r.text(), set = r.headers.get('set-cookie'); if (set) jar = set.split(';')[0]; return {ok: r.ok, headers: r.headers, json: async () => JSON.parse(text)}; };
  const ctx = vm.createContext({localStorage, sessionStorage: {getItem: () => null, setItem: noop, removeItem: noop}, fetch: fetchIt, AbortSignal, structuredClone, console, setTimeout: (f, ms) => setTimeout(f, ms).unref(), clearTimeout, addEventListener: noop, document: {addEventListener: noop, activeElement: null, hidden: false},
    location: {hash: '#submit', reload: noop}, $: () => ({contains: () => false}), T: s => s, LANG: 'vi', render: noop, refreshChrome: noop, notify: m => said.push(m), notifyLater: noop, fmt: String, uid: () => Math.random().toString(36).slice(2, 12), go: noop, closeModal: noop, showModal: noop, btn: () => '', escapeHTML: s => s});
  vm.runInContext(read('account.js') + ';var freshState=()=>({credits:1000,ideas:[],customChallenges:[],bookmarks:[],selected:null,notifs:[],profile:{}});var state={...freshState(),...readStore(STATE_KEY)};' + line('save') + '\n' + ['freshDirect', 'direct', 'clearDirect'].map(line).join('\n'), ctx);
  const run = js => vm.runInContext(js, ctx), typing = 'direct.title="Lò sấy nông sản";direct.links="https://vi-du.example";direct.files=[{name:"de-an.pdf",size:2048}]';
  return {run, said, typing, typed: () => plain(run('direct'))};
}
const lam = {name: 'Nguyễn Thị Lam', email: 'lam@example.com', password: 'song-lam-xanh', role: 'Sinh viên', org: '', consent: true}, blank = {title: '', challenge: '', links: '', files: []};
test('nội dung đang nhập ở màn nộp hồ sơ có sẵn: còn khi khách đăng nhập, mất khi tài khoản rời trang', async t => {
  const p = await signedPage(t), filled = {title: 'Lò sấy nông sản', challenge: '', links: 'https://vi-du.example', files: [{name: 'de-an.pdf', size: 2048}]};
  await p.run('startAccounts()'); p.run(p.typing); p.run('dropAccount()');
  assert.deepEqual(p.typed(), filled, 'khách chưa có tài khoản nào: không có gì để xóa');
  await p.run('(async()=>useAccount((await api("POST","/register",' + JSON.stringify(lam) + ')).user))()');
  assert.equal(p.run('account.email'), lam.email); assert.deepEqual(p.typed(), filled, 'khách đi đăng nhập rồi quay lại vẫn còn nội dung');
  await p.run('logout()'); assert.equal(p.run('account'), null); assert.deepEqual(p.typed(), blank, 'đăng xuất: người dùng sau trên cùng tab không thấy nội dung người trước');
  await p.run('(async()=>useAccount((await api("POST","/login",' + JSON.stringify({email: lam.email, password: lam.password}) + ')).user))()'); p.run(p.typing);
  await p.run('accountForms["delete-form"]({current:' + JSON.stringify(lam.password) + '})'); assert.equal(p.run('account'), null); assert.deepEqual(p.typed(), blank, 'xóa tài khoản cũng xóa nội dung đang nhập');
});
test('máy chủ tài khoản không chạy: màn nộp hồ sơ có sẵn không nói bản nháp đã được lưu', async t => {
  const p = await signedPage(t); p.run('accountsDown=true');
  assert.equal(p.run('requireAccount()'), false); assert.deepEqual(p.said, ['Máy chủ tài khoản chưa sẵn sàng nên chưa gửi được hồ sơ. Nội dung đang nhập còn trên trang này cho tới khi bạn tải lại hoặc đóng trang.']);
  p.run('location.hash="#production"'); assert.equal(p.run('requireAccount()'), false); assert.equal(p.said[1], 'Máy chủ tài khoản chưa sẵn sàng nên chưa gửi được hồ sơ. Bản nháp vẫn được lưu.');
});

test('khung tài khoản xem thử: có ở cả hai form đăng nhập, ở cổng ghi rõ chỉ để xem, máy chủ không trả thì không hiện', async () => {
  const src = read('account.js'), fn = /^async function showDemo\(portal\) \{[\s\S]*?^\}/m.exec(src)[0], page = /^function renderAccountPage[\s\S]*?^\}/m.exec(src)[0];
  assert.match(page, /setTimeout\(showDemo, 0, param !== 'admin'\)/); assert.doesNotMatch(page, /param === 'admin' \? '<section class="demo-login"/, 'khung có ở mọi form đăng nhập');
  const show = async (answer, portal) => {
    const form = {elements: {email: {value: ''}, password: {value: ''}}, querySelector: () => ({focus() {}})}, button = {}, box = {hidden: true, innerHTML: '', querySelector: () => button};
    const ctx = vm.createContext({T: x => x, escapeHTML: x => String(x).replace(/</g, '&lt;'), showError() {}, api: async () => { if (answer === null) throw new Error('offline'); return answer; }, document: {getElementById: id => id === 'demo-login' ? box : form}});
    await vm.runInContext(fn + ';showDemo', ctx)(portal); if (button.onclick) button.onclick();
    return {box, form};
  };
  const demo = {email: 'xem<thu@example.test', password: 'mat-khau-thu'};
  const portal = await show(demo, true), staff = await show(demo, false);
  assert.equal(portal.box.hidden, false); assert.match(portal.box.innerHTML, /chỉ để xem/); assert.match(portal.box.innerHTML, /xem&lt;thu@example\.test/, 'email được escape');
  assert.equal(portal.form.elements.email.value, demo.email); assert.equal(portal.form.elements.password.value, demo.password);
  assert.equal(staff.box.hidden, false); assert.doesNotMatch(staff.box.innerHTML, /chỉ để xem/);
  for (const none of [{}, {email: 'a@example.test'}, null]) assert.equal((await show(none, true)).box.hidden, true);
});

test('số điện thoại đã xác nhận đi theo tài khoản: khách không trao lại cho tài khoản mới, người sau trên cùng tab không thấy', async t => {
  const p = await signedPage(t), contact = {phone: '0912345678', confirmedAt: '2026-12-25T00:00:00.000Z'}, an = {...lam, name: 'Trần Văn An', email: 'an@example.com'};
  const join = who => p.run('(async()=>useAccount((await api("POST","/register",' + JSON.stringify(who) + ')).user))()'), enter = who => p.run('(async()=>useAccount((await api("POST","/login",' + JSON.stringify({email: who.email, password: who.password}) + ')).user))()');
  // Dữ liệu của khách (trình duyệt cũ, hoặc ai đó sửa tay) có sẵn số điện thoại và một bản nháp.
  p.run('localStorage.setItem(STATE_KEY, JSON.stringify({...freshState(), ideas:[{id:"khach-1",title:"Nháp của khách"}], contact:' + JSON.stringify(contact) + '}))');
  await p.run('startAccounts()'); await join(lam);
  assert.equal(p.run('state.ideas[0].title'), 'Nháp của khách', 'nháp của khách vẫn theo sang tài khoản mới'); assert.equal(p.run('state.contact'), undefined, 'số điện thoại thì không');
  assert.equal(p.run('JSON.parse(localStorage.getItem(STATE_KEY)).contact'), undefined);
  p.run('state.contact=' + JSON.stringify(contact) + ';save()'); await p.run('pushState()'); await p.run('logout()');
  assert.equal(p.run('state.contact'), undefined, 'đăng xuất: tab không còn số'); assert.equal(p.run('localStorage.getItem(STATE_KEY)'), null);
  await join(an); assert.equal(p.run('account.email'), an.email); assert.equal(p.run('state.contact'), undefined, 'tài khoản khác trên cùng tab không có số của người trước');
  await p.run('logout()'); await enter(lam); assert.deepEqual(plain(p.run('state.contact')), contact, 'chủ của số đăng nhập lại thì số vẫn còn, lấy từ máy chủ');
});
test('gộp dữ liệu hai thiết bị: số điện thoại ở một bên thì giữ, ở cả hai bên thì lấy trọn một bên', async t => {
  const p = await signedPage(t), a = {phone: '0912345678', confirmedAt: '2026-12-24T00:00:00.000Z'}, b = {phone: '0351234567', confirmedAt: '2026-12-25T00:00:00.000Z'}, s = more => ({ideas: [], customChallenges: [], bookmarks: [], ...more});
  const merge = (local, remote, base) => plain(p.run('mergeState(' + [local, remote, base].map(x => JSON.stringify(x ?? null)).join(',') + ')')).contact;
  for (const base of [null, s()]) {
    assert.deepEqual(merge(s({contact: a}), s(), base), a, 'chỉ máy này có số'); assert.deepEqual(merge(s(), s({contact: b}), base), b, 'chỉ máy kia có số');
    const both = merge(s({contact: a}), s({contact: b}), base); assert.ok([a, b].some(x => JSON.stringify(x) === JSON.stringify(both)), 'không trộn số của bên này với giờ xác nhận của bên kia');
  }
  assert.deepEqual(merge(s({contact: a}), s({contact: b}), s({contact: a})), b, 'máy kia đổi số sau: lấy số mới');
});
