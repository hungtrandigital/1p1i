import {phone} from './identity.ts';
/* Cấu hình chỉ đọc từ biến môi trường, một lần, lúc khởi động. Khai sai thì tiến trình không chạy. */
export type App = 'portal' | 'staff';
export type Config = {app: App; origin: string; host: string; databaseUrl: string; listenHost: string; port: number; support: {phone: string | null; email: string | null}; proxies: number; filesDir: string; logLevel: string};

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const need = (name: string) => { const v = env[name]; if (!v) throw new Error('Thiếu biến ' + name); return v; };
  const app = env.APP; if (app !== 'portal' && app !== 'staff') throw new Error('APP phải là portal hoặc staff');
  /* Chỉ đọc biến của chính tiến trình này, để tiến trình cổng không cần biết mật khẩu bên cán bộ. */
  const prefix = app.toUpperCase(), name = prefix + '_URL', raw = need(name);
  let url: URL; try { url = new URL(raw); } catch { throw new Error(name + ' không phải địa chỉ hợp lệ'); }
  const local = /^(localhost|127\.0\.0\.1|.+\.localhost)$/.test(url.hostname);
  if (url.origin !== raw || (url.protocol !== 'https:' && !(url.protocol === 'http:' && local))) throw new Error(name + ' phải có dạng https://ten-mien, không có / cuối');
  const port = Number(env.PORT || (app === 'portal' ? 8201 : 8202)); if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT không hợp lệ');
  /* Số proxy đứng trước, ví dụ 1 khi sau một tunnel. Chỉ tin đúng số đó: phần đầu X-Forwarded-For do người gọi tự ghi được. */
  const proxies = Number(env.TRUST_PROXY || 0); if (!Number.isInteger(proxies) || proxies < 0 || proxies > 5) throw new Error('TRUST_PROXY phải là số proxy đứng trước');
  /* Nơi chuyên gia gọi khi quên mật khẩu. Để trống được; điền sai thì dừng, vì số này hiện trên trang đăng nhập. */
  const tel = env.SUPPORT_PHONE ? phone(env.SUPPORT_PHONE) : null, mail = env.SUPPORT_EMAIL || null; if (env.SUPPORT_PHONE && !tel) throw new Error('SUPPORT_PHONE không phải số điện thoại'); if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw new Error('SUPPORT_EMAIL không phải email');
  return {app, support: {phone: tel, email: mail}, origin: url.origin, host: url.host, databaseUrl: need(prefix + '_DATABASE_URL'), listenHost: env.HOST || '127.0.0.1', port, proxies, filesDir: env.FILES_DIR || 'var/files', logLevel: env.LOG_LEVEL || 'info'};
}
