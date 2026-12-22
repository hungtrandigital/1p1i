// Trang quản trị với kho dùng chung trên máy chủ. Chạy: node --test tests/admin-remote.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '../dist', f), 'utf8');
const source = read('data-province.js') + read('data-business.js') + read('data.js') + read('admin-core.js');
const copy = v => JSON.parse(JSON.stringify(v));

/* Máy chủ giả theo đúng hợp đồng: rev phải khớp, lệch thì 409. */
/* Sổ nhận: srv.submissions là trạng thái mới nhất của từng tài khoản; mỗi (mã, số phiên bản) lần đầu thấy được ghi với số thứ tự tăng dần. */
function ledger(srv, after) {
  srv.rows ||= []; const users = new Map((Array.isArray(srv.submissions) ? srv.submissions : []).filter(s => s).map(s => [s.userId, s])), add = r => { if (!srv.rows.some(x => ['userId', 'kind', 'id', 'n'].every(k => x[k] === r[k]))) srv.rows.push({...r, seq: srv.seq = (srv.seq || 0) + 1}); };
  srv.rows = srv.rows.filter(r => users.has(r.userId));
  for (const s of users.values()) {
    for (const p of Array.isArray(s.customChallenges) ? s.customChallenges : []) add({userId: s.userId, kind: 'p', id: p?.id, n: 1, data: p});
    for (const i of Array.isArray(s.ideas) ? s.ideas : []) if (i?.submitted) add({userId: s.userId, kind: 'i', id: i.id, n: i.submission?.version, receivedAt: i.submission?.receivedAt || null, claimedAt: i.submission?.at, data: i.submission?.data});
  }
  const out = new Map();
  for (const {userId, kind, id, ...r} of srv.rows.filter(r => r.seq > after)) {
    if (!out.has(userId)) out.set(userId, {userId, author: users.get(userId).author, ideas: [], customChallenges: []}); const to = out.get(userId);
    if (kind === 'p') { to.customChallenges.push({id, ...r}); continue; }
    let i = to.ideas.find(x => x.id === id); if (!i) to.ideas.push(i = {id, versions: []}); i.versions.push(r);
  }
  return {seq: Math.max(after, srv.seq || 0), submissions: [...out.values()]};
}
const fakeServer = state => ({rev: state ? 1 : 0, state: state ? copy(state) : null, submissions: [], me: {id: 's1', name: 'Cán bộ A', staff: true}, puts: 0, fail: null, before: null});
function browser(srv, hostname = 'localhost') {
  const store = new Map();
  const fetch = async (url, {method, body}) => {
    const key = method + ' ' + url, out = (status, data) => ({ok: status < 400, status, headers: {get: () => 'application/json'}, json: async () => copy(data)});
    if (srv.down) { srv.down--; throw new Error('offline'); }
    if (srv.fail?.(key)) { const s = srv.fail(key); if (s.cut) return {...out(200, {}), json: async () => { throw new Error('đứt giữa chừng'); }}; if (s.html) return {...out(200, {}), headers: {get: () => 'text/html'}}; if (!s.status) throw new Error('offline'); return out(s.status, {error: 'x'}); }
    if (key === 'GET /api/me') return out(200, {user: srv.me});
    if (key === 'GET /api/admin-state') return out(200, {rev: srv.rev, state: srv.state});
    const after = /^GET \/api\/submissions\?after=(\d+)$/.exec(key); if (after) return out(200, ledger(srv, +after[1]));
    if (key === 'PUT /api/admin-state') {
      const hook = srv.before; srv.before = null; await hook?.();
      const p = JSON.parse(body); if (p.user !== srv.me.id) return out(409, {error: 'account_changed'}); if (p.rev !== srv.rev) return out(409, {error: 'state_conflict'});
      srv.state = p.state; srv.puts++; srv.rev++; if (srv.loseReply) { srv.loseReply = false; srv.down = srv.downAfter || 0; throw new Error('mất phản hồi'); } return out(200, {rev: srv.rev});
    }
    const mine = srv.expert && await srv.expert(key, body && JSON.parse(body)); if (mine) { if (mine.cut) throw new Error('mất phản hồi'); return out(...mine); }
    return out(404, {error: 'not_found'});
  };
  const localStorage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k)};
  const api = vm.runInNewContext(source + ';({get db(){return db},get remote(){return remote},connect,pull,change,execute,findCase,findProblem,findActor,outdated,aiFindings,MOVED,manage,accountState,hasAccount,sheetKey,standIn,verify,serial,drop(){remote=null;db=undefined},expertTasks,CRITERIA,DIMS,loadStore,bulk:globalThis.bulk})', {console, TextEncoder, setTimeout, localStorage, fetch, location: {protocol: 'https:', hostname}});
  /* Như trang thật: base là kho lúc người dùng nhìn thấy trang. */
  const run = (who, cmd, id, p, base = api.db, op) => api.change(() => api.outdated(base, cmd, id) ? api.MOVED : api.execute(cmd, id, p, api.findActor(who)), op, JSON.stringify(p));
  return {api, store, run};
}
const idea = (over = {}, data = {}) => ({id: 'x1', submitted: '22/12/2026', submission: {version: 1, at: new Date().toISOString(), author: {name: 'A', email: 'a@example.com'}, data: {title: 'T', problem: 'P', solution: 'S', challenge: 'na1', ...data}}, ...over});
const from = (userId, ideas, customChallenges = []) => ({userId, author: {name: userId}, ideas, customChallenges});

/* Kho có sẵn hồ sơ mẫu, chỉ để thử thao tác. */
const samples = (() => { const b = browser(fakeServer()); b.api.loadStore(); return copy(b.api.db); })();

test('hai tài khoản trùng mã ý tưởng thành hai hồ sơ; không ghi hồ sơ thật vào trình duyệt', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea()]), from('u2', [idea()])];
  const a = browser(srv); await a.api.connect();
  assert.deepEqual(copy(a.api.db.cases.filter(c => c.userId).map(c => [c.id, c.userId, c.ideaId]).sort()), [['p-u1-x1', 'u1', 'x1'], ['p-u2-x1', 'u2', 'x1']]);
  assert.equal(srv.rev, 1);
  assert.equal(srv.state.log.filter(l => l.account).length, 0, 'nhật ký minh họa không mang tên cán bộ');
  await a.api.pull(); assert.equal(srv.rev, 1, 'không có gì mới thì không ghi');
  assert.equal(a.store.size, 0);
});

test('bài toán riêng không đè đề mẫu, không tự công bố được', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea()], [{id: 'na1', title: 'Của tôi', status: 'published', kind: '"><b>'}])];
  const a = browser(srv); await a.api.connect();
  const mine = a.api.findProblem('p-u1-na1');
  assert.deepEqual([mine.status, mine.kind, mine.portalId, mine.userId], ['proposed', undefined, 'na1', 'u1']);
  assert.notEqual(a.api.findProblem('na1').data.title, 'Của tôi');
  assert.equal(a.api.findCase('p-u1-x1').problemId, 'p-u1-na1');
});

