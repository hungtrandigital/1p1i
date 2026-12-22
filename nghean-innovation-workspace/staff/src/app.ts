import {createClient} from './api/client.ts';
import {Drafts} from './rules/drafts.ts';
import {Session} from './rules/session.ts';

/* Ba thứ sống suốt đời của tab: chữ đang gõ, phiên và đường gọi máy chủ. */
const channel = new BroadcastChannel('iw-staff');
export const drafts = new Drafts();
export const session: Session = new Session(() => api, drafts, {post: m => channel.postMessage(m)});
export const api = createClient({fetch: (...a) => fetch(...a), account: () => session.account, lost: (code, who) => session.lost(code, who)});

export function start() {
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
