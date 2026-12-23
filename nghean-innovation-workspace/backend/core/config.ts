/* Cấu hình chỉ đọc từ biến môi trường, một lần, lúc khởi động. Khai sai thì tiến trình không chạy. */
export type App = 'portal' | 'staff';
export type Config = {app: App; origin: string; host: string; databaseUrl: string; listenHost: string; port: number; proxies: number; filesDir: string; logLevel: string;
  /* Cán bộ và quản trị kỹ thuật phải qua hai lớp. 'off' chỉ có ở môi trường thử. */
  staffMfa: 'required' | 'off';
  /* Thư mục hộp thư thử; null là chưa có nơi gửi thư. */
  outboxDir: string | null;
  /* Địa chỉ cổng tác giả, cho liên kết trong thư; tiến trình cán bộ gửi thư của cả hai bên nên cần khi có nơi gửi. */
  portalOrigin: string | null};

/* Môi trường thử: phải khai APP_ENV=dev và địa chỉ là máy này hoặc bắt đầu bằng dev-. Cần cả hai, nên khai nhầm một biến ở bản chính thức không mở được gì. */
export function isTrial(env: NodeJS.ProcessEnv, address: string | undefined): boolean {
  let host = ''; try { host = new URL(address ?? '').hostname; } catch { return false; }
  return env.APP_ENV === 'dev' && /^(localhost|127\.0\.0\.1|[a-z0-9-]+\.localhost|dev-[a-z0-9-]+(\.[a-z0-9-]+)+)$/.test(host);
}

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const need = (name: string) => { const v = env[name]; if (!v) throw new Error('Thiếu biến ' + name); return v; };
  const app = env.APP; if (app !== 'portal' && app !== 'staff') throw new Error('APP phải là portal hoặc staff');
  /* Chỉ đọc biến của chính tiến trình này, để tiến trình cổng không cần biết mật khẩu bên cán bộ. */
  const prefix = app.toUpperCase(), name = prefix + '_URL', raw = need(name);
  const address = (key: string, raw: string) => {
    let url: URL; try { url = new URL(raw); } catch { throw new Error(key + ' không phải địa chỉ hợp lệ'); }
    const local = /^(localhost|127\.0\.0\.1|.+\.localhost)$/.test(url.hostname);
    if (url.origin !== raw || (url.protocol !== 'https:' && !(url.protocol === 'http:' && local))) throw new Error(key + ' phải có dạng https://ten-mien, không có / cuối'); return url;
  }, url = address(name, raw);
  const port = Number(env.PORT || (app === 'portal' ? 8201 : 8202)); if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT không hợp lệ');
  /* Số địa chỉ cuối trong X-Forwarded-For do proxy của mình ghi, xem README. Phần đứng trước do người gọi tự ghi được. */
  const proxies = Number(env.TRUST_PROXY || 0); if (!Number.isInteger(proxies) || proxies < 0 || proxies > 5) throw new Error('TRUST_PROXY phải là số proxy đứng trước');
  const pick = <T extends string>(key: string, values: readonly T[], normal: T, trial: T): T => {
    const v = (env[key] || normal) as T; if (!values.includes(v)) throw new Error(`${key} phải là ${values.join(' hoặc ')}`);
    if (v === trial && !isTrial(env, raw)) throw new Error(`${key}=${v} chỉ dùng khi APP_ENV=dev và ${name} là localhost hoặc bắt đầu bằng dev-`); return v;
  };
  const staffMfa = pick('STAFF_MFA', ['required', 'off'], 'required', 'off'), mail = pick('MAIL_MODE', ['none', 'outbox'], 'none', 'outbox');
  /* Thư thử không được dẫn người dùng thử tới cổng thật. */
  const portalOrigin = app === 'staff' && mail === 'outbox' ? address('PORTAL_URL', need('PORTAL_URL')).origin : null;
  if (portalOrigin && !isTrial(env, portalOrigin)) throw new Error('MAIL_MODE=outbox thì PORTAL_URL cũng phải là localhost hoặc bắt đầu bằng dev-');
  return {app, portalOrigin, staffMfa, outboxDir: mail === 'outbox' ? env.OUTBOX_DIR || 'var/outbox' : null, origin: url.origin, host: url.host, databaseUrl: need(prefix + '_DATABASE_URL'), listenHost: env.HOST || '127.0.0.1', port, proxies, filesDir: env.FILES_DIR || 'var/files', logLevel: env.LOG_LEVEL || 'info'};
}