test('dữ liệu hỏng của một tài khoản không chặn hồ sơ khác', async () => {
  const bad = [null, 5, {id: 'n', submitted: 1, submission: {version: 1, data: null}}, {id: '"><img>', submitted: 1, submission: idea().submission}, idea({id: 'odd', submission: {version: 'x', at: 'hôm qua', data: {title: {a: 1}, challenge: 7}}}), idea({id: 'late', submission: {version: 1, at: '2999-01-01', data: {title: 'z'}}}), idea({id: 'poison'}, {title: {toString: null}, problem: [1]}), idea({id: ['arr']}), idea({id: {toString: null}})];
  const srv = fakeServer(); srv.submissions = [null, {userId: 'u"1', ideas: [idea()]}, from('u1', bad, [{id: 'q', title: {toString: null}, org: {toString: null}}]), from('u2', [idea()])];
  const a = browser(srv); await a.api.connect();
  assert.deepEqual(copy(a.api.db.cases.filter(c => c.userId).map(c => c.id).sort()), ['p-u1-late', 'p-u1-poison', 'p-u2-x1'], 'phiên bản không có số của máy chủ thì bỏ qua');
  assert.ok(Date.parse(a.api.findCase('p-u1-late').receivedAt) <= Date.now());
});

test('hai cán bộ lưu cùng lúc: giữ cả hai thao tác', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea()]), from('u2', [idea()])];
  const a = browser(srv), b = browser(srv); await a.api.connect(); const meA = srv.me, meB = {id: 's2', name: 'Cán bộ B', staff: true}; srv.me = meB; await b.api.connect(); srv.me = meA;
  // Mỗi người một phiên đăng nhập, nên đổi srv.me theo người đang gửi.
  srv.before = async () => { srv.me = meB; await b.run('coord', 'startReview', 'p-u2-x1'); srv.me = meA; };
  const r = await a.run('coord', 'startReview', 'p-u1-x1');
  assert.equal(r.error, undefined);
  const st = id => srv.state.cases.find(c => c.id === id).status;
  assert.deepEqual([st('p-u1-x1'), st('p-u2-x1')], ['review', 'review']);
  assert.deepEqual(srv.state.log.filter(l => l.action === srv.state.log.at(-1).action).slice(-2).map(l => l.account), ['Cán bộ B', 'Cán bộ A']);
});

test('hai cán bộ làm cùng một bước: người sau được báo, không chạy hai lần', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea()])];
  const a = browser(srv), b = browser(srv); await a.api.connect(); await b.api.connect();
  srv.before = () => b.run('coord', 'startReview', 'p-u1-x1');
  assert.ok((await a.run('coord', 'startReview', 'p-u1-x1')).error);
  assert.equal(a.api.findCase('p-u1-x1').status, 'review');
  assert.equal(srv.state.log.filter(l => l.ref === 'p-u1-x1').length, 2);
});

test('mất mạng khi lưu: báo lỗi và trả dữ liệu về như cũ', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea()])];
  const a = browser(srv); await a.api.connect();
  srv.fail = k => k.startsWith('PUT') && {};
  assert.match((await a.run('coord', 'startReview', 'p-u1-x1')).error, /Mất kết nối/);
  assert.equal(a.api.findCase('p-u1-x1').status, 'received');
  srv.fail = () => ({status: 401});
  assert.match((await a.run('coord', 'startReview', 'p-u1-x1')).error, /Đăng nhập lại/);
  srv.fail = null; await a.api.connect();
  assert.equal((await a.run('coord', 'startReview', 'p-u1-x1')).error, undefined);
});

test('kho đầy khi nhận hồ sơ mới: vẫn mở được dữ liệu đã lưu', async () => {
  const srv = fakeServer(), a = browser(srv); await a.api.connect();
  srv.submissions = [from('u1', [idea()])]; srv.fail = k => k.startsWith('PUT') && {status: 413};
  const b = browser(srv); await b.api.connect();
  assert.equal(b.api.findCase('p-u1-x1'), undefined); assert.match(b.api.remote.warning, /đầy/);
});

test('không có /api thì dùng kho trình duyệt; lỗi máy chủ thì không', async () => {
  for (const fail of [() => ({status: 404}), () => ({html: true})]) {
    const srv = fakeServer(); srv.fail = fail; const a = browser(srv); await a.api.connect();
    assert.equal(a.api.remote, null); assert.ok(a.store.has('innovationworks-admin-v1'));
  }
  for (const fail of [() => ({}), () => ({status: 503}), k => k.includes('admin-state') && {cut: true}, k => k.includes('submissions') && {}]) {
    const srv = fakeServer(); srv.fail = fail; const a = browser(srv);
    await assert.rejects(a.api.connect()); assert.equal(a.store.size, 0); assert.equal(a.api.db, undefined);
  }
});

test('tác giả gửi bản bổ sung thì hồ sơ quay lại rà soát', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea()])];
  const a = browser(srv); await a.api.connect();
  await a.run('coord', 'startReview', 'p-u1-x1');
  const r = await a.run('coord', 'requestSupplement', 'p-u1-x1', {message: 'Bổ sung số liệu hiện trạng của khu dân cư', fields: 'problem'});
  assert.equal(r.error, undefined);
  assert.equal(srv.state.cases.find(c => c.userId === 'u1').status, 'supplement');
  srv.submissions[0].ideas[0].submission.version = 2;
  await a.api.pull();
  const c = srv.state.cases.find(x => x.userId === 'u1');
  assert.deepEqual([c.status, c.versions.length, c.supplement], ['review', 2, null]);
});

test('tác giả và thời điểm nhận lấy từ máy chủ, không theo dữ liệu người dùng ghi', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea({submission: {...idea().submission, at: '1990-01-01T00:00:00Z', author: {name: 'Mạo danh'}}})])];
  const a = browser(srv); await a.api.connect(); const c = a.api.findCase('p-u1-x1');
  assert.equal(c.author.name, 'u1'); assert.ok(Date.now() - Date.parse(c.receivedAt) < 60000);
});

test('một tài khoản gửi quá nhiều không chặn hồ sơ của người khác', async () => {
  const srv = fakeServer(), a = browser(srv), big = 'ă'.repeat(20000), fat = {title: 'T', problem: big, solution: big, users: big, risks: big, tests: big};
  await a.api.connect();
  for (let v = 1; v <= 12; v++) {
    srv.submissions = [from('u1', Array.from({length: 9}, (_, i) => idea({id: 'i' + v + '-' + i}, fat))), from('u2', [idea()])];
    await a.api.pull();
  }
  assert.ok(a.api.findCase('p-u2-x1'));
  assert.ok(JSON.stringify(srv.state.cases.filter(c => c.userId === 'u1')).length < 4e5);
  for (let v = 2; v < 60; v++) { srv.submissions = [from('u3', [idea({submission: {...idea().submission, version: v}})])]; await a.api.pull(); }
  assert.equal(a.api.findCase('p-u3-x1').versions.length, 1, 'chưa ai xem thì chỉ giữ bản mới nhất');
});

