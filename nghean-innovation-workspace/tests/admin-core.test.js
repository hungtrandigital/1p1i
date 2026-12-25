// Chạy: node --test tests/admin-core.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '../dist', f), 'utf8');

function boot(portal) {
  const store = new Map();
  if (portal) store.set('innovationworks-na-v1', JSON.stringify(portal));
  const localStorage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k)};
  const api = vm.runInNewContext(read('data-province.js') + read('data-business.js') + read('data.js') + read('admin-core.js') + `;loadStore();({get db(){return db},sheetKey,dueInfo,expertTasks,readSheet,sheetProgress,allowed,assignmentOf,execute,findCase,findProblem,canView,visibleReviews,evaluation,similarCases,suggest,syncPortal,persist,actors,findActor,findExpert,freeExperts,rankExperts,expertLoad,workload,actorName,CRITERIA,DIMS,current,similarVerdict,versionFor,freeExperts,dueInfo,aiFindings,aiState,aiPending,aiStats,acceptedAsks,draftSummary,rankExperts,expertLoad,indicators,pipeline,weeklyIntake,caseSteps,handlerNow,stepHandler,stepLocked,STEP_WORK,STAFF})`, {localStorage, console});
  const as = id => api.findActor(id);
  return {api, store, run: (who, cmd, id, p) => api.execute(cmd, id, p, as(who)), as,
    ok(who, cmd, id, p) { const r = api.execute(cmd, id, p, as(who)); assert.equal(r.error, undefined, cmd + ': ' + r.error); },
    no(who, cmd, id, p) { const before = JSON.stringify(api.db); assert.ok(api.execute(cmd, id, p, as(who)).error, cmd + ' phải bị từ chối'); assert.equal(JSON.stringify(api.db), before, 'dữ liệu không được đổi'); }};
}
const idea = (over = {}) => ({id: 'x1', submitted: '22/12/2026', submission: {version: 1, at: new Date().toISOString(), author: {name: 'A'}, data: {title: 'T', problem: 'P', solution: 'S', users: 'U', outcome: 'O', deliverables: 'D', challenge: 'na1', type: 'Ứng dụng số', ...over}}});
const classes = api => Object.fromEntries(Object.entries(api.DIMS).map(([k, v]) => [k, v[1][0]]));
const sheet = (api, score) => ({recommend: 'approved', ...Object.fromEntries(api.CRITERIA.flatMap(k => [['s_' + k.id, String(score)], ['r_' + k.id, 'Căn cứ đủ dài để chấp nhận']]))});
const long = 'Nội dung đủ dài để hợp lệ';

test('hồ sơ từ cổng đi hết luồng đến công nhận và theo dõi', () => {
  const t = boot({ideas: [idea()], customChallenges: [], profile: {}}), id = 'p-x1', {api} = t;
  assert.equal(api.findCase(id).status, 'received');
  t.no('coord', 'classify', id, classes(api));
  t.ok('coord', 'startReview', id);
  t.no('coord', 'markEligible', id);
  t.ok('coord', 'classify', id, classes(api));
  t.ok('coord', 'markEligible', id);
  t.no('coord', 'assign', id, {experts: ['ex1']});
  t.ok('coord', 'assign', id, {experts: ['ex1', 'ex2']});
  t.no('ex1', 'submitReview', id, sheet(api, 4));
  t.ok('ex1', 'acceptReview', id);
  t.no('ex1', 'submitReview', id, {...sheet(api, 4), r_fit: ''});
  t.no('ex1', 'submitReview', id, {...sheet(api, 4), s_fit: '6'});
  t.ok('ex1', 'submitReview', id, sheet(api, 4));
  t.no('ex1', 'submitReview', id, sheet(api, 5));
  t.no('coord', 'saveMinutes', id, {summary: long, recommend: 'approved'});
  t.ok('ex2', 'recuse', id, {reason: long});
  assert.equal(api.canView(api.findCase(id), t.as('ex2')), false);
  t.no('coord', 'saveMinutes', id, {summary: long, recommend: 'approved'});
  t.no('coord', 'assign', id, {experts: ['ex2']});
  t.ok('coord', 'assign', id, {experts: ['ex3']});
  t.ok('ex3', 'acceptReview', id);
  assert.equal(api.visibleReviews(api.findCase(id), t.as('ex3')).length, 0);
  assert.equal(api.visibleReviews(api.findCase(id), t.as('auth')).length, 0);
  t.ok('ex3', 'submitReview', id, sheet(api, 2));
  assert.equal(api.evaluation(api.findCase(id)).average, 60);
  t.no('auth', 'decide', id, {outcome: 'approved', reason: long});
  t.ok('coord', 'saveMinutes', id, {summary: long, recommend: 'approved'});
  t.no('coord', 'decide', id, {outcome: 'approved', reason: long});
  t.no('tech', 'decide', id, {outcome: 'approved', reason: long});
  t.ok('auth', 'decide', id, {outcome: 'approved', reason: long});
  assert.equal(api.findCase(id).records.length, 0, 'chấp thuận không tự thành công nhận');
  t.no('coord', 'addRecord', id, {type: 'recognition', ref: 'Q1', date: '2026-12-22'});
  t.ok('auth', 'addRecord', id, {type: 'recognition', ref: 'Q1', date: '2026-12-22'});
  t.no('coord', 'reopen', id, {reason: long});
  t.ok('coord', 'startFollow', id, {plan: long});
  t.ok('coord', 'addFollow', id, {result: 'adopted', note: long});
});

test('bổ sung hồ sơ giữ mã, tăng phiên bản và quay lại rà soát', () => {
  const portal = {ideas: [idea({outcome: ''})], profile: {}}, t = boot(portal), id = 'p-x1';
  const code = t.api.findCase(id).code;
  t.ok('coord', 'startReview', id);
  t.no('coord', 'simulateSupplement', id);
  t.ok('coord', 'requestSupplement', id, {message: long});
  t.no('coord', 'simulateSupplement', id);
  portal.ideas[0].submission = {...idea().submission, version: 2};
  t.store.set('innovationworks-na-v1', JSON.stringify(portal));
  assert.equal(t.api.syncPortal(), 1); assert.equal(t.api.syncPortal(), 0);
  const c = t.api.findCase(id);
  assert.deepEqual([c.code, c.versions.length, c.status], [code, 2, 'review']);
});

test('yêu cầu bổ sung khi đang thẩm định lưu phiếu vào vòng cũ', () => {
  const t = boot();
  t.ok('coord', 'requestSupplement', 'm7', {message: long});
  const c = t.api.findCase('m7');
  assert.equal(c.assignments.length, 0); assert.equal(c.rounds[0].assignments.length, 2);
});

