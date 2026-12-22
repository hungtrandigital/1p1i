/* Phục vụ website tĩnh trong dist/ và API tài khoản. Chạy: node server/server.js */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const {createAccounts, Problem, normEmail} = require('./accounts.js');

const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'};
const BASE = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
};
const MAX_BODY = 1024 * 1024, MAX_ADMIN_BODY = 8 * MAX_BODY;

function limiter() {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.until < now) hits.delete(k); }, 60000).unref();
  return (key, max, minutes) => {
    const now = Date.now(); let h = hits.get(key);
    if (!h || h.until < now) hits.set(key, h = {n: 0, until: now + minutes * 60000});
    if (++h.n > max) throw Object.assign(new Problem(429, 'too_many'), {retry: Math.ceil((h.until - now) / 1000)});
    return () => hits.delete(key);
  };
}
/* Một thuê bao IPv6 có cả dải /64, nên tính giới hạn theo dải thay vì từng địa chỉ. */
function network(ip) {
  const v4 = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(ip); if (v4 || !String(ip).includes(':')) return v4 ? v4[1] : String(ip);
  const [head, tail] = ip.split('::'), a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  const full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return full.slice(0, 4).map(x => (parseInt(x, 16) || 0).toString(16)).join(':') + '::/64';
}
function readBody(req, max = MAX_BODY) {
  return new Promise((ok, fail) => {
    let size = 0; const parts = [];
    req.on('data', d => { size += d.length; if (size > max) { fail(new Problem(413, 'too_large')); req.resume(); req.removeAllListeners('data'); } else parts.push(d); });
    req.on('end', () => { try { const v = JSON.parse(Buffer.concat(parts).toString('utf8') || '{}'); v && typeof v === 'object' && !Array.isArray(v) ? ok(v) : fail(new Problem(400, 'json')); } catch { fail(new Problem(400, 'json')); } });
    req.on('error', fail);
  });
}

/* Địa chỉ quản trị riêng (STAFF_URL). Hai danh sách dưới đây chỉ dùng khi đã tách: đường dẫn API mới bị đóng cho tới khi được thêm vào. */
const PORTAL_API = new Set(['GET /me', 'PATCH /me', 'DELETE /me', 'POST /register', 'POST /login', 'POST /logout', 'POST /forgot', 'POST /reset', 'POST /password', 'POST /lang', 'GET /state', 'PUT /state', 'GET /my-results', 'GET /demo-login',
  'POST /credits/visit', 'POST /credits/spend', 'POST /credits/topup', 'POST /expert-invites/check', 'POST /expert-invites/accept']);
const STAFF_API = new Set(['GET /me', 'POST /login', 'POST /logout', 'GET /demo-login', 'GET /admin-state', 'PUT /admin-state', 'GET /submissions', 'GET /expert-accounts', 'POST /expert-invites', 'POST /expert-invites/revoke', 'POST /expert-accounts/unlink', 'GET /expert/state', 'POST /expert/action']);
const STAFF_FILES = new Set(['admin.html', 'admin.js', 'admin-core.js', 'admin.css', 'data-province.js', 'data-business.js', 'data.js', 'logo.js', 'staff-login.html', 'staff-login.js', 'staff-login.css']);
/* Trả null khi không đặt STAFF_URL: mọi thứ chạy chung một địa chỉ như trước. Khai sai thì không khởi động. */
function readSites(siteUrl, staffUrl) {
  if (!staffUrl) return null;
  const portal = readSite('SITE_URL', siteUrl), staff = readSite('STAFF_URL', staffUrl);
  if (portal.host === staff.host) throw new Error('STAFF_URL phải khác SITE_URL');
  return {portal, staff};
}
/* Địa chỉ cổng trước khi đổi tên (OLD_SITE_URL): chỉ chuyển người xem sang địa chỉ mới. Dùng được cả khi không đặt STAFF_URL. */
function readOld(oldUrl, siteUrl, sites) {
  if (!oldUrl) return null;
  const old = readSite('OLD_SITE_URL', oldUrl), portal = readSite('SITE_URL', siteUrl), staff = sites?.staff || portal;
  if ([portal.host, staff.host].includes(old.host)) throw new Error('OLD_SITE_URL phải khác SITE_URL và STAFF_URL');
  return {...old, portal: portal.origin, staff: staff.origin};
}
function readSite(name, v) {
  let u; try { u = new URL(v); } catch { }
  const local = u && /^(localhost|127\.0\.0\.1|.+\.localhost)$/.test(u.hostname);
  if (!u || u.origin !== v || u.hostname.endsWith('.') || !(u.protocol === 'https:' || u.protocol === 'http:' && local)) throw new Error(name + ' phải có dạng https://ten-mien, không có / cuối. Đang là: ' + (v || '(trống)'));
  return {origin: u.origin, host: u.host, port: u.protocol === 'https:' ? ':443' : ':80'};
}

