import type {ApiError, Client, ErrorCode, Schemas} from '../api/client.ts';
import type {Drafts} from './drafts.ts';

export type Me = Schemas['StaffMe'];
/* out: màn đăng nhập. switched: trình duyệt đã sang tài khoản khác. failed: chưa hỏi được máy chủ khi mở trang. */
export type Phase = 'loading' | 'failed' | 'out' | 'mfa' | 'in' | 'switched';
export type State = {
  phase: Phase; me: Me | null;
  /* Hết phiên giữa chừng, khác với chủ động đăng xuất. */
  ended: boolean;
  /* Nội dung đang bị che: tab ở nền, hoặc quay lại mà chưa kiểm tra được phiên. */
  covered: boolean; problem: string | null;
  /* Tăng mỗi lần quay lại trang, để các màn hình lấy lại số liệu. */
  seen: number;
};
type Tabs = {post(message: 'in' | 'out'): void};
const isError = (e: unknown): e is ApiError => e instanceof Error && 'code' in e;

/* Một nơi quyết định trang đang hiện gì theo phiên đăng nhập. Không đụng tới DOM để test được. */
export class Session {
  #state: State = {phase: 'loading', me: null, ended: false, covered: false, problem: null, seen: 0};
  #listeners = new Set<() => void>(); #checking: Promise<void> | null = null; #turn = 0; #hidden = false;
  readonly #api: () => Client; readonly #drafts: Drafts; readonly #tabs: Tabs;
  constructor(api: () => Client, drafts: Drafts, tabs: Tabs) { this.#api = api; this.#drafts = drafts; this.#tabs = tabs; }
  subscribe = (f: () => void) => { this.#listeners.add(f); return () => { this.#listeners.delete(f); }; };
  snapshot = () => this.#state;
  get account() { return this.#state.me?.id ?? null; }
  #set(x: Partial<State>) { this.#state = {...this.#state, ...x}; for (const f of this.#listeners) f(); }

  #enter(me: Me) { this.#drafts.own(me.id); /* Câu trả lời có thể tới khi tab đã ra nền. */ this.#set({phase: me.mfa === 'ok' ? 'in' : 'mfa', me, ended: false, problem: null, covered: this.#hidden && me.mfa === 'ok'}); }
  /* Bỏ mọi dữ liệu đang hiện. Chữ đang gõ vẫn nằm trong Drafts, chỉ trả lại khi đúng người này đăng nhập lại. */
  #leave(phase: 'out' | 'switched', ended: boolean, problem: string | null = null) { this.#turn++; this.#set({phase, me: null, ended, covered: false, problem}); }

  /* Hỏi lại máy chủ xem phiên còn không. Gọi khi mở trang, khi quay lại tab, khi có mạng lại. */
  check(): Promise<void> { if (this.#checking) return this.#checking; const mine: Promise<void> = this.#checking = this.#check().finally(() => { if (this.#checking === mine) this.#checking = null; }); return mine; }
  async #check() {
    const turn = this.#turn, known = this.account; this.#set({problem: null});
    try {
      const me = await this.#api().open.get('/me'); if (turn !== this.#turn) return;
      if (known && me.id !== known) return this.#leave('switched', false);
      this.#enter(me); this.#set({seen: this.#state.seen + 1});
    } catch (e) {
      if (turn !== this.#turn) return;
      if (isError(e) && e.code === 'unauthenticated') return this.#leave('out', this.#state.ended || !!known);
      if (isError(e) && e.code === 'account_suspended') return this.#leave('out', false, e.message);
      const problem = isError(e) ? e.message : 'Có lỗi ngoài dự kiến.';
      if (known) this.#set({problem}); else if (this.#state.phase !== 'out') this.#set({phase: 'failed', problem});
    }
  }
  /* Một yêu cầu bất kỳ cho biết phiên không còn đúng. */
  lost(code: ErrorCode, who: string | null) {
    if (!who || who !== this.account) return;
    if (code === 'unauthenticated') this.#leave('out', true); else if (code === 'account_suspended') this.#leave('out', false, 'Tài khoản này đang bị khóa. Hãy liên hệ ban tổ chức.'); else if (code === 'account_changed') this.#leave('switched', false); else void this.check();
  }
  async signIn(login: string, password: string) { const me = await this.#api().open.post('/auth/login', {body: {login, password}}); this.#turn++; this.#enter(me); this.#tabs.post('in'); }
  async confirm(code: string) { const me = await this.#api().post('/auth/mfa', {body: {code}}); if (me.id === this.account) { this.#turn++; this.#enter(me); this.#tabs.post('in'); } }
  /* Chỉ rời trang khi máy chủ đã kết thúc phiên; lỗi thì ném ra để nơi gọi báo. */
  async signOut() {
    const who = this.account;
    try { await this.#api().post('/auth/logout'); } catch (e) { if (!isError(e) || !['unauthenticated', 'account_suspended'].includes(e.code)) throw e; }
    if (who !== this.account && this.account) return;
    this.#drafts.clear(); this.#leave('out', false); this.#tabs.post('out');
  }
  /* Tab khác vừa đăng xuất hoặc đăng nhập. */
  heard(message: unknown) {
    if (message === 'out' && this.#state.me) this.#leave('out', this.#drafts.size > 0);
    if (message === 'in' && !this.#hidden && this.#state.phase !== 'in') void this.check();
  }
  /* Che ngay khi rời tab: ảnh xem trước của trình duyệt và người đi ngang không thấy hồ sơ. */
  hide() { this.#hidden = true; if (this.#state.phase === 'in') this.#set({covered: true}); }
  /* Bỏ câu hỏi gửi từ trước khi rời tab: nó không nói gì về phiên lúc này. */
  show() {
    this.#hidden = false; if (this.#state.phase === 'switched') return Promise.resolve();
    if (this.#state.phase === 'in') this.#set({covered: true});
    this.#turn++; this.#checking = null; return this.check();
  }
}