test('hồ sơ đang thẩm định giữ trọng số cũ khi cấu hình đổi', () => {
  const t = boot(), before = t.api.evaluation(t.api.findCase('m7')).average, sla = {d_received: 2, d_review: 5, d_supplement: 10, d_eligible: 3, d_evaluating: 10, minReviews: 2};
  t.no('coord', 'saveRules', '', {w_fit: 50, w_novelty: 50, w_feasible: 50, w_impact: 0, w_scale: 0, ...sla});
  t.no('tech', 'saveRules', '', {w_fit: 100, w_novelty: 0, w_feasible: 0, w_impact: 0, w_scale: 0, ...sla});
  t.ok('coord', 'saveRules', '', {w_fit: 100, w_novelty: 0, w_feasible: 0, w_impact: 0, w_scale: 0, ...sla});
  assert.equal(t.api.evaluation(t.api.findCase('m7')).average, before);
});

test('chuyên gia chỉ xem hồ sơ được giao, quản trị kỹ thuật không xem hồ sơ', () => {
  const t = boot(), seen = who => t.api.db.cases.filter(c => t.api.canView(c, t.as(who))).map(c => c.id);
  assert.deepEqual([...seen('ex4')], ['m7', 'm10']);
  assert.equal(seen('tech').length, 0);
});

test('bài toán chỉ công bố khi đủ thông tin và được duyệt', () => {
  const t = boot({customChallenges: [{id: 'c1', title: 'Bài toán', kind: 'government', sector: 'Y tế', org: 'Xã mẫu', desc: 'Mô tả'}], ideas: [], profile: {}});
  t.no('coord', 'submitPublish', 'c1');
  t.ok('coord', 'saveProblem', 'c1', {contact: 'x'});
  t.no('coord', 'submitPublish', 'c1');
  t.ok('coord', 'saveProblem', 'c1', {contact: 'x', area: 'x', beneficiary: 'x', kpi: 'x', data: 'x', need: 'x', criteria: 'x', visibility: 'Công khai'});
  t.ok('coord', 'submitPublish', 'c1');
  t.no('coord', 'publish', 'c1');
  t.ok('auth', 'publish', 'c1');
  assert.equal(t.api.findProblem('c1').status, 'published');
});

test('gợi ý có căn cứ và tìm được hồ sơ gần giống', () => {
  const t = boot();
  assert.equal(t.api.suggest(t.api.findCase('m2')).sector.value, 'Dịch vụ công');
  assert.equal(t.api.similarCases(t.api.findCase('m1'))[0].other.id, 'm2');
});

test('nhập hồ sơ trực tiếp, giao phụ trách, gia hạn, bổ sung', () => {
  const t = boot(), n = t.api.db.cases.length;
  t.no('ex1', 'createCase', '', {title: 'Hồ sơ giấy', author: 'A'});
  t.no('coord', 'createCase', '', {title: 'Hồ sơ giấy', author: ''});
  t.no('coord', 'createCase', '', {title: 'Hồ sơ giấy', author: 'A', problemId: 'ne1'});
  const id = t.run('coord', 'createCase', '', {title: 'Hồ sơ giấy', author: 'A', problem: 'P'}).id;
  assert.equal(t.api.db.cases.length, n + 1); assert.equal(t.api.findCase(id).status, 'received');
  t.no('coord', 'setHandler', id, {handler: 'x'});
  t.ok('coord', 'setHandler', id, {handler: 'cb1', urgent: 'yes'});
  const left = t.api.dueInfo(t.api.findCase(id)).left;
  t.no('coord', 'extendDue', id, {days: '31', reason: long});
  t.ok('coord', 'extendDue', id, {days: '3', reason: long});
  assert.equal(t.api.dueInfo(t.api.findCase(id)).left, left + 3);
  t.ok('coord', 'startReview', id);
  assert.equal(t.api.findCase(id).extraDays, 0, 'gia hạn chỉ áp dụng cho bước hiện tại');
  t.ok('coord', 'requestSupplement', id, {message: long});
  t.no('coord', 'enterSupplement', id, {title: 'Hồ sơ giấy'});
  t.ok('coord', 'enterSupplement', id, {solution: 'S'});
  assert.deepEqual([t.api.findCase(id).status, t.api.current(t.api.findCase(id)).n], ['review', 2]);
  t.no('coord', 'enterSupplement', 'm4', {solution: 'S'});
  t.ok('auth', 'addNote', id, {note: 'x'}); t.no('ex1', 'addNote', 'm6', {note: 'x'});
});

test('gợi ý AI phải được người xác nhận và mất hiệu lực khi có phiên bản mới', () => {
  const t = boot(), get = () => t.api.findCase('m3'), keys = t.api.aiFindings(get()).map(f => f.key);
  assert.ok(keys.includes('missing-users') && keys.includes('weak-outcome'));
  assert.ok(t.api.aiFindings(t.api.findCase('m4')).some(f => f.key === 'privacy-health'));
  assert.equal(t.api.acceptedAsks(get()).length, 0);
  t.no('auth', 'aiVerdict', 'm3', {key: 'missing-users', verdict: 'accepted'});
  t.no('coord', 'aiVerdict', 'm3', {key: 'khong-co', verdict: 'accepted'});
  t.ok('coord', 'aiVerdict', 'm3', {key: 'missing-users', verdict: 'accepted'});
  t.ok('coord', 'aiVerdict', 'm3', {key: 'weak-outcome', verdict: 'rejected'});
  assert.equal(t.api.acceptedAsks(get()).length, 1);
  const draft = t.api.draftSummary(get()).map(x => x.label + ': ' + x.quote).join('\r\n');
  t.ok('coord', 'aiSummary', 'm3', {verdict: 'accept', text: draft}); assert.equal(get().ai.summary.verdict, 'accepted');
  t.ok('coord', 'aiSummary', 'm3', {verdict: 'accept', text: draft + ' thêm'}); assert.equal(get().ai.summary.verdict, 'edited');
  assert.equal(get().status, 'review', 'gợi ý không tự đổi trạng thái');
  t.ok('coord', 'requestSupplement', 'm3', {message: long}); t.ok('coord', 'simulateSupplement', 'm3');
  assert.equal(t.api.aiState(get()).summary, null);
  t.ok('tech', 'toggleAI', ''); t.no('coord', 'aiSummary', 'm3', {verdict: 'reject'}); assert.equal(t.api.aiPending(get()), 0);
});

