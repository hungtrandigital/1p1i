/* Kho của ban tổ chức và kết quả trả về cho tác giả. Chạy: node --test tests/admin-state.test.js */
const {test} = require('node:test'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const {createServer} = require('../server/server.js'), {createSubmissions} = require('../server/submissions.js');
const person = {name: 'Nguyễn Thị Lam', password: 'song-lam-xanh', role: 'Sinh viên', org: '', consent: true};
async function boot(t, opts) {
  const server = createServer({dbFile: ':memory:', ...opts}); await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => { server.close(); server.closeAllConnections(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const join = async (email, staff) => {
    let jar = ''; const call = async (method, url, body) => { const r = await fetch(base + '/api' + url, {method, headers: {'Content-Type': 'application/json', Origin: base, Cookie: jar}, body: body && JSON.stringify({user: call.id, ...body})}); jar = r.headers.get('set-cookie')?.split(';')[0] || jar; return {status: r.status, data: await r.json()}; };
    if (email) { call.id = (await call('POST', '/register', {...person, ...(staff && {name: 'Cán bộ ' + email[0]}), email})).data.user.id; if (staff) server.accounts.setStaff(email, true); } return call;
  };
  return {server, guest: await join(), lam: await join('lam@example.com'), an: await join('an@example.com'), btc: await join('btc@example.com', true)};
}
const makeCase = (id, userId, more = {}) => ({id, userId, ideaId: 'y-' + id, code: 'HS-' + id, status: 'review', author: {name: 'Nguyễn Thị Lam', email: 'lam@example.com'}, versions: [{n: 1, at: 'x', data: {title: 'Tên thật', problem: 'Nội dung thật'}}], supplement: null, decision: null, records: [], follow: [], rounds: [], assignments: [{expert: 'chuyen-gia-1', review: {comment: 'mật'}}], ...more});
const makeProblem = (id, userId, more = {}) => ({id: 'noi-bo-' + id, portalId: id, userId, code: 'BT-' + id, status: 'published', note: 'ghi chú mật', responses: ['phản hồi mật'], data: {title: 'Đề', contact: '0900 mật', visibility: 'Công khai'}, ...more});
const store = (cases = [], problems = [], log = []) => ({v: 2, cases, problems, log});

test('chỉ ban tổ chức đọc, ghi kho; chặn ghi đè bản mới hơn và dữ liệu sai dạng', async t => {
  const {guest, lam, btc} = await boot(t);
  for (const [who, status] of [[guest, 401], [lam, 403]]) { assert.equal((await who('GET', '/admin-state')).status, status); assert.equal((await who('PUT', '/admin-state', {rev: 0, state: store()})).status, status); }
  assert.deepEqual((await btc('GET', '/admin-state')).data, {rev: 0, state: null});
  for (const state of [null, [], {v: 1, cases: [], problems: [], log: []}, {v: 2, cases: [null], problems: [], log: []}, {v: 2, cases: [], problems: [{}], log: []}, {v: 2, cases: [], problems: []}]) assert.equal((await btc('PUT', '/admin-state', {rev: 0, state})).status, 400);
  assert.deepEqual((await btc('PUT', '/admin-state', {rev: 0, state: store()})).data, {rev: 1}); assert.equal((await btc('PUT', '/admin-state', {rev: 0, state: store()})).data.error, 'state_conflict');
  const big = store([], [], [{detail: 'x'.repeat(3e6)}]); assert.equal((await btc('PUT', '/admin-state', {rev: 1, state: big})).status, 200); { const {rev, state} = (await btc('GET', '/admin-state')).data; assert.equal(rev, 2); assert.equal(state.log[0].detail.length, 3e6); }
  assert.equal((await btc('PUT', '/admin-state', {rev: 2, state: store([], [], [{detail: 'x'.repeat(9e6)}])})).status, 413);
});
test('tác giả chỉ thấy kết quả của mình, không thấy phần nội bộ', async t => {
  const {guest, lam, an, btc} = await boot(t); assert.equal((await guest('GET', '/my-results')).status, 401); assert.deepEqual((await lam('GET', '/my-results')).data, {user: lam.id, cases: [], problems: [], refused: []});
  const done = makeCase('1', lam.id, {status: 'decided', decision: {outcome: 'approved', reason: 'lý do mật'}, records: [{type: 'recognition', ref: 'mật'}], follow: [{result: 'adopted', note: 'mật'}]});
  await btc('PUT', '/admin-state', {rev: 0, state: store([done, makeCase('2', an.id), makeCase('mau')], [makeProblem('p1', lam.id), makeProblem('p2', lam.id, {status: 'proposed', data: {title: 'Đang sửa'}})], [{ref: '1', detail: 'mật'}])});
  const mine = (await lam('GET', '/my-results')).data;
  assert.deepEqual(mine.cases, [{ideaId: 'y-1', code: 'HS-1', status: 'decided', supplement: null, decision: {outcome: 'approved'}, records: [{type: 'recognition'}], follow: [{result: 'adopted'}]}]);
  assert.deepEqual(mine.problems.map(p => [p.id, p.status, p.data.title]), [['p1', 'published', 'Đề'], ['p2', 'proposed', undefined]]); assert.ok(!/mật|lam@|chuyen-gia/.test(JSON.stringify(mine)));
  assert.deepEqual((await an('GET', '/my-results')).data.cases.map(c => c.code), ['HS-2']);
});
test('xóa tài khoản thì bỏ hồ sơ chưa có kết quả và xóa nội dung hồ sơ đã có kết quả', async t => {
  const {lam, an, btc} = await boot(t), state = store([makeCase('1', lam.id), makeCase('2', lam.id, {status: 'decided', decision: {outcome: 'approved'}}), makeCase('3', an.id)], [makeProblem('p1', lam.id), makeProblem('p2', lam.id, {status: 'proposed'})], [{ref: '1', detail: 'a'}, {ref: '2', detail: 'Nội dung thật'}, {ref: '3', detail: 'c'}]);
  await btc('PUT', '/admin-state', {rev: 0, state}); assert.equal((await lam('DELETE', '/me', {user: lam.id, password: person.password})).status, 200);
  const check = s => {
    assert.deepEqual(s.cases.map(c => c.id), ['2', '3']); assert.equal(s.cases[0].decision.outcome, 'approved'); assert.equal(s.cases[0].code, 'HS-2'); assert.ok(!/Lam|lam@|thật/.test(JSON.stringify([s.cases[0], s.log])));
    assert.equal(s.cases[1].versions[0].data.title, 'Tên thật'); assert.deepEqual(s.problems.map(p => [p.portalId, p.data.contact]), [[null, '']]); assert.deepEqual(s.log.map(x => x.ref), ['2', '3']);
  };
  const now = (await btc('GET', '/admin-state')).data; assert.equal(now.rev, 2); assert.equal(now.state.problems[0].data.org, 'Tác giả đã xóa tài khoản'); check(now.state);
  // Cán bộ đang mở bản cũ ghi lại: hồ sơ của người đã xóa không quay về.
  for (const rev of [1, 2]) assert.equal((await btc('PUT', '/admin-state', {rev, state})).status, 409); assert.equal((await btc('PUT', '/admin-state', {rev: 2, state: {...state, log: now.state.log}})).status, 200); check((await btc('GET', '/admin-state')).data.state);
});
const secret = {name: 'Nguyễn Thị Lam', note: 'Nội dung thật'}, scored = {state: 'submitted', expert: 'e1', at: 'x', review: {scores: {tac_dong: {score: 4, reason: 'Nội dung thật'}}, recommend: 'approved', comment: 'Nội dung thật'}};
const full = {status: 'decided', ai: {version: 1, findings: {}, summary: {text: 'Nội dung thật'}}, aiHistory: [{summary: {text: 'Nội dung thật'}}], assignments: [scored], minutes: {summary: 'Nguyễn Thị Lam trình bày', recommend: 'approved'}, decision: {outcome: 'approved', reason: 'Nội dung thật', ref: 'QD-1'},
  rounds: [{reason: 'Nội dung thật', assignments: [scored], minutes: {summary: 'Nội dung thật'}, decision: {outcome: 'improve', reason: 'Nội dung thật'}}], returned: 'Nội dung thật', notes: [secret], follow: [{result: 'adopted', note: 'Nội dung thật'}], records: [{type: 'recognition', ref: 'QD-2', note: 'Nội dung thật'}], sauNay: 'Nội dung thật'};
test('hồ sơ đầy đủ của người đã xóa không còn chữ nào của họ; hồ sơ đang mở lại được kết thúc', async t => {
  const {lam, btc} = await boot(t), again = {...full, status: 'supplement', decision: null, minutes: null, assignments: [], supplement: {message: 'Nội dung thật'}};
  await btc('PUT', '/admin-state', {rev: 0, state: store([makeCase('1', lam.id, full), makeCase('2', lam.id, again)])}); await lam('DELETE', '/me', {user: lam.id, password: person.password});
  const {cases: [a, b]} = (await btc('GET', '/admin-state')).data.state; assert.ok(!/Lam|thật/.test(JSON.stringify([a, b])));
  assert.deepEqual([a.status, a.decision.outcome, a.decision.ref, a.assignments[0].review.scores.tac_dong.score, a.rounds[0].decision.outcome, a.follow[0].result], ['decided', 'approved', 'QD-1', 4, 'improve', 'adopted']);
  assert.deepEqual([b.status, b.supplement, b.closing.kind, b.rounds.length], ['closed', null, 'withdrawn', 1]);
});
test('đề bài kết thúc khi chưa công bố không trả bản sửa cho tác giả và bị bỏ khi xóa tài khoản', async t => {
  const {lam, btc} = await boot(t), closed = (id, more) => makeProblem(id, lam.id, {status: 'closed', data: {title: 'bản sửa mật'}, ...more});
  await btc('PUT', '/admin-state', {rev: 0, state: store([], [closed('p1'), closed('p2', {publishedAt: 'x'})])}); assert.ok(!/mật/.test(JSON.stringify((await lam('GET', '/my-results')).data)));
  await lam('DELETE', '/me', {user: lam.id, password: person.password}); assert.deepEqual((await btc('GET', '/admin-state')).data.state.problems.map(p => p.code), ['BT-p2']);
});
test('xóa tài khoản bị lỗi giữa chừng thì không mất gì và kho không đổi', async t => {
  const {server, lam, btc} = await boot(t), state = store([makeCase('1', lam.id)]); await btc('PUT', '/admin-state', {rev: 0, state}); await btc('GET', '/admin-state');
  server.accounts.db.exec("CREATE TRIGGER chan BEFORE UPDATE ON admin_state BEGIN SELECT RAISE(ABORT,'thử lỗi'); END"); assert.equal((await lam('DELETE', '/me', {user: lam.id, password: person.password})).status, 500);
  assert.equal((await lam('GET', '/me')).data.user.id, lam.id); assert.deepEqual((await btc('GET', '/admin-state')).data, {rev: 1, state});
  server.accounts.db.exec('DROP TRIGGER chan'); assert.equal((await lam('DELETE', '/me', {user: lam.id, password: person.password})).status, 200); assert.deepEqual((await btc('GET', '/admin-state')).data.state.cases, []);
});

test('nhật ký: máy chủ ghi tài khoản và giờ, không cho sửa hay bỏ dòng cũ', async t => {
  const {btc, lam, server} = await boot(t), line = (n, more) => ({at: '2026-12-22T01:00:00.000Z', actor: 'dp1', ref: 'c', code: 'HS', action: 'Việc ' + n, detail: '', ...more});
  const put = (rev, log, more) => btc('PUT', '/admin-state', {rev, state: store([], [], log), ...more}), log = async () => (await btc('GET', '/admin-state')).data.state.log;
  assert.equal((await put(0, [line(1)], {user: lam.id})).data.error, 'account_changed'); assert.equal((await btc('PUT', '/admin-state', {rev: 0, state: store(), user: undefined})).data.error, 'account_changed', 'thiếu mã tài khoản cũng bị chặn');
  await put(0, [line(1, {account: 'Mạo danh', by: 'x', at: 'x'}), line(2, {actor: 'system', account: 'Mạo danh'})]);
  const [a, b] = await log(); assert.deepEqual([a.account, a.by, b.account, b.by], ['Cán bộ b', btc.id, 'Cán bộ b', btc.id]); assert.ok(Math.abs(Date.parse(a.at) - Date.now()) < 60000);
  for (const bad of [[line(1)], [line(1, {detail: 'đã sửa'}), line(2, {actor: 'system'})], []]) assert.equal((await put(1, bad)).data.error, 'state_conflict');
  // Trang đang mở giữ dòng cũ chưa có phần máy chủ ghi: vẫn thêm được, phần máy chủ ghi không mất.
  assert.equal((await put(1, [line(1), line(2, {actor: 'system'}), line(3)])).status, 200); assert.deepEqual((await log()).map(x => x.account), ['Cán bộ b', 'Cán bộ b', 'Cán bộ b']);
  const hai = server.accounts; await btc('DELETE', '/me', {password: person.password}); assert.deepEqual(hai.admin.read().state.log.map(x => x.account), ['Tài khoản đã xóa', 'Tài khoản đã xóa', 'Tài khoản đã xóa']);
});
test('sổ nhận hồ sơ: máy chủ đánh số và ghi giờ, không sửa bản đã nhận', async t => {
  const {lam, btc} = await boot(t), idea = (title, more) => ({id: 'y1', title, submitted: '22/12/2026', submission: {version: 9, at: '2020-01-01', author: {name: 'Mạo danh'}, data: {title}}, ...more}); let rev = 0;
  const save = async (...ideas) => { const r = await lam('PUT', '/state', {rev, state: {ideas, customChallenges: [{id: 'p1', title: 'Đề'}, {id: '"><b>'}, null]}}); rev = r.data.rev; return r.data; }, inbox = async () => (await btc('GET', '/submissions')).data.submissions;
  assert.deepEqual(await save(idea('Một')), {rev: 1}); const [one] = await inbox(), s = one.ideas[0].submission;
  assert.deepEqual([one.userId, one.ideas.length, s.version, s.at, s.data.title, s.author.name, one.customChallenges.map(p => p.id)], [lam.id, 1, 1, '2020-01-01', 'Một', person.name, ['p1']]); assert.ok(Math.abs(Date.parse(s.receivedAt) - Date.now()) < 60000);
  await save(idea('Một', {problem: 'đang soạn'})); assert.equal((await inbox())[0].ideas[0].submission.version, 1, 'soạn nháp không tạo bản mới');
  await save(idea('Hai')); const two = (await inbox())[0].ideas[0].submission; assert.deepEqual([two.version, two.data.title], [2, 'Hai']);
  await save(); assert.equal((await inbox())[0].ideas.length, 1, 'xóa ý tưởng ở cổng không rút hồ sơ đã nhận'); await lam('DELETE', '/me', {password: person.password}); assert.deepEqual(await inbox(), []);
});
test('vượt hạn mức: dữ liệu của tác giả vẫn lưu, mục chưa nhận được báo lại, người khác không bị ảnh hưởng', async t => {
  const {lam, an, btc} = await boot(t), idea = (id, n) => ({id, submitted: 'x', submission: {version: 1, data: {title: id, problem: 'x'.repeat(n)}}});
  const r = await lam('PUT', '/state', {rev: 0, state: {ideas: [idea('a', 2e5), idea('b', 2e5), idea('c', 10)]}}); assert.deepEqual(r.data, {rev: 1, refused: ['b']}); assert.deepEqual((await lam('GET', '/my-results')).data.refused, ['b']);
  assert.deepEqual((await an('PUT', '/state', {rev: 0, state: {ideas: [idea('b', 2e5)]}})).data, {rev: 1}); assert.deepEqual((await btc('GET', '/submissions')).data.submissions.map(x => x.ideas.map(i => i.id)), [['a', 'c'], ['b']]);
  assert.deepEqual((await lam('PUT', '/state', {rev: 1, state: {ideas: [idea('a', 2e5), idea('b', 100), idea('c', 10)]}})).data, {rev: 2}); assert.deepEqual((await lam('GET', '/my-results')).data.refused, []);
});
test('hồ sơ gửi trước khi có sổ được nhận một lần và không ghi giờ; đường dẫn lạ trả lỗi JSON', async t => {
  const {server, lam, btc} = await boot(t), {db} = server.accounts; await lam('PUT', '/state', {rev: 0, state: {ideas: [{id: 'cu', submitted: 'x', submission: {version: 1, at: '2026-12-01', data: {title: 'Cũ'}}}]}});
  db.exec('DROP TABLE submissions'); const book = createSubmissions(db); book.fill(); const again = book.all()[0].ideas[0].submission; assert.deepEqual([again.receivedAt, again.at, again.data.title], [undefined, '2026-12-01', 'Cũ']);
  db.prepare('INSERT INTO states VALUES(?,1,?)').run(btc.id, '{hỏng'); book.fill(); assert.equal(book.since(0).submissions[0].ideas[0].versions.length, 1, 'chạy lại không nhận trùng');
  for (const url of ['/khong-co', '/admin-state/x']) { const r = await btc('GET', url); assert.deepEqual([r.status, r.data.error], [404, 'not_found']); }
});
test('lấy phần mới theo số thứ tự: đủ phiên bản, không trùng, số không dùng lại sau khi xóa tài khoản', async t => {
  const {guest, lam, an, btc} = await boot(t), state = title => ({ideas: [{id: 'y1', submitted: 'x', submission: {version: 1, at: '2026-12-01', data: {title}}}], customChallenges: [{id: 'p1', title: 'Đề'}]});
  const since = async n => (await btc('GET', '/submissions?after=' + n)).data;
  for (const [who, status] of [[guest, 401], [lam, 403]]) assert.equal((await who('GET', '/submissions?after=0')).status, status);
  assert.deepEqual(await since(0), {seq: 0, submissions: []}); for (const bad of ['', '-1', 'x', '1.5']) assert.equal((await btc('GET', '/submissions?after=' + bad)).status, 400);
  await lam('PUT', '/state', {rev: 0, state: state('Một')}); await lam('PUT', '/state', {rev: 1, state: state('Hai')}); await lam('PUT', '/state', {rev: 2, state: state('Hai')});
  const all = await since(0), [x] = all.submissions; assert.deepEqual([x.userId, x.customChallenges.map(p => p.data.title), x.ideas[0].versions.map(v => [v.n, v.data.title, v.claimedAt])], [lam.id, ['Đề'], [[1, 'Một', '2026-12-01'], [2, 'Hai', '2026-12-01']]]);
  assert.equal(all.seq, x.ideas[0].versions[1].seq); assert.ok(Date.parse(x.ideas[0].versions[0].receivedAt)); assert.deepEqual(await since(all.seq), {seq: all.seq, submissions: []});
  await lam('DELETE', '/me', {password: person.password}); assert.deepEqual((await since(0)).submissions, []);
  await an('PUT', '/state', {rev: 0, state: state('An')}); const next = await since(all.seq); assert.deepEqual(next.submissions.map(s => s.userId), [an.id]); assert.ok(next.seq > all.seq);
});
test('bài toán dùng chung hạn mức với hồ sơ; mục chưa nhận được báo lại', async t => {
  const {lam, btc} = await boot(t), problem = (id, n) => ({id, title: id, desc: 'x'.repeat(n)}), idea = {id: 'y1', submitted: 'x', submission: {version: 1, data: {title: 'x'.repeat(1e5)}}};
  const r = await lam('PUT', '/state', {rev: 0, state: {ideas: [idea], customChallenges: [problem('p1', 2e5), problem('p2', 1e5)]}}); assert.deepEqual(r.data, {rev: 1, refused: ['p2', 'y1']});
  assert.deepEqual((await btc('GET', '/submissions?after=0')).data.submissions[0].customChallenges.map(p => p.id), ['p1']); assert.deepEqual((await lam('GET', '/my-results')).data.refused, ['p2', 'y1']);
  const {data} = await lam('PUT', '/state', {rev: 1, state: {ideas: [], customChallenges: Array.from({length: 60}, (_, i) => problem('q' + i, 10))}}); assert.equal(data.refused.length, 11, 'tối đa 50 bài toán, tính cả p1');
});
test('kho chỉ giữ tham chiếu: giữ nguyên ops, trả kết quả và xóa tài khoản đều chạy khi không có nội dung', async t => {
  const {lam, btc} = await boot(t), {data, ...ref} = makeProblem('p1', lam.id, {status: 'proposed'}), decided = makeCase('2', lam.id, {status: 'decided', decision: {outcome: 'approved'}, versions: [{n: 1, at: 'x'}]});
  const state = {...store([makeCase('1', lam.id, {versions: [{n: 1, at: 'x'}]}), decided], [ref]), ops: [{op: 'a1', sent: 'z', result: {ok: true, label: 'Bắt đầu rà soát', id: '1'}}]};
  assert.equal((await btc('PUT', '/admin-state', {rev: 0, state})).status, 200); assert.deepEqual((await btc('GET', '/admin-state')).data.state, state);
  const mine = (await lam('GET', '/my-results')).data; assert.deepEqual([mine.cases.length, mine.problems], [2, [{id: 'p1', code: 'BT-p1', status: 'proposed', data: {}}]]);
  assert.equal((await lam('DELETE', '/me', {password: person.password})).status, 200); const left = (await btc('GET', '/admin-state')).data.state;
  assert.deepEqual([left.cases.map(c => [c.code, c.authorGone]), left.problems, left.ops], [[['HS-2', true]], [], []]);
});
test('kho ban tổ chức đầy: hồ sơ của tác giả vẫn được nhận', async t => {
  const {lam, btc} = await boot(t); assert.equal((await btc('PUT', '/admin-state', {rev: 0, state: store([], [], [{detail: 'x'.repeat(9e6)}])})).data.error, 'too_large');
  assert.deepEqual((await lam('PUT', '/state', {rev: 0, state: {ideas: [{id: 'y1', submitted: 'x', submission: {version: 1, data: {title: 'Vẫn nhận'}}}]}})).data, {rev: 1}); assert.equal((await btc('GET', '/submissions?after=0')).data.submissions[0].ideas[0].versions[0].data.title, 'Vẫn nhận');
});
test('dữ liệu còn lại của tài khoản xem thử không vào sổ nhận, kể cả khi khởi động lại', async t => {
  const opts = {demoEmail: ' Lam@example.com ', demoPassword: person.password}, {server, lam, an, btc} = await boot(t, opts), {db} = server.accounts, state = {ideas: [{id: 'y1', submitted: 'x', submission: {version: 1, data: {title: 'Thử'}}}], customChallenges: [{id: 'p1', title: 'Đề'}]};
  for (const who of [lam, an]) assert.deepEqual(server.accounts.saveState({id: who.id}, {user: who.id, rev: 0, state}), {rev: 1}); // qua API thì tài khoản xem thử bị chặn trước đó
  const who = async () => (await btc('GET', '/submissions?after=0')).data.submissions.map(s => s.userId); assert.deepEqual(await who(), [an.id]);
  assert.equal((await lam('POST', '/login', {email: 'lam@example.com', password: person.password})).data.user.demo, true); assert.equal((await an('GET', '/me')).data.user.demo, undefined);
  const isDemo = id => id === lam.id; db.exec('DROP TABLE submissions'); const book = createSubmissions(db, Date.now, isDemo); book.fill(); assert.deepEqual(book.all().map(s => s.userId), [an.id]);
});

/* ---------- Từ review PR 24 ---------- */
const entry = (ref, more) => ({at: 't', actor: 'dp1', ref, code: 'X', action: 'Việc', detail: 'chi tiết ' + ref, ...more});
test('nhật ký đã lưu không bị xóa bằng hồ sơ giả, chủ giả hay tài khoản tự tạo rồi xóa', async t => {
  const {lam, an, btc} = await boot(t), get = async () => (await btc('GET', '/admin-state')).data, put = (rev, state) => btc('PUT', '/admin-state', {rev, state});
  await put(0, store([makeCase('1', lam.id)], [], [entry('1'), entry('config')])); const {state} = await get(), kept = JSON.stringify(state.log);
  const ghost = structuredClone(state); ghost.cases[0].userId = 'khong-co'; ghost.cases.push(makeCase('config', 'khong-co')); await put(1, ghost);
  const after = await get(); assert.equal(JSON.stringify(after.state.log), kept); assert.deepEqual(after.state.cases, []);
  for (const bad of [makeCase('config', an.id), makeCase('1', an.id)]) assert.equal((await put(after.rev, {...after.state, cases: [bad]})).status, 400, 'mã đã có trong nhật ký');
  assert.equal((await put(after.rev, {...after.state, cases: [makeCase('9', an.id), makeCase('9', an.id)]})).status, 400, 'trùng mã');
  assert.equal((await put(after.rev, {...after.state, cases: [makeCase('9', an.id)]})).status, 200); const next = await get();
  assert.equal((await put(next.rev, {...next.state, cases: [makeCase('9', lam.id)]})).status, 400, 'đổi chủ hồ sơ');
  await an('DELETE', '/me', {password: person.password}); assert.equal(JSON.stringify((await get()).state.log), kept);
});
test('dòng nhật ký mới luôn mang giờ và tài khoản của máy chủ', async t => {
  const {btc} = await boot(t); await btc('PUT', '/admin-state', {rev: 0, state: store([], [], [entry('a', {at: '1999-01-01', actor: 'system', account: 'Mạo danh'})])});
  const {state} = (await btc('GET', '/admin-state')).data, [x] = state.log; assert.deepEqual([x.account, x.by], ['Cán bộ b', btc.id]); assert.ok(Math.abs(Date.parse(x.at) - Date.now()) < 60000);
  assert.equal((await btc('PUT', '/admin-state', {rev: 1, state: store([], [], [entry('a', {at: '1999-01-01', actor: 'system'}), entry('b')])})).status, 200, 'trang còn giữ giờ của mình vẫn ghi tiếp được');
});
test('xóa tài khoản dọn cả mã thao tác, và bài toán đóng lại chỉ giữ bản đã công bố', async t => {
  const {lam, an, btc} = await boot(t), p = (more, data) => makeProblem('p1', lam.id, {publishedAt: 'x', sauNay: 'chữ mật', ...more, data: {title: 'Bản công bố', contact: '0900', ghiChu: 'chữ mật', ...data}});
  const ops = [{op: 'k1', result: {id: '1', note: 'chữ mật'}}, {op: 'k2', result: {id: '2'}}], cases = [makeCase('1', lam.id), makeCase('2', an.id)];
  for (const [rev, problem] of [p(), p({status: 'standardizing'}, {title: 'Bản sửa mật'}), p({status: 'closed'}, {title: 'Bản sửa mật'})].entries()) assert.equal((await btc('PUT', '/admin-state', {rev, state: {...store(cases, [problem]), ops}})).status, 200);
  await lam('DELETE', '/me', {password: person.password}); const {state} = (await btc('GET', '/admin-state')).data;
  assert.deepEqual(state.ops.map(o => o.op), ['k2']); assert.equal(state.problems[0].data.title, 'Bản công bố'); assert.ok(!/mật|0900/.test(JSON.stringify(state.problems)));
});
test('một tài khoản gửi rất nhiều mục không làm nghẽn máy chủ', async t => {
  const {lam} = await boot(t), many = n => ({ideas: [], customChallenges: Array.from({length: n}, (_, i) => ({id: i.toString(36)}))});
  const r = await lam('PUT', '/state', {rev: 0, state: many(60000)}); assert.deepEqual([r.status, r.data.error], [413, 'too_large']);
  const ok = await lam('PUT', '/state', {rev: 0, state: many(900)}); assert.deepEqual([ok.status, ok.data.refused.length], [200, 850]);
  let last; for (let i = 0; i < 260 && last !== 429; i++) last = (await lam('GET', '/my-results')).status; assert.equal(last, 429);
  assert.equal((await lam('GET', '/state')).status, 200, 'mỗi đường dẫn đếm riêng');
});
test('lùi mã rồi lên lại: nhận nốt hồ sơ gửi trong lúc lùi và bỏ nội dung của người đã xóa', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-')), dbFile = path.join(dir, 'a.db'), idea = id => ({id, submitted: 'x', submission: {version: 1, data: {title: 'DAUVET-' + id}}});
  const one = await boot(t, {dbFile}); await one.lam('PUT', '/state', {rev: 0, state: {ideas: [idea('l1')]}}); await one.an('PUT', '/state', {rev: 0, state: {ideas: [idea('a1')]}});
  await one.btc('PUT', '/admin-state', {rev: 0, state: store([makeCase('1', one.lam.id)], [], [entry('1')])}); const first = (await one.btc('GET', '/submissions?after=0')).data;
  // Bản cũ không biết hai bảng mới: chỉ ghi states và xóa users.
  const {db} = one.server.accounts; db.prepare('UPDATE states SET rev=2,data=? WHERE user_id=?').run(JSON.stringify({ideas: [idea('a1'), idea('a2')]}), one.an.id); db.prepare('DELETE FROM users WHERE id=?').run(one.lam.id);
  await new Promise(r => { one.server.close(r); one.server.closeAllConnections(); });
  const server = createServer({dbFile}); await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const {submissions} = server.accounts.submissionsSince(first.seq); assert.deepEqual(submissions.map(s => [s.userId, s.ideas.map(i => [i.id, i.versions[0].n, i.versions[0].receivedAt])]), [[one.an.id, [['a2', 1, null]]]]);
    const {state} = server.accounts.admin.read(); assert.deepEqual([state.cases, state.log], [[], []]);
    await server.accounts.remove(server.accounts.db.prepare('SELECT * FROM users WHERE id=?').get(one.an.id), {password: person.password});
    for (const f of fs.readdirSync(dir)) assert.ok(!fs.readFileSync(path.join(dir, f)).includes('DAUVET-a2'), f + ' còn chữ của người đã xóa');
  } finally { await new Promise(r => { server.close(r); server.closeAllConnections(); }); fs.rmSync(dir, {recursive: true, force: true}); }
});
test('kho ban tổ chức bị hỏng: máy chủ vẫn khởi động, vẫn nhận hồ sơ và không ghi đè kho', async t => {
  const {lam, btc, server} = await boot(t), {db} = server.accounts; await btc('PUT', '/admin-state', {rev: 0, state: store()});
  db.prepare('INSERT INTO states VALUES(?,1,?)').run(lam.id, JSON.stringify({ideas: [{id: 'y1', submitted: 'x', submission: {data: {title: 'Vẫn nhận'}}}]}));
  for (const bad of ['{}', '{hỏng']) { db.prepare('UPDATE admin_state SET rev=rev+1,data=?').run(bad); server.accounts.catchUp(); } assert.equal(server.accounts.submissions()[0].ideas[0].submission.data.title, 'Vẫn nhận');
  for (const rev of [0, 3]) assert.equal((await btc('PUT', '/admin-state', {rev, state: store()})).status, 500); assert.equal(db.prepare('SELECT data FROM admin_state').get().data, '{hỏng');
});
test('hồ sơ và bài toán đã công bố trùng mã: xóa tài khoản chỉ bỏ nhật ký của hồ sơ', async t => {
  const {lam, btc} = await boot(t), problem = {...makeProblem('x', lam.id), id: 'chung'}, put = async (cases, problems, log) => btc('PUT', '/admin-state', {rev: 0, state: store(cases, problems, log)});
  assert.equal((await put([makeCase('chung', lam.id)], [problem], [entry('chung', {code: 'HS-chung', action: 'Việc hồ sơ'}), entry('chung', {code: 'BT-x', action: 'Duyệt công bố', detail: 'chữ mật'}), entry('chung', {code: 'lạ', action: 'Không rõ'})])).status, 200);
  await lam('DELETE', '/me', {password: person.password}); const {state} = (await btc('GET', '/admin-state')).data;
  assert.deepEqual([state.cases.length, state.problems.length, state.log.map(x => [x.action, x.detail])], [0, 1, [['Duyệt công bố', '']]]);
});