test('nội dung rất dài không làm đứng trang', async () => {
  const srv = fakeServer(), long = 'a'.repeat(10000), data = Object.fromEntries(['title', 'problem', 'solution', 'users', 'assumptions', 'evidence', 'risks', 'outcome', 'milestones', 'resources', 'deliverables', 'tests', 'links'].map(k => [k, long]));
  srv.submissions = [from('u1', [idea({}, data)])]; const a = browser(srv); await a.api.connect();
  const t = Date.now(); a.api.aiFindings(a.api.findCase('p-u1-x1')); assert.ok(Date.now() - t < 200, Date.now() - t + 'ms');
});

test('mục đã đổi sau khi mở trang: không lưu đè, không duyệt bản chưa xem', async () => {
  const srv = fakeServer(samples); srv.submissions = [from('u1', [idea()])];
  const a = browser(srv), b = browser(srv); await a.api.connect(); await b.api.connect();
  const seen = a.api.db, form = kpi => ({title: 'Tên mới', org: 'O', kpi});
  await b.run('coord', 'standardize', 'na1', {}); // có thể không hợp lệ, không ảnh hưởng phép thử
  const p = b.api.db.problems.find(x => x.status === 'proposed' || x.status === 'standardizing').id;
  assert.equal((await b.run('coord', 'saveProblem', p, form('KPI của B'))).error, undefined);
  assert.equal((await a.run('coord', 'saveProblem', p, form(''), seen)).moved, true);
  assert.equal(srv.state.problems.find(x => x.id === p).data.kpi, 'KPI của B');
  const before = srv.state.config.ai; await a.api.pull(); await b.api.pull(); const both = a.api.db;
  await b.run('coord', 'toggleAI', ''); assert.equal((await a.run('coord', 'toggleAI', '', {}, both)).moved, true);
  assert.equal(srv.state.config.ai, !before);
});

test('chuyên gia gửi phiếu không bị chặn khi hồ sơ có phiếu của người khác', async () => {
  const srv = fakeServer(samples), a = browser(srv), b = browser(srv); await a.api.connect(); await b.api.connect();
  await a.run('coord', 'assign', 'm5', {experts: ['ex4', 'ex6']}); await b.api.pull(); const seen = a.api.db;
  assert.equal((await b.run('ex6', 'acceptReview', 'm5')).error, undefined);
  assert.equal((await a.run('ex4', 'acceptReview', 'm5', {}, seen)).error, undefined);
  assert.deepEqual(srv.state.cases.find(c => c.id === 'm5').assignments.map(x => x.state), ['accepted', 'accepted']);
});

test('chưa lưu xong thì trang chưa hiện kết quả; tải lại và lưu xếp hàng, không mất hồ sơ', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea()])];
  const a = browser(srv); await a.api.connect();
  let during; srv.before = () => { during = a.api.findCase('p-u1-x1').status; };
  const save = a.run('coord', 'startReview', 'p-u1-x1'); srv.submissions.push(from('u2', [idea()]));
  await Promise.all([save, a.run('coord', 'addNote', 'p-u1-x1', {note: 'Ghi chú đủ dài để lưu'})]);
  assert.equal(during, 'received');
  await a.api.pull(); assert.ok(srv.state.cases.some(c => c.id === 'p-u2-x1')); assert.equal(a.api.remote.rev, srv.rev);
});

test('chưa đăng nhập hoặc không phải cán bộ: báo lỗi, không mở kho trình duyệt', async () => {
  for (const me of [null, {name: 'X', staff: false}]) { const srv = fakeServer(); srv.me = me; const a = browser(srv); await assert.rejects(a.api.connect(), e => [401, 403].includes(e.status)); assert.equal(a.store.size, 0); }
});

/* ---------- Lỗi của lượt review vòng một ---------- */
test('kho chung bắt đầu không có hồ sơ và chuyên gia hư cấu, vẫn có danh mục bài toán', async () => {
  const srv = fakeServer(), a = browser(srv); await a.api.connect();
  assert.deepEqual([srv.state.cases.length, srv.state.experts.length], [0, 0]); assert.ok(srv.state.problems.length > 20);
  await a.api.pull(); assert.equal(srv.state.experts.length, 0);
});
test('đã là cán bộ thì 404 của kho hay hồ sơ gửi đến là lỗi, không quay về kho trình duyệt', async () => {
  for (const part of ['admin-state', 'submissions']) {
    const srv = fakeServer(); srv.fail = k => k.includes(part) && {status: 404}; const a = browser(srv);
    await assert.rejects(a.api.connect()); assert.deepEqual([a.store.size, a.api.db, a.api.remote], [0, undefined, null]);
  }
});
test('hàng loạt: không đè người phụ trách vừa đổi, không rà soát bản chưa xem', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea(), idea({id: 'x2'})])]; const a = browser(srv), b = browser(srv); await a.api.connect(); await b.api.connect();
  const seen = a.api.db, all = (name, p) => a.api.change(() => a.api.bulk(seen, name, ['p-u1-x1', 'p-u1-x2'], p, a.api.findActor('coord')));
  await b.run('coord', 'setHandler', 'p-u1-x1', {handler: 'cb1'}); const r = await all('setHandler', {handler: 'cb2'});
  assert.deepEqual([copy(r.moved), srv.state.cases.find(c => c.id === 'p-u1-x1').handler, srv.state.cases.find(c => c.id === 'p-u1-x2').handler], [['p-u1-x1'], 'cb1', 'cb2']);
  srv.submissions = [from('u1', [idea({submission: {...idea().submission, version: 2, data: {title: 'KHÁC'}}}), idea({id: 'x2'})])]; await a.api.pull();
  assert.ok((await all('startReview', {})).error); assert.ok(srv.state.cases.every(c => c.status === 'received'));
});
test('đổi tài khoản ở tab khác: thao tác bị từ chối, nhật ký không mang tên người trước', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea()])]; const a = browser(srv); await a.api.connect();
  srv.me = {id: 's2', name: 'Cán bộ B', staff: true}; const r = await a.run('coord', 'startReview', 'p-u1-x1');
  assert.match(r.error, /tài khoản khác/); assert.equal(srv.state.cases[0].status, 'received'); assert.equal(srv.state.log.some(l => l.account), false);
});
test('mất phản hồi rồi gửi lại: chỉ ghi một lần', async () => {
  for (const [cmd, id, p] of [['addNote', 'p-u1-x1', {note: 'Ghi chú đủ dài để lưu'}], ['createCase', '', {title: 'Hồ sơ giấy mới', author: 'Nguyễn A'}], ['createProblem', '', {title: 'Bài toán mới', org: 'Đơn vị A'}]]) for (const downAfter of [0, 2]) {
    const srv = fakeServer(); srv.submissions = [from('u1', [idea()])]; const a = browser(srv); await a.api.connect();
    const size = () => [srv.state.cases.length, srv.state.problems.length, srv.state.cases.find(c => c.userId).notes?.length || 0].reduce((x, y) => x + y), before = size();
    Object.assign(srv, {loseReply: true, downAfter}); const first = await a.run('coord', cmd, id, p, a.api.db, 'op-1');
    assert.equal(!!first.ok, !downAfter, cmd); // có mạng lại ngay thì tự nhận ra đã lưu
    const again = await a.run('coord', cmd, id, p, a.api.db, 'op-1'); assert.ok(again.ok); assert.equal(size(), before + 1, cmd); if (cmd !== 'addNote') assert.ok(again.id);
  }
});
test('một tài khoản gửi lại nhiều lần không làm nhật ký phình', async () => {
  const srv = fakeServer(), a = browser(srv); await a.api.connect(); const size = () => JSON.stringify(srv.state).length;
  const send = v => { srv.submissions = [from('u1', Array.from({length: 20}, (_, i) => idea({id: 'i' + i, submission: {...idea().submission, version: v}})))]; return a.api.pull(); };
  await send(1); const first = size(); for (let v = 2; v <= 40; v++) await send(v);
  assert.ok(size() < first * 1.05, first + ' → ' + size());
});
test('ghi chú của người khác không chặn thao tác, thay đổi khác thì chặn', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea()])]; const a = browser(srv), b = browser(srv); await a.api.connect(); await b.api.connect(); const seen = a.api.db;
  await b.run('coord', 'addNote', 'p-u1-x1', {note: 'Ghi chú đủ dài để lưu'}); assert.equal((await a.run('coord', 'startReview', 'p-u1-x1', {}, seen)).error, undefined);
  await b.api.pull(); assert.equal((await b.run('coord', 'closeCase', 'p-u1-x1', {kind: 'withdrawn', reason: 'Lý do đủ dài để lưu'}, seen)).moved, true);
});