test('thống kê gợi ý không mất khi có bản mới, tóm tắt nhiều dòng, đánh giá gần giống theo phiên bản', () => {
  const t = boot(), get = id => t.api.findCase(id), next = id => { t.ok('coord', 'requestSupplement', id, {message: long}); t.ok('coord', 'simulateSupplement', id); };
  t.ok('coord', 'markSimilar', 'm2', {other: 'm1', verdict: 'unrelated'}); assert.equal(t.api.similarVerdict(get('m2'), 'm1'), 'unrelated');
  t.ok('coord', 'aiVerdict', 'm2', {key: 'optional-risks', verdict: 'accepted'});
  next('m2'); assert.equal(t.api.similarVerdict(get('m2'), 'm1'), '');
  t.ok('coord', 'aiVerdict', 'm2', {key: 'optional-risks', verdict: 'rejected'});
  assert.deepEqual([t.api.aiStats().findings.accepted, t.api.aiStats().findings.rejected], [1, 1]);
  const id = t.run('coord', 'createCase', '', {title: 'Hồ sơ giấy', author: 'A', problem: 'Dòng một\r\nDòng hai'}).id;
  t.ok('coord', 'aiSummary', id, {verdict: 'accept', text: 'Vấn đề cần giải quyết: Dòng một'}); assert.equal(get(id).ai.summary.verdict, 'accepted');
});

test('dữ liệu bản 1 được giữ khi nâng cấp', () => {
  const old = JSON.parse(JSON.stringify(boot().api.db)); old.v = 1; old.cases[0].status = 'closed'; old.problems.find(p => p.id === 'na1').data.area = 'Cũ';
  const api = vm.runInNewContext(read('data-province.js') + read('data-business.js') + read('data.js') + read('admin-core.js') + ';loadStore();({db,findProblem})', {console, TextEncoder, localStorage: {getItem: k => k.includes('admin') ? JSON.stringify(old) : null, setItem() {}}});
  assert.deepEqual([api.db.v, api.db.cases[0].status, api.findProblem('na1').data.area], [2, 'closed', 'Toàn tỉnh']);
});

test('thu hồi phân công, lưu nháp phiếu và gợi ý chuyên gia', () => {
  const t = boot();
  t.no('coord', 'withdrawAssign', 'm6', {expert: 'ex2', reason: long});
  t.no('ex1', 'saveDraft', 'm6', {s_fit: '3'});
  t.ok('ex1', 'acceptReview', 'm6'); t.ok('ex1', 'saveDraft', 'm6', {s_fit: '3'});
  assert.equal(t.api.findCase('m6').assignments[1].draft.s_fit, '3');
  t.ok('coord', 'withdrawAssign', 'm6', {expert: 'ex1', reason: long});
  assert.equal(t.api.canView(t.api.findCase('m6'), t.as('ex1')), false);
  t.no('coord', 'saveMinutes', 'm6', {summary: long, recommend: 'approved'});
  assert.ok(t.api.rankExperts(t.api.findCase('m6')).every(x => x.expert.id !== 'ex2'));
  assert.equal(t.api.rankExperts(t.api.findCase('m5'))[0].match, true);
});

test('xung đột ở vòng trước, bản mới khi đủ điều kiện, bản được chấm, dừng thử nghiệm', () => {
  const t = boot(), get = id => t.api.findCase(id);
  t.ok('ex1', 'recuse', 'm6', {reason: long}); t.ok('coord', 'requestSupplement', 'm6', {message: long}); t.ok('coord', 'simulateSupplement', 'm6'); t.ok('coord', 'markEligible', 'm6');
  t.no('coord', 'assign', 'm6', {experts: ['ex1']}); assert.ok(t.api.freeExperts(get('m6')).every(a => a.id !== 'ex1'));
  const c = get('m7'), v = JSON.parse(JSON.stringify(t.api.current(c))); c.versions.push({...v, n: 2});
  assert.deepEqual([t.api.versionFor(c, t.as('ex3')).n, t.api.versionFor(c, t.as('coord')).n], [1, 2]);
  const p = boot({ideas: [idea()], profile: {}}), id = 'p-x1';
  p.ok('coord', 'startReview', id); p.ok('coord', 'classify', id, classes(p.api)); p.ok('coord', 'markEligible', id);
  p.store.set('innovationworks-na-v1', JSON.stringify({ideas: [{...idea(), submission: {...idea().submission, version: 2}}], profile: {}})); p.api.syncPortal();
  assert.equal(p.api.findCase(id).status, 'review');
  const r = boot(), b = r.api.findProblem('in1'); Object.assign(b, {status: 'testing', testCase: 'm9'}); r.api.persist();
  r.ok('coord', 'reopen', 'm9', {reason: long}); assert.equal(r.api.findProblem('in1').status, 'published');
});

test('chỉ số có mẫu số khớp dữ liệu', () => {
  const t = boot(), all = t.api.db.cases, ind = Object.fromEntries(t.api.indicators(all).map(r => [r.key, r]));
  assert.equal(t.api.pipeline(all).reduce((s, p) => s + p.count, 0), all.length);
  assert.deepEqual([ind.recognized.value, ind.recognized.base, ind.judged.value], [1, 2, 2]);
  assert.equal(t.api.indicators([]).find(r => r.key === 'response').value, null);
  assert.equal(t.api.weeklyIntake(all).reduce((s, w) => s + w.count, 0), all.length);
  assert.equal(t.api.caseSteps(t.api.findCase('m11')).find(s => s.key === 'decided').state, 'skipped');
});

test('danh mục mới được thêm vào dữ liệu đã lưu mà không ghi đè', () => {
  const t = boot(), db = JSON.parse(JSON.stringify(t.api.db));
  db.problems = db.problems.filter(p => p.id !== 'na28'); db.problems.find(p => p.id === 'na1').data.title = 'Đã sửa';
  const api = vm.runInNewContext(read('data-province.js') + read('data-business.js') + read('data.js') + read('admin-core.js') + ';loadStore();({findProblem})', {console, TextEncoder, localStorage: {getItem: k => k.includes('admin') ? JSON.stringify(db) : null, setItem() {}}});
  assert.ok(api.findProblem('na28')); assert.equal(api.findProblem('na1').data.title, 'Đã sửa');
});

