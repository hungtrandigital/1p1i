import {StrictMode, useEffect, useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {start} from './app.ts';
import {CasePage} from './pages/case.tsx';
import {CasesPage} from './pages/cases.tsx';
import {Login, Mfa, signOut, Switched, Unreachable} from './pages/login.tsx';
import {NewCasePage} from './pages/new-case.tsx';
import {ROLE} from './rules/roles.ts';
import {Brand, Cover, hush, PageHead, SignOut, Toast} from './ui/bits.tsx';
import {useCan, useMe, useRoute, useSession} from './ui/hooks.ts';
import './styles/fonts.css';
import '../../dist/admin.css';
import './styles/app.css';

/* Mục nào chưa làm thì chưa có trong thanh điều hướng. */
const NAV = [{page: 'cases', label: 'Hồ sơ sáng kiến', group: 'Nghiệp vụ', needs: 'case.read', icon: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6'}];

function Shell() {
  const me = useMe(), can = useCan(), [route, hash] = useRoute(), main = useRef<HTMLElement>(null), first = useRef(true);
  /* Đổi trang thì đưa con trỏ và vị trí cuộn về đầu nội dung, như khi mở một trang mới. */
  useEffect(() => { if (first.current) { first.current = false; return; } scrollTo(0, 0); main.current?.focus({preventScroll: true}); }, [hash]);
  useEffect(() => hush, []);
  const items = NAV.filter(n => can(n.needs)), here = route.page === 'case' || route.page === 'new-case' ? 'cases' : route.page;
  return <><div className="layout">
    <aside className="side"><Brand note="Ban tổ chức" href="#cases" />
      <nav id="nav" aria-label="Điều hướng quản trị">{items.length > 0 && <div><p>{items[0]!.group}</p>{items.map(n => <a key={n.page} href={'#' + n.page} aria-current={here === n.page ? 'page' : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={n.icon} /></svg>{n.label}</a>)}</div>}</nav>
      <div className="side-foot"><SignOut signOut={signOut} className="portal-link" id="signout" /></div></aside>
    <div className="content"><header className="top"><p className="poc">{can('case.read') ? 'Có thông tin thật của người gửi hồ sơ. Chỉ dùng cho công việc tiếp nhận và thẩm định.' : ''}</p><p className="who"><b>{me.name}</b><small>{me.roles.map(r => ROLE[r]).join(', ')}{me.unit && ' · ' + me.unit.name}</small></p></header>
      <main id="main" tabIndex={-1} ref={main}>{!can('case.read') ? <Later /> : route.page === 'case' ? <CasePage key={route.id} id={route.id} /> : route.page === 'new-case' ? <NewCasePage /> : route.page === 'cases' ? <CasesPage /> : <PageHead title="Không có trang này" note="Liên kết có thể đã cũ."><a className="btn secondary" href="#cases">Về danh sách hồ sơ</a></PageHead>}</main></div>
  </div><Cover signOut={signOut} /><Toast /></>;
}
const Later = () => <PageHead title="Phần việc này chưa có trên trang mới" note="Bản này mới có phần xử lý hồ sơ của cán bộ. Màn hình của chuyên gia và quản trị kỹ thuật nằm ở bước tiếp theo." />;

function App() {
  const {phase, problem} = useSession();
  switch (phase) {
    case 'loading': return <p className="sr" role="status">Đang mở trang quản trị</p>;
    case 'failed': return <Unreachable problem={problem} />;
    case 'out': return <Login />;
    case 'switched': return <Switched />;
    case 'mfa': return <Mfa signOut={signOut} />;
    case 'in': return <Shell />;
  }
}
start();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