test('ngày máy chủ ghi và ngày tác giả khai được phân biệt', async () => {
  const day = '2026-12-01T00:00:00.000Z', sub = x => idea({submission: {...idea().submission, at: day, ...x}});
  const srv = fakeServer(); srv.submissions = [from('u1', [sub({})]), from('u2', [sub({receivedAt: day})])]; const a = browser(srv); await a.api.connect();
  const v = id => a.api.findCase(id).versions[0]; assert.deepEqual([v('p-u1-x1').claimedAt, v('p-u1-x1').sentAt, v('p-u2-x1').sentAt, v('p-u2-x1').claimedAt], [day, undefined, day, undefined]);
});

/* ---------- Lỗi của lượt review vòng hai ---------- */
test('mất phản hồi: lần gửi sau có nội dung khác thì được báo, nội dung giống thì là đã lưu', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea()])]; const a = browser(srv); await a.api.connect();
  const note = t => a.run('coord', 'addNote', 'p-u1-x1', {note: t}, a.api.db, 'op-1');
  assert.ok((await note('')).error); srv.loseReply = true; const r = await note('Ghi chú đủ dài để lưu');
  assert.deepEqual([r.ok, r.repeated, r.changed], [true, true, false], 'lần gửi trống trước đó không tính');
  assert.equal((await note('Ghi chú đã sửa thêm sau đó')).changed, true); assert.equal(srv.state.cases[0].notes.length, 1);
});
test('gửi phiếu cũ khi máy khác đã lưu nháp mới hơn: dừng, nháp mới còn nguyên', async () => {
  const srv = fakeServer(samples), a = browser(srv), b = browser(srv); await a.api.connect(); await a.run('ex1', 'acceptReview', 'm6', {}); await b.api.connect();
  const sheet = t => ({...Object.fromEntries(['fit', 'novelty', 'feasible', 'impact', 'scale'].flatMap(k => [['s_' + k, '3'], ['r_' + k, t]])), recommend: 'approved', comment: ''});
  const first = await a.run('ex1', 'saveDraft', 'm6', {...sheet('Căn cứ bản cũ ở máy A'), base: ''}); assert.ok(first.at);
  await new Promise(r => setTimeout(r, 5)); await b.api.pull(); assert.ok((await b.run('ex1', 'saveDraft', 'm6', {...sheet('Căn cứ bản mới ở máy B'), base: first.at})).ok);
  const sent = await a.run('ex1', 'submitReview', 'm6', {...sheet('Căn cứ bản cũ ở máy A'), base: first.at}); assert.equal(sent.newer, true);
  const x = srv.state.cases.find(c => c.id === 'm6').assignments.find(x => x.expert === 'ex1'); assert.deepEqual([x.state, x.draft.r_fit], ['accepted', 'Căn cứ bản mới ở máy B']);
});
test('mất phản hồi khi lưu nháp và khi làm hàng loạt: trả đúng kết quả của lần đã lưu', async () => {
  const srv = fakeServer(samples), a = browser(srv); await a.api.connect(); await a.run('ex1', 'acceptReview', 'm6', {});
  Object.assign(srv, {loseReply: true, downAfter: 2}); const p = {comment: 'x', base: ''}; assert.equal((await a.run('ex1', 'saveDraft', 'm6', p, a.api.db, 'op-d')).unsure, true);
  const again = await a.run('ex1', 'saveDraft', 'm6', p, a.api.db, 'op-d'); assert.equal(again.at, srv.state.cases.find(c => c.id === 'm6').assignments.find(x => x.expert === 'ex1').draftAt);
  const seen = a.api.db, all = () => a.api.change(() => a.api.bulk(seen, 'startReview', ['m1', 'm9'], {}, a.api.findActor('coord')), 'op-b', 'k');
  Object.assign(srv, {loseReply: true, downAfter: 0}); const r = await all(); assert.deepEqual([copy(r.failed), copy(r.moved)], [['m9'], []]);
});
test('trên tên miền thật, thiếu máy chủ là lỗi chứ không dùng kho trình duyệt', async () => {
  for (const fail of [() => ({status: 404}), () => ({html: true})]) {
    const srv = fakeServer(); srv.fail = fail; const a = browser(srv, 'portal.example.test'); await assert.rejects(a.api.connect()); assert.equal(a.store.size, 0);
  }
});

