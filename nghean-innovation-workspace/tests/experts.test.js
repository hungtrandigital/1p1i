/* Tài khoản chuyên gia: lời mời, quyền đọc, quyền ghi. Chạy: node --test tests/experts.test.js */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {createServer} = require('../server/server.js'), {LABELS, CRITERIA, OUTCOMES, CASE_FIELDS} = require('../server/experts.js');
const DAY = 864e5, person = {name: 'Nguyễn Thị Lam', password: 'song-lam-xanh', role: 'Giảng viên', org: 'Đơn vị thử', consent: true};
const AT = '2026-12-01T00:00:00.000Z', weights = {fit: 25, novelty: 20, feasible: 25, impact: 20, scale: 10};
async function boot(t, opts = {}) {
  const clock = {now: Date.now()}, server = createServer({dbFile: ':memory:', now: () => clock.now, ...opts}); await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => { server.close(); server.closeAllConnections(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const join = async (email, name, fresh = true) => {
    let jar = ''; const call = async (method, url, body) => { const r = await fetch(base + '/api' + url, {method, headers: {'Content-Type': 'application/json', Origin: base, Cookie: jar}, body: body && JSON.stringify({user: call.id, ...body})}); jar = r.headers.get('set-cookie')?.split(';')[0] || jar; return {status: r.status, data: await r.json()}; };
    call.page = async url => (await fetch(base + url, {headers: {Cookie: jar}, redirect: 'manual'})).status;
    if (email) call.id = (await call('POST', fresh ? '/register' : '/login', {...person, name: name || email, email})).data.user.id; return call;
  };
  const btc = await join('btc@example.com', 'Cán bộ B'); server.accounts.setStaff('btc@example.com', true);
  return {server, clock, base, join, btc, guest: await join(), lam: await join('lam@example.com', 'Lam'), an: await join('an@example.com', 'An'), db: server.accounts.db};
}
const expert = (id, more) => ({id, role: 'expert', status: 'active', name: 'Chuyên gia ' + id, title: 'TS.', org: 'Viện ' + id, field: 'Nước', sectors: ['Môi trường'], email: '', pause: null, ghiChu: 'mật', ...more});
const data = title => ({...Object.fromEntries(CASE_FIELDS.map(k => [k, k + ' của ' + title])), title, noiBo: 'mật'});
const makeCase = (id, assignments = [], more = {}) => ({id, ideaId: null, userId: null, code: 'HS-' + id, source: 'direct', problemId: 'bt1', status: 'evaluating', statusAt: AT, extraDays: 1, author: {name: 'Tác giả ' + id, org: 'Trường ' + id, email: 'mật@example.com'},
  versions: [{n: 1, at: AT, data: data('cũ mật')}, {n: 2, at: AT, data: data('Bản hai ' + id)}, {n: 3, at: AT, data: data('mới mật')}], cls: {sector: 'Môi trường', tech: 'mật'}, evalSetup: {weights, minReviews: 2, version: 2}, assignments, rounds: [], notes: [{note: 'mật'}], minutes: null, decision: null, returned: 'mật', supplement: null, records: [], follow: [], ai: {summary: {text: 'mật'}}, ...more});
const task = (who, state = 'pending', more = {}) => ({expert: who, state, at: AT, ...more}), KEY = AT + '|2';
const store = (cases, more = {}) => ({v: 2, seq: {}, cases, problems: [{id: 'bt1', code: 'BT-1', status: 'published', note: 'mật', data: {title: 'Đề', org: 'Sở', contact: 'mật'}}, {id: 'bt2', code: 'BT-2', status: 'published', data: {title: 'mật'}}], log: [], ops: [], experts: [expert('ex1'), expert('ex2', {name: 'mật'})], config: {weights, sla: {evaluating: 10, review: 5}, minReviews: 2, ai: true}, ...more});
const good = {...Object.fromEntries(CRITERIA.flatMap(k => [['s_' + k, '4'], ['r_' + k, 'Căn cứ đủ dài cho ' + k]])), recommend: 'approved', comment: 'Ý kiến'};
const scored = {scores: Object.fromEntries(CRITERIA.map(k => [k, {score: 3, reason: 'lý do'}])), recommend: 'improve', comment: 'mật', at: AT};
const put = async (btc, change) => { const {rev, state} = (await btc('GET', '/admin-state')).data, next = structuredClone(state), changed = change(next); return btc('PUT', '/admin-state', {rev, state: changed?.v ? changed : next}); };
const state = async btc => (await btc('GET', '/admin-state')).data;
const link = async (btc, who, id = 'ex1') => { const {token} = (await btc('POST', '/expert-invites', {expert: id})).data, r = await who('POST', '/expert-invites/accept', {token}); assert.equal(r.status, 200, JSON.stringify(r.data)); return token; };
const act = (who, name, id, payload) => who('POST', '/expert/action', {name, id, payload: {...(/Expert$/.test(name) ? {} : {sheet: KEY}), ...payload}});
const is = (r, status, error) => assert.deepEqual([r.status, r.data.error], [status, error]);
const start = async (t, cases, opts) => { const x = await boot(t, opts); assert.equal((await x.btc('PUT', '/admin-state', {rev: 0, state: store(cases)})).status, 200); return x; };
const DEMO = {demoEmail: 'demo@example.test', demoPassword: 'xem-thu-cong-khai'};

test('tên lệnh, tiêu chí, kết quả và các ô hồ sơ khớp với trang quản trị', () => {
  const core = fs.readFileSync(path.join(__dirname, '../dist/admin-core.js'), 'utf8');
  for (const [k, label] of Object.entries(LABELS)) assert.ok(new RegExp('\\n  ' + k + ": \\{.*label: '" + label + "'").test(core), k);
  assert.deepEqual([.../const CRITERIA = \[([\s\S]*?)\n\];/.exec(core)[1].matchAll(/id: '(\w+)'/g)].map(m => m[1]), CRITERIA);
  assert.deepEqual([.../const OUTCOME = \{(.*?)\}/.exec(core)[1].matchAll(/(\w+):/g)].map(m => m[1]), OUTCOMES);
  assert.deepEqual(['title', 'type', ...[.../const CASE_FIELDS = \{([\s\S]*?)\n\};/.exec(core)[1].matchAll(/(\w+): '/g)].map(m => m[1])], CASE_FIELDS);
});
test('ai gọi được gì: khách, người thường, chuyên gia, cán bộ, tài khoản xem thử', async t => {
  const {server, guest, lam, an, btc, join} = await start(t, [makeCase('1', [task('ex1')])], DEMO), demo = await join(DEMO.demoEmail, 'Xem thử'); server.accounts.setStaff(DEMO.demoEmail, true);
  await link(btc, lam); const {token} = (await btc('POST', '/expert-invites', {expert: 'ex2'})).data;
  const staffApi = [['GET', '/admin-state'], ['PUT', '/admin-state', {rev: 0}], ['GET', '/submissions'], ['GET', '/expert-accounts'], ['POST', '/expert-invites', {expert: 'ex2'}], ['POST', '/expert-invites/revoke', {expert: 'ex2'}], ['POST', '/expert-accounts/unlink', {expert: 'ex1'}]];
  const expertApi = [['GET', '/expert/state'], ['POST', '/expert/action', {name: 'acceptReview', id: '1', payload: {sheet: KEY}}]];
  for (const [who, status, staffError, expertError] of [[guest, 401, 'signed_out', 'signed_out'], [an, 403, 'staff_only', 'expert_only'], [lam, 403, 'staff_only', null], [demo, 403, 'demo_locked', 'demo_locked'], [btc, 403, null, 'expert_only']]) {
    if (staffError) for (const [m, u, b] of staffApi) is(await who(m, u, b), status, staffError);
    if (expertError) for (const [m, u, b] of expertApi) is(await who(m, u, b), status, expertError);
  }
  is(await guest('POST', '/expert-invites/accept', {token}), 401, 'signed_out'); is(await btc('POST', '/expert-invites/accept', {token}), 403, 'staff_account'); is(await demo('POST', '/expert-invites/accept', {token}), 403, 'demo_locked'); is(await lam('POST', '/expert-invites/accept', {token}), 409, 'already_expert');
  is(await demo('POST', '/expert-invites/check', {token}), 403, 'demo_locked'); is(await btc('POST', '/expert-invites/check', {token}), 403, 'staff_account');
  assert.deepEqual(await Promise.all([guest, an, lam, btc].map(w => w.page('/admin.html'))), [302, 302, 200, 200]);
  assert.equal((await lam('GET', '/me')).data.user.expert, 'ex1'); assert.equal('expert' in (await an('GET', '/me')).data.user, false);
  is(await lam('POST', '/expert/action', {user: an.id, name: 'acceptReview', id: '1', payload: {sheet: KEY}}), 409, 'account_changed');
});
test('lời mời: dùng một lần, hết hạn, thu hồi, thay mới, chỉ lưu bản băm', async t => {
  const {db, clock, guest, lam, an, btc, server} = await start(t, []), make = async id => (await btc('POST', '/expert-invites', {expert: id})).data, seen = async () => (await btc('GET', '/expert-accounts')).data.accounts.map(x => [x.expert, x.invite?.state ?? null, x.unlinkedAt]), bad = async (who, token) => is(await who('POST', '/expert-invites/accept', {token}), 400, 'invite_link');
  is(await btc('POST', '/expert-invites', {expert: 'ex9'}), 404, 'expert');
  const a = await make('ex1'); assert.equal(Date.parse(a.expiresAt), clock.now + 7 * DAY); assert.ok(!JSON.stringify(db.prepare('SELECT * FROM expert_invites').all()).includes(a.token)); assert.ok(!JSON.stringify((await btc('GET', '/expert-accounts')).data).includes(a.token));
  assert.deepEqual((await guest('POST', '/expert-invites/check', {token: a.token})).data, {expiresAt: a.expiresAt}); assert.deepEqual((await lam('POST', '/expert-invites/check', {token: a.token})).data.expert, {name: 'Chuyên gia ex1', org: 'Viện ex1'});
  const b = await make('ex1'); await bad(lam, a.token); assert.deepEqual(await seen(), [['ex1', 'pending', null]]); await btc('POST', '/expert-invites/revoke', {expert: 'ex1'}); assert.deepEqual(await seen(), [['ex1', 'revoked', null]]); await bad(lam, b.token); assert.equal((await btc('POST', '/expert-invites/revoke', {expert: 'ex1'})).status, 200);
  const c = await make('ex1'); clock.now += 7 * DAY + 1; await bad(lam, c.token); assert.deepEqual(await seen(), [['ex1', 'expired', null]]);
  const d = await make('ex1'); server.accounts.setStaff('btc@example.com', false); await bad(lam, d.token); assert.equal(server.accounts.experts.accounts().accounts[0].invite.state, 'revoked'); server.accounts.setStaff('btc@example.com', true);
  assert.equal((await lam('POST', '/expert-invites/accept', {token: d.token})).data.user.expert, 'ex1'); await bad(an, d.token); assert.deepEqual(await seen(), [['ex1', null, null]]); is(await btc('POST', '/expert-invites', {expert: 'ex1'}), 409, 'expert_linked');
  for (const v of [undefined, null, 5, {}, '', "' OR 1=1"]) await bad(an, v);
  const log = (await state(btc)).state.log; assert.deepEqual([...new Set(log.map(x => x.actor + ' ' + x.action))], ['coord Tạo lời mời tài khoản', 'coord Thu hồi lời mời tài khoản', 'ex1 Nhận lời mời tài khoản']); assert.ok(!JSON.stringify(log).includes(d.token)); assert.equal(log.at(-1).by, lam.id);
});
test('đoán mã mời bị chặn, mã đúng không bị tính lượt', async t => {
  const {an, guest, btc} = await start(t, []), {token} = (await btc('POST', '/expert-invites', {expert: 'ex1'})).data;
  for (let i = 0; i < 12; i++) assert.equal((await an('POST', '/expert-invites/check', {token})).status, 200);
  for (let i = 0; i < 10; i++) is(await an('POST', '/expert-invites/accept', {token: 'sai' + i}), 400, 'invite_link'); is(await an('POST', '/expert-invites/accept', {token}), 429, 'too_many');
  let last; for (let i = 0; i < 21; i++) last = await guest('POST', '/expert-invites/check', {token: 'sai'}); is(last, 429, 'too_many');
});
test('trang cán bộ thấy ai đã nhận lời mời và email có khác không', async t => {
  const {lam, an, btc} = await start(t, []); await put(btc, s => { s.experts[0].email = 'LAM@example.com'; s.experts[1].email = 'nguoikhac@example.com'; return s; });
  await link(btc, lam); await link(btc, an, 'ex2'); assert.deepEqual((await btc('GET', '/expert-accounts')).data.accounts.map(x => [x.expert, x.account.email, x.emailDiffers, x.invite]), [['ex1', 'lam@example.com', false, null], ['ex2', 'an@example.com', true, null]]);
});
test('chuyên gia chỉ đọc hồ sơ được giao, đúng phiên bản, không có gì nội bộ', async t => {
  const past = {at: AT, reason: 'mật', version: 1, evalSetup: {weights, minReviews: 3, version: 1}, minutes: {summary: 'mật'}, decision: {reason: 'mật'}, assignments: [task('ex1', 'submitted', {review: {...scored, comment: 'của tôi'}}), task('ex2', 'submitted', {review: scored})]};
  const cases = [makeCase('1', [task('ex1'), task('ex2', 'submitted', {review: scored})]), makeCase('2', [task('ex2')]), makeCase('3', [task('ex1', 'withdrawn', {reason: 'mật'})]), makeCase('4', [task('ex1', 'recused', {reason: 'mật'})]), makeCase('5', [], {status: 'review', evalSetup: null, rounds: [past]}), makeCase('6', [task('ex1', 'submitted', {review: {...scored, comment: 'của tôi'}})], {status: 'decided', decision: {outcome: 'approved', reason: 'mật'}, minutes: {summary: 'mật'}, rounds: [past]}), makeCase('7', [task('ex1', 'pending')], {problemId: ''})];
  cases[4].versions[0].data.title = cases[5].versions[0].data.title = 'Tên cũ'; const {lam, btc, server} = await start(t, cases); await link(btc, lam);
  server.accounts.admin.apply({id: lam.id}, v => { for (const c of v.cases) for (const a of [...c.assignments, ...c.rounds.flatMap(r => r.assignments)]) if (a.expert === 'ex1' && a.review) a.via = 'account'; });
  const {data: r} = await lam('GET', '/expert/state'), s = r.state, get = id => s.cases.find(c => c.id === id); assert.ok(!/mật/.test(JSON.stringify(r)), JSON.stringify(r).match(/.{60}mật.{20}/)?.[0]);
  assert.deepEqual(s.cases.map(c => c.id), ['1', '5', '6', '7']); assert.deepEqual([r.expert, r.user, s.log, s.ops, s.problems.map(p => p.id), s.experts.map(e => e.id)], ['ex1', lam.id, [], [], ['bt1'], ['ex1']]);
  assert.deepEqual(get('1').author, {name: 'Tác giả 1', org: 'Trường 1'}); assert.deepEqual(get('1').versions.map(v => [v.n, v.data.title, Object.keys(v.data).length]), [[2, 'Bản hai 1', CASE_FIELDS.length]]); assert.deepEqual(get('1').evalSetup, {weights, version: 2}); assert.equal(get('1').assignments.length, 1);
  assert.deepEqual(get('5').versions.map(v => [v.n, v.data]), [[1, {title: 'Tên cũ'}]]); assert.deepEqual([get('5').assignments, get('5').evalSetup, get('5').rounds[0].assignments.length], [[], null, 1]); assert.deepEqual(get('6').versions.map(v => [v.n, Object.keys(v.data).length]), [[1, 1], [2, CASE_FIELDS.length]]);
  assert.deepEqual(s.config, {weights, sla: {evaluating: 10}, ai: false});
  for (const id of ['2', '3', 'khong-co']) is(await act(lam, 'acceptReview', id), 404, 'case'); is(await act(lam, 'acceptReview', '5'), 404, 'case');
});
test('nội dung hồ sơ gửi từ cổng lấy từ sổ nhận, đúng phiên bản được chấm', async t => {
  const {lam, an, btc} = await start(t, []), send = async (rev, title) => { await an('PUT', '/state', {rev, state: {ideas: [{id: 'y1', submitted: 'x', submission: {data: {title, problem: 'Vấn đề ' + title}}}], customChallenges: []}}); };
  await send(0, 'Bản đầu'); await send(1, 'Bản hai'); await put(btc, s => { s.cases.push(makeCase('p1', [task('ex1')], {userId: an.id, ideaId: 'y1', evalSetup: {weights, minReviews: 1, version: 1}, versions: [{n: 1, at: AT}, {n: 2, at: AT}]})); return s; });
  await link(btc, lam); const c = (await lam('GET', '/expert/state')).data.state.cases[0]; assert.deepEqual(c.versions.map(v => [v.n, v.data.title, v.data.problem]), [[1, 'Bản đầu', 'Vấn đề Bản đầu']]); assert.ok(!('own' in c));
});
test('tài liệu tác giả liệt kê: chuyên gia thấy tên và dung lượng đã làm sạch, tối đa 5, không có ô lạ', async t => {
  const {lam, an, btc} = await start(t, []), MB = 1024 * 1024, files = [{name: ' De\u200e-\u061can\u202e\u2028\u200b\ufeff\u0085.pdf ', size: 1200, id: 'x', url: 'http://la'}, {name: '', size: 5}, {name: '\u200f\u2060', size: 5}, 'la', {name: 'b.docx', size: -1}, {name: '3.pdf', size: 1.5}, {name: '4.pdf', size: 20 * MB + 1}, {name: '5.pdf', size: 20 * MB}, {name: '6.pdf', size: 6}];
  await an('PUT', '/state', {rev: 0, state: {ideas: [{id: 'y1', submitted: 'x', submission: {data: {title: 'Có tài liệu', files}}}, {id: 'y2', submitted: 'x', submission: {data: {title: 'Không tài liệu', files: 'la'}}}], customChallenges: []}});
  await put(btc, s => { for (const [id, ideaId] of [['p1', 'y1'], ['p2', 'y2']]) s.cases.push(makeCase(id, [task('ex1')], {userId: an.id, ideaId, evalSetup: {weights, minReviews: 1, version: 1}, versions: [{n: 1, at: AT}]})); return s; });
  await link(btc, lam); const got = Object.fromEntries((await lam('GET', '/expert/state')).data.state.cases.map(c => [c.id, c.versions[0].data]));
  assert.deepEqual(got.p1.files, [{name: 'De-an.pdf', size: 1200}, {name: 'b.docx', size: 0}, {name: '3.pdf', size: 0}, {name: '4.pdf', size: 0}, {name: '5.pdf', size: 20 * MB}], 'tên bỏ ký tự vô hình và dấu chiều chữ; dung lượng là số nguyên từ 0 đến 20 MB, khác thì ghi 0');
  assert.deepEqual([Object.keys(got.p1).length, Object.keys(got.p2).length, 'files' in got.p2], [CASE_FIELDS.length + 1, CASE_FIELDS.length, false]);
});
test('nhận, lưu nháp, nộp: giờ và người ghi do máy chủ đặt, gửi lại không ghi hai lần', async t => {
  const {db, clock, lam, btc} = await start(t, [makeCase('1', [task('ex1'), task('ex2', 'accepted')])]); await link(btc, lam); const rev0 = (await state(btc)).rev;
  is(await act(lam, 'saveDraft', '1', good), 409, 'step'); is(await act(lam, 'submitReview', '1', good), 409, 'step'); is(await act(lam, 'acceptReview', '1', {sheet: 'cũ'}), 409, 'sheet_changed'); is(await act(lam, 'acceptReview', '1', {sheet: undefined}), 409, 'sheet_changed');
  const ok = await act(lam, 'acceptReview', '1', {at: 'giả', actor: 'coord'}); assert.deepEqual([ok.data.rev, ok.data.state.cases[0].assignments[0].state], [rev0 + 1, 'accepted']); assert.equal((await act(lam, 'acceptReview', '1')).data.rev, rev0 + 1);
  const d1 = await act(lam, 'saveDraft', '1', {s_fit: '3', base: ''}); assert.equal(d1.status, 200); assert.equal((await act(lam, 'saveDraft', '1', {s_fit: '3', base: ''})).data.at, d1.data.at); is(await act(lam, 'saveDraft', '1', {s_fit: '4', base: ''}), 409, 'draft_newer');
  const d2 = await act(lam, 'saveDraft', '1', {s_fit: '4', base: d1.data.at}); assert.ok(d2.data.at > d1.data.at); assert.equal((await act(lam, 'saveDraft', '1', {s_fit: '5'})).status, 200); assert.equal((await lam('GET', '/expert/state')).data.state.cases[0].assignments[0].draft.s_fit, '5');
  const mid = await state(btc); assert.equal(mid.rev, rev0 + 1); assert.ok(!/draft/.test(JSON.stringify(mid.state)));
  is(await act(lam, 'submitReview', '1', {...good, base: d1.data.at}), 409, 'draft_newer'); for (const [k, v] of [['s_fit', ''], ['s_fit', '6'], ['s_fit', '4.5'], ['r_scale', 'ngắn'], ['r_scale', 'x'.repeat(5001)], ['recommend', 'khác'], ['comment', 'x'.repeat(5001)]]) { const r = await act(lam, 'submitReview', '1', {...good, [k]: v}); is(r, 400, 'sheet'); assert.equal(r.data.field, k); }
  clock.now += 5000; const sent = await act(lam, 'submitReview', '1', {...good, at: 'giả'}); assert.equal(sent.status, 200); assert.equal(sent.data.at, new Date(clock.now).toISOString()); assert.equal((await act(lam, 'submitReview', '1', good)).data.rev, sent.data.rev);
  for (const [name, p] of [['submitReview', {...good, comment: 'sửa'}], ['saveDraft', good], ['acceptReview', {}], ['recuse', {reason: 'Tôi muốn rút phiếu'}]]) is(await act(lam, name, '1', p), 409, 'step');
  const {state: s} = await state(btc), a = s.cases[0].assignments[0]; assert.deepEqual([a.state, a.via, a.review.scores.fit, a.review.at, s.cases[0].assignments[1].state], ['submitted', 'account', {score: 4, reason: good.r_fit}, sent.data.at, 'accepted']); assert.equal(db.prepare('SELECT count(*) n FROM expert_drafts').get().n, 0);
  assert.deepEqual(s.log.slice(-2).map(l => [l.actor, l.ref, l.code, l.action, l.account, l.by]), [['ex1', '1', 'HS-1', LABELS.acceptReview, 'Lam', lam.id], ['ex1', '1', 'HS-1', LABELS.submitReview, 'Lam', lam.id]]);
});
test('khai báo xung đột, tạm ngừng, hồ sơ của chính mình', async t => {
  const {lam, btc} = await start(t, [makeCase('1', [task('ex1')]), makeCase('3', [task('ex1')], {status: 'closed'})]); await put(btc, s => { s.cases.push(makeCase('2', [task('ex1')], {userId: lam.id, ideaId: 'y1', versions: [{n: 2, at: AT}]})); return s; }); await lam('PUT', '/state', {rev: 0, state: {ideas: [{id: 'y1', submitted: 'x', submission: {data: {title: 'a'}}}]}}); await lam('PUT', '/state', {rev: 1, state: {ideas: [{id: 'y1', submitted: 'x', submission: {data: {title: 'b'}}}]}});
  await link(btc, lam); assert.equal((await lam('GET', '/expert/state')).data.state.cases.find(c => c.id === '2').own, true); is(await act(lam, 'acceptReview', '2'), 403, 'own_case'); is(await act(lam, 'recuse', '2', {reason: 'ngắn'}), 400, 'reason'); is(await act(lam, 'acceptReview', '3'), 409, 'step');
  const why = {reason: 'Tôi là tác giả hồ sơ'}, r = await act(lam, 'recuse', '2', why); assert.deepEqual(r.data.state.cases.map(c => c.id), ['1', '3']); assert.equal((await act(lam, 'recuse', '2', why)).data.rev, r.data.rev); is(await act(lam, 'recuse', '2', {reason: 'Một lý do khác hẳn'}), 409, 'step'); assert.equal((await state(btc)).state.log.at(-1).detail, why.reason);
  is(await act(lam, 'pauseExpert', 'ex2', {reason: 'Tạm nghỉ một tháng'}), 400, 'action'); is(await act(lam, 'addNote', '1'), 400, 'action'); is(await act(lam, 'constructor', '1'), 400, 'action'); is(await lam('POST', '/expert/action', {name: 'recuse', id: '1'}), 400, 'action');
  const p = await act(lam, 'pauseExpert', 'ex1', {reason: 'Tạm nghỉ một tháng'}); assert.deepEqual([p.data.state.experts[0].status, p.data.state.experts[0].pause.by], ['paused', 'ex1']); assert.equal((await act(lam, 'pauseExpert', 'ex1', {reason: 'Tạm nghỉ một tháng'})).data.rev, p.data.rev); assert.equal((await act(lam, 'resumeExpert', 'ex1')).data.state.experts[0].status, 'active'); { const {rev} = await state(btc); assert.equal((await act(lam, 'resumeExpert', 'ex1')).data.rev, rev); }
  await put(btc, s => { Object.assign(s.experts[0], {status: 'paused', pause: {by: 'coord', reason: 'lý do mật', at: AT}}); return s; }); is(await act(lam, 'resumeExpert', 'ex1'), 409, 'step'); is(await act(lam, 'pauseExpert', 'ex1', {reason: 'Tạm nghỉ một tháng'}), 409, 'step'); assert.deepEqual((await lam('GET', '/expert/state')).data.state.experts[0].pause, {by: 'coord', at: AT});
});
test('ghi cùng lúc với cán bộ không mất thao tác của ai', async t => {
  const {lam, btc} = await start(t, [makeCase('1', [task('ex1')])]); await link(btc, lam); const old = await state(btc); await act(lam, 'acceptReview', '1');
  const mine = structuredClone(old.state); mine.cases[0].notes.push({note: 'ghi chú mới'}); is(await btc('PUT', '/admin-state', {rev: old.rev, state: mine}), 409, 'state_conflict');
  assert.equal((await put(btc, s => { s.cases[0].notes.push({note: 'ghi chú mới'}); return s; })).status, 200); assert.equal((await act(lam, 'submitReview', '1', good)).status, 200);
  const {state: s} = await state(btc); assert.deepEqual([s.cases[0].notes.length, s.cases[0].assignments[0].state], [2, 'submitted']);
});
test('cán bộ không ghi thay, sửa hay bỏ phiếu của chuyên gia có tài khoản', async t => {
  const {lam, btc} = await start(t, [makeCase('1', [task('ex1')]), makeCase('2', [task('ex1')]), makeCase('3', []), makeCase('4', [task('ex1')])]); await link(btc, lam);
  await act(lam, 'acceptReview', '1'); await act(lam, 'submitReview', '1', good); await act(lam, 'acceptReview', '2');
  const locked = {
    'sửa điểm': s => { s.cases[0].assignments[0].review.scores.fit.score = 1; }, 'sửa giờ': s => { s.cases[0].assignments[0].review.at = AT; }, 'thu hồi phiếu đã nộp': s => { s.cases[0].assignments[0].state = 'withdrawn'; }, 'bỏ phiếu': s => { s.cases[0].assignments = []; }, 'bỏ hồ sơ': s => { s.cases.shift(); }, 'bỏ via': s => { delete s.cases[0].assignments[0].via; },
    'đổi trọng số': s => { s.cases[0].evalSetup.weights.fit = 90; }, 'đổi phiên bản': s => { s.cases[0].evalSetup.version = 3; }, 'xác nhận thay': s => { s.cases[3].assignments[0].state = 'accepted'; }, 'nộp thay': s => { Object.assign(s.cases[1].assignments[0], {state: 'submitted', review: scored}); }, 'thêm phiếu': s => { s.cases[2].assignments.push(task('ex1', 'submitted', {review: scored})); }, 'giả via': s => { s.cases[2].assignments.push(task('ex2', 'submitted', {via: 'account', review: scored})); },
    'nhân đôi phiếu': s => { s.cases[0].assignments.push(structuredClone(s.cases[0].assignments[0])); }, 'chép phiếu sang hồ sơ khác': s => { s.cases[2].assignments.push(structuredClone(s.cases[0].assignments[0])); }, 'phiếu giấu trong phân công chờ': s => { s.cases[3].assignments[0].review = scored; }, 'bỏ phân công đã nhận': s => { s.cases[1].assignments = []; }, 'sửa vòng': s => { s.cases[2].rounds.push({at: AT, version: 2, evalSetup: {weights, version: 2}, assignments: [task('ex1', 'submitted', {review: scored})]}); }
  };
  const before = await state(btc); for (const [name, change] of Object.entries(locked)) { const r = await put(btc, s => (change(s), s)); assert.deepEqual([r.status, r.data.error], [403, 'expert_sheet'], name); } assert.deepEqual(await state(btc), before);
  for (const change of [s => { s.experts.shift(); }, s => { s.experts.push(expert('ex1')); }]) is(await put(btc, s => (change(s), s)), 400, 'state');
  // Việc bình thường của cán bộ vẫn chạy.
  const allowed = {'phân công mới': s => { s.cases[2].assignments.push(task('ex1'), task('ex2')); }, 'chấm thay người chưa có tài khoản': s => { Object.assign(s.cases[2].assignments[1], {state: 'submitted', review: scored}); }, 'thu hồi phần đã nhận': s => { Object.assign(s.cases[1].assignments[0], {state: 'withdrawn', reason: 'Đổi người chấm'}); },
    'lưu vòng': s => { const c = s.cases[0]; c.rounds.push({at: AT, reason: 'x', version: 2, evalSetup: c.evalSetup, assignments: c.assignments, minutes: null, decision: null}); Object.assign(c, {assignments: [], evalSetup: null, status: 'review'}); }};
  for (const [name, change] of Object.entries(allowed)) { const r = await put(btc, s => (change(s), s)); assert.equal(r.status, 200, name + JSON.stringify(r.data)); }
  is(await put(btc, s => { s.cases[0].rounds[0].assignments[0].review.comment = 'sửa'; return s; }), 403, 'expert_sheet'); is(await put(btc, s => { const c = s.cases[0]; c.evalSetup = c.rounds[0].evalSetup; c.assignments = c.rounds.pop().assignments; return s; }), 403, 'expert_sheet');
  // Gỡ liên kết rồi: phiếu cũ vẫn khóa.
  await btc('POST', '/expert-accounts/unlink', {expert: 'ex1'}); is(await put(btc, s => { s.cases[0].rounds[0].assignments[0].review.comment = 'sửa'; return s; }), 403, 'expert_sheet');
});
test('cán bộ không làm mất phiếu bằng cách đổi chủ hồ sơ', async t => {
  const {btc, lam, an} = await start(t, [makeCase('1', [task('ex1')]), makeCase('2', [task('ex1')])]);
  await link(btc, lam); for (const id of ['1', '2']) await act(lam, 'acceptReview', id); await act(lam, 'submitReview', '1', good); const before = await state(btc);
  for (const userId of ['ghost', an.id, '']) for (const id of ['1', '2']) for (const more of [{}, {status: 'decided', decision: {outcome: 'approved'}}])
    is(await put(btc, s => { Object.assign(s.cases.find(c => c.id === id), {userId}, more); }), 403, 'expert_sheet');
  await btc('POST', '/expert-accounts/unlink', {expert: 'ex1'}); is(await put(btc, s => { s.cases[0].userId = 'ghost'; }), 403, 'expert_sheet');
  assert.deepEqual((await state(btc)).state.cases, before.state.cases);
  assert.equal((await put(btc, s => { s.cases[0].userId = null; s.cases[0].notes.push({note: 'mới'}); })).status, 200);
  assert.equal((await put(btc, s => { const c = s.cases[0]; c.rounds.push({at: AT, version: 2, evalSetup: c.evalSetup, assignments: c.assignments}); c.assignments = []; })).status, 200);
  is(await put(btc, s => { s.cases[0].userId = 'ghost'; }), 403, 'expert_sheet');
});
test('phiếu cán bộ nhập thay không hiện như phiếu của chính chuyên gia', async t => {
  const {btc, lam} = await start(t, [makeCase('1', [task('ex1')]), makeCase('2'), makeCase('3', [task('ex1', 'submitted', {review: scored})])]);
  await link(btc, lam); await act(lam, 'acceptReview', '1'); await act(lam, 'submitReview', '1', good); await btc('POST', '/expert-accounts/unlink', {expert: 'ex1'});
  const fake = () => task('ex1', 'submitted', {review: scored});
  is(await put(btc, s => { s.cases[1].assignments.push({...fake(), via: 'account'}); }), 403, 'expert_sheet');
  assert.equal((await put(btc, s => { s.cases[0].assignments.push(fake()); s.cases[1].assignments.push(fake()); s.cases[1].rounds.push({at: AT, version: 1, evalSetup: {weights, version: 1}, assignments: [fake()]}); })).status, 200);
  await link(btc, lam); const {cases} = (await lam('GET', '/expert/state')).data.state;
  assert.deepEqual(cases.map(c => c.id), ['1']); assert.deepEqual([cases[0].assignments[0].via, cases[0].assignments[0].review.comment], ['account', good.comment]);
  is(await act(lam, 'submitReview', '2', good), 404, 'case'); is(await act(lam, 'recuse', '3', {reason: 'Cùng đơn vị với tác giả'}), 404, 'case');
  assert.deepEqual((await state(btc)).state.cases.map(c => c.assignments.map(a => a.via || 'nhập thay')), [['account', 'nhập thay'], ['nhập thay'], ['nhập thay']]);
});
test('phân công thu hồi hay khai xung đột thêm sau không che phiếu đã nộp; cán bộ không tự đặt được via', async t => {
  const {btc, lam} = await start(t, [makeCase('1', [task('ex1')]), makeCase('2')]), later = '2026-12-02T00:00:00.000Z';
  await link(btc, lam); await act(lam, 'acceptReview', '1'); await act(lam, 'submitReview', '1', good);
  const seen = async () => (await lam('GET', '/expert/state')).data.state.cases.map(c => [c.id, c.assignments[0].state]), own = [['1', 'submitted']];
  assert.equal((await put(btc, s => { s.cases[0].assignments.push(task('ex1', 'withdrawn', {at: later, via: 'account'})); })).status, 200); assert.deepEqual(await seen(), own);
  await btc('POST', '/expert-accounts/unlink', {expert: 'ex1'}); assert.equal((await put(btc, s => { s.cases[0].assignments.push(task('ex1', 'recused', {at: later, reason: 'nhập thay'})); })).status, 200);
  await link(btc, lam); assert.deepEqual(await seen(), own);
  assert.equal((await put(btc, s => { s.cases[0].assignments.push(task('ex1', 'pending', {at: '2026-12-03T00:00:00.000Z', via: 'account'})); s.cases[1].assignments.push(task('ex1', 'pending', {via: 'account'})); })).status, 200);
  assert.deepEqual(await seen(), [['1', 'pending'], ['2', 'pending']]); // phân công mới thật sự thì vẫn hiện
  assert.deepEqual((await state(btc)).state.cases.map(c => c.assignments.map(a => a.via ?? null)), [['account', null, null, null], [null]]);
  await act(lam, 'acceptReview', '2'); assert.equal((await put(btc, s => { Object.assign(s.cases[1].assignments[0], {state: 'withdrawn', reason: 'Đổi người chấm'}); })).status, 200); assert.equal((await state(btc)).state.cases[1].assignments[0].via, 'account');
});
test('đã nộp, nhận thêm phân công rồi tự khai xung đột: không thấy lại hồ sơ, gửi lại vẫn thành công', async t => {
  const {btc, lam} = await start(t, [makeCase('1', [task('ex1')])]), later = '2026-12-02T00:00:00.000Z', again = {sheet: later + '|2'}, why = {...again, reason: 'Quen biết tác giả'};
  await link(btc, lam); await act(lam, 'acceptReview', '1'); await act(lam, 'submitReview', '1', good); await put(btc, s => { s.cases[0].assignments.push(task('ex1', 'pending', {at: later})); });
  await act(lam, 'acceptReview', '1', again); const first = await act(lam, 'recuse', '1', why), retry = await act(lam, 'recuse', '1', why);
  assert.deepEqual([first.status, retry.status, retry.data.rev], [200, 200, first.data.rev]); assert.deepEqual(retry.data.state.cases, []);
  assert.deepEqual((await state(btc)).state.cases[0].assignments.map(a => a.state), ['submitted', 'recused']);
  await put(btc, s => { s.cases[0].assignments.push(task('ex1', 'pending', {via: 'account'})); }); assert.equal((await state(btc)).state.cases[0].assignments[2].via, undefined); // trùng giờ với phiếu đã nộp
});
test('via chỉ có một giá trị hợp lệ; giá trị lạ bị bỏ, kể cả giá trị đã lưu từ trước', async t => {
  const {btc, lam, server} = await start(t, [makeCase('1'), makeCase('2')]), vias = async () => (await state(btc)).state.cases.map(c => [...c.assignments, ...c.rounds.flatMap(r => r.assignments)].map(a => a.via ?? null));
  for (const via of ['x', 'Account', true, 1, {}, ['account']]) assert.equal((await put(btc, s => { s.cases[0].assignments = [task('ex1', 'pending', {via})]; s.cases[1].rounds = [{at: AT, version: 1, evalSetup: {weights, version: 1}, assignments: [task('ex2', 'submitted', {via, review: scored})]}]; })).status, 200);
  assert.deepEqual(await vias(), [[null], [null]]);
  // Kho lưu bởi bản trước còn giá trị lạ: liên kết xong vẫn lưu được, nhưng không nâng thành phiếu của chuyên gia.
  server.accounts.admin.apply({id: lam.id}, s => { s.cases[0].assignments[0].via = 'x'; s.cases[1].assignments.push(task('ex1', 'submitted', {via: 'x', review: scored})); }); await link(btc, lam);
  assert.equal((await put(btc, s => { s.cases[0].assignments[0].via = 'account'; })).status, 200); assert.deepEqual(await vias(), [[null], [null, null]]);
  is(await put(btc, s => { s.cases[1].assignments[0].via = 'account'; }), 403, 'expert_sheet');
});
test('tạm ngừng: lý do tối đa 500 ký tự, 10 lần đổi mỗi giờ', async t => {
  const {btc, lam, clock} = await start(t, []); await link(btc, lam); const pause = n => act(lam, 'pauseExpert', 'ex1', {reason: 'x'.repeat(n)});
  is(await pause(501), 400, 'reason'); for (let i = 0; i < 5; i++) { assert.equal((await pause(500)).status, 200); assert.equal((await pause(500)).status, 200); assert.equal((await act(lam, 'resumeExpert', 'ex1')).status, 200); }
  const {rev} = await state(btc); is(await pause(500), 429, 'too_many'); assert.equal((await act(lam, 'resumeExpert', 'ex1')).status, 200); assert.equal((await state(btc)).rev, rev);
  clock.now += 36e5 + 1; assert.equal((await pause(20)).status, 200);
});
test('gỡ liên kết, cấp quyền cán bộ, đăng nhập nơi khác: có hiệu lực ngay', async t => {
  const {server, db, lam, an, btc, join} = await start(t, [makeCase('1', [task('ex1')])]); await link(btc, lam); const phone = await join('lam@example.com', '', false); await act(lam, 'acceptReview', '1'); await act(phone, 'saveDraft', '1', {s_fit: '2'}); assert.equal((await phone('GET', '/expert/state')).data.state.cases[0].assignments[0].draft.s_fit, '2');
  await btc('POST', '/expert-accounts/unlink', {expert: 'ex1'}); for (const w of [lam, phone]) { is(await w('GET', '/expert/state'), 403, 'expert_only'); is(await act(w, 'saveDraft', '1', good), 403, 'expert_only'); assert.equal(await w.page('/admin.html'), 302); } assert.equal(db.prepare('SELECT count(*) n FROM expert_drafts').get().n, 0);
  // Quyền cán bộ được cấp bằng bản cũ, liên kết chưa kịp dọn: vẫn không vào được phần chuyên gia.
  await link(btc, lam); const flag = on => db.prepare('UPDATE users SET staff=? WHERE id=?').run(on, lam.id); flag(1); is(await lam('GET', '/expert/state'), 403, 'expert_only'); flag(0); assert.equal((await lam('GET', '/expert/state')).status, 200); await btc('POST', '/expert-accounts/unlink', {expert: 'ex1'});
  // Người khác nhận cùng hồ sơ chuyên gia phải tự khai báo lại.
  await link(btc, an); const c = (await an('GET', '/expert/state')).data.state.cases[0]; assert.deepEqual([c.assignments[0].state, 'draft' in c.assignments[0]], ['pending', false]);
  server.accounts.setStaff('an@example.com', true); is(await an('GET', '/expert/state'), 403, 'expert_only'); { const [x] = (await btc('GET', '/expert-accounts')).data.accounts; assert.deepEqual([x.expert, x.account, x.invite, !!x.unlinkedAt], ['ex1', null, null, true]); } server.accounts.setStaff('an@example.com', false); is(await an('GET', '/expert/state'), 403, 'expert_only');
});
test('nhận lời mời: xác nhận và nháp do cán bộ nhập hộ không còn dùng, phiếu đã nộp giữ nguyên', async t => {
  const {lam, btc} = await start(t, [makeCase('1', [task('ex1', 'accepted', {draft: {s_fit: '1'}, draftAt: AT}), task('ex2', 'accepted', {draft: {s_fit: '1'}})]), makeCase('2', [task('ex1', 'submitted', {review: scored})])]); await link(btc, lam);
  const {state: s} = await state(btc); assert.deepEqual(s.cases[0].assignments, [task('ex1'), task('ex2', 'accepted', {draft: {s_fit: '1'}})]); assert.deepEqual(s.cases[1].assignments[0].review, scored); assert.deepEqual(s.log.at(-1).ref, '1'); assert.equal(s.log.filter(l => l.ref === '1').length, 1);
});
test('xóa tài khoản chuyên gia: mất liên kết và nháp, giữ phiếu, nhật ký bỏ tên', async t => {
  const {db, lam, btc} = await start(t, [makeCase('1', [task('ex1')]), makeCase('2', [task('ex1')])]); await link(btc, lam); await act(lam, 'acceptReview', '1'); await act(lam, 'submitReview', '1', good); await act(lam, 'acceptReview', '2'); await act(lam, 'saveDraft', '2', {s_fit: '1'});
  assert.equal((await lam('DELETE', '/me', {password: person.password})).status, 200); for (const x of ['expert_accounts', 'expert_drafts', 'expert_invites']) assert.equal(db.prepare('SELECT count(*) n FROM ' + x).get().n, 0);
  const {state: s} = await state(btc); assert.equal(s.cases[0].assignments[0].review.comment, 'Ý kiến'); assert.ok(s.log.filter(l => l.by === lam.id).every(l => l.account === 'Tài khoản đã xóa')); assert.ok((await btc('GET', '/expert-accounts')).data.accounts[0].unlinkedAt); assert.equal((await btc('POST', '/expert-invites', {expert: 'ex1'})).status, 200);
});
test('tác giả xóa tài khoản: nháp của chuyên gia về hồ sơ đó cũng bị bỏ; phiếu ẩn danh vẫn khóa', async t => {
  const {db, lam, an, btc} = await start(t, []); for (const [rev, title] of [[0, 'a'], [1, 'b']]) await an('PUT', '/state', {rev, state: {ideas: ['y1', 'y2'].map(id => ({id, submitted: 'x', submission: {data: {title}}}))}}); const own = (id, i) => makeCase(id, [task('ex1')], {userId: an.id, ideaId: i, versions: [{n: 2, at: AT}]});
  await put(btc, s => { s.cases.push(own('1', 'y1'), own('2', 'y2')); return s; }); await link(btc, lam); for (const id of ['1', '2']) await act(lam, 'acceptReview', id); await act(lam, 'saveDraft', '1', {s_fit: '1'}); await act(lam, 'submitReview', '2', good); await put(btc, s => { Object.assign(s.cases[1], {status: 'decided', decision: {outcome: 'approved', at: AT}}); return s; });
  await an('DELETE', '/me', {password: person.password}); assert.equal(db.prepare('SELECT count(*) n FROM expert_drafts').get().n, 0); const seen = (await lam('GET', '/expert/state')).data.state.cases; assert.deepEqual(seen.map(c => [c.id, c.author.name, c.assignments[0].review.comment]), [['2', 'Tác giả đã xóa tài khoản', '']]);
  assert.equal((await put(btc, s => { s.cases[0].notes.push({note: 'x'}); return s; })).status, 200); is(await put(btc, s => { s.cases[0].assignments[0].review.scores.fit.score = 1; return s; }), 403, 'expert_sheet');
});
test('lùi mã rồi lên lại: phiếu đã nộp còn nguyên, liên kết không còn hợp lệ thì bỏ', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-')), dbFile = path.join(dir, 'x.db'); let last; t.after(async () => { if (last) await new Promise(r => last.close(r)); fs.rmSync(dir, {recursive: true, force: true, maxRetries: 5}); });
  const a = createServer({dbFile}); await new Promise(r => a.listen(0, '127.0.0.1', r)); const acc = a.accounts, join = async email => { const {user} = await acc.register({...person, email}); return acc.db.prepare('SELECT * FROM users WHERE id=?').get(user.id); };
  let btc = await join('btc@example.com'); acc.setStaff('btc@example.com', true); btc = {...btc, staff: 1}; const lam = await join('lam@example.com'), an = await join('an@example.com');
  acc.admin.save({rev: 0, state: store([makeCase('1', [task('ex1'), task('ex2')]), makeCase('2', [task('ex1')])])}, btc); for (const [u, id] of [[lam, 'ex1'], [an, 'ex2']]) acc.experts.accept(u, acc.experts.invite(btc, id).token);
  const go = (u, name, id, p) => acc.experts.act(u, {name, id, payload: {sheet: KEY, ...p}}); go(lam, 'acceptReview', '1'); go(lam, 'submitReview', '1', good); go(lam, 'acceptReview', '2'); go(lam, 'saveDraft', '2', {s_fit: '1'}); const sheet = acc.admin.read().state.cases[0].assignments[0]; await new Promise(r => a.close(r));
  // Bản cũ ghi thẳng kho, không biết tới ba bảng mới.
  const {DatabaseSync} = require('node:sqlite'), raw = new DatabaseSync(dbFile), s = JSON.parse(raw.prepare('SELECT data FROM admin_state').get().data); s.cases[1].assignments[0].state = 'withdrawn'; s.cases[1].notes.push({note: 'ghi khi lùi mã'}); raw.prepare('UPDATE admin_state SET rev=rev+1,data=?').run(JSON.stringify(s)); raw.exec("UPDATE users SET staff=1 WHERE email='an@example.com'"); raw.close();
  const b = last = createServer({dbFile}); await new Promise(r => b.listen(0, '127.0.0.1', r)); const x = b.accounts, seen = x.experts.view(lam).state; assert.deepEqual(x.admin.read().state.cases[0].assignments[0], sheet); assert.deepEqual(seen.cases.map(c => [c.id, c.assignments[0].state]), [['1', 'submitted']]);
  assert.equal(x.db.prepare('SELECT count(*) n FROM expert_drafts').get().n, 0); assert.deepEqual(x.experts.accounts().accounts.map(v => [v.expert, !!v.account, !!v.unlinkedAt]), [['ex1', true, false], ['ex2', false, true]]);
});
