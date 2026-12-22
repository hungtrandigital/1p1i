import {plain, rebase, same, type Values} from './drafts.ts';
import type {Schemas} from '../api/client.ts';
import {ApiError} from '../api/client.ts';
import {check} from './submit.ts';

export type Task = Schemas['MyAssignment']; export type Criterion = Task['criteria'][number]; type Outcome = NonNullable<Schemas['Review']['recommend']>;
/* Phiếu đang chấm, dạng phẳng: d.<tiêu chí> là điểm, r.<tiêu chí> là căn cứ. */
export const sheetOf = (t: Task): Values => ({...Object.fromEntries(t.criteria.flatMap(k => { const s = t.draft?.scores.find(x => x.criterion === k.id); return [['d.' + k.id, s?.score == null ? '' : String(s.score)], ['r.' + k.id, s?.reason ?? '']]; })), recommend: t.draft?.recommend ?? '', comment: t.draft?.comment ?? ''});
export const draftBody = (v: Values, criteria: Criterion[]) => ({scores: criteria.map(k => ({criterion: k.id, score: v['d.' + k.id] ? Number(v['d.' + k.id]) : null, reason: plain(v['r.' + k.id] ?? '')})), recommend: (v.recommend || null) as Outcome | null, comment: plain(v.comment ?? '')});
export const finalBody = (v: Values, criteria: Criterion[]) => ({scores: criteria.map(k => ({criterion: k.id, score: Number(v['d.' + k.id]), reason: plain(v['r.' + k.id] ?? '')})), recommend: v.recommend as Outcome, comment: plain(v.comment ?? '')});
export const SCORES = ['Không đáp ứng', 'Rất yếu', 'Yếu', 'Đạt', 'Tốt', 'Rất tốt'];
/* Đếm theo dạng máy chủ lưu: chữ có dấu tách rời dài gấp ba khi còn ở ô nhập. */
export const LIMIT = 5000, tooLong = (v: string) => plain(v).length > LIMIT;
/* Còn thiếu gì ở một tiêu chí; rỗng là xong. */
export function gaps(v: Values, id: string) { const e: {score?: string; reason?: string} = {}; if (!v['d.' + id]) e.score = 'Hãy chọn một mức điểm.'; const r = check({required: true, min: 10, max: LIMIT}, v['r.' + id] ?? ''); if (r) e.reason = v['r.' + id]?.trim() ? r : 'Hãy viết ngắn gọn lý do chọn mức này.'; return e; }
const whole = (v: Values, id: string) => Object.keys(gaps(v, id)).length === 0;
/* Bước tính từ dữ liệu nên đăng nhập lại ở máy khác vẫn vào đúng chỗ đang làm dở. */
export const resume = (v: Values, criteria: Criterion[]): string => { const i = criteria.findIndex(k => !whole(v, k.id)), begun = Object.values(v).some(x => x.trim()); return !begun ? 'read' : i >= 0 ? String(i + 1) : v.recommend ? 'check' : 'result'; };
export const unfinished = (v: Values, criteria: Criterion[]) => [...criteria.flatMap((k, i) => whole(v, k.id) ? [] : [{step: String(i + 1), label: k.name}]), ...(v.recommend && !tooLong(v.comment ?? '') ? [] : [{step: 'result', label: 'Ý kiến chung'}])];
export const total = (v: Values, criteria: Criterion[]) => { const w = criteria.reduce((n, k) => n + k.weight, 0); return w ? criteria.reduce((n, k) => n + Number(v['d.' + k.id] || 0) * k.weight, 0) / w * 20 : 0; };

type Io = {save(version: number, values: Values): Promise<Task>; load(): Promise<Task>; keep(values: Values | null, base: Values): void;
  /* Bản vừa nhận từ máy chủ, để cả trang cùng dùng. */
  got(task: Task): void;
  /* Máy chủ từ chối vì việc này đã khác đi (thu hồi, sang bước khác): trang phải tải lại. */
  refused(): Promise<unknown>};