/* ---------- Nội dung nằm ở sổ nhận của máy chủ ---------- */
test('hồ sơ chỉ có tham chiếu trong kho; bài toán được chép khi bắt đầu xử lý', async () => {
  const long = 'x'.repeat(9000), srv = fakeServer(); srv.submissions = [from('u1', [idea({}, {problem: long})], [{id: 'q1', title: 'Bài toán riêng', desc: long}])];
  const a = browser(srv), b = browser(srv), has = () => JSON.stringify(srv.state).includes(long); await a.api.connect(); await b.api.connect();
  assert.equal(has(), false); assert.equal(b.api.findCase('p-u1-x1').versions[0].data.problem, long); assert.equal(b.api.findProblem('p-u1-q1').data.desc, long);
  await b.run('coord', 'closeCase', 'p-u1-x1', {kind: 'withdrawn', reason: 'Hồ sơ gửi thử, không dùng'}); assert.equal(has(), false, 'đóng hồ sơ rác không tốn chỗ');
  await a.api.pull(); assert.equal((await a.run('coord', 'reopen', 'p-u1-x1', {reason: 'Lý do đủ dài để lưu'})).error, undefined); assert.equal(has(), false); assert.equal(a.api.findCase('p-u1-x1').versions[0].data.problem, long);
  await a.run('coord', 'saveProblem', 'p-u1-q1', {title: 'Tên đã sửa'}); const p = srv.state.problems.find(p => p.id === 'p-u1-q1'); assert.deepEqual([p.data.title, p.data.desc], ['Tên đã sửa', long]);
});
test('60 tài khoản dùng hết hạn mức vẫn không làm đầy kho', async () => {
  const srv = fakeServer(), big = 'x'.repeat(48000); srv.submissions = Array.from({length: 60}, (_, u) => from('u' + u, Array.from({length: 5}, (_, i) => idea({id: 'i' + i}, {problem: big})))); const a = browser(srv); await a.api.connect();
  assert.equal(srv.state.cases.length, 300); assert.ok(JSON.stringify(srv.state).length < 1e6); assert.equal(a.api.remote.warning, '');
});
test('không tải được nội dung thì khóa thao tác, không ghi nội dung trống vào kho', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea()])]; const a = browser(srv); await a.api.connect(); srv.submissions = []; const b = browser(srv); await b.api.connect();
  assert.match((await b.run('coord', 'startReview', 'p-u1-x1')).error, /Chưa tải được/); assert.equal(srv.state.cases[0].status, 'received');
  srv.submissions = [from('u1', [idea()])]; await b.api.pull(); assert.equal((await b.run('coord', 'startReview', 'p-u1-x1')).error, undefined); assert.equal(b.api.findCase('p-u1-x1').versions[0].data.title, 'T');
});

/* ---------- Tài khoản xem thử ---------- */
test('tài khoản xem thử: dùng dữ liệu mẫu ở ngăn riêng, không gọi API nào khác, không hiện dữ liệu có sẵn trong trình duyệt', async () => {
  const srv = fakeServer(), calls = []; srv.me = {id: 'd1', name: 'Xem thử', staff: true, demo: true}; srv.submissions = [from('u1', [idea()])]; srv.fail = k => { calls.push(k); return null; };
  const a = browser(srv, 'portal.example.test'), old = JSON.stringify({v: 2, cases: [{id: 'that'}]});
  a.store.set('innovationworks-admin-v1', old); a.store.set('innovationworks-na-v1', JSON.stringify({ideas: [idea()], customChallenges: []}));
  await a.api.connect(); assert.equal((await a.run('coord', 'startReview', 'm1', {})).error, undefined); await a.api.change(() => ({ok: true}));
  assert.deepEqual(calls, ['GET /api/me']); assert.equal(a.api.remote, null); assert.ok(a.api.db.cases.every(c => c.source === 'sample'));
  assert.equal(a.store.get('innovationworks-admin-v1'), old); assert.equal(JSON.parse(a.store.get('innovationworks-admin-demo')).cases.find(c => c.id === 'm1').status, 'review');
});
test('không có cờ demo thì lỗi 403 vẫn là lỗi, không chuyển sang dữ liệu mẫu', async () => {
  for (const demo of [undefined, false, 'true']) {
    const srv = fakeServer(); srv.me = {id: 'd1', name: 'X', staff: true, demo}; srv.fail = k => k.includes('admin-state') && {status: 403}; const a = browser(srv);
    await assert.rejects(a.api.connect()); assert.deepEqual([a.store.size, a.api.db], [0, undefined]);
  }
});

/* ---------- Đọc sổ nhận theo số thứ tự ---------- */
test('tác giả xóa tài khoản: nội dung rời bộ nhớ, hồ sơ không sống lại', async () => {
  const srv = fakeServer(); srv.submissions = [from('u1', [idea({}, {title: 'RIÊNG TƯ'})]), from('u2', [idea()])]; const a = browser(srv); await a.api.connect();
  srv.submissions = srv.submissions.slice(1); srv.state.cases = srv.state.cases.filter(c => c.userId !== 'u1'); const puts = srv.puts; srv.rev++;
  for (let i = 0; i < 3; i++) await a.api.pull();
  assert.equal(srv.puts, puts); assert.equal(a.api.findCase('p-u1-x1'), undefined); assert.equal(JSON.stringify([a.api.db, [...a.api.remote.inbox.users]]).includes('RIÊNG TƯ'), false); assert.ok(a.api.findCase('p-u2-x1'));
});
test('chỉ xin phần mới; hồ sơ đang xử lý nhận đủ các phiên bản đến giữa hai lần tải; kho không có nội dung', async () => {
  const calls = [], srv = fakeServer(), v = n => { srv.submissions = [from('u1', [idea({submission: {...idea().submission, version: n, data: {title: 'BẢN' + n}}})])]; ledger(srv, 0); };
  srv.fail = k => { if (k.includes('submissions')) calls.push(k); return null; }; v(1); const a = browser(srv); await a.api.connect(); await a.run('coord', 'startReview', 'p-u1-x1');
  v(2); v(3); await a.api.pull(); assert.deepEqual(copy(a.api.findCase('p-u1-x1').versions.map(x => x.data.title)), ['BẢN1', 'BẢN2', 'BẢN3']);
  assert.deepEqual([calls[0], calls.at(-1)], ['GET /api/submissions?after=0', 'GET /api/submissions?after=1']); assert.equal(JSON.stringify(srv.state).includes('BẢN'), false);
  const b = browser(srv); await b.api.connect(); assert.equal(b.api.findCase('p-u1-x1').versions[1].data.title, 'BẢN2');
});
test('trường tác giả tự ghi trong nội dung không thay được trường của máy chủ', async () => {
  const srv = fakeServer(), fake = {userId: 'u2', portalId: 'zz', status: 'published', source: 'sample', author: {name: 'Giả'}, publishedAt: 'x', authorGone: true, code: 'BT-1'};
  srv.submissions = [from('u1', [idea({}, fake)], [{id: 'q1', title: 'Bài toán', ...fake}])]; const a = browser(srv); await a.api.connect();
  const p = a.api.findProblem('p-u1-q1'), c = a.api.findCase('p-u1-x1'); assert.deepEqual([p.userId, p.portalId, p.status, p.source, p.publishedAt, p.authorGone], ['u1', 'q1', 'proposed', 'portal', undefined, undefined]);
  assert.deepEqual([c.userId, c.status, c.source, c.author.name, c.authorGone], ['u1', 'received', 'portal', 'u1', undefined]); assert.ok(p.code !== 'BT-1' && c.code !== 'BT-1');
});
test('kho gần đầy: nêu tên mục chưa vào kho', async () => {
  const srv = fakeServer(samples); srv.state.log.push({at: '', actor: 'system', ref: '', code: '', action: '', detail: 'x'.repeat(6e6)}); srv.submissions = [from('u1', [idea({}, {title: 'Chưa vào được'})])]; const a = browser(srv); await a.api.connect();
  assert.deepEqual(copy(a.api.remote.skipped), [{title: 'Chưa vào được', author: 'u1'}]); assert.match(a.api.remote.warning, /1 mục/); assert.equal(srv.puts, 0);
});

