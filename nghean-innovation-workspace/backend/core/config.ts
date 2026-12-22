/* Cấu hình chỉ đọc từ biến môi trường, một lần, lúc khởi động. Khai sai thì tiến trình không chạy. */
export type App = 'portal' | 'staff';
export type Config = {app: App; origin: string; host: string; databaseUrl: string; listenHost: string; port: number; trustProxy: boolean; filesDir: string; logLevel: string};

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const need = (name: string) => { const v = env[name]; if (!v) throw new Error('Thiếu biến ' + name); return v; };
  const app = env.APP; if (app !== 'portal' && app !== 'staff') throw new Error('APP phải là portal hoặc staff');
  /* Chỉ đọc biến của chính tiến trình này, để tiến trình cổng không cần biết mật khẩu bên cán bộ. */
  const prefix = app.toUpperCase(), name = prefix + '_URL', raw = need(name);
  let url: URL; try { url = new URL(raw); } catch { throw new Error(name + ' không phải địa chỉ hợp lệ'); }
  const local = /^(localhost|127\.0\.0\.1|.+\.localhost)$/.test(url.hostname);
  if (url.origin !== raw || (url.protocol !== 'https:' && !(url.protocol === 'http:' && local))) throw new Error(name + ' phải có dạng https://ten-mien, không có / cuối');
  const port = Number(env.PORT || (app === 'portal' ? 8201 : 8202)); if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT không hợp lệ');
  return {app, origin: url.origin, host: url.host, databaseUrl: need(prefix + '_DATABASE_URL'), listenHost: env.HOST || '127.0.0.1', port, trustProxy: env.TRUST_PROXY === '1', filesDir: env.FILES_DIR || 'var/files', logLevel: env.LOG_LEVEL || 'info'};
}
