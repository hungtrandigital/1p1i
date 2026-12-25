import {createHash, randomBytes} from 'node:crypto';
import type {App} from './config.ts';
const COOKIE: Record<App, {name: string; sameSite: string}> = {portal: {name: '__Host-iw_portal', sameSite: 'Lax'}, staff: {name: '__Host-iw_staff', sameSite: 'Strict'}};
export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest();
export function readToken(app: App, header: string | undefined): string | null {
  const name = COOKIE[app].name, found = (header ?? '').split(';').map(x => x.trim()).filter(x => x.startsWith(name + '='));
  /* Hai cookie cùng tên là dấu hiệu bị chèn: coi như chưa đăng nhập. */
  const token = found.length === 1 ? found[0]!.slice(name.length + 1) : ''; return /^[\w-]{43}$/.test(token) ? token : null;
}
export const setToken = (app: App, token: string, maxAge: number) => `${COOKIE[app].name}=${token}; Path=/; Secure; HttpOnly; SameSite=${COOKIE[app].sameSite}; Max-Age=${maxAge}`;
export const clearToken = (app: App) => setToken(app, '', 0);