/* ---------- Từ review b5b368d ---------- */
test('hồ sơ đóng ngay khi mới nhận, mở lại, đã chấm và quyết định rồi đóng: bản gửi lại không thay bản đã chấm', async () => {
  const srv = fakeServer(), id = 'p-u1-x1', long = 'Nội dung đủ dài để hợp lệ', v = n => { srv.submissions = [from('u1', [idea({submission: {...idea().submission, version: n, data: {...idea().submission.data, users: 'U', outcome: 'O', deliverables: 'D', type: 'Ý tưởng', title: 'BẢN' + n}}})])]; ledger(srv, 0); };
  v(1); const a = browser(srv); await a.api.connect(); const ok = async (...p) => assert.equal((await a.run(...p)).error, undefined, p[1]);
  const [e1, e2] = ['ex-t1', 'ex-t2'], sheet = {recommend: 'approved', ...Object.fromEntries(a.api.CRITERIA.flatMap(k => [['s_' + k.id, '4'], ['r_' + k.id, long]]))};
  await a.api.change(() => { for (const [i, x] of [e1, e2].entries()) a.api.db.experts.push({...copy(samples.experts[i]), id: x, status: 'active', pause: null}); return {}; });
  await ok('coord', 'closeCase', id, {kind: 'done', reason: long}); await ok('coord', 'reopen', id, {reason: long});
  await ok('coord', 'classify', id, Object.fromEntries(Object.entries(a.api.DIMS).map(([k, d]) => [k, d[1][0]]))); await ok('coord', 'markEligible', id); await ok('coord', 'assign', id, {experts: [e1, e2]});
  for (const x of [e1, e2]) { await ok(x, 'acceptReview', id); await ok(x, 'submitReview', id, sheet); }
  await ok('coord', 'saveMinutes', id, {summary: long, recommend: 'approved'}); await ok('auth', 'decide', id, {outcome: 'approved', reason: long}); await ok('coord', 'closeCase', id, {kind: 'done', reason: long});
  const seen = () => { const c = a.api.findCase(id); return [c.evalSetup.version, copy(c.versions.map(x => x.data.title)), a.api.db.log.filter(l => l.ref === id && l.action === 'Gửi phiên bản mới').length]; };
  v(2); await a.api.pull(); assert.deepEqual(seen(), [1, ['BẢN1', 'BẢN2'], 1]); assert.ok(a.api.findCase(id).firstResponseAt);
  srv.state.cases.find(c => c.id === id).firstResponseAt = null; srv.rev++; // dữ liệu lưu từ trước khi sửa lệnh mở lại
  v(3); await a.api.pull(); assert.deepEqual(seen(), [1, ['BẢN1', 'BẢN2', 'BẢN3'], 2]);
});
test('máy chủ khôi phục bản sao lưu cũ: trang đang mở bỏ nội dung đang giữ và đọc lại từ đầu', async () => {
  const srv = fakeServer(), v = (n, title) => { srv.submissions = [from('u1', [idea({submission: {...idea().submission, version: n, data: {title}}})])]; ledger(srv, 0); };
  v(1, 'BẢN1'); const a = browser(srv); await a.api.connect(); await a.run('coord', 'startReview', 'p-u1-x1'); const saved = copy({state: srv.state, rev: srv.rev, rows: srv.rows, seq: srv.seq});
  v(2, 'ĐÃ MẤT'); await a.api.pull(); assert.equal(a.api.findCase('p-u1-x1').versions.length, 2);
  Object.assign(srv, saved); srv.submissions = [from('u1', [idea({submission: {...idea().submission, data: {title: 'BẢN1'}}})])];
  await a.api.pull(); assert.deepEqual(copy(a.api.findCase('p-u1-x1').versions.map(x => x.data.title)), ['BẢN1']); assert.equal(JSON.stringify(srv.state).includes('"n":2'), false);
});