/* Dữ liệu trình duyệt đã lưu từ bản còn dùng tên "mẫu". */
test('tên minh họa mới thay tên cũ mà không đụng dữ liệu người dùng nhập', () => {
  const t = boot(), id = t.run('coord', 'createCase', '', {title: 'Hồ sơ giấy', author: 'Cá nhân mẫu 03', org: 'Đơn vị mẫu'}).id;
  t.ok('coord', 'startReview', 'm1');
  const old = JSON.parse(JSON.stringify(t.api.db)), m = i => old.cases.find(c => c.id === i), p = i => old.problems.find(x => x.id === i), log = (action, detail) => old.log.push({at: new Date().toISOString(), actor: 'coord', ref: 'm1', code: 'x', action, detail});
  m('m3').author = {name: 'Cá nhân mẫu 03', org: 'Đơn vị mẫu', email: ''}; m('m9').decision.ref = 'KQ-MAU-01'; m('m9').assignments[0].review.scores.fit.reason = 'Nhận xét mẫu cho tiêu chí mức độ đáp ứng.';
  p('na1').data.contact = 'Đầu mối mẫu'; p('na2').data.contact = 'Người đã sửa'; p('bt-m1').data.org = 'Đơn vị hạ tầng (mẫu)';
  log('Phân công chuyên gia', 'Chuyên gia 1, Chuyên gia 2'); log('Thu hồi phân công', 'Chuyên gia 3: Chuyên gia 1 thay thế'); log('Giao cán bộ phụ trách', 'Cán bộ 2 (mẫu), ưu tiên');
  const load = db => vm.runInNewContext(read('data-province.js') + read('data-business.js') + read('data.js') + read('admin-core.js') + ';loadStore();({db,findCase,findProblem,actorName,STAFF})', {console, TextEncoder, localStorage: {getItem: k => k.includes('admin') ? JSON.stringify(db) : null, setItem() {}}});
  const api = load(old), details = api.db.log.slice(-3).map(l => l.detail);
  assert.equal(api.findCase('m3').author.name, 'Phan Thị Thu Hiên'); assert.equal(api.findCase('m1').status, 'review');
  assert.deepEqual([api.findCase(id).author.name, api.findCase(id).author.org, api.findProblem('na2').data.contact], ['Cá nhân mẫu 03', 'Đơn vị mẫu', 'Người đã sửa']);
  assert.deepEqual([...details], [`${api.actorName('ex1')}, ${api.actorName('ex2')}`, `${api.actorName('ex3')}: Chuyên gia 1 thay thế`, `${api.STAFF.cb2}, ưu tiên`]);
  const sample = JSON.stringify([api.db.cases.filter(c => c.source === 'sample'), api.db.problems.filter(x => x.source === 'sample')]);
  assert.doesNotMatch(sample, /mẫu \d|\(mẫu\)|Đơn vị mẫu|Đầu mối mẫu|-MAU-|Nhận xét mẫu/);
  assert.equal(JSON.stringify(load(JSON.parse(JSON.stringify(api.db))).db), JSON.stringify(api.db), 'chạy lại không đổi gì thêm');
});

test('danh sách chuyên gia: hồ sơ, lĩnh vực, khối lượng việc', () => {
  const src = read('data-province.js') + read('data-business.js') + read('data.js') + read('admin-core.js') + ';loadStore();({actors,DIMS,expertLoad,expertCases,workload,execute,db})';
  const api = vm.runInNewContext(src, {console, TextEncoder, localStorage: {getItem: () => null, setItem() {}}}), experts = api.actors().filter(a => a.role === 'expert');
  assert.equal(experts.length, 10); assert.equal(new Set(experts.map(e => e.name)).size, 10);
  for (const e of experts) { assert.ok(e.title && e.org && e.field); assert.ok(e.sectors.length && e.sectors.every(s => api.DIMS.sector[1].includes(s))); }
  const load = Object.fromEntries(api.expertLoad().map(x => [x.expert.id, x]));
  assert.deepEqual([api.workload(load.ex1), api.workload(load.ex10), api.workload({pending: 1, accepted: 2})], ['busy', 'free', 'full']);
  assert.deepEqual([...api.expertCases('ex4').map(x => x.c.id)].sort(), ['m10', 'm7']);
  api.execute('requestSupplement', 'm6', {message: long}, api.actors()[0]);
  assert.deepEqual(api.expertCases('ex1').filter(x => x.c.id === 'm6').map(x => [x.live, x.round])[0].join(), 'false,1');
});

test('đổi tên mẫu cũ chỉ khớp nguyên văn dữ liệu minh họa, giữ chữ người dùng tự nhập', () => {
  const src = read('data-province.js') + read('data-business.js') + read('data.js') + read('admin-core.js') + ';loadStore();({db,findCase})', load = db => vm.runInNewContext(src, {console, TextEncoder, localStorage: {getItem: k => db && k.includes('admin') ? JSON.stringify(db) : null, setItem() {}}});
  const old = JSON.parse(JSON.stringify(load().db)), m = i => old.cases.find(c => c.id === i), added = '(Dữ liệu mẫu) Nội dung tác giả bổ sung theo yêu cầu.';
  const own = {reason: 'Nhận xét mẫu cho tiêu chí này do tôi tự viết khi chạy thử', ref: 'QD-MAU-2026/15', decision: 'KQ-MAU-77/UBND', note: 'Dữ liệu mẫu'};
  m('m7').assignments[0].review.scores.fit.reason = own.reason; m('m7').assignments[1].review.scores.fit.reason = 'Nhận xét mẫu cho tiêu chí mức độ đáp ứng.';
  m('m9').decision.ref = own.decision; m('m10').decision.ref = 'KQ-MAU-02';
  Object.assign(m('m10').records[0], {ref: 'QD-MAU-01', note: 'Dữ liệu mẫu'}); Object.assign(m('m10').records[1], {ref: '1P1IP-MAU-01', note: 'Người dùng ghi'});
  m('m10').records.push({type: 'support', ref: own.ref, date: '2026-12-22', note: own.note, by: 'coord'});
  const v = JSON.parse(JSON.stringify(m('m4').versions[0])); v.n = 2; v.data.outcome = added; v.data.evidence = 'Nguồn cũ\n' + added; v.data.risks = 'Trích: ' + added; m('m4').versions.push(v);
  const now = load(old), get = i => now.findCase(i), data = get('m4').versions[1].data;
  assert.equal(get('m7').assignments[0].review.scores.fit.reason, own.reason); assert.doesNotMatch(get('m7').assignments[1].review.scores.fit.reason, /mẫu/);
  assert.deepEqual([get('m9').decision.ref, get('m10').decision.ref], [own.decision, 'KQ-MH-02']);
  assert.deepEqual([...get('m10').records.map(r => r.ref + '|' + r.note)], ['QD-MH-01|Dữ liệu minh họa', '1P1IP-MH-01|Người dùng ghi', own.ref + '|' + own.note]);
  assert.deepEqual([data.outcome, data.evidence, data.risks], [added.replace('mẫu', 'minh họa'), 'Nguồn cũ\n' + added.replace('mẫu', 'minh họa'), 'Trích: ' + added]);
});

test('thời hạn trung bình tính cả gia hạn, theo dõi tính theo kết quả hiện hành', () => {
  const t = boot(), get = id => t.api.findCase(id), step = () => t.api.pipeline(t.api.db.cases).find(p => p.status === 'supplement'), base = () => t.api.indicators(t.api.db.cases).find(r => r.key === 'verified');
  assert.equal(step().limit, 10); t.ok('coord', 'extendDue', 'm4', {days: '20', reason: long});
  get('m4').statusAt = new Date(Date.now() - 15 * 864e5).toISOString();
  assert.equal(step().limit, 30); assert.equal(Math.round(step().wait), 15); assert.equal(step().overdue, 0);
  assert.equal(base().base, 1);
  t.ok('coord', 'startFollow', 'm9', {plan: long}); t.ok('coord', 'addFollow', 'm9', {result: 'verified', note: long}); assert.deepEqual([base().value, base().base], [2, 2]);
  t.ok('coord', 'closeCase', 'm9', {kind: 'done', reason: long}); assert.equal(base().base, 2);
  t.ok('coord', 'reopen', 'm9', {reason: long}); assert.deepEqual([base().value, base().base], [1, 1]);
});

