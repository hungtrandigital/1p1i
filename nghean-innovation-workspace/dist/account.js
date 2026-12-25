/* Tài khoản ở phía trình duyệt: phiên đăng nhập, đồng bộ dữ liệu và các màn hình tài khoản.
   Khách vẫn xem và soạn nháp được; gửi hồ sơ cần đăng nhập. Dùng chung biến với app.js. */
const STATE_KEY = 'innovationworks-na-v1', SYNC_KEY = 'iw-sync', STASH_KEY = 'iw-unsynced', NEXT_KEY = 'iw-next', BASE_KEY = 'iw-base';
const ROLES = ['Nhà sáng tạo', 'Sinh viên', 'Giảng viên', 'Doanh nghiệp', 'Đơn vị chính quyền'];
/* Giá trị gửi và lưu ở trên giữ nguyên để tài khoản đã có không bị ảnh hưởng; chỉ tên hiển thị thay đổi. */
const roleName = r => ({'Nhà sáng tạo': T('Cá nhân / Nhà sáng tạo'), 'Sinh viên': T('Học sinh / Sinh viên'), 'Giảng viên': T('Giảng viên / Nhà nghiên cứu'), 'Doanh nghiệp': T('Doanh nghiệp'), 'Đơn vị chính quyền': T('Cơ quan quản lý nhà nước')})[r] || r;
const accountPages = {login: 'Đăng nhập', register: 'Đăng ký', forgot: 'Quên mật khẩu', reset: 'Đặt lại mật khẩu', account: 'Tài khoản', 'expert-invite': 'Lời mời chuyên gia'};
let apart = false; // trang quản trị ở địa chỉ riêng, có phiên đăng nhập riêng
let account = null, accountsReady = false, accountsDown = false, syncRev = 0, syncTimer, syncing = null, syncError = '', edits = 0, pulledAt = 0, base = null, results = {};
let wallet = null, walletAt = 0, walletError = ''; // Ví điểm AI của tài khoản đang mở, do máy chủ giữ.

const readStore = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const setSync = dirty => localStorage.setItem(SYNC_KEY, JSON.stringify({user: account.id, dirty, ...(account.demo && {demo: true})}));
let waitMinutes = 15; // Máy chủ cho biết phải chờ bao lâu khi chặn vì gọi quá nhiều.
async function api(method, path, body, timeout) {
  let r;
  try { r = await fetch('/api' + path, {method, headers: body ? {'Content-Type': 'application/json'} : {}, body: body && JSON.stringify(body), signal: timeout ? AbortSignal.timeout(timeout) : undefined}); } catch (e) { throw {code: 'offline'}; }
  if (r.status === 429) waitMinutes = Math.max(1, Math.ceil(Number(r.headers.get('Retry-After') || 900) / 60));
  const data = await r.json().catch(() => null);
  if (!data) throw {code: 'offline'};
  if (!r.ok) throw {code: data.error || 'server'};
  return data;
}

/* ---------- Đồng bộ ----------
   BASE_KEY giữ bản máy chủ đã xác nhận gần nhất. So với bản đó để biết mỗi bên đã sửa ô nào,
   nên hai thiết bị sửa hai ô khác nhau của cùng một ý tưởng thì giữ được cả hai. */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function mergeFields(base, local, remote) {
  const out = {}, when = (x, k) => x.at?.[k] || 0, whole = (local.mtime || 0) >= (remote.mtime || 0) ? local : remote;
  for (const k of new Set([...Object.keys(remote), ...Object.keys(local)])) { const gap = when(local, k) - when(remote, k), newer = gap ? gap > 0 ? local : remote : whole; out[k] = same(local[k], remote[k]) || same(local[k], base[k]) ? remote[k] : same(remote[k], base[k]) ? local[k] : newer[k]; }
  if (local.at || remote.at) { out.at = {...remote.at}; for (const [k, t] of Object.entries(local.at || {})) out.at[k] = Math.max(t, out.at[k] || 0); }
  if (local.mtime || remote.mtime) out.mtime = Math.max(local.mtime || 0, remote.mtime || 0);
  return out;
}
function mergeById(local = [], remote = [], base = []) {
  const all = new Map(remote.map(x => [x.id, x])), was = new Map((base || []).map(x => [x.id, x]));
  for (const x of local) { const other = all.get(x.id); all.set(x.id, !other ? x : was.has(x.id) ? mergeFields(was.get(x.id), x, other) : (x.mtime || 0) >= (other.mtime || 0) ? x : other); }
  return [...all.values()].sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
}
function mergeState(local, remote, base) {
  if (!base) return {...remote, ...local, ideas: mergeById(local.ideas, remote.ideas), customChallenges: mergeById(local.customChallenges, remote.customChallenges), bookmarks: [...new Set([...(remote.bookmarks || []), ...(local.bookmarks || [])])]};
  const marks = s => s.bookmarks || [];
  return {...mergeFields(base, local, remote), ideas: mergeById(local.ideas, remote.ideas, base.ideas), customChallenges: mergeById(local.customChallenges, remote.customChallenges, base.customChallenges),
    bookmarks: [...new Set([...marks(remote), ...marks(local)])].filter(x => !marks(base).includes(x) || (marks(remote).includes(x) && marks(local).includes(x)))};
}
const stashKey = id => STASH_KEY + ':' + id;
/* Mỗi tab so với bản gốc của chính nó (base). Bản trong localStorage luôn đi kèm dữ liệu mà tab vừa ghi, dùng khi tải lại trang. */
const storeBase = () => { base ? localStorage.setItem(BASE_KEY, JSON.stringify(base)) : localStorage.removeItem(BASE_KEY); };
const setBase = json => { base = json ? JSON.parse(json) : null; storeBase(); };
/* Cập nhật màn hình sau khi gộp mà không làm mất con trỏ của người đang gõ. */
function showState() {
  const typing = $('#main').contains(document.activeElement) && document.activeElement.matches('input,textarea,select');
  if (!typing) return render();
  const idea = state.ideas.find(x => x.id === state.selected);
  if (idea) for (const el of $('#main').querySelectorAll('[data-field]')) { const v = idea[el.dataset.field] || ''; if (el.value !== v && (v || el.tagName !== 'SELECT')) el.value = v; }
  refreshChrome();
}
/* Dữ liệu đang mở trong tab này thuộc về ai (null là khách). Tab khác có thể đã đổi tài khoản, nên luôn đối chiếu trước khi ghi. */
const storedOwner = () => readStore(SYNC_KEY)?.user || null;
let tabOwner = storedOwner(), wrote = localStorage.getItem(STATE_KEY);
base = readStore(BASE_KEY);
const ownsState = () => tabOwner === storedOwner();
const writeState = () => { wrote = JSON.stringify(state); localStorage.setItem(STATE_KEY, wrote); };
/* Ghi thời điểm sửa của từng ô (idea.at, luôn tăng) để khi hai bên cùng sửa một ô thì lần sửa sau thắng. */
function stamp() {
  const old = new Map((JSON.parse(wrote || 'null')?.ideas || []).map(i => [i.id, i])), now = Date.now();
  for (const i of state.ideas) { const was = old.get(i.id) || {}; for (const k of Object.keys(i)) if (k !== 'at' && k !== 'mtime' && !same(i[k], was[k])) { i.at ??= {}; i.at[k] = Math.max(now, (i.at[k] || 0) + 1); } }
}
/* Mọi lần lưu của app.js đi qua đây. Trả false khi tab đang giữ dữ liệu của tài khoản khác. */
function storeState() {
  if (!ownsState()) { location.reload(); return false; }
  stamp(); writeState(); return true;
}
/* Kết quả xử lý của ban tổ chức cho hồ sơ và bài toán của tài khoản này. Chỉ đọc, giữ trong bộ nhớ. */
async function loadResults() {
  const who = account?.id; if (!who) return;
  try { const r = await api('GET', '/my-results'); if (account?.id !== who) return; if (r.user !== who) return location.reload(); if (!same(r, results)) { results = r; if (accountsReady && !(location.hash.slice(1).split('/')[0] in accountPages)) showState(); } } catch (e) { }
}
/* Tài khoản xem thử dùng chung nên không sở hữu bản nháp: nháp trên máy vẫn là của khách (demo trong SYNC_KEY),
   không trộn với dữ liệu cũ của tài khoản đó, và tài khoản riêng đăng nhập sau sẽ nhận như nháp của khách. */