/* ---------- Tài khoản chuyên gia ---------- */
const SHEET = api => ({recommend: 'approved', comment: '', ...Object.fromEntries(api.CRITERIA.flatMap(k => [['s_' + k.id, '4'], ['r_' + k.id, 'Căn cứ đủ dài để hợp lệ']]))});
/* Máy chủ giả cho một chuyên gia: hồ sơ x1 được giao, trả đúng những ô có trong hợp đồng. */
const expertServer = (over = {}) => {
  const srv = fakeServer(), calls = [], a = {expert: 'ex3', state: 'pending', at: '2026-12-20T00:00:00.000Z'}, cs = {id: 'p-u1-x1', code: 'SK-1', source: 'portal', problemId: '', status: 'evaluating', statusAt: '2026-12-20T00:00:00.000Z', extraDays: 0, author: {name: 'Tác giả', org: 'Trường'}, cls: {sector: 'Giáo dục'},
    evalSetup: {weights: {fit: 20, impact: 20, novelty: 20, feasible: 20, scale: 20}, version: 1}, versions: [{n: 1, at: '2026-12-19T00:00:00.000Z', data: {title: 'HỒ SƠ', problem: 'P'}}], assignments: [a], rounds: [], ...over};
  srv.me = {id: 'e1', name: 'Chuyên gia', staff: false, expert: 'ex3'}; srv.calls = calls; srv.own = {rev: 1, cs, a, person: {id: 'ex3', role: 'expert', status: 'active', name: 'Chuyên gia', title: '', org: '', field: '', sectors: ['Giáo dục'], email: ''}};
  const state = () => ({user: 'e1', expert: 'ex3', rev: srv.own.rev, state: {v: 2, experts: [srv.own.person], config: {weights: cs.evalSetup.weights, sla: {evaluating: 10}, ai: false}, cases: srv.own.gone ? [] : [cs], problems: [], log: [], ops: []}});
  srv.expert = (key, p) => {
    calls.push(key + (p ? ' ' + p.name : '')); if (srv.refuse) return srv.refuse;
    if (key === 'GET /api/expert/state') return [200, state()]; if (key !== 'POST /api/expert/action') return null;
    srv.sent = p; if (p.user !== 'e1') return [409, {error: 'account_changed'}]; let at;
    if (p.name === 'acceptReview') a.state = 'accepted';
    if (p.name === 'saveDraft') { a.draft = p.payload; at = a.draftAt = 'GIỜ MÁY CHỦ'; }
    if (p.name === 'submitReview') { if (a.state !== 'submitted') srv.written = (srv.written || 0) + 1; a.state = 'submitted'; a.review = {scores: Object.fromEntries(Object.keys(cs.evalSetup.weights).map(k => [k, {score: 4, reason: p.payload['r_' + k]}])), recommend: 'approved', comment: '', at: '2026-12-22T00:00:00.000Z'}; srv.own.rev++; }
    if (srv.loseReply) { srv.loseReply--; return {cut: true}; }
    const {rev, state: own} = state(); return [200, {at, rev, state: own}]; // đúng hợp đồng: phản hồi thao tác không kèm user, expert
  };
  return srv;
};
test('chuyên gia: chỉ gọi API chuyên gia, không có vai trò cán bộ, đi hết luồng chấm', async () => {
  const srv = expertServer(), keys = []; srv.fail = k => { keys.push(k); return null; }; const t = browser(srv, 'portal.example.test'), {api} = t; t.store.set('innovationworks-admin-v1', JSON.stringify({v: 2, cases: []}));
  await api.connect(); assert.equal(api.findActor('coord'), undefined); assert.equal(api.findActor('ex1'), undefined); assert.equal(api.expertTasks('ex3').length, 1);
  assert.ok((await t.run('coord', 'closeCase', 'p-u1-x1', {kind: 'done', reason: 'Lý do đủ dài để đóng'})).error);
  const c = () => api.findCase('p-u1-x1'), sheet = () => api.sheetKey(c(), c().assignments[0]);
  assert.ok((await t.run('ex3', 'acceptReview', c().id, {sheet: 'cũ'})).error); assert.equal((await t.run('ex3', 'acceptReview', c().id, {sheet: sheet()})).error, undefined);
  const saved = await t.run('ex3', 'saveDraft', c().id, {...SHEET(api), sheet: sheet(), base: ''}); assert.equal(saved.at, 'GIỜ MÁY CHỦ'); assert.equal(c().assignments[0].draftAt, 'GIỜ MÁY CHỦ');
  const n = srv.calls.length, bad = await t.run('ex3', 'submitReview', c().id, {...SHEET(api), r_fit: '', sheet: sheet()}); assert.equal(bad.at, 'r_fit'); assert.equal(srv.calls.length, n, 'phiếu thiếu không gửi lên máy chủ');
  assert.equal((await t.run('ex3', 'submitReview', c().id, {...SHEET(api), sheet: sheet(), base: 'GIỜ MÁY CHỦ'})).error, undefined); assert.equal(c().assignments[0].state, 'submitted');
  assert.deepEqual([...new Set(keys)].sort(), ['GET /api/expert/state', 'GET /api/me', 'POST /api/expert/action']); assert.deepEqual([...t.store.keys()], ['innovationworks-admin-v1'], 'không ghi gì vào trình duyệt');
});
test('chuyên gia: mất phản hồi thì tự gửi lại một lần, vẫn chỉ một phiếu; mất cả hai lần thì báo chưa rõ', async () => {
  const srv = expertServer(), t = browser(srv), id = 'p-u1-x1'; srv.own.a.state = 'accepted'; await t.api.connect(); const p = () => ({...SHEET(t.api), sheet: srv.own.a.at + '|1'});
  srv.loseReply = 1; assert.equal((await t.run('ex3', 'saveDraft', id, p())).error, undefined);
  srv.loseReply = 2; const r = await t.run('ex3', 'submitReview', id, p()); assert.equal(r.unsure, true); assert.equal((await t.run('ex3', 'submitReview', id, p())).error, undefined); assert.equal(srv.written, 1);
});
test('chuyên gia: máy chủ từ chối thì báo đúng lý do và tải lại; bị gỡ quyền giữa phiên thì đánh dấu để khóa trang', async () => {
  const srv = expertServer(), t = browser(srv), id = 'p-u1-x1'; srv.own.a.state = 'accepted'; await t.api.connect(); const p = {...SHEET(t.api)}, real = srv.expert, say = async (status, error, more) => { srv.expert = (k, b) => k.startsWith('POST') ? [status, {error, ...more}] : real(k, b); return t.run('ex3', 'submitReview', id, p); };
  assert.equal((await say(409, 'draft_newer')).newer, true); assert.equal((await say(400, 'sheet', {field: 'r_impact'})).at, 'r_impact'); assert.match((await say(403, 'own_case')).error, /tác giả/); assert.equal(t.api.remote.out, undefined);
  srv.own.gone = true; assert.match((await say(404, 'case')).error, /không còn được giao/); assert.equal(t.api.findCase(id), undefined);
  srv.expert = () => [403, {error: 'expert_only'}]; await assert.rejects(t.api.serial(t.api.pull)); assert.equal(t.api.remote.out, 'gone');
});
test('chuyên gia là tác giả hồ sơ: không xác nhận được, vẫn khai báo xung đột được', async () => {
  const srv = expertServer({own: true}), t = browser(srv); await t.api.connect(); assert.match((await t.run('ex3', 'acceptReview', 'p-u1-x1', {})).error, /tác giả/); assert.equal((await t.run('ex3', 'recuse', 'p-u1-x1', {reason: 'Tôi là tác giả của hồ sơ'})).error, undefined); assert.equal(srv.sent.name, 'recuse');
});
test('cán bộ: trạng thái lời mời, tạo và gỡ; máy chủ không có danh sách tài khoản thì trang vẫn dùng được', async () => {
  const soon = new Date(Date.now() + 864e5).toISOString(), srv = fakeServer(samples), by = {}; let list = [];
  srv.expert = (key, p) => { if (key === 'GET /api/expert-accounts') return [200, {accounts: list}]; by[key] = p; if (key === 'POST /api/expert-invites') { list = [{expert: p.expert, account: null, invite: {state: 'pending', expiresAt: soon}}]; srv.rev++; return [200, {token: 'MÃ', expiresAt: soon}]; } if (key === 'POST /api/expert-accounts/unlink') { list = [{expert: p.expert, account: null, invite: null, unlinkedAt: soon}]; srv.rev++; return [200, {ok: true}]; } };
  const a = browser(srv); await a.api.connect(); assert.equal(a.api.accountState('ex1'), 'none');
  const r = await a.api.manage('/expert-invites', 'ex1'); assert.equal(r.token, 'MÃ'); assert.deepEqual(copy(by['POST /api/expert-invites']), {user: 's1', expert: 'ex1'}); assert.equal(a.api.accountState('ex1'), 'pending'); assert.equal(JSON.stringify([a.api.db, [...a.api.remote.accounts]]).includes('MÃ'), false);
  assert.equal(a.api.accountState('ex1', Date.parse(soon) + 1), 'expired'); list = [{expert: 'ex1', account: {name: 'A', email: 'a'}, invite: null}, {expert: 'ex2', account: null, invite: {state: 'revoked', expiresAt: soon}}]; assert.equal((await a.api.pull()).changed, true);
  assert.deepEqual([a.api.accountState('ex1'), a.api.hasAccount('ex1'), a.api.accountState('ex2')], ['linked', true, 'revoked']); await a.api.manage('/expert-accounts/unlink', 'ex1'); assert.equal(a.api.accountState('ex1'), 'unlinked');
  srv.expert = null; await a.api.pull(); assert.equal(a.api.remote.accounts, null); assert.equal((await a.run('coord', 'addNote', 'm1', {note: 'Vẫn làm việc được'})).error, undefined); assert.equal(a.api.remote.expert, undefined);
});
test('phiếu cán bộ nhập thay: chỉ đánh dấu khi dùng kho chung và phiếu không do tài khoản chuyên gia gửi', async () => {
  const sheet = {state: 'submitted'}, t = browser(fakeServer(samples)); await t.api.connect();
  assert.deepEqual([t.api.standIn(sheet), t.api.standIn({...sheet, via: 'account'}), t.api.standIn({state: 'accepted'})], [true, false, false]);
  const bare = fakeServer(); bare.fail = () => ({status: 404}); const local = browser(bare, 'localhost'); await local.api.connect(); assert.equal(local.api.remote, null); assert.equal(local.api.standIn(sheet), false);
});
test('chuyên gia: lý do tạm ngừng tối đa 500 ký tự, đổi quá nhiều lần thì được báo rõ', async () => {
  const srv = expertServer(), t = browser(srv); await t.api.connect(); const n = srv.calls.length;
  assert.match((await t.run('ex3', 'pauseExpert', 'ex3', {reason: 'x'.repeat(501)})).error, /500/); assert.equal(srv.calls.length, n);
  srv.refuse = [429, {error: 'too_many'}]; assert.match((await t.run('ex3', 'pauseExpert', 'ex3', {reason: 'Đi công tác hai tuần'})).error, /một giờ/);
});
test('người khác lưu chen năm lần liên tiếp: thao tác vẫn được lưu, không phải bấm lại', async () => {
  const srv = fakeServer(samples), t = browser(srv); await t.api.connect(); let left = 5; srv.fail = k => { if (k === 'PUT /api/admin-state' && left) { left--; srv.rev++; } return null; };
  assert.equal((await t.run('coord', 'addNote', 'm1', {note: 'Ghi chú lúc đông người'})).error, undefined); assert.equal(left, 0);
});
/* Trang phải bỏ dữ liệu khi trình duyệt không còn đúng người đã mở nó. */
const watch = async (srv, change) => { const t = browser(srv); await t.api.connect(); change(srv); return t.api; };
const refuseAll = (srv, status, error) => { srv.expert = k => k.includes('/expert/') ? [status, {error}] : null; };
test('chuyên gia: đăng xuất, đổi người và mất quyền được phân biệt đúng', async () => {
  let a = await watch(expertServer(), s => { s.me = null; }); await a.verify(); assert.equal(a.remote.out, 'ended');
  a = await watch(expertServer(), s => { s.me = null; refuseAll(s, 401, 'auth'); }); await a.serial(a.pull).catch(() => {}); assert.equal(a.remote.out, 'ended');
  // Người dùng thường đăng nhập sau: máy chủ cũng trả expert_only, nhưng không phải chuyên gia cũ mất quyền.
  a = await watch(expertServer(), s => { s.me = {id: 'u9', name: 'Khác', staff: false}; refuseAll(s, 403, 'expert_only'); }); await a.serial(a.pull).catch(() => {}); assert.equal(a.remote.out, 'switched');
  a = await watch(expertServer(), s => { const real = s.expert; s.me = {id: 'e2', staff: false, expert: 'ex4'}; s.expert = async (k, p) => { const r = await real(k, p); return r?.[1].user ? [200, {...r[1], user: 'e2'}] : r; }; });
  await assert.rejects(a.serial(a.pull)); assert.equal(a.remote.out, 'switched');
  a = await watch(expertServer(), s => { s.me = {...s.me, expert: undefined}; refuseAll(s, 403, 'expert_only'); }); await a.verify(); assert.equal(a.remote.out, 'gone');
});
test('cán bộ: đăng xuất và đổi người cũng được nhận ra; bị từ chối một thao tác thì trang vẫn mở', async () => {
  let a = await watch(fakeServer(samples), s => { s.me = null; }); await a.verify(); assert.equal(a.remote.out, 'ended');
  a = await watch(fakeServer(samples), s => { s.me = {id: 's9', name: 'Cán bộ khác', staff: true}; }); await a.verify(); assert.equal(a.remote.out, 'switched');
  a = await watch(fakeServer(samples), s => { s.me = {...s.me, staff: false}; }); await a.verify(); assert.equal(a.remote.out, 'gone');
  a = await watch(fakeServer(samples), s => { s.fail = k => k.startsWith('PUT') && {status: 403}; });
  assert.ok((await a.change(() => a.execute('addNote', 'm1', {note: 'Bị từ chối một lần'}, a.findActor('coord')), 'op', '')).error); assert.equal(a.remote.out, undefined);
});
test('mất mạng thì chưa kết luận gì: trang không khóa, hỏi lại được khi có mạng', async () => {
  const srv = expertServer(), a = await watch(srv, s => { s.fail = () => ({}); }); assert.equal(await a.verify(), 'unknown'); assert.equal(a.remote.out, undefined);
  srv.fail = null; assert.equal(await a.verify(), 'ok'); srv.me = null; assert.equal(await a.verify(), 'ended');
});
test('hai lượt kiểm phiên sát nhau, trang khóa ngay sau lượt đầu: lượt sau và việc đang chờ không chạy trên phiên đã bỏ', async () => {
  {
    const srv = fakeServer(samples), a = await watch(srv, s => { s.me = null; }), keys = []; srv.fail = k => { keys.push(k); return null; };
    const first = a.verify().then(() => { assert.equal(a.remote.out, 'ended'); a.drop(); }), second = a.verify(), save = a.change(() => a.execute('addNote', 'm1', {note: 'Đang chờ lưu'}, a.findActor('coord')), 'op', '');
    await first; await second; assert.match((await save).error, /Đăng nhập lại/); assert.deepEqual(keys, ['GET /api/me']);
  }
});