test('tên đơn vị ra đề đã lưu theo tên mới trong danh mục, trừ khi người dùng đã sửa', () => {
  const load = (db, rename = '') => vm.runInNewContext(read('data-province.js') + read('data-business.js') + read('data.js') + rename + read('admin-core.js') + ';loadStore();({db,findProblem,OLD_ORGS,baseChallenges})', {console, TextEncoder, localStorage: {getItem: k => db && k.includes('admin') ? JSON.stringify(db) : null, setItem() {}}});
  const first = load(), old = JSON.parse(JSON.stringify(first.db)), p = id => old.problems.find(x => x.id === id), {na, dn} = first.OLD_ORGS;
  assert.deepEqual([na.length, dn.length], [28, 45]);
  p('na1').data.org = na[0]; p('na2').data.org = 'Người dùng đã sửa'; p('na3').data.org = na[0]; p('dn01').data.org = dn[0];
  old.problems.push({...JSON.parse(JSON.stringify(p('na1'))), id: 'd-bt-1', source: 'direct'});
  const now = load(old, ";for (const c of baseChallenges) if (/^(na|dn)\\d/.test(c.id)) c.org = 'Mới ' + c.id;"), org = id => now.findProblem(id).data.org;
  assert.deepEqual([org('na1'), org('na2'), org('na3'), org('dn01'), org('d-bt-1')], ['Mới na1', 'Người dùng đã sửa', na[0], 'Mới dn01', na[0]]);
});