async function useAccount(user) {
  let remote = await api('GET', '/state'); if (user.demo) remote = {rev: remote.rev, state: null};
  // Đọc dữ liệu trên máy sau khi có trả lời, vì người dùng có thể vẫn đang gõ trong lúc chờ.
  const owner = readStore(SYNC_KEY), local = readStore(STATE_KEY), stash = readStore(stashKey(user.id)), guest = (!owner || owner.demo) && local ? local : null;
  if (guest) delete guest.contact; // số điện thoại đã xác nhận thuộc về một tài khoản; nháp của khách không mang nó sang tài khoản nhận nháp
  if (owner?.dirty && !owner.demo && owner.user !== user.id) localStorage.setItem(stashKey(owner.user), JSON.stringify({state: local, base: readStore(BASE_KEY)}));
  if (account && account.id !== user.id && typeof clearDirect === 'function') clearDirect(); // đổi thẳng sang tài khoản khác (liên kết đặt lại mật khẩu): không để lại nội dung đang nhập của người trước
  if (account?.id !== user.id) results = {}; account = user; tabOwner = user.id; loadResults(); syncRev = remote.rev; wallet = null; walletAt = 0; walletError = '';
  let next = {...freshState(), ...(remote.state || guest || {})};
  if (stash) next = mergeState(stash.state, next, stash.base);
  if (owner?.dirty && !owner.demo && owner.user === user.id) next = mergeState(local, next, readStore(BASE_KEY));
  const drafts = guest && remote.state ? guest.ideas.filter(i => !next.ideas.some(x => x.id === i.id)).length : 0;
  if (guest && remote.state) next = {...next, selected: guest.selected || next.selected, ideas: mergeById(next.ideas, guest.ideas), customChallenges: mergeById(next.customChallenges, guest.customChallenges)};
  state = {...next, profile: {name: user.name, role: user.role, org: user.org, email: user.email}};
  writeState(); setBase(remote.state && JSON.stringify(remote.state)); setSync(true); localStorage.removeItem(stashKey(user.id)); await pushState(); visitWallet();
  return drafts;
}
function dropAccount() {
  const owner = readStore(SYNC_KEY);
  if (owner?.dirty && !owner.demo) localStorage.setItem(stashKey(owner.user), JSON.stringify({state: readStore(STATE_KEY), base: readStore(BASE_KEY)}));
  const mine = owner?.demo && readStore(STATE_KEY); // nháp của khách, bỏ tên tài khoản xem thử
  if (owner) for (const k of [STATE_KEY, SYNC_KEY, BASE_KEY]) localStorage.removeItem(k);
  if (mine) localStorage.setItem(STATE_KEY, JSON.stringify({...mine, profile: freshState().profile}));
  if (account && typeof clearDirect === 'function') clearDirect(); // nội dung đang nhập ở màn nộp hồ sơ có sẵn (app.js) chỉ nằm trong bộ nhớ của tab
  account = null; results = {}; tabOwner = null; wallet = null; base = null; syncRev = 0; state = {...freshState(), ...readStore(STATE_KEY)}; wrote = localStorage.getItem(STATE_KEY);
}
function scheduleSync() {
  edits++;
  const owner = readStore(SYNC_KEY);
  // Chưa liên lạc được máy chủ nhưng dữ liệu là của một tài khoản: vẫn ghi nhận là chưa lưu.
  if (!account) { if (owner) storeBase(); if (owner && !owner.dirty) localStorage.setItem(SYNC_KEY, JSON.stringify({...owner, dirty: true})); return; }
  storeBase(); setSync(true); clearTimeout(syncTimer); syncTimer = setTimeout(pushState, 900);
}
const isDirty = () => !!readStore(SYNC_KEY)?.dirty;
function takeRemote(r) {
  const p = state.profile, open = state.selected;
  state = {...mergeState(state, r.state, base), profile: p, selected: open};
  syncRev = r.rev; setBase(JSON.stringify(r.state)); writeState(); showState();
}
function pushState() {
  clearTimeout(syncTimer);
  if (!account || (account.demo && ownsState())) return Promise.resolve(); // máy chủ không nhận dữ liệu của tài khoản xem thử, bản nháp ở lại máy
  if (!ownsState()) { location.reload(); return Promise.resolve(); }
  if (syncing) return syncing.then(() => isDirty() ? pushState() : undefined);
  return syncing = (async () => {
    const who = account.id, left = () => account?.id !== who || !ownsState(); // Có thể đã đăng xuất hoặc đổi tài khoản trong lúc chờ, kể cả ở tab khác.
    for (let i = 0; i < 4; i++) {
      const at = edits, sent = JSON.stringify(state);
      try {
        const {rev, refused} = await api('PUT', '/state', {user: who, rev: syncRev, state}); if (left()) return; if (refused && !same(refused, results.refused)) { const x = [...state.ideas, ...state.customChallenges].find(x => refused.includes(x.id) && !results.refused?.includes(x.id)); if (x) notify(T('Ban tổ chức chưa nhận được “{title}” vì tài khoản đã đủ hạn mức hồ sơ và bài toán.', {title: x.title})); loadResults(); } syncRev = rev; syncError = ''; base = JSON.parse(sent);
        storeBase(); if (at === edits) { setSync(false); return; }
      } catch (e) {
        if (left()) return;
        if (e.code === 'state_conflict') { const r = await api('GET', '/state'); if (left()) return; takeRemote(r); }
        else if (['signed_out', 'account_changed'].includes(e.code)) { location.reload(); return; }
        else { syncError = e.code || 'server'; if (e.code === 'too_large') notify(errorText('too_large')); else if (e.code !== 'demo_locked') syncTimer = setTimeout(pushState, 15000); return; }
      }
    }
    syncTimer = setTimeout(pushState, 5000);
  })().catch(e => { syncError = e?.code || 'server'; syncTimer = setTimeout(pushState, 15000); }).finally(() => { syncing = null; });
}
/* Quay lại trang đang mở sẵn: lấy thay đổi từ thiết bị khác trước khi viết tiếp. */
function pullState() {
  if (!account || syncing || Date.now() - pulledAt < 5000) return;
  pulledAt = Date.now(); loadResults();
  if (isDirty()) return pushState();
  return syncing = (async () => { const who = account.id, r = await api('GET', '/state'); if (account?.id !== who || !ownsState()) return; if (r.user !== who) location.reload(); else if (r.rev !== syncRev && r.state) takeRemote(r); })()
    .catch(e => { if (e?.code === 'signed_out') location.reload(); }).finally(() => { syncing = null; });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) pullState(); });
