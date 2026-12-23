import {createClient} from './api/client.ts';
import {Drafts} from './rules/drafts.ts';
import {ticketOf, type Ticket} from './rules/route.ts';
import {Session} from './rules/session.ts';

/* Ba thứ sống suốt đời của tab: chữ đang gõ, phiên và đường gọi máy chủ. */
const channel = new BroadcastChannel('iw-staff');
export const drafts = new Drafts();
export const session: Session = new Session(() => api, drafts, {post: m => channel.postMessage(m)});
export const api = createClient({fetch: (...a) => fetch(...a), account: () => session.account, lost: (code, who) => session.lost(code, who)});

/* Liên kết trong thư: giữ mã trong bộ nhớ và xóa ngay khỏi thanh địa chỉ, để không nằm lại trong lịch sử trình duyệt hay ảnh chụp màn hình. */
let held: Ticket | null = null; const watchers = new Set<() => void>();
const hold = (t: Ticket | null) => { held = t; for (const f of watchers) f(); };
const take = () => { const t = ticketOf(location.hash); if (!t) return; history.replaceState(null, '', location.pathname); hold(t); dispatchEvent(new HashChangeEvent('hashchange')); };
export const ticket = {subscribe: (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; }, snapshot: () => held, drop: () => hold(null)};

export function start() {
  take(); addEventListener('hashchange', take);
  const root = document.documentElement;
  /* Che đồng bộ trong chính sự kiện rời tab, không đợi React vẽ lại. */
  session.subscribe(() => { root.classList.toggle('away', session.snapshot().covered); });
  /* Chủ động đăng xuất, hoặc người khác vào: không mở tiếp trang của người trước. Hết phiên rồi đúng người đó vào lại thì giữ chỗ cũ. */
  let last: string | null = null;
  session.subscribe(() => { const s = session.snapshot(), who = s.phase === 'in' ? session.account : null; if (location.hash && ((s.phase === 'out' && last && !s.ended) || (who && last && who !== last))) { history.replaceState(null, '', location.pathname); dispatchEvent(new HashChangeEvent('hashchange')); } if (who) last = who; else if (s.phase === 'out' && !s.ended) last = null; });
  channel.onmessage = e => session.heard(e.data);
  document.addEventListener('visibilitychange', () => { if (document.hidden) session.hide(); else void session.show(); });
  /* Trang được giữ trong bộ nhớ khi rời đi: che trước lúc cất, quay lại bằng Back thì hỏi máy chủ rồi mới hiện. */
  addEventListener('pagehide', () => session.hide());
  addEventListener('pageshow', e => { if (e.persisted) void session.show(); });
  addEventListener('online', () => { const s = session.snapshot(); if (!document.hidden && (s.covered || s.phase === 'failed')) void session.check(); });
  addEventListener('beforeunload', e => { if (drafts.size && session.account) e.preventDefault(); });
  if (document.hidden) session.hide();
  void session.check();
}