const person = (over = {}) => ({name: 'TS. Lưu Bạch Dương', title: 'Giảng viên', org: 'Trường Kỹ thuật Lam Giang', field: 'Tự động hóa', email: 'duong@example.com', sectors: ['Dịch vụ công'], ...over});
test('thêm chuyên gia mới rồi phân công, chấm phiếu bằng chính người đó', () => {
  const t = boot(), {api} = t, r = t.run('coord', 'createExpert', '', person());
  assert.equal(r.id, 'ex11'); assert.equal(api.actorName('ex11'), 'TS. Lưu Bạch Dương');
  assert.equal(api.db.log.at(-1).ref, 'ex11');
  const x = api.rankExperts(api.findCase('m5')).find(e => e.expert.id === 'ex11'); assert.equal(x.match, true);
  t.ok('coord', 'assign', 'm5', {experts: ['ex11', 'ex6']});
  assert.equal(api.workload(api.expertLoad().find(e => e.expert.id === 'ex11')), 'busy');
  t.ok('ex11', 'acceptReview', 'm5'); t.ok('ex11', 'submitReview', 'm5', sheet(api, 4));
  assert.equal(api.db.log.at(-1).actor, 'ex11');
});
test('chỉ điều phối viên thêm, sửa, tạm ngừng chuyên gia', () => {
  const t = boot();
  for (const who of ['auth', 'tech', 'ex1']) { t.no(who, 'createExpert', '', person()); t.no(who, 'saveExpert', 'ex2', person()); t.no(who, 'pauseExpert', 'ex2', {reason: long}); }
  t.ok('coord', 'pauseExpert', 'ex2', {reason: long});
  for (const who of ['auth', 'tech', 'ex2']) t.no(who, 'resumeExpert', 'ex2');
  assert.ok(t.api.execute('createExpert', '', person(), {id: 'gia', role: 'coord'}).error, 'người không có trong danh sách');
  assert.ok(t.api.execute('createExpert', '', person(), {id: 'ex1', role: 'coord'}).error, 'vai trò đọc từ kho, không tin nơi gọi');
});
test('người tạm ngừng không nhận việc mới, việc đang giao vẫn chấm được', () => {
  const t = boot(), {api} = t;
  t.no('coord', 'pauseExpert', 'ex1', {reason: 'ngắn'});
  t.ok('coord', 'assign', 'm5', {experts: ['ex1', 'ex4']});
  t.ok('coord', 'pauseExpert', 'ex1', {reason: long}); t.no('coord', 'pauseExpert', 'ex1', {reason: long});
  t.ok('ex1', 'acceptReview', 'm5'); t.ok('ex1', 'submitReview', 'm5', sheet(api, 3));
  t.ok('coord', 'pauseExpert', 'ex10', {reason: long});
  assert.equal(api.freeExperts(api.findCase('m5')).some(e => e.id === 'ex10'), false);
  t.no('coord', 'assign', 'm5', {experts: ['ex10']});
  assert.equal(api.workload(api.expertLoad().find(e => e.expert.id === 'ex10')), 'paused');
  t.ok('coord', 'resumeExpert', 'ex10'); t.ok('coord', 'assign', 'm5', {experts: ['ex10']});
});
test('kiểm tra nhập và cảnh báo trùng', () => {
  const t = boot(), bad = [{name: ' '}, {sectors: []}, {sectors: ['Lĩnh vực lạ']}, {email: 'abc'}, {name: 'x'.repeat(161)}];
  for (const b of bad) t.no('coord', 'createExpert', '', person(b));
  t.ok('coord', 'createExpert', '', person());
  const twin = person({name: ' ts.  lưu bạch dương ', email: ''}), mail = person({name: 'Người Khác', email: 'DUONG@example.com'});
  for (const p of [twin, mail]) { t.no('coord', 'createExpert', '', p); assert.equal(t.run('coord', 'createExpert', '', p).duplicate, true); }
  t.no('coord', 'saveExpert', 'ex3', twin);
  t.ok('coord', 'createExpert', '', {...twin, same: 'yes'});
  t.no('coord', 'saveExpert', 'ex11', person());
  t.ok('coord', 'saveExpert', 'ex11', person({org: 'Đơn vị mới', sectors: ['Giáo dục', 'Môi trường']}));
  const e = t.api.findExpert('ex11'); assert.deepEqual([e.org, e.sectors.length, e.id], ['Đơn vị mới', 2, 'ex11']);
  assert.match(t.api.db.log.at(-1).detail, /Đơn vị: Trường Kỹ thuật Lam Giang → Đơn vị mới/);
  assert.deepEqual(t.run('coord', 'createExpert', '', person({name: 'Tên Khác', email: '', sectors: 'Giáo dục'})).error, undefined);
});
test('kho cũ chưa có danh sách chuyên gia: thêm đủ mười người mẫu, giữ người đã thêm và đã sửa', () => {
  const load = saved => { let out = saved; const api = vm.runInNewContext(read('data-province.js') + read('data-business.js') + read('data.js') + read('admin-core.js') + ';loadStore();({db})', {console, TextEncoder, localStorage: {getItem: k => k.includes('admin') ? out : null, setItem: (k, v) => { out = v; }}}); return {db: api.db, out: () => out}; };
  const old = JSON.parse(load(null).out()); delete old.experts;
  const up = load(JSON.stringify(old));
  assert.deepEqual([...up.db.experts.map(e => e.id)], Array.from({length: 10}, (_, i) => 'ex' + (i + 1)));
  assert.equal(up.db.cases.length, old.cases.length);
  const next = JSON.parse(up.out()); next.experts[0].name = 'Đã sửa'; next.experts[1].status = 'paused'; next.experts.push({...next.experts[2], id: 'ex11'});
  const again = load(JSON.stringify(next)).db.experts;
  assert.deepEqual([again.length, again[0].name, again[1].status], [11, 'Đã sửa', 'paused']);
});
test('chuyên gia: việc cần làm chỉ gồm phân công còn mở của mình, hạn gần trước', () => {
  const t = boot(), {api} = t, ids = id => [...api.expertTasks(id).map(x => x.c.id)];
  for (const e of api.db.experts) for (const x of api.expertTasks(e.id)) { assert.equal(x.a.expert, e.id); assert.equal(x.c.status, 'evaluating'); assert.ok(api.canView(x.c, t.as(e.id))); }
  t.ok('coord', 'assign', 'm5', {experts: ['ex4', 'ex6']});
  assert.ok(ids('ex4').includes('m5')); assert.equal(ids('ex5').includes('m5'), false);
  const due = api.expertTasks('ex4').map(x => x.due.at); assert.deepEqual([...due], [...due].sort());
  t.ok('ex4', 'acceptReview', 'm5'); assert.ok(ids('ex4').includes('m5'));
  t.ok('ex4', 'submitReview', 'm5', sheet(api, 4)); assert.equal(ids('ex4').includes('m5'), false);
  t.ok('ex6', 'recuse', 'm5', {reason: long}); assert.equal(ids('ex6').includes('m5'), false);
  assert.equal(api.canView(api.findCase('m5'), t.as('ex6')), false);
});
test('chuyên gia không đụng được hồ sơ không được giao và không thấy phiếu người khác', () => {
  const t = boot(), {api} = t; t.ok('coord', 'assign', 'm5', {experts: ['ex4', 'ex6']});
  for (const cmd of ['acceptReview', 'saveDraft', 'submitReview', 'recuse']) t.no('ex5', cmd, 'm5', {...sheet(api, 4), reason: long});
  t.ok('ex4', 'acceptReview', 'm5'); t.ok('ex4', 'submitReview', 'm5', sheet(api, 5));
  assert.equal(api.visibleReviews(api.findCase('m5'), t.as('ex6')).length, 0);
  assert.equal(api.visibleReviews(api.findCase('m5'), t.as('ex4')).length, 1);
});
test('phiếu: tiến độ, điểm tạm tính, ô cần sửa và nháp', () => {
  const t = boot(), {api} = t, w = api.db.config.weights, full = sheet(api, 4);
  assert.deepEqual({...api.sheetProgress(undefined, w)}, {done: 0, scored: 0, total: 0});
  assert.deepEqual({...api.sheetProgress({...full, r_fit: 'ngắn'}, w)}, {done: 4, scored: 5, total: 80});
  assert.equal(api.readSheet({...full, s_fit: ''}).at, 's_fit'); assert.equal(api.readSheet({...full, s_fit: '6'}).at, 's_fit');
  assert.equal(api.readSheet({...full, r_scale: 'x'}).at, 'r_scale'); assert.equal(api.readSheet({...full, recommend: 'lạ'}).at, 'recommend');
  t.ok('coord', 'assign', 'm5', {experts: ['ex4', 'ex6']}); t.no('ex4', 'saveDraft', 'm5', full);
  t.ok('ex4', 'acceptReview', 'm5'); t.ok('ex4', 'saveDraft', 'm5', {s_fit: '3'});
  const a = () => api.assignmentOf(api.findCase('m5'), t.as('ex4')); assert.ok(a().draftAt); assert.equal(a().draft.s_fit, '3');
  t.ok('ex4', 'submitReview', 'm5', full); assert.equal('draft' in a() || 'draftAt' in a(), false); assert.equal(a().review.scores.fit.score, 4);
});
test('chuyên gia tự tạm ngừng phần của mình; điều phối viên tạm ngừng thì chỉ họ mở lại', () => {
  const t = boot(), {api} = t;
  t.no('ex4', 'pauseExpert', 'ex5', {reason: long}); t.no('ex4', 'pauseExpert', 'ex4', {reason: 'bận'});
  t.ok('ex4', 'pauseExpert', 'ex4', {reason: long}); assert.equal(api.findExpert('ex4').pause.by, 'ex4');
  t.no('coord', 'assign', 'm5', {experts: ['ex4', 'ex6']}); t.no('ex5', 'resumeExpert', 'ex4');
  t.ok('ex4', 'resumeExpert', 'ex4');
  t.ok('coord', 'pauseExpert', 'ex4', {reason: long}); t.no('ex4', 'resumeExpert', 'ex4'); t.ok('coord', 'resumeExpert', 'ex4');
  t.no('ex4', 'saveExpert', 'ex4', person()); t.no('auth', 'pauseExpert', 'ex4', {reason: long});
});
test('phiếu của vòng cũ không ghi được vào vòng mới; nháp mới hơn không bị ghi đè', () => {
  const t = boot(), {api} = t, full = sheet(api, 4), key = () => api.sheetKey(api.findCase('m5'), api.assignmentOf(api.findCase('m5'), t.as('ex4')));
  t.ok('coord', 'assign', 'm5', {experts: ['ex4', 'ex6']}); t.ok('ex4', 'acceptReview', 'm5'); const old = key();
  t.ok('ex4', 'saveDraft', 'm5', {s_fit: '1', sheet: old, base: ''});
  t.no('ex4', 'saveDraft', 'm5', {s_fit: '2', sheet: old, base: ''}); assert.equal(t.run('ex4', 'saveDraft', 'm5', {s_fit: '2', base: ''}).newer, true);
  t.ok('ex4', 'saveDraft', 'm5', {s_fit: '2', sheet: old});
  api.findCase('m5').evalSetup.version = 2; api.persist(); assert.notEqual(key(), old);
  t.no('ex4', 'saveDraft', 'm5', {...full, sheet: old}); t.no('ex4', 'submitReview', 'm5', {...full, sheet: old});
  t.ok('ex4', 'submitReview', 'm5', {...full, sheet: key()});
});
test('điều phối viên đặt tạm ngừng đè lên phần chuyên gia tự báo; ngày hỏng không làm lỗi trang', () => {
  const t = boot(), {api} = t;
  t.ok('ex4', 'pauseExpert', 'ex4', {reason: long}); t.no('ex4', 'pauseExpert', 'ex4', {reason: long});
  t.ok('coord', 'pauseExpert', 'ex4', {reason: long}); t.no('ex4', 'resumeExpert', 'ex4'); t.no('coord', 'pauseExpert', 'ex4', {reason: long});
  const c = api.findCase('m5'); c.statusAt = 'hỏng'; assert.equal(api.dueInfo(c), null);
});