addEventListener('focus', pullState);
addEventListener('pagehide', () => { if (account && !account.demo && ownsState() && isDirty()) fetch('/api/state', {method: 'PUT', keepalive: true, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({user: account.id, rev: syncRev, state})}).catch(() => {}); });
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
addEventListener('storage', e => { if (e.key !== SYNC_KEY) return; const now = JSON.parse(e.newValue || 'null')?.user || null; if (now !== tabOwner || now !== (account?.id || null)) location.reload(); });

/* ---------- Điểm AI ----------
   Lần ghé đầu tiên trong ngày (giờ Việt Nam) được cộng điểm. Trang có thể mở sẵn qua đêm nên hỏi lại khi người dùng quay lại hoặc chuyển trang. */
const vnDay = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
let walletDay = '';
function takeWallet(w) { walletError = ''; if (!wallet || w.rev >= wallet.rev) wallet = w; refreshChrome(); }
async function creditCall(path, body) {
  const who = account.id; let r;
  // Đã đăng xuất trong lúc chờ thì bỏ qua phản hồi, dù thành công hay lỗi.
  try { r = await api('POST', '/credits/' + path, {...body, user: who}, 15000); } catch (e) { throw account ? e : {code: 'left'}; }
  if (!account) throw {code: 'left'};
  if (account?.id !== who || !ownsState()) throw {code: 'account_changed'};
  takeWallet(r.wallet); if (r.granted) notifyLater(T('Bạn nhận {n} điểm AI cho hôm nay, dùng trong 7 ngày.', {n: fmt(r.granted)})); return r;
}
async function visitWallet(force) {
  if (!account || (!force && Date.now() - walletAt < 60000 && walletDay === vnDay())) return;
  walletAt = Date.now(); walletDay = vnDay();
  try { await creditCall('visit'); }
  catch (e) { walletAt = 0; if (e?.code === 'left') return; if (['signed_out', 'account_changed'].includes(e?.code)) return location.reload(); walletError = e?.code || 'server'; refreshChrome(); }
}
/* Chỉ bỏ mã khi máy chủ chắc chắn chưa tính điểm. Giữ mã của lần gọi chưa rõ kết quả, kể cả khi hết phiên phải đăng nhập lại, kể cả khi tải lại trang, để bấm lại sau khi mất mạng không bị tính hai lần. */
const REFS_KEY = 'iw-credit-refs', creditRefs = JSON.parse(sessionStorage.getItem(REFS_KEY) || '{}'), keepRefs = () => sessionStorage.setItem(REFS_KEY, JSON.stringify(creditRefs));
async function creditOnce(path, key, body) {
  key = account.id + ':' + key; const ref = creditRefs[key] ??= uid() + uid(); keepRefs();
  try { const r = await creditCall(path, {...body, ref}); delete creditRefs[key]; keepRefs(); return r; }
  catch (e) { if (['credits', 'step', 'amount', 'ref'].includes(e?.code)) { delete creditRefs[key]; keepRefs(); } throw e; }
}
const comeBack = () => { if (!document.hidden) visitWallet(); };
document.addEventListener('visibilitychange', comeBack); addEventListener('focus', comeBack); addEventListener('hashchange', comeBack); addEventListener('online', comeBack);
async function startAccounts() {
  try { const {user, split} = await api('GET', '/me'); apart = split === true; if (user) await useAccount(user); else dropAccount(); }
  catch (e) { accountsDown = true; }
  accountsReady = true; showState();
}

