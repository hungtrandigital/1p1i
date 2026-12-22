import {rebase, same, type Values} from './drafts.ts';
import type {Schemas} from '../api/client.ts';
import {ApiError} from '../api/client.ts';
import {check} from './submit.ts';

export type Task = Schemas['MyAssignment']; export type Criterion = Task['criteria'][number]; type Outcome = NonNullable<Schemas['Review']['recommend']>;
/* Phiếu đang chấm, dạng phẳng: d.<tiêu chí> là điểm, r.<tiêu chí> là căn cứ. */
export const sheetOf = (t: Task): Values => ({...Object.fromEntries(t.criteria.flatMap(k => { const s = t.draft?.scores.find(x => x.criterion === k.id); return [['d.' + k.id, s?.score == null ? '' : String(s.score)], ['r.' + k.id, s?.reason ?? '']]; })), recommend: t.draft?.recommend ?? '', comment: t.draft?.comment ?? ''});
export const draftBody = (v: Values, criteria: Criterion[]) => ({scores: criteria.map(k => ({criterion: k.id, score: v['d.' + k.id] ? Number(v['d.' + k.id]) : null, reason: (v['r.' + k.id] ?? '').trim()})), recommend: (v.recommend || null) as Outcome | null, comment: (v.comment ?? '').trim()});
export const finalBody = (v: Values, criteria: Criterion[]) => ({scores: criteria.map(k => ({criterion: k.id, score: Number(v['d.' + k.id]), reason: (v['r.' + k.id] ?? '').trim()})), recommend: v.recommend as Outcome, comment: (v.comment ?? '').trim()});
export const SCORES = ['Không đáp ứng', 'Rất yếu', 'Yếu', 'Đạt', 'Tốt', 'Rất tốt'];
/* Còn thiếu gì ở một tiêu chí; rỗng là xong. */
export function gaps(v: Values, id: string) { const e: {score?: string; reason?: string} = {}; if (!v['d.' + id]) e.score = 'Hãy chọn một mức điểm.'; const r = check({required: true, min: 10}, v['r.' + id] ?? ''); if (r) e.reason = v['r.' + id]?.trim() ? r : 'Hãy viết ngắn gọn vì sao bạn chọn mức này.'; return e; }
const whole = (v: Values, id: string) => Object.keys(gaps(v, id)).length === 0;
/* Bước tính từ dữ liệu nên đăng nhập lại ở máy khác vẫn vào đúng chỗ đang làm dở. */
export const resume = (v: Values, criteria: Criterion[]): string => { const i = criteria.findIndex(k => !whole(v, k.id)), begun = Object.values(v).some(x => x.trim()); return !begun ? 'read' : i >= 0 ? String(i + 1) : v.recommend ? 'check' : 'result'; };
export const unfinished = (v: Values, criteria: Criterion[]) => [...criteria.flatMap((k, i) => whole(v, k.id) ? [] : [{step: String(i + 1), label: k.name}]), ...(v.recommend ? [] : [{step: 'result', label: 'Ý kiến chung'}])];
export const total = (v: Values, criteria: Criterion[]) => { const w = criteria.reduce((n, k) => n + k.weight, 0); return w ? criteria.reduce((n, k) => n + Number(v['d.' + k.id] || 0) * k.weight, 0) / w * 20 : 0; };

type Io = {save(version: number, values: Values): Promise<Task>; load(): Promise<Task>; keep(values: Values | null, base: Values): void};
export type SheetState = {values: Values; status: 'saved' | 'dirty' | 'saving' | 'failed'; note: string};
/* Giữ phiếu đang chấm và tự lưu lên máy chủ. Mỗi lần chỉ một yêu cầu; gõ tiếp trong lúc lưu thì lưu thêm lần nữa. */
export class Sheet {
  #io: Io; #base: Values; #version: number; #state: SheetState; #running: Promise<boolean> | null = null; #listeners = new Set<() => void>();
  /* `kept`: chữ chưa lưu được từ lần trước, ví dụ hết phiên khi đang gõ. */
  constructor(task: Task, io: Io, kept: {values: Values; base: Values} | null = null) {
    this.#io = io; this.#base = sheetOf(task); this.#version = task.version; const r = kept && rebase(kept, this.#base);
    this.#state = {values: r?.values ?? this.#base, status: r && !same(r.values, this.#base) ? 'dirty' : 'saved', note: ''};
  }
  subscribe = (f: () => void) => { this.#listeners.add(f); return () => { this.#listeners.delete(f); }; };
  snapshot = () => this.#state;
  get version() { return this.#version; }
  get dirty() { return !same(this.#state.values, this.#base); }
  #set(x: Partial<SheetState>) { this.#state = {...this.#state, ...x}; this.#io.keep(this.dirty ? this.#state.values : null, this.#base); for (const f of this.#listeners) f(); }
  change(name: string, value: string) { this.#set({values: {...this.#state.values, [name]: value}, status: this.#running ? 'saving' : 'dirty', note: ''}); }
  /* Bản mới từ máy chủ: phiếu có thể đã được chấm tiếp ở máy khác. */
  adopt(task: Task) {
    if (task.version < this.#version) return; const fresh = sheetOf(task), r = rebase({values: this.#state.values, base: this.#base}, fresh); this.#base = fresh; this.#version = task.version;
    this.#set({values: r.values, ...(!this.#running && {status: same(r.values, fresh) ? 'saved' : 'dirty'}), ...(r.clash.length && {note: 'Phiếu này vừa được sửa ở nơi khác. Đang giữ phần bạn nhập trên máy này.'})});
  }
  flush(): Promise<boolean> { return this.#running ??= this.#flush().finally(() => { this.#running = null; }); }
  async #flush() {
    let conflicts = 0;
    while (this.dirty) {
      const sent = this.#state.values; this.#set({status: 'saving'});
      try { const t = await this.#io.save(this.#version, sent); this.#base = sheetOf(t); this.#version = t.version; /* Chữ gõ thêm trong lúc chờ vẫn nằm trong values. */ this.#set({}); }
      catch (e) {
        /* Câu trả lời lần trước bị mất cũng cho ra xung đột: đọc lại thì thấy đúng chữ của mình và lưu tiếp. */
        if (e instanceof ApiError && e.code === 'version_conflict' && conflicts++ < 3) { try { this.adopt(await this.#io.load()); continue; } catch { /* rơi xuống báo chưa lưu */ } }
        this.#set({status: 'failed'}); return false;
      }
    }
    this.#set({status: 'saved'}); return true;
  }
}