/* Không có PUT /state: cổng tự gửi bản nháp trên máy lên tài khoản, mà tài khoản xem thử thì ai cũng mở được. */
const DEMO_API = new Set(['POST /lang', 'GET /state', 'POST /credits/visit', 'POST /credits/spend', 'POST /credits/topup']);
function createServer({dbFile, root = path.join(__dirname, '..', 'dist'), trustProxy = false, adminOpen = false, demoEmail = '', demoPassword = '', siteUrl = '', staffUrl = '', oldUrl = '', now}) {
  const sites = readSites(siteUrl, staffUrl), old = readOld(oldUrl, siteUrl, sites);
  const accounts = createAccounts(dbFile, {now, demoEmail: demoPassword && demoEmail, split: !!sites}), limit = limiter(), cache = new Map(); accounts.catchUp();
  // Tài khoản xem thử: ai cũng đọc được mật khẩu, nên không cho đổi, đặt lại hay xóa qua web. Lệnh reset trong cli.js vẫn dùng được.
  const demo = demoEmail && demoPassword ? {email: demoEmail, password: demoPassword} : null, isDemo = email => !!demo && normEmail(email) === normEmail(demo.email);
  const cookieOf = req => /(?:^|;\s*)iw_session=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
  const staffCookieOf = req => /(?:^|;\s*)__Host-iw_staff=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
  const staffCookie = (value, age) => `__Host-iw_staff=${value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`;
  /* Chỉ tin Host. undefined: tên lạ. */
  const isAt = (req, site) => { const host = String(req.headers.host || '').toLowerCase(); return host === site.host || host === site.host + site.port; };
  const siteOf = req => ['portal', 'staff'].find(k => isAt(req, sites[k]));
  const ipOf = req => (trustProxy && req.headers['cf-connecting-ip']) || req.socket.remoteAddress;
  const secure = req => trustProxy && req.headers['x-forwarded-proto'] === 'https';
  const cookie = (req, value, age) => `iw_session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}` + (secure(req) ? '; Secure' : '');
  function json(res, status, body, headers = {}) { res.writeHead(status, {...BASE, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers}); res.end(JSON.stringify(body)); }

  async function api(req, res, route, side) {
    const ip = network(ipOf(req)), key = req.method + ' ' + route, onStaff = side === 'staff', sid = onStaff ? staffCookieOf(req) : cookieOf(req);
    if (side && !(onStaff ? STAFF_API : PORTAL_API).has(key)) throw new Problem(404, 'not_found');
    // Khi đã tách, tài khoản xem thử chỉ có phiên ở địa chỉ quản trị.
    const who = () => { if (onStaff) return accounts.staffSession(sid).user; const u = accounts.user(sid); return side && u && isDemo(u.email) ? undefined : u; };
    let body = {};
    const staff = () => { const u = who(); if (!u) throw new Problem(401, 'signed_out'); if (!u.staff) throw new Problem(403, 'staff_only'); if (isDemo(u.email)) throw new Problem(403, 'demo_locked'); };
    if (req.method !== 'GET') {
      // Chặn trang khác gửi yêu cầu thay người dùng.
      // Hai địa chỉ cùng tên miền gốc nên SameSite không ngăn được trang này gửi sang trang kia: so đúng cả địa chỉ.
      let origin; try { origin = new URL(req.headers.origin).host; } catch { }
      if (side ? req.headers.origin !== sites[side].origin : origin !== req.headers.host) throw new Problem(403, 'origin');
      if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw new Problem(415, 'json');
      // Kho của ban tổ chức lớn hơn, nên kiểm tra quyền trước khi nhận dữ liệu.
      if (key === 'PUT /admin-state') { staff(); body = await readBody(req, MAX_ADMIN_BODY); } else body = await readBody(req);
    }
    const signIn = r => onStaff ? json(res, 200, {user: r.user}, {'Set-Cookie': staffCookie(r.token, accounts.staffSeconds)}) : json(res, 200, {user: r.user}, {'Set-Cookie': cookie(req, r.token, accounts.sessionSeconds)});
    // Giới hạn theo IP để rộng vì cả lớp học có thể dùng chung một mạng.
    if (key === 'POST /register') { limit('reg ' + ip, 200, 60); const r = await accounts.register(body); accounts.logout(sid); return signIn(r); }
    if (key === 'POST /login') {
      limit('login ' + ip, 300, 15);
      // Chỉ so với email xem thử đã công khai, không cho biết gì về tài khoản khác.
      if (side === 'portal' && isDemo(body.email)) throw new Problem(403, 'demo_moved');
      // Nhiều người cùng mạng dùng chung tài khoản xem thử: một người gõ sai không được khóa những người còn lại.
      const clear = isDemo(body.email) ? () => {} : limit('login ' + ip + ' ' + normEmail(body.email), 10, 15);
      const r = await accounts.login(body, onStaff); clear(); if (onStaff) accounts.staffLogout(sid); else accounts.logout(sid); return signIn(r);
    }
    if (key === 'GET /demo-login') return json(res, 200, side !== 'portal' && demo || {});
    if (key === 'POST /forgot') { limit('forgot ' + ip, 60, 60); if (isDemo(body.email)) throw new Problem(403, 'demo_locked'); accounts.requestReset(body.email); return json(res, 200, {ok: true}); }
    if (key === 'POST /reset') { limit('reset ' + ip, 60, 60); return signIn(await accounts.reset(body)); }
    if (key === 'POST /logout' && onStaff) { accounts.staffLogout(sid); return json(res, 200, {ok: true}, {'Set-Cookie': staffCookie('', 0)}); }
    if (key === 'POST /logout') { accounts.logout(sid); return json(res, 200, {ok: true}, {'Set-Cookie': cookie(req, '', 0)}); }
    const user = who();
    // Mã mời dài 256 bit; giới hạn để không ai thử được nhiều. Mã đúng thì trả lại lượt, cho cả nhóm chung một mạng.
    const invite = use => { const clear = [limit('invite ' + ip, 30, 15), user && limit('invite ' + user.id, 10, 15)], r = use(); for (const c of clear) c && c(); return r; };
    if (key === 'POST /expert-invites/check') return json(res, 200, invite(() => accounts.experts.check(user, body.token)));
    if (key === 'GET /me') return json(res, 200, {user: user ? accounts.view(user) : null, ...(side === 'portal' && {split: true}), ...(onStaff && {apart: true, ...(!user && accounts.staffSession(sid, req.headers['x-account']))})});
    if (!user) throw new Problem(401, 'signed_out');
    // Trình duyệt có thể đang hiện tài khoản khác với cookie: chỉ sửa khi hai bên khớp.
    if (['PATCH /me', 'DELETE /me', 'POST /lang', 'POST /password', 'POST /credits/visit', 'POST /credits/spend', 'POST /credits/topup', 'PUT /admin-state', 'POST /expert-invites', 'POST /expert-invites/revoke', 'POST /expert-invites/accept', 'POST /expert-accounts/unlink', 'POST /expert/action'].includes(key) && body.user !== user.id) throw new Problem(409, 'account_changed');
    // Tài khoản xem thử chỉ dùng được các API trong DEMO_API. API mới, nhất là API cán bộ, mặc định bị chặn.
    if (isDemo(user.email) && !DEMO_API.has(key)) throw new Problem(403, 'demo_locked');
    if (key === 'PATCH /me') return json(res, 200, {user: accounts.update(user, body)});
    if (key === 'POST /lang') { accounts.setLang(user, body.lang); return json(res, 200, {ok: true}); }
    if (key === 'POST /password') { limit('pw ' + user.id, 10, 15); const t = await accounts.changePassword(user, body); return json(res, 200, {ok: true}, {'Set-Cookie': cookie(req, t, accounts.sessionSeconds)}); }
    if (key === 'DELETE /me') { limit('pw ' + user.id, 10, 15); await accounts.remove(user, body); return json(res, 200, {ok: true}, {'Set-Cookie': cookie(req, '', 0)}); }
    if (key === 'POST /credits/visit') { limit('visit ' + user.id, 60, 1); return json(res, 200, accounts.credits.visit(user.id)); }
    if (key === 'POST /credits/spend') { limit('spend ' + user.id, 120, 1); return json(res, 200, accounts.credits.spend(user.id, body.step, body.ref)); }
    if (key === 'POST /credits/topup') { limit('topup ' + user.id, 60, 60); return json(res, 200, accounts.credits.topup(user.id, body.amount, body.ref)); }
    // Đồng bộ bình thường khoảng một lần mỗi giây khi đang gõ, kể cả vài tab cùng mở.
    if (['GET /state', 'PUT /state', 'GET /my-results'].includes(key)) limit(key + ' ' + user.id, 240, 1);
    if (key === 'GET /state') return json(res, 200, {user: user.id, ...accounts.state(user)});
    if (key === 'PUT /state') return json(res, 200, accounts.saveState(user, body));
    if (key === 'GET /my-results') return json(res, 200, accounts.results(user));
    if (key === 'GET /admin-state') { staff(); return json(res, 200, accounts.admin.read()); }
    if (key === 'PUT /admin-state') { staff(); return json(res, 200, accounts.admin.save(body, user)); }
    if (key === 'GET /submissions') {
      staff(); const after = new URL(req.url, 'http://x').searchParams.get('after');
      if (after !== null) { if (!/^\d{1,15}$/.test(after)) throw new Problem(400, 'after'); return json(res, 200, accounts.submissionsSince(+after)); }
      return json(res, 200, {submissions: accounts.submissions()});
    }
    if (key === 'GET /expert-accounts') { staff(); return json(res, 200, accounts.experts.accounts()); }
    if (key === 'POST /expert-invites') { staff(); return json(res, 200, {...accounts.experts.invite(user, body.expert), ...(onStaff && {site: sites.portal.origin})}); }
    if (key === 'POST /expert-invites/revoke') { staff(); return json(res, 200, accounts.experts.revoke(user, body.expert)); }
    if (key === 'POST /expert-accounts/unlink') { staff(); return json(res, 200, accounts.experts.unlink(user, body.expert)); }
    if (key === 'POST /expert-invites/accept') { invite(() => accounts.experts.accept(user, body.token)); return json(res, 200, {user: accounts.view(user)}); }
    if (key === 'GET /expert/state') { limit(key + ' ' + user.id, 240, 1); return json(res, 200, accounts.experts.view(user)); }
    if (key === 'POST /expert/action') { limit(key + ' ' + user.id, 120, 1); return json(res, 200, accounts.experts.act(user, body)); }
    throw new Problem(404, 'not_found');
  }

  const away = (res, to) => { res.writeHead(302, {...BASE, Location: to, 'Cache-Control': 'no-store'}); res.end(); };
  function file(req, res, url, side) {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, BASE); return res.end(); }
    let name; try { name = decodeURIComponent(url.pathname); } catch { name = '/\0'; }
    if (name.endsWith('/')) name += 'index.html';
    const full = path.resolve(root, '.' + path.posix.normalize(name.replace(/\\/g, '/'))), rel = path.relative(root, full), type = TYPES[path.extname(full).toLowerCase()];
    if (side === 'portal' && /^admin(\.html)?$/i.test(rel)) return away(res, sites.staff.origin + '/admin.html');
    if (side === 'staff' && (rel === 'index.html' || rel === 'admin')) return away(res, url.pathname === '/' || rel === 'admin' ? '/admin.html' : sites.portal.origin + '/index.html');
    const shut = side === 'staff' ? !STAFF_FILES.has(rel) : /^staff-login/i.test(rel) || side === 'portal' && /^admin/i.test(rel);
    const inside = !shut && !name.includes('\0') && rel && !rel.startsWith('..') && !path.isAbsolute(rel);
    // Thư mục có trang mà thiếu dấu / cuối: chuyển hướng, vì trang dùng đường dẫn tương đối. Dựng từ rel nên không dẫn ra ngoài trang.
    if (inside && !type && fs.existsSync(path.join(full, 'index.html'))) { res.writeHead(301, {...BASE, Location: '/' + rel.split(path.sep).map(encodeURIComponent).join('/') + '/' + url.search, 'Cache-Control': 'no-cache'}); return res.end(); }
    let stat; if (inside && type) try { stat = fs.statSync(full); } catch { }
    if (!stat?.isFile()) { res.writeHead(404, {...BASE, 'Content-Type': 'text/plain; charset=utf-8', ...(side && {'Cache-Control': 'no-store'})}); return res.end('Không tìm thấy trang'); }
    // Trang quản trị mở cho tài khoản được cấp quyền (node server/cli.js staff <email>) và chuyên gia đang liên kết. Đây chỉ là mã, dữ liệu qua API.
    const staffOnly = /^admin/i.test(rel) && (!adminOpen || !!side);
    if (side === 'staff' && staffOnly && !accounts.staffSession(staffCookieOf(req)).user) return away(res, '/staff-login.html');
    const visitor = staffOnly && !side && accounts.user(cookieOf(req));
    if (staffOnly && !side && !visitor?.staff && !(visitor && accounts.experts.idOf(visitor))) { res.writeHead(302, {...BASE, Location: '/index.html#login/admin', 'Cache-Control': 'no-store'}); return res.end(); }
    let hit = cache.get(full);
    if (hit?.mtime !== stat.mtimeMs) {
      const raw = fs.readFileSync(full);
      cache.set(full, hit = {mtime: stat.mtimeMs, raw, gz: /text|json|svg/.test(type) ? zlib.gzipSync(raw) : null, etag: '"' + stat.mtimeMs.toString(36) + '-' + stat.size.toString(36) + '"'});
    }
    const headers = {...BASE, 'Content-Type': type, ETag: hit.etag, Vary: 'Accept-Encoding', 'Cache-Control': staffOnly ? 'private, no-cache' : trustProxy && url.searchParams.has('v') ? 'public, max-age=31536000' : 'no-cache'};
    if (req.headers['if-none-match'] === hit.etag) { res.writeHead(304, headers); return res.end(); }
    const gz = hit.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || ''), out = gz ? hit.gz : hit.raw;
    if (gz) headers['Content-Encoding'] = 'gzip';
    res.writeHead(200, {...headers, 'Content-Length': out.length}); res.end(req.method === 'HEAD' ? undefined : out);
  }

  const server = http.createServer(async (req, res) => {
    try {
      let url; try { url = new URL(req.url, 'http://x'); } catch { throw new Problem(400, 'url'); }
      if (url.pathname === '/healthz') return json(res, 200, {ok: true});
      if (old && isAt(req, old)) {
        // 302 để còn quay về tên cũ được. Đích lấy từ cấu hình, chỉ nối thêm đường dẫn và query.
        if (!['GET', 'HEAD'].includes(req.method) || /^\/api(\/|$)/i.test(url.pathname)) throw new Problem(410, 'moved');
        let name; try { name = decodeURIComponent(url.pathname); } catch { name = ''; }
        return away(res, (/^\/+admin/i.test(name) ? old.staff : old.portal) + url.pathname + url.search);
      }
      const side = sites && siteOf(req); if (sites && !side) throw new Problem(421, 'host');
      if (url.pathname.startsWith('/api/')) return await api(req, res, url.pathname.slice(4), side);
      file(req, res, url, side);
    } catch (e) {
      if (!(e instanceof Problem)) console.error(new Date().toISOString(), req.method, String(req.url).split('?')[0], e);
      if (res.headersSent) return res.end();
      json(res, e instanceof Problem ? e.status : 500, {error: e instanceof Problem ? e.code : 'server', ...(e.field && {field: e.field})}, e.retry ? {'Retry-After': e.retry} : {});
    }
  });
  server.once('close', () => accounts.close());
  return Object.assign(server, {accounts});
}
module.exports = {createServer};

if (require.main === module) {
  const dbFile = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'innovationworks.db'), port = Number(process.env.PORT || 8137), host = process.env.HOST || '127.0.0.1';
  fs.mkdirSync(path.dirname(dbFile), {recursive: true});
  const server = createServer({dbFile, trustProxy: process.env.TRUST_PROXY === '1', adminOpen: process.env.ADMIN_OPEN === '1', demoEmail: process.env.DEMO_EMAIL, demoPassword: process.env.DEMO_PASSWORD, siteUrl: process.env.SITE_URL, staffUrl: process.env.STAFF_URL, oldUrl: process.env.OLD_SITE_URL});
  server.listen(port, host, () => console.log(`InnovationWorks: http://${host}:${port}/`));
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
}