/* ---------- Lời mời chuyên gia ----------
   Mã nằm sau dấu # nên không tới nhật ký máy chủ. Gỡ khỏi thanh địa chỉ ngay, giữ trong tab để đăng nhập, đăng ký hay đổi tài khoản không làm mất. */
const INVITE_KEY = 'iw-invite', INVITE_PAGE = 'expert-invite';
function takeInvite() {
  const m = /^#expert-invite\/([\w-]+)$/.exec(location.hash); if (!m) return;
  sessionStorage.setItem(INVITE_KEY, m[1]); history.replaceState(null, '', '#' + INVITE_PAGE);
}
takeInvite();
const inviteAccount = () => '<dt>' + T('Tài khoản đang đăng nhập') + '</dt><dd><b>' + escapeHTML(account.name) + '</b><span>' + escapeHTML(account.email) + '</span></dd>';
const inviteView = (title, desc, body = '') => '<h1>' + title + '</h1><p>' + desc + '</p>' + body;
const apartNote = () => apart ? '<p class="field-note">' + T('Trang này có phần đăng nhập riêng. Hãy dùng cùng email và mật khẩu.') + '</p>' : '';
const inviteDone = () => inviteView(T('Tài khoản đã liên kết'), T('Bạn xem hồ sơ được giao và gửi phiếu đánh giá ở trang thẩm định.'), '<dl class="invite-facts">' + inviteAccount() + '</dl><div class="invite-actions"><a class="primary link-button" href="admin.html">' + T('Mở trang thẩm định') + '</a></div>' + apartNote());
async function showInvite() {
  const box = document.getElementById('invite'), token = sessionStorage.getItem(INVITE_KEY), who = account?.id; if (!box) return;
  const show = html => { if (box.isConnected && account?.id === who) box.innerHTML = html; };
  const change = btn(T('Dùng tài khoản khác'), 'switchAccount', 'secondary'), signedAs = () => '<dl class="invite-facts">' + inviteAccount() + '</dl>';
  const invalid = async () => { // có thể đã nhận xong nhưng mất phản hồi
    sessionStorage.removeItem(INVITE_KEY); if (account && !account.expert) try { const {user} = await api('GET', '/me'); if (user && user.id === account?.id) account = user; } catch (e) { }
    show(account?.expert ? inviteDone() : inviteView(T('Lời mời không còn hiệu lực'), T('Liên kết đã hết hạn, đã được dùng hoặc đã bị thu hồi. Hãy nhờ ban tổ chức gửi liên kết mới.'), '<div class="invite-actions">' + routeButton(T('Về trang chủ'), 'home', 'secondary') + '</div>'));
  };
  if (!token) return invalid();
  try {
    const r = await api('POST', '/expert-invites/check', {token}), until = showDate(new Date(r.expiresAt).toLocaleDateString('vi-VN'));
    if (!account) return show(inviteView(T('Lời mời tham gia thẩm định'), T('Ban tổ chức mời bạn làm chuyên gia thẩm định sáng kiến. Đăng nhập hoặc tạo tài khoản để xem và nhận lời mời.'), '<div class="invite-actions">' + btn(T('Đăng nhập'), 'inviteLogin') + btn(T('Tạo tài khoản'), 'inviteRegister', 'secondary') + '</div><p class="field-note">' + T('Lời mời có hiệu lực đến ngày {date}.', {date: until}) + '</p>'));
    show(inviteView(T('Lời mời tham gia thẩm định'), T('Kiểm tra hai mục dưới đây. Mỗi hồ sơ chuyên gia chỉ liên kết với một tài khoản.'), '<dl class="invite-facts"><dt>' + T('Hồ sơ chuyên gia') + '</dt><dd><b>' + escapeHTML(r.expert.name) + '</b><span>' + escapeHTML(r.expert.org) + '</span></dd>' + inviteAccount() + '</dl><p class="invite-note">' + T('Nếu bạn không phải người có tên trong hồ sơ, đừng nhận lời mời này.') + '</p><p class="form-error" role="alert" hidden></p><div class="invite-actions">' + btn(T('Nhận bằng tài khoản này'), 'acceptInvite') + change + '</div><p class="field-note">' + T('Lời mời có hiệu lực đến ngày {date}.', {date: until}) + '</p>'));
  } catch (e) {
    if (e.code === 'invite_link') return invalid();
    if (e.code === 'already_expert') return show(inviteView(T('Tài khoản này đã là chuyên gia'), errorText(e.code), signedAs() + '<div class="invite-actions">' + change + '</div>'));
    if (e.code === 'staff_account' || e.code === 'demo_locked') return show(inviteView(T('Cần dùng tài khoản khác'), errorText(e.code === 'demo_locked' ? 'demo_invite' : e.code), signedAs() + '<div class="invite-actions">' + change + '</div>'));
    if (!e.code) console.error(e);
    show(inviteView(T('Chưa mở được lời mời'), errorText(e.code || 'server'), '<div class="invite-actions">' + btn(T('Thử lại'), 'retryInvite') + '</div>'));
  }
}
async function acceptInvite(button) {
  const box = document.getElementById('invite'), error = box.querySelector('.form-error'); button.disabled = true; error.hidden = true;
  try { const {user} = await api('POST', '/expert-invites/accept', {token: sessionStorage.getItem(INVITE_KEY), user: account.id}); account = user; sessionStorage.removeItem(INVITE_KEY); box.innerHTML = inviteDone(); if (!apart) location.href = 'admin.html'; }
  catch (e) {
    if (['account_changed', 'signed_out'].includes(e.code)) return location.reload();
    if (['offline', 'too_many', 'server'].includes(e.code) || !e.code) { error.textContent = e.code === 'offline' ? T('Chưa kết nối được máy chủ. Hãy thử lại.') : errorText(e.code || 'server'); error.hidden = false; button.disabled = false; } else showInvite();
  }
}
const inviteTo = page => { sessionStorage.setItem(NEXT_KEY, INVITE_PAGE); go(page); };