/* theirs: ô mà máy khác lưu một nội dung khác, chờ người dùng chọn. Chưa chọn thì không lưu, để không đè chữ của bên nào. */
export type SheetState = {values: Values; status: 'saved' | 'dirty' | 'saving' | 'failed' | 'clash'; note: string; problem: string; theirs: Values};
const LOST = ['unauthenticated', 'account_suspended', 'account_changed', 'mfa_required'], isOpen = (t: Task) => !t.review && t.live && t.state === 'accepted';
/* Gốc giả cho ô đang chờ chọn: khác mọi chữ gõ được, nên mở lại trang thì ô đó vẫn là xung đột. Phải còn nguyên sau plain(), nếu không nó giống một ô trống. */
const UNDECIDED = '\u0001đang chờ chọn';
const pick = (v: Values, keys: string[]): Values => Object.fromEntries(keys.map(k => [k, v[k] ?? '']));
/* Giữ phiếu đang chấm và tự lưu lên máy chủ. Mỗi lần chỉ một yêu cầu; gõ tiếp trong lúc lưu thì lưu thêm lần nữa. */
export class Sheet {
  #io: Io; #base: Values; #version: number; #state: SheetState; #running: Promise<boolean> | null = null; /* Các lần lưu chưa rõ máy chủ đã nhận chưa. */ #sent: Values[] = []; #closed = false; #listeners = new Set<() => void>();
  /* `kept`: chữ chưa lưu được từ lần trước, ví dụ hết phiên khi đang gõ. */
  constructor(task: Task, io: Io, kept: {values: Values; base: Values} | null = null) {
    this.#io = io; this.#base = sheetOf(task); this.#version = task.version; const r = kept && rebase(kept, this.#base), values = r?.values ?? this.#base, theirs = pick(this.#base, r?.clash ?? []);
    this.#state = {values, status: Object.keys(theirs).length ? 'clash' : same(values, this.#base) ? 'saved' : 'dirty', note: '', problem: '', theirs};
  }
  subscribe = (f: () => void) => { this.#listeners.add(f); return () => { this.#listeners.delete(f); }; };
  snapshot = () => this.#state;
  get version() { return this.#version; }
  /* Còn việc dở: đang lưu, chưa lưu, hoặc chờ chọn. */
  get active() { return !this.#closed && (!!this.#running || this.dirty || Object.keys(this.#state.theirs).length > 0); }
  get dirty() { return !same(this.#state.values, this.#base); }
  get #rest(): SheetState['status'] { return Object.keys(this.#state.theirs).length ? 'clash' : this.#running ? 'saving' : this.dirty ? 'dirty' : 'saved'; }
  #set(x: Partial<SheetState>) { this.#state = {...this.#state, ...x}; this.#io.keep(this.dirty ? this.#state.values : null, {...this.#base, ...Object.fromEntries(Object.keys(this.#state.theirs).map(k => [k, UNDECIDED]))}); for (const f of this.#listeners) f(); }
  change(name: string, value: string) { this.#set({values: {...this.#state.values, [name]: value}, note: ''}); this.#set({status: this.#rest}); }
  choose(name: string, mine: boolean) { const {[name]: other = '', ...theirs} = this.#state.theirs; this.#set({theirs, note: '', ...(!mine && {values: {...this.#state.values, [name]: other}})}); this.#set({status: this.#rest}); }
  /* Bản mới từ máy chủ: phiếu có thể đã được chấm tiếp, hoặc nộp rồi, ở máy khác. */
  adopt(task: Task) {
    if (this.#closed || task.version < this.#version) return;
    if (!isOpen(task)) { this.#closed = true; this.#io.got(task); return; }
    const fresh = sheetOf(task), base = {...this.#base};
    /* Chính bản mình vừa lưu quay lại qua trang: không có gì mới. */
    if (task.version === this.#version && same(fresh, base)) return;
    /* Lần lưu bị mất câu trả lời nhưng máy chủ đã nhận: đó là chữ của chính mình, không phải của máy khác. */
    for (const k of Object.keys(fresh)) if (this.#sent.some(x => plain(x[k] ?? '') === plain(fresh[k]!))) base[k] = fresh[k]!;
    const r = rebase({values: this.#state.values, base}, fresh), waiting = [...new Set([...Object.keys(this.#state.theirs), ...r.clash])].filter(k => plain(r.values[k] ?? '') !== plain(fresh[k] ?? ''));
    this.#base = fresh; this.#version = task.version; this.#set({values: r.values, theirs: pick(fresh, waiting), ...(r.taken.length && {note: 'Phiếu vừa được cập nhật từ máy khác.'})}); this.#set({status: this.#rest});
  }
  flush(): Promise<boolean> { return this.#running ??= this.#flush().finally(() => { this.#running = null; /* Bản mới có thể tới đúng lúc lượt lưu đang đóng lại; đừng để kẹt ở “Đang lưu”. */ if (this.#state.status === 'saving') this.#set({status: this.#rest}); }); }
  async #flush() {
    let conflicts = 0; const stuck = (problem = '') => { this.#set({status: 'failed', problem}); return false; };
    while (this.dirty || Object.keys(this.#state.theirs).length) {
      if (this.#closed) return false;
      if (Object.keys(this.#state.theirs).length) { this.#set({status: 'clash'}); return false; }
      const sent = this.#state.values; if (Object.values(sent).some(tooLong)) return stuck('Có câu dài quá ' + LIMIT + ' ký tự.'); this.#set({status: 'saving'});
      try { const t = (this.#sent.push(sent), await this.#io.save(this.#version, sent)); this.#sent = []; /* Chữ gõ thêm trong lúc chờ vẫn nằm trong values. */ const now = this.#state.values; let fixed: Values = {};
        /* Ô không gõ thêm mà máy chủ lưu khác đi thì theo bản đã lưu, nếu không sẽ lưu lặp mãi. Chỉ làm khi đây là câu trả lời mới nhất: nếu bản của máy khác đã tới trước thì #base là chữ của máy đó, không phải của lần lưu này. */
        if (t.version >= this.#version) { this.#base = sheetOf(t); this.#version = t.version; fixed = pick(this.#base, Object.keys(this.#base).filter(k => now[k] === sent[k] && plain(now[k] ?? '') !== plain(this.#base[k]!))); }
        this.#set({values: {...now, ...fixed}}); /* Câu trả lời cũ mà đẩy ra trang thì trang lùi về bản cũ, và lần mở sau mất bảng chọn. */ if (t.version >= this.#version) this.#io.got(t); }
      catch (e) {
        if (!(e instanceof ApiError)) return stuck();
        if (LOST.includes(e.code)) return stuck();
        /* Câu trả lời lần trước bị mất cũng cho ra xung đột: đọc lại thì thấy đúng chữ của mình và lưu tiếp. */
        if (e.code === 'version_conflict' && conflicts++ < 3) { try { this.adopt(await this.#io.load()); continue; } catch { return stuck(); } }
        if (['offline', 'unavailable'].includes(e.code)) return stuck();
        stuck(e.message); if (['not_found', 'forbidden', 'own_case', 'state_conflict'].includes(e.code)) await this.#io.refused(); return false;
      }
    }
    if (this.#closed) return false; this.#set({status: 'saved', problem: ''}); return true;
  }
}