/* ---------- Phân công theo khâu ---------- */
const plain = v => JSON.parse(JSON.stringify(v)), lastLog = api => { const l = api.db.log.at(-1); return [l.action, l.detail]; };
test('phân công theo khâu: giao, đổi và bỏ từng khâu; khâu lạ, cán bộ lạ và lần gửi không đổi gì bị từ chối', () => {
  const t = boot(), {api} = t, id = t.run('coord', 'createCase', '', {title: 'Hồ sơ giấy', author: 'A', problem: 'P'}).id, c = () => api.findCase(id), before = JSON.stringify(c());
  assert.deepEqual(Object.keys(api.STEP_WORK), ['received', 'review', 'eligible', 'evaluating', 'decided', 'followup']); assert.equal('stepHandlers' in c(), false);
  for (const p of [undefined, {}, {review: ''}, {review: 'cb9'}, {review: 'constructor'}, {review: 5}, {review: null}, {review: ['cb1']}, {closed: 'cb1'}, {supplement: 'cb1'}, {handler: 'cb1'}, {review: 'cb1', la: ''}]) t.no('coord', 'assignSteps', id, p);
  t.ok('coord', 'assignSteps', id, {received: 'cb2', review: 'cb1', eligible: '', evaluating: 'cb3', decided: '', followup: ''});
  assert.deepEqual(plain(c().stepHandlers), {received: 'cb2', review: 'cb1', evaluating: 'cb3'}, 'khâu để trống không có mục');
  assert.deepEqual(lastLog(api), ['Phân công theo khâu', 'Tiếp nhận: Trương Quốc Bảo; Rà soát, phân loại: Nguyễn Hoài An; Điều phối thẩm định: Đậu Thị Minh Châu']);
  t.no('coord', 'assignSteps', id, {received: 'cb2', review: 'cb1', eligible: '', evaluating: 'cb3', decided: '', followup: ''});
  t.ok('coord', 'assignSteps', id, {review: 'cb3', evaluating: ''}); assert.deepEqual(plain(c().stepHandlers), {received: 'cb2', review: 'cb3'}, 'khâu không gửi lên thì giữ nguyên');
  assert.deepEqual(lastLog(api), ['Phân công theo khâu', 'Rà soát, phân loại: Đậu Thị Minh Châu; Điều phối thẩm định: bỏ giao riêng']);
  t.ok('coord', 'assignSteps', id, {received: '', review: ''}); assert.equal('stepHandlers' in c(), false, 'bỏ hết thì không còn trường này'); assert.equal(JSON.stringify(c()), before, 'hồ sơ trở lại đúng như lúc chưa phân công');
  c().stepHandlers = {review: 'x', la: 'cb1', eligible: 7}; assert.equal(api.stepHandler(c(), 'review'), ''); assert.equal(api.stepHandler(c(), 'la'), '');
  t.ok('coord', 'assignSteps', id, {decided: 'cb1'}); assert.deepEqual(plain(c().stepHandlers), {decided: 'cb1'}, 'mục hỏng trong kho bị bỏ khi ghi lại');
});
test('phân công theo khâu: khâu đã qua bị khóa, chỉ điều phối viên làm được và không làm được ở hồ sơ đã kết thúc', () => {
  const t = boot(), {api} = t, id = t.run('coord', 'createCase', '', {title: 'Hồ sơ giấy', author: 'A', problem: 'P'}).id, c = () => api.findCase(id);
  for (const who of ['ex1', 'auth', 'tech']) { assert.equal(api.allowed('assignSteps', c(), t.as(who)), false, who); t.no(who, 'assignSteps', id, {review: 'cb1'}); }
  assert.equal(api.allowed('assignSteps', c(), t.as('coord')), true);
  t.ok('coord', 'assignSteps', id, {received: 'cb2', review: 'cb1'}); t.ok('coord', 'startReview', id);
  assert.deepEqual(Object.keys(api.STEP_WORK).filter(k => api.stepLocked(c(), k)), ['received']);
  t.no('coord', 'assignSteps', id, {received: 'cb1'}); t.no('coord', 'assignSteps', id, {received: ''}); t.no('coord', 'assignSteps', id, {received: 'cb3', eligible: 'cb1'});
  t.ok('coord', 'assignSteps', id, {received: 'cb2', eligible: 'cb3'}); assert.deepEqual(plain(c().stepHandlers), {received: 'cb2', review: 'cb1', eligible: 'cb3'}, 'khâu đã qua gửi đúng giá trị cũ thì bỏ qua');
  t.ok('coord', 'closeCase', id, {kind: 'done', reason: long}); assert.equal(api.allowed('assignSteps', c(), t.as('coord')), false); t.no('coord', 'assignSteps', id, {followup: 'cb1'});
  assert.equal(api.allowed('assignSteps', api.findCase('m11'), t.as('coord')), false);
});
test('người đang lo hồ sơ: cán bộ của khâu hiện tại, chờ bổ sung tính là khâu rà soát, chưa giao riêng thì cán bộ phụ trách chung', () => {
  const t = boot(), {api} = t, id = t.run('coord', 'createCase', '', {title: 'Hồ sơ giấy', author: 'A', problem: 'P'}).id, c = () => api.findCase(id), now = () => api.handlerNow(c());
  assert.equal(now(), '');
  t.ok('coord', 'setHandler', id, {handler: 'cb3'}); assert.equal(now(), 'cb3');
  t.ok('coord', 'assignSteps', id, {received: 'cb2', review: 'cb1'}); assert.equal(now(), 'cb2'); assert.equal(c().handler, 'cb3', 'cán bộ phụ trách chung giữ nguyên');
  t.ok('coord', 'startReview', id); assert.equal(now(), 'cb1');
  t.ok('coord', 'requestSupplement', id, {message: long}); assert.equal(c().status, 'supplement'); assert.equal(now(), 'cb1');
  t.ok('coord', 'assignSteps', id, {review: ''}); assert.equal(now(), 'cb3');
  t.ok('coord', 'setHandler', id, {handler: 'cb2'}); assert.equal(now(), 'cb2'); assert.deepEqual(plain(c().stepHandlers), {received: 'cb2'}, 'giao phụ trách chung không đụng tới phân công theo khâu');
  c().handler = 'la'; assert.equal(now(), '', 'mã cán bộ lạ trong kho không hiện thành người phụ trách');
  assert.deepEqual(Object.fromEntries(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm9', 'm10', 'm11'].map(k => [k, api.handlerNow(api.findCase(k))])), {m1: 'cb2', m2: 'cb1', m3: 'cb1', m4: '', m5: 'cb3', m6: 'cb3', m7: 'cb1', m9: '', m10: '', m11: ''});
  assert.equal(api.findCase('m3').handler, 'cb2'); assert.deepEqual(plain(api.findCase('m1').stepHandlers), {received: 'cb2', review: 'cb1', evaluating: 'cb3'}); assert.equal('stepHandlers' in api.findCase('m2'), false);
});
test('danh sách hồ sơ: cột và bộ lọc Phụ trách theo người đang lo hồ sơ', () => {
  const admin = read('admin.js'), pieces = [/^const NO_FILTER = .*$/m, /^const filters = .*$/m, /^const esc = .*$/m, /^function filteredCases\(\) \{[\s\S]*?^\}/m, /^const inCharge = .*$/m].map(re => re.exec(admin)[0]).join('\n');
  const store = new Map(), localStorage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k)};
  const page = vm.runInNewContext(read('data-province.js') + read('data-business.js') + read('data.js') + read('admin-core.js') + ';loadStore();let actor=OFFICERS[0];const periodCases=()=>db.cases,caseSorts={"":()=>0};' + pieces + ';({filters,filteredCases,inCharge,findCase,execute})', {localStorage, console});
  const by = who => { page.filters.handler = who; return plain(page.filteredCases().map(c => c.id)).sort(); };
  assert.deepEqual(by('cb1'), ['m2', 'm3', 'm7']); assert.deepEqual(by('cb2'), ['m1'], 'm3 do cán bộ khác rà soát nên không còn trong danh sách của cán bộ phụ trách chung');
  assert.deepEqual(by('cb3'), ['m5', 'm6']); assert.deepEqual(by('none'), ['m10', 'm11', 'm4', 'm8', 'm9']); assert.equal(by('').length, 11);
  assert.equal(page.inCharge(page.findCase('m3')), 'Nguyễn Hoài An<small>Rà soát, phân loại</small><small>Phụ trách chung: Trương Quốc Bảo</small>', 'cán bộ phụ trách chung khác người của khâu thì hiện cả hai'); assert.equal(page.inCharge(page.findCase('m1')), 'Trương Quốc Bảo<small>Tiếp nhận</small>'); assert.equal(page.inCharge(page.findCase('m2')), 'Nguyễn Hoài An'); assert.match(page.inCharge(page.findCase('m4')), /Chưa giao/);
  assert.equal(page.execute('assignSteps', 'm4', {review: 'cb2'}, page.findCase && {id: 'coord'}).error, undefined); assert.deepEqual(by('cb2'), ['m1', 'm4'], 'hồ sơ chờ bổ sung theo cán bộ rà soát');
});