/* ---------- Màn hình ---------- */
const errorText = code => code === 'too_many' ? T('Bạn đã thử quá nhiều lần. Hãy đợi khoảng {n} phút rồi thử lại.', {n: waitMinutes}) : T({
  email: 'Email chưa đúng định dạng, ví dụ ten@truong.edu.vn.', email_taken: 'Email này đã có tài khoản. Bạn hãy đăng nhập hoặc đặt lại mật khẩu.', name: 'Hãy nhập họ và tên, từ 2 ký tự.',
  password_length: 'Mật khẩu cần từ 8 ký tự.', password_weak: 'Mật khẩu này quá dễ đoán. Hãy chọn một cụm từ dài hơn, chỉ bạn biết.', password_match: 'Hai lần nhập mật khẩu chưa giống nhau.', password_wrong: 'Mật khẩu hiện tại chưa đúng.',
  consent: 'Cần đồng ý để chúng tôi tạo và lưu tài khoản của bạn.', login: 'Email hoặc mật khẩu chưa đúng.', demo_moved: 'Tài khoản xem thử đăng nhập ở trang quản trị.',
  reset_link: 'Liên kết đã hết hạn hoặc đã được dùng. Hãy yêu cầu liên kết mới.', offline: 'Chưa kết nối được máy chủ. Nội dung bạn nhập vẫn còn, hãy thử lại.', too_large: 'Dữ liệu quá lớn nên chưa lưu được vào tài khoản. Hãy rút ngắn nội dung.', busy: 'Máy chủ đang bận. Hãy thử lại sau vài giây.', demo_locked: 'Tài khoản xem thử không lưu được dữ liệu, không đổi được thông tin, mật khẩu và không xóa được.', signed_out: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.',
  staff_account: 'Tài khoản cán bộ không nhận được lời mời chuyên gia, để người quản lý không vừa quản lý vừa chấm.', demo_invite: 'Tài khoản xem thử dùng chung nên không nhận được lời mời chuyên gia.', already_expert: 'Mỗi tài khoản chỉ liên kết với một hồ sơ chuyên gia. Lời mời này dành cho hồ sơ khác.'
}[code] || 'Có lỗi ở máy chủ. Hãy thử lại sau ít phút.');
const errorField = {email: 'email', email_taken: 'email', name: 'name', password_length: 'password', password_weak: 'password', password_match: 'again', password_wrong: 'current', consent: 'consent'};
function input(name, label, o = {}) {
  const id = (o.prefix || 'a-') + name, pw = o.type === 'password';
  return '<div class="form-row"><label for="' + id + '">' + label + '</label><div class="' + (pw ? 'password-box' : '') + '"><input id="' + id + '" name="' + name + '" type="' + (o.type || 'text') + '" value="' + escapeHTML(o.value || '') + '" autocomplete="' + (o.auto || 'off') + '" ' + (o.optional ? '' : 'required ') + (o.readonly ? 'readonly ' : '') + 'maxlength="' + (o.max || 200) + '" aria-describedby="' + id + '-note">'
    + (pw ? '<button type="button" class="text-button" data-action="showPassword" aria-pressed="false" aria-controls="' + id + '">' + T('Hiện') + '</button>' : '') + '</div><small class="field-note" id="' + id + '-note" data-hint="' + escapeHTML(o.hint || '') + '">' + (o.hint || '') + '</small></div>';
}
const roleSelect = value => '<div class="form-row"><label for="a-role">' + T('Bạn tham gia với vai trò') + '</label><select id="a-role" name="role">' + ROLES.map(r => '<option value="' + r + '" ' + (r === value ? 'selected' : '') + '>' + roleName(r) + '</option>').join('') + '</select></div>';
const formError = '<p class="form-error" role="alert" hidden></p>';
function authShell(title, desc, form, foot) {
  return '<div class="auth-page"><section class="auth-form"><h1>' + title + '</h1><p>' + desc + '</p>' + (accountsDown ? '<div class="notice">' + T('Máy chủ tài khoản chưa sẵn sàng. Bạn vẫn xem bài toán và soạn nháp được.') + '</div>' : '') + form + '<p class="auth-foot">' + foot + '</p></section>'
    + '<aside class="auth-side"><img src="assets/cong-dong.webp" alt="" width="1100" height="620"><div><h2>' + T('Bắt đầu hành trình kiến tạo của bạn.') + '</h2><ol><li>' + T('Khám phá những cơ hội sáng tạo từ các bài toán thực tiễn.') + '</li><li>' + T('Phát triển ý tưởng với sự hỗ trợ của tri thức và AI.') + '</li><li>' + T('Hoàn thiện sáng kiến, gửi hồ sơ và kết nối với các cơ hội ứng dụng.') + '</li><li>' + T('Ghi nhận những thành tựu trên hành trình sáng tạo.') + '</li></ol></div></aside></div>';
}
/* Khung tài khoản xem thử ở form đăng nhập. Máy chủ chỉ trả dữ liệu khi được bật bằng biến môi trường, và không trả cho cổng khi trang quản trị có địa chỉ riêng.
   Ở cổng, tài khoản này chỉ xem được nên khung nói rõ để người dùng không vướng ở bước gửi. */
