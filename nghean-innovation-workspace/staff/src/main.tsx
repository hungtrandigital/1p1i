import {StrictMode, useEffect, useRef, useSyncExternalStore} from 'react';
import {createRoot} from 'react-dom/client';
import {start, ticket} from './app.ts';
import {CasePage} from './pages/case.tsx';
import {CasesPage} from './pages/cases.tsx';
import {Login, Mfa, signOut, Switched, TicketPage, Unreachable} from './pages/login.tsx';
import {ExpertPage, ExpertsPage} from './pages/experts.tsx';
import {NotificationsPage} from './pages/notifications.tsx';
import {SettingsPage} from './pages/settings.tsx';
import {ExpertShell} from './pages/work.tsx';
import {NewCasePage} from './pages/new-case.tsx';
import type {Route} from './rules/route.ts';
import {ROLE} from './rules/roles.ts';
import {Brand, Cover, hush, PageHead, SignOut, Toast} from './ui/bits.tsx';
import {useCan, useMe, useRoute, useSession} from './ui/hooks.ts';
import './styles/fonts.css';
import '../../dist/admin.css';
import './styles/app.css';

/* Mục nào chưa làm thì chưa có trong thanh điều hướng. */
const NAV = [{page: 'cases', label: 'Hồ sơ sáng kiến', group: 'Nghiệp vụ', needs: 'case.read', icon: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6'}, {page: 'experts', label: 'Chuyên gia', group: 'Nghiệp vụ', needs: 'expert.read', icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 4a4 4 0 0 1 0 7M18 14.5a5 5 0 0 1 4 4.5v2'}, {page: 'notifications', label: 'Thông báo', group: 'Nghiệp vụ', needs: 'me.notifications', icon: 'M6 16V10a6 6 0 0 1 12 0v6l2 2H4zM10 21h4'}, {page: 'settings', label: 'Cài đặt', group: 'Nghiệp vụ', needs: 'support.manage', icon: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5'}];

function Shell({route, hash}: {route: Route; hash: string}) {
  const me = useMe(), can = useCan(), main = useRef<HTMLElement>(null), first = useRef(true);
  /* Đổi trang thì đưa con trỏ và vị trí cuộn về đầu nội dung, như khi mở một trang mới. */
  useEffect(() => { if (first.current) { first.current = false; return; } scrollTo(0, 0); main.current?.focus({preventScroll: true}); }, [hash]);
  useEffect(() => hush, []);
  const items = NAV.filter(n => can(n.needs)), here = route.page === 'case' || route.page === 'new-case' || route.page === 'home' ? 'cases' : route.page === 'expert' ? 'experts' : route.page;
  return <><div className="layout">
    <aside className="side"><Brand note="Ban tổ chức" href="#cases" />
      <nav id="nav" aria-label="Điều hướng quản trị">{items.length > 0 && <div><p>{items[0]!.group}</p>{items.map(n => <a key={n.page} href={'#' + n.page} aria-current={here === n.page ? 'page' : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={n.icon} /></svg>{n.label}</a>)}</div>}</nav>
      <div className="side-foot"><SignOut signOut={signOut} className="portal-link" id="signout" /></div></aside>
    <div className="content"><header className="top"><p className="poc">{can('case.read') ? 'Có thông tin thật của người gửi hồ sơ. Chỉ dùng cho công việc tiếp nhận và thẩm định.' : ''}</p><p className="who"><b>{me.name}</b><small>{me.roles.map(r => ROLE[r]).join(', ')}{me.unit && ' · ' + me.unit.name}</small></p></header>
      <main id="main" tabIndex={-1} ref={main}>{!can('case.read') ? <Later /> : route.page === 'case' ? <CasePage key={route.id} id={route.id} /> : route.page === 'new-case' ? <NewCasePage /> : route.page === 'cases' || route.page === 'home' ? <CasesPage /> : route.page === 'settings' && can('support.manage') ? <SettingsPage /> : route.page === 'notifications' ? <NotificationsPage /> : route.page === 'experts' ? <ExpertsPage /> : route.page === 'expert' ? <ExpertPage key={route.id} id={route.id} /> : <PageHead title="Không có trang này" note="Liên kết có thể đã cũ."><a className="btn secondary" href="#cases">Về danh sách hồ sơ</a></PageHead>}</main></div>
  </div><Cover signOut={signOut} /><Toast /></>;
}
const Later = () => <PageHead title="Phần việc này chưa có trên trang mới" note="Bản này mới có phần xử lý hồ sơ của cán bộ. Màn hình quản trị kỹ thuật nằm ở bước tiếp theo." />;

/* Chuyên gia có trang riêng, đơn giản. Phân biệt bằng quyền máy chủ trả về, không bằng lựa chọn trên trang. */
function Home() { const can = useCan(), [route, hash] = useRoute(); return can('assignment.read_own') && !can('case.read') ? <ExpertShell route={route} hash={hash} /> : <Shell route={route} hash={hash} />; }
function App() {
  const {phase, problem} = useSession(), t = useSyncExternalStore(ticket.subscribe, ticket.snapshot);
  if (t) return <><TicketPage key={t.token} t={t} /><Cover signOut={signOut} /></>;
  switch (phase) {
    case 'loading': return <p className="sr" role="status">Đang mở trang quản trị</p>;
    case 'failed': return <Unreachable problem={problem} />;
    case 'out': return <Login />;
    case 'switched': return <Switched />;
    case 'mfa': return <Mfa signOut={signOut} />;
    case 'in': return <Home />;
  }
}
start();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