/* Cùng một quy tắc làm sạch ở cổng (dist/app.js), trang quản trị và máy chủ (server/experts.js): ba nơi phải cho cùng kết quả. */
test('tài liệu tác giả khai: cổng, trang quản trị và máy chủ làm sạch tên và dung lượng như nhau', () => {
  const MB = 1024 * 1024, raw = [null, 'a.pdf', [1], {size: 3}, {name: ' De\u200e-\u061can\u202e\u2028\u2029\u200b\u200c\u200d\u2060\ufeff\u0085\u0007.pdf ', size: 1200, id: 'x', url: 'https://la.example'}, {name: '\u200f\u2060', size: 5}, {name: 'am.docx', size: -1}, {name: 'le.pdf', size: 1.5}, {name: 'chu.png', size: '9'}, {name: 'to.pdf', size: 20 * MB + 1}, {name: 'vua.pdf', size: 20 * MB}, {name: 'thua.pdf', size: 6}];
  const want = [{name: 'De-an.pdf', size: 1200}, {name: 'am.docx', size: 0}, {name: 'le.pdf', size: 0}, {name: 'chu.png', size: 0}, {name: 'to.pdf', size: 0}];
  const core = vm.runInNewContext(read('admin-core.js').replace(/^loadStore\(\);?$/m, '') + ';listedFiles', {localStorage: {getItem: () => null, setItem() {}, removeItem() {}}, console});
  assert.deepEqual(plain(core({files: raw})), want);
  const app = read('app.js'), portal = vm.runInNewContext(['FILE_TYPES', 'FILE_JUNK', 'ideaFiles'].map(n => new RegExp('^const ' + n + '\\b.*$', 'm').exec(app)[0]).join('\n') + ';ideaFiles');
  assert.deepEqual(plain(portal({files: raw})), want);
  const rule = s => /FILE_JUNK = (\/.*?\/g)/.exec(s)[1]; assert.equal(rule(read('admin-core.js')), rule(fs.readFileSync(path.join(__dirname, '../server/experts.js'), 'utf8')), 'máy chủ dùng đúng bộ ký tự bị bỏ của trang quản trị');
  assert.equal(/FILE_JUNK=(\/.*?\/g)/.exec(app)[1], rule(read('admin-core.js')));
});

test('kho minh họa lưu từ trước nhận phân công theo khâu mẫu, trừ hồ sơ người dùng đã tự phân công; tên phụ trách chung sai mã bị từ chối', () => {
  const src = read('data-province.js') + read('data-business.js') + read('data.js') + read('admin-core.js') + ';loadStore();({db,findCase,execute,findActor,COMMANDS})', load = db => vm.runInNewContext(src, {console, TextEncoder, localStorage: {getItem: k => db && k.includes('admin') ? JSON.stringify(db) : null, setItem() {}}});
  const plain = v => JSON.parse(JSON.stringify(v)), fresh = load(), seeded = id => plain(fresh.findCase(id).stepHandlers), old = plain(fresh.db);
  for (const c of old.cases) delete c.stepHandlers;
  old.log.push({at: new Date().toISOString(), actor: 'cb1', ref: 'm3', code: 'x', action: fresh.COMMANDS.assignSteps.label, detail: ''});
  const now = load(old);
  assert.deepEqual(plain(now.findCase('m1').stepHandlers), seeded('m1')); assert.deepEqual(plain(now.findCase('m6').stepHandlers), seeded('m6'));
  assert.equal('stepHandlers' in now.findCase('m3'), false, 'người dùng đã bỏ phân công thì không thêm lại'); assert.equal('stepHandlers' in now.findCase('m2'), false);
  const kept = plain(fresh.db); kept.cases.find(c => c.id === 'm1').stepHandlers = {review: 'cb3'}; assert.deepEqual(plain(load(kept).findCase('m1').stepHandlers), {review: 'cb3'}, 'phân công đang có giữ nguyên');
  for (const handler of ['constructor', 'toString', '__proto__', 'cb9']) assert.ok(now.execute('setHandler', 'm2', {handler}, now.findActor('coord')).error, handler);
});