async function showDemo(portal) {
  let demo; try { demo = await api('GET', '/demo-login'); } catch (e) { return; }
  const box = document.getElementById('demo-login'); if (!box || !demo?.email || !demo.password) return;
  box.innerHTML = '<h2>' + T('Tài khoản xem thử') + '</h2><dl><dt>' + T('Email') + '</dt><dd>' + escapeHTML(demo.email) + '</dd><dt>' + T('Mật khẩu') + '</dt><dd>' + escapeHTML(demo.password) + '</dd></dl><button type="button" class="secondary">' + T('Điền sẵn') + '</button>' + (portal ? '<p class="demo-hint">' + T('Tài khoản xem thử chỉ để xem. Muốn gửi hồ sơ, hãy đăng ký tài khoản riêng.') + '</p>' : '');
  box.querySelector('button').onclick = () => { const f = document.getElementById('login-form'); f.elements.email.value = demo.email; f.elements.password.value = demo.password; showError(f); f.querySelector('[type=submit]').focus(); };
  box.hidden = false;
}
const link = (label, r) => '<a href="#' + r + '">' + label + '</a>';
function renderAccountPage(page, param) {
  if (!accountsReady) return '<div class="auth-wait" role="status">' + T('Đang tải…') + '</div>';
  if (page === INVITE_PAGE) { takeInvite(); setTimeout(showInvite); return '<div class="auth-page invite-page"><section class="auth-form" id="invite"><p role="status">' + T('Đang tải…') + '</p></section></div>'; }
  if (account && page === 'login' && param === 'admin') return account.expert ? '<div class="auth-page invite-page"><section class="auth-form">' + inviteDone() + '</section></div>' : account.staff ? heading(T('Trang quản trị'), T('Tài khoản của bạn có quyền vào trang này.'), '<a class="primary link-button" href="admin.html">' + T('Mở trang quản trị') + '</a>' + apartNote())
    : heading(T('Bạn không có quyền vào trang này'), T('Tài khoản {email} chưa có hoặc không còn quyền vào trang này. Nếu bạn là chuyên gia thẩm định, hãy liên hệ điều phối viên. Nếu bạn thuộc ban tổ chức, hãy nhờ người vận hành cấp quyền.', {email: escapeHTML(account.email)}), routeButton(T('Về trang chủ'), 'home', 'secondary'));
  if (account && page !== 'reset') return renderAccount();
  if (page === 'register') return authShell(T('Tạo tài khoản'), T('Tham gia cộng đồng đổi mới sáng tạo Nghệ An, nơi mỗi người đều có cơ hội phát triển ý tưởng, đóng góp tri thức và kiến tạo giá trị mới.'),
    '<form id="register-form" novalidate>' + input('name', T('Họ và tên'), {auto: 'name', max: 80}) + input('email', T('Email'), {type: 'email', auto: 'username'}) + input('password', T('Mật khẩu'), {type: 'password', auto: 'new-password', hint: T('Tối thiểu 8 ký tự')}) + roleSelect(ROLES[0]) + input('org', T('Trường hoặc đơn vị (không bắt buộc)'), {auto: 'organization', optional: true, max: 120})
    + '<div class="consent"><input type="checkbox" id="a-consent" name="consent" aria-describedby="a-consent-note"><label for="a-consent">' + T('Tôi đồng ý để InnovationWorks lưu thông tin trên và các ý tưởng của tôi nhằm quản lý tài khoản và hồ sơ sáng kiến.') + '</label></div><small class="field-note" id="a-consent-note" data-hint=""></small><details><summary>' + T('Dữ liệu của bạn được dùng thế nào') + '</summary><p>' + T('Chúng tôi lưu họ tên, email, vai trò, đơn vị, ý tưởng và ngày bạn đồng ý. Mật khẩu được mã hóa một chiều nên không ai đọc được. Bạn có thể xóa tài khoản cùng toàn bộ dữ liệu trên máy chủ bất cứ lúc nào trong trang Tài khoản.') + '</p></details>' + formError + '<button class="primary w100" type="submit">' + T('Tạo tài khoản') + '</button><small class="field-note under-button" data-hint="' + T('Miễn phí. Ý tưởng bạn đang soạn trên máy này sẽ được giữ lại.') + '">' + T('Miễn phí. Ý tưởng bạn đang soạn trên máy này sẽ được giữ lại.') + '</small></form>',
    T('Đã có tài khoản?') + ' ' + link(T('Đăng nhập'), 'login'));
  if (page === 'forgot') return authShell(T('Quên mật khẩu'), T('Nhập email bạn đã đăng ký để yêu cầu liên kết đặt lại mật khẩu.'), '<form id="forgot-form" novalidate>' + input('email', T('Email'), {type: 'email', auto: 'username'}) + formError + '<button class="primary w100" type="submit">' + T('Gửi yêu cầu') + '</button></form>', link(T('Quay lại đăng nhập'), 'login'));
  if (page === 'reset') return authShell(T('Đặt lại mật khẩu'), T('Chọn mật khẩu mới. Các thiết bị khác sẽ được đăng xuất.'), '<form id="reset-form" novalidate data-token="' + escapeHTML(param || '') + '">' + input('password', T('Mật khẩu mới'), {type: 'password', auto: 'new-password', hint: T('Tối thiểu 8 ký tự')}) + input('again', T('Nhập lại mật khẩu mới'), {type: 'password', auto: 'new-password'}) + formError + '<button class="primary w100" type="submit">' + T('Đổi mật khẩu') + '</button></form>', link(T('Yêu cầu liên kết mới'), 'forgot'));
  if (param === 'admin' && apart) { location.replace('admin.html'); return '<div class="auth-wait" role="status">' + T('Đang tải…') + '</div>'; }
  setTimeout(showDemo, 0, param !== 'admin');
  return authShell(T('Đăng nhập'), param === 'admin' ? T('Trang quản trị cần tài khoản được cấp quyền.') : sessionStorage.getItem(NEXT_KEY) === INVITE_PAGE ? T('Đăng nhập để nhận lời mời thẩm định.') : sessionStorage.getItem(NEXT_KEY) ? T('Đăng nhập để gửi hồ sơ. Bản nháp của bạn vẫn còn nguyên.') : T('Tiếp tục với những ý tưởng bạn đang phát triển.'),
    '<section class="demo-login" id="demo-login" hidden></section><form id="login-form" novalidate data-next="' + escapeHTML(param || '') + '">' + input('email', T('Email'), {type: 'email', auto: 'username'}) + input('password', T('Mật khẩu'), {type: 'password', auto: 'current-password'}) + '<p class="forgot">' + link(T('Quên mật khẩu?'), 'forgot') + '</p>' + formError + '<button class="primary w100" type="submit">' + T('Đăng nhập') + '</button></form>',
    T('Chưa có tài khoản?') + ' ' + link(T('Đăng ký miễn phí'), 'register'));
}
function renderAccount() {
  const x = xpInfo();
  return heading(T('Tài khoản'), escapeHTML(account.email), btn(T('Đăng xuất'), 'logout', 'secondary'))
    + '<div class="account-grid"><div><section class="panel"><h2>' + T('Hồ sơ cá nhân') + '</h2><form id="account-form" novalidate>' + input('name', T('Họ và tên'), {value: account.name, auto: 'name', max: 80}) + roleSelect(account.role) + input('org', T('Trường hoặc đơn vị (không bắt buộc)'), {value: account.org, auto: 'organization', optional: true, max: 120}) + formError + '<button class="primary" type="submit">' + T('Lưu hồ sơ') + '</button></form></section>'
    + '<section class="panel"><h2>' + T('Đổi mật khẩu') + '</h2><p>' + T('Các thiết bị khác sẽ được đăng xuất.') + '</p><form id="password-form" novalidate><input type="text" name="username" autocomplete="username" value="' + escapeHTML(account.email) + '" hidden>' + input('current', T('Mật khẩu hiện tại'), {type: 'password', auto: 'current-password'}) + input('password', T('Mật khẩu mới'), {type: 'password', auto: 'new-password', hint: T('Tối thiểu 8 ký tự')}) + formError + '<button class="secondary" type="submit">' + T('Đổi mật khẩu') + '</button></form></section></div>'
    + '<div><section class="panel"><h2>' + T('Cấp {n}', {n: x.level}) + ' · ' + x.rank + '</h2><div class="xp-line"><b>' + fmt(x.xp) + ' XP</b><span>' + T('Còn {n} XP để lên cấp', {n: fmt(x.next - x.xp)}) + '</span></div><div class="xp-track"><i style="width:' + x.within / 250 * 100 + '%"></i></div>' + (account.staff ? '<a class="source-link" href="admin.html">' + T('Mở trang quản trị') + '</a>' : account.expert ? '<a class="source-link" href="admin.html">' + T('Mở trang thẩm định') + '</a>' : '') + '</section>'
    + '<section class="panel"><h2>' + T('Xóa tài khoản') + '</h2><p>' + T('Xóa vĩnh viễn tài khoản, ý tưởng và hồ sơ của bạn trên máy chủ. Không thể khôi phục. Hồ sơ đã có kết quả thẩm định chỉ giữ lại mã, các mốc thời gian, điểm chấm, số văn bản và kết quả, không còn tên và nội dung của bạn. Bài toán bạn đề xuất đã công bố vẫn giữ phần nội dung công khai, không còn đơn vị và liên hệ. Bản sao lưu trên máy chủ còn giữ dữ liệu cũ thêm một thời gian.') + '</p>' + btn(T('Xóa tài khoản'), 'askDelete', 'secondary danger') + '</section>' + (typeof phonePanel === 'function' ? phonePanel() : '') + '</div></div>';
}
const deleteModal = () => showModal('<h2>' + T('Xóa tài khoản {email}?', {email: escapeHTML(account.email)}) + '</h2><p>' + T('Toàn bộ ý tưởng và hồ sơ trên máy chủ sẽ mất và không thể khôi phục. Hồ sơ đã có kết quả thẩm định chỉ giữ lại mã, các mốc thời gian, điểm chấm, số văn bản và kết quả, không còn tên và nội dung của bạn. Bài toán bạn đề xuất đã công bố vẫn giữ phần nội dung công khai, không còn đơn vị và liên hệ. Bản sao lưu trên máy chủ còn giữ dữ liệu cũ thêm một thời gian. Nhập mật khẩu để xác nhận.') + '</p>' + (account.expert ? '<p>' + T('Bạn sẽ mất quyền thẩm định. Phiếu đánh giá đã gửi vẫn được giữ lại, bản nháp bị xóa.') + '</p>' : '') + '<form id="delete-form" novalidate>' + input('current', T('Mật khẩu hiện tại'), {type: 'password', auto: 'current-password', prefix: 'delete-'}) + formError + '<div class="sticky-action">' + btn(T('Giữ tài khoản'), 'close', 'secondary', 'type="button"') + '<button class="primary danger" type="submit">' + T('Xóa vĩnh viễn') + '</button></div></form>');

