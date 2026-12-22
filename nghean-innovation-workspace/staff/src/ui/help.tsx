import {api} from '../app.ts';
import {useLoad} from './hooks.ts';

export type Support = {name: string | null; phone: string | null; email: string | null; version: number};
/* Hỏi được trước khi đăng nhập, vì người quên mật khẩu cần nhất. */
export const useSupport = () => useLoad<Support>('support', signal => api.open.get('/support', {signal}));
export const supportText = (s: Support | null) => s && [s.phone ?? s.email, s.name && `(${s.name})`].filter(Boolean).join(' ');
export function Help() {
  const {data: s} = useSupport();
  if (!s?.phone && !s?.email) return <p className="help">Cần giúp? Xin gọi hoặc nhắn cán bộ đã gửi tài khoản.</p>;
  return <p className="help">Cần giúp? {s.phone && <>Gọi <a href={'tel:' + s.phone}>{s.phone}</a></>}{s.phone && s.email && ' hoặc gửi thư tới '}{!s.phone && 'Gửi thư tới '}{s.email && <a href={'mailto:' + s.email}>{s.email}</a>}{s.name && ', gặp ' + s.name}.</p>;
}
