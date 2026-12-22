import qrcode from 'qrcode-generator';
import {useEffect, useRef, useState, type FormEvent, type ReactNode} from 'react';
import {api, drafts, session} from '../app.ts';
import {Brand, SignOut, toast, Toast, useTitle} from '../ui/bits.tsx';
import {Help} from '../ui/help.tsx';
import {asError, useSession} from '../ui/hooks.ts';

function Frame({title, children}: {title: string; children: ReactNode}) {
  useTitle(title); const top = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (!document.activeElement || document.activeElement === document.body) (document.querySelector<HTMLElement>('main [autofocus]') ?? top.current)?.focus(); }, []);
  return <div className="login"><header><Brand /><p className="about">Trang làm việc của ban tổ chức và chuyên gia thẩm định.</p></header><main id="main"><h1 ref={top} tabIndex={-1}>{title}</h1>{children}</main><Toast /></div>;
}

export function Login() {
  const {ended, problem} = useSession(), [kept] = useState(() => ended && drafts.size > 0), [show, setShow] = useState(false), [error, setError] = useState(''), [busy, setBusy] = useState(false), form = useRef<HTMLFormElement>(null);
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return; const f = form.current!.elements as unknown as {login: HTMLInputElement; password: HTMLInputElement}, login = f.login.value.trim(), password = f.password.value;
    if (!login || !password) { setError('Hãy nhập tên đăng nhập và mật khẩu.'); (login ? f.password : f.login).focus(); return; }
    setBusy(true); setError('');
    try { await session.signIn(login, password); }
    catch (x) { const e = asError(x); setError(e.code === 'unauthenticated' || e.code === 'invalid_request' ? 'Tên đăng nhập hoặc mật khẩu chưa đúng.' : e.message); setBusy(false); requestAnimationFrame(() => f.password.focus()); }
  }
  return <Frame title="Đăng nhập"><p className="lead">Dùng tài khoản làm việc do ban tổ chức cấp. Tài khoản này tách riêng với tài khoản ở cổng công khai.</p>
    {problem && <p className="notice" role="status">{problem}</p>}
    {ended && <p className="notice" role="status">Phiên đăng nhập đã kết thúc. {kept ? 'Phần đang gõ được giữ ở tab này và hiện lại khi đăng nhập đúng tài khoản cũ.' : 'Hãy đăng nhập lại để làm tiếp.'}</p>}
    <form ref={form} noValidate onSubmit={submit} aria-busy={busy}>
      <label className="field"><span>Tên đăng nhập</span><input name="login" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Email, số điện thoại hoặc tên ngắn" maxLength={254} aria-invalid={!!error || undefined} aria-describedby={error ? 'login-error' : undefined} /></label>
      <div className="field"><label htmlFor="password">Mật khẩu</label><span className="password"><input id="password" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" maxLength={200} aria-invalid={!!error || undefined} aria-describedby={error ? 'login-error' : undefined} /><button type="button" aria-pressed={show} aria-controls="password" aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShow(!show)}>{show ? 'Ẩn' : 'Hiện'}</button></span></div>
      {error && <p className="error" role="alert" id="login-error">{error}</p>}
      <button className="btn primary">{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
    </form><div className="hint gap"><Help /></div></Frame>;
}

/* Mã QR vẽ ngay trên trang; khóa không gửi đi đâu. */
function Qr({text}: {text: string}) {
  const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return <svg className="qr" viewBox={`0 0 ${n + 8} ${n + 8}`} role="img" aria-label="Mã QR để quét bằng ứng dụng xác thực" shapeRendering="crispEdges"><path d={d} fill="#17342f" /></svg>;
}
export function Mfa({signOut}: {signOut(): Promise<string | null>}) {
  const {me} = useSession(), enroll = me?.mfa === 'enroll', [secret, setSecret] = useState<{secret: string; uri: string} | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), input = useRef<HTMLInputElement>(null);
  const begin = async () => { setError(''); try { setSecret(await api.post('/auth/mfa/enroll')); } catch (x) { setError(asError(x).message); } };
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return; const code = input.current!.value.replace(/\s/g, '');
    if (!/^\d{6}$/.test(code)) { setError('Hãy nhập đủ sáu chữ số.'); input.current!.focus(); return; }
    setBusy(true); setError('');
    try { await session.confirm(code); } catch (x) { const e = asError(x); setError(['invalid_request', 'token_invalid', 'rule_failed'].includes(e.code) ? 'Mã chưa đúng hoặc đã hết hạn. Hãy lấy mã mới trong ứng dụng.' : e.message); setBusy(false); requestAnimationFrame(() => { input.current?.focus(); input.current?.select(); }); }
  }
  const ask = !enroll || secret;
  return <Frame title={enroll ? 'Cài đăng nhập hai lớp' : 'Xác nhận đăng nhập'}>
    <p className="lead">{enroll ? 'Tài khoản cán bộ cần thêm một lớp bảo vệ. Cần điện thoại có ứng dụng xác thực, ví dụ Google Authenticator hoặc Microsoft Authenticator.' : 'Mở ứng dụng xác thực trên điện thoại và nhập mã sáu số đang hiện.'}</p>
    {enroll && !secret && <>{error && <p className="error" role="alert">{error}</p>}<button type="button" className="btn primary" onClick={begin}>Bắt đầu cài</button></>}
    {enroll && secret && <><p>Quét mã này bằng ứng dụng xác thực, rồi nhập mã sáu số mà ứng dụng hiện ra.</p><Qr text={secret.uri} /><p className="field">Không quét được thì nhập khóa: <span className="secret">{secret.secret}</span></p></>}
    {ask && <form noValidate onSubmit={submit} aria-busy={busy}><label className="field"><span>Mã sáu số</span><input ref={input} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} autoFocus aria-invalid={!!error || undefined} aria-describedby={error ? 'mfa-error' : undefined} /></label>
      {error && <p className="error" role="alert" id="mfa-error">{error}</p>}<button className="btn primary">{busy ? 'Đang kiểm tra…' : 'Xác nhận'}</button></form>}
    <p className="row gap"><span className="muted">Đang dùng {me?.login}</span><SignOut signOut={signOut} className="btn quiet" /></p></Frame>;
}
export const Switched = () => <Frame title="Trình duyệt đã chuyển sang tài khoản khác"><p className="lead">Tab này mở bằng tài khoản trước nên nội dung đã được ẩn. {drafts.size > 0 && 'Phần đang gõ của tài khoản trước sẽ bị bỏ khi tiếp tục.'}</p><button type="button" className="btn primary" onClick={() => void session.check()}>Tiếp tục với tài khoản mới</button></Frame>;
export const Unreachable = ({problem}: {problem: string | null}) => <Frame title="Chưa mở được trang quản trị"><p className="lead" role="alert">{problem}</p><button type="button" className="btn primary" onClick={() => void session.check()}>Thử lại</button></Frame>;
export const signOut = async (): Promise<string | null> => {
  if (drafts.size && !confirm('Có nội dung chưa lưu trên trang này. Đăng xuất sẽ làm mất phần đó. Vẫn đăng xuất?')) return null;
  try { await session.signOut(); return null; } catch (x) { const m = 'Chưa đăng xuất được. ' + asError(x).message; if (session.snapshot().covered) alert(m); else toast(m, true); return null; }
};