/* ---------- Thao tác ---------- */
function requireAccount() {
  if (account) return true;
  // Màn nộp hồ sơ có sẵn chỉ giữ nội dung trong bộ nhớ của tab, không có bản nháp nào được lưu.
  if (accountsDown) { notify(location.hash.slice(1).split('/')[0] === 'submit' ? T('Máy chủ tài khoản chưa sẵn sàng nên chưa gửi được hồ sơ. Nội dung đang nhập còn trên trang này cho tới khi bạn tải lại hoặc đóng trang.') : T('Máy chủ tài khoản chưa sẵn sàng nên chưa gửi được hồ sơ. Bản nháp vẫn được lưu.')); return false; }
  sessionStorage.setItem(NEXT_KEY, location.hash.slice(1)); go('login'); return false;
}
/* Cookie đã đổi sang tài khoản này. Nếu chưa lấy được dữ liệu thì tải lại trang, không để tab giữ dữ liệu của người trước. */
async function enter(user) { try { return await useAccount(user); } catch (e) { location.reload(); return new Promise(() => {}); } }
async function signedIn(user, message) {
  accountsDown = false;
  const drafts = await enter(user), next = sessionStorage.getItem(NEXT_KEY); sessionStorage.removeItem(NEXT_KEY);
  if (user.expert && !next && apart) return go('login/admin'); // trang có liên kết sang địa chỉ thẩm định
  if (user.expert && !next) { location.href = 'admin.html'; return; } // chuyên gia vào thẳng việc của mình
  notify(drafts ? T('Đã đưa {n} ý tưởng nháp trên máy này vào tài khoản.', {n: drafts}) : message);
  go(next || 'home');
}
let leaveTo = 'home';
async function logout(to = 'home') {
  leaveTo = to; await pushState();
  if (account?.demo) return endSession(T('Đã đăng xuất. Bản nháp vẫn nằm trên máy này.'));
  if (isDirty()) { showModal('<h2>' + T('Có nội dung chưa lưu') + '</h2><p>' + errorText(syncError || 'server') + '</p><p>' + T('Nếu vẫn đăng xuất, phần chưa lưu sẽ nằm lại trên máy này và được đưa vào tài khoản khi bạn đăng nhập lại tại đây. Trên máy dùng chung, người khác có thể xem được phần này.') + '</p><div class="sticky-action">' + btn(T('Ở lại'), 'close', 'secondary') + btn(T('Vẫn đăng xuất'), 'forceLogout') + '</div>'); return; }
  await endSession(apart && (account?.staff || account?.expert) ? T('Đã đăng xuất khỏi cổng. Trang quản trị có phiên riêng, hãy đăng xuất ở đó nếu bạn đang mở.') : T('Đã đăng xuất. Dữ liệu của bạn không còn trên máy này.'));
}
async function endSession(message) {
  try { await api('POST', '/logout', {}); } catch (e) { notify(errorText(e.code)); return; }
  closeModal(); dropAccount(); go(leaveTo); notify(message);
}
const accountForms = {
  'register-form': async v => signedIn((await api('POST', '/register', {...v, consent: v.consent === 'on', lang: LANG})).user, T('Chào mừng bạn đến với InnovationWorks.')),
  'login-form': async (v, form) => { const {user} = await api('POST', '/login', v); if (form.dataset.next === 'admin' && (user.staff || user.expert)) { await enter(user); location.href = 'admin.html'; return; } if (form.dataset.next === 'admin') { await enter(user); accountsDown = false; render(); return; } await signedIn(user, T('Chào {name}, mừng bạn quay lại.', {name: user.name})); },
  'forgot-form': async (v, form) => { if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) throw {code: 'email'}; await api('POST', '/forgot', v); form.outerHTML = '<div class="notice" role="status">' + T('Đã ghi nhận yêu cầu. Nếu email này có tài khoản, ban tổ chức sẽ gửi liên kết đặt lại mật khẩu cho bạn. Ở bản thử nghiệm, việc này được làm thủ công nên cần chờ một thời gian.') + '</div>'; },
  'reset-form': async (v, form) => { if (v.password !== v.again) throw {code: 'password_match'}; const {user} = await api('POST', '/reset', {token: form.dataset.token, password: v.password}); await signedIn(user, T('Đã đổi mật khẩu.')); },
  'account-form': async v => { account = (await api('PATCH', '/me', {...v, lang: LANG, user: account.id})).user; state.profile = {name: account.name, role: account.role, org: account.org, email: account.email}; save(); notify(T('Đã lưu hồ sơ.')); },
  'password-form': async (v, form) => { await api('POST', '/password', {...v, user: account.id}); form.reset(); notify(T('Đã đổi mật khẩu.')); },
  'delete-form': async v => { await api('DELETE', '/me', {password: v.current, user: account.id}); setSync(false); closeModal(); dropAccount(); go('home'); notify(T('Đã xóa tài khoản và dữ liệu trên máy chủ.')); }
};
function showError(form, code) {
  for (const n of form.querySelectorAll('.field-note')) { n.textContent = n.dataset.hint; n.classList.remove('bad'); }
  for (const i of form.querySelectorAll('[aria-invalid]')) i.removeAttribute('aria-invalid');
  const box = form.querySelector('.form-error'); box.hidden = true;
  if (!code) return;
  const el = form.elements[errorField[code]], note = el && document.getElementById(el.getAttribute('aria-describedby'));
  if (note) { note.textContent = errorText(code); note.classList.add('bad'); el.setAttribute('aria-invalid', 'true'); el.focus(); } else { box.textContent = errorText(code); if (code === 'demo_moved') box.insertAdjacentHTML('beforeend', ' <a href="admin.html">' + T('Mở trang quản trị') + '</a>'); box.hidden = false; }
}
document.addEventListener('submit', async e => {
  const form = e.target, run = accountForms[form.id]; if (!run) return;
  e.preventDefault(); showError(form);
  const button = form.querySelector('[type=submit]'); if (button.disabled) return;
  button.disabled = true;
  try { await run(Object.fromEntries(new FormData(form)), form); } catch (err) { if (err?.code === 'account_changed') return location.reload(); if (!err?.code) console.error(err); if (form.isConnected) showError(form, err?.code || 'server'); }
  finally { button.disabled = false; }
});
document.addEventListener('click', e => {
  const lang = e.target.closest('[data-lang]');
  if (lang) { if (lang.dataset.lang === LANG) return; const swap = () => setLang(lang.dataset.lang); if (account) Promise.allSettled([pushState(), api('POST', '/lang', {lang: lang.dataset.lang, user: account.id})]).then(swap); else swap(); return; }
  const el = e.target.closest('[data-action]'); if (!el) return;
  if (el.dataset.action === 'logout') logout();
  else if (el.dataset.action === 'forceLogout') endSession(T('Đã đăng xuất. Phần chưa lưu vẫn nằm trên máy này.'));
  else if (el.dataset.action === 'askDelete') deleteModal();
  else if (el.dataset.action === 'acceptInvite') acceptInvite(el);
  else if (el.dataset.action === 'switchAccount') logout(INVITE_PAGE);
  else if (el.dataset.action === 'inviteLogin') inviteTo('login');
  else if (el.dataset.action === 'inviteRegister') inviteTo('register');
  else if (el.dataset.action === 'retryInvite') showInvite();
  else if (el.dataset.action === 'showPassword') { const i = el.previousElementSibling, show = i.type === 'password'; i.type = show ? 'text' : 'password'; el.textContent = T(show ? 'Ẩn' : 'Hiện'); el.setAttribute('aria-pressed', String(show)); }
});
