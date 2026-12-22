/* Chữ đang gõ, giữ trong bộ nhớ của tab. Không ghi vào localStorage vì máy có thể dùng chung.
   Nhờ nằm ngoài các ô nhập, chữ còn nguyên khi mất mạng, khi hết phiên và khi mục bị người khác thay đổi. */
export type Values = Record<string, string>;
/* Lần gửi chưa rõ kết quả: gửi lại phải y nguyên khóa, nội dung và version. */
export type Pending = {key: string; values: Values; version: number | null};
export type Draft = {
  /* Bản ghi chứa ô nhập, để hồ sơ biết chữ nào là của mình. */
  scope: string; action: string; title: string; dialog: boolean; labels: Record<string, string>;
  values: Values;
  /* Version lúc bắt đầu gõ. */
  version: number | null; pending: Pending | null;
};
export class Drafts {
  #all = new Map<string, Draft>(); #owner: string | null = null; #listeners = new Set<() => void>(); #count = 0;
  /* Người khác đăng nhập trên cùng tab thì không được thấy chữ của người trước. */
  own(account: string) { if (this.#owner !== account) this.clear(); this.#owner = account; }
  get(key: string) { return this.#all.get(key); }
  set(key: string, draft: Draft) { this.#all.set(key, draft); this.#changed(); }
  drop(key: string) { if (this.#all.delete(key)) this.#changed(); }
  clear() { this.#owner = null; if (this.#all.size) { this.#all.clear(); this.#changed(); } }
  get size() { return this.#all.size; }
  of(scope: string) { return [...this.#all].filter(([, d]) => d.scope === scope); }
  subscribe = (f: () => void) => { this.#listeners.add(f); return () => { this.#listeners.delete(f); }; };
  snapshot = () => this.#count;
  #changed() { this.#count++; for (const f of this.#listeners) f(); }
}
const trimmed = (v: Values) => JSON.stringify(Object.entries(v).map(([k, x]) => [k, x.trim()]).filter(([, x]) => x).sort(([a], [b]) => a! < b! ? -1 : 1));
export const same = (a: Values, b: Values) => trimmed(a) === trimmed(b);
/* Chữ mà thao tác của nó không còn làm được, ví dụ biên bản đang gõ thì hồ sơ bị trả lại. */
export const orphans = (list: [string, Draft][], actions: readonly string[]) => list.filter(([, d]) => !actions.includes(d.action));
export const draftText = (d: Draft) => Object.entries(d.values).filter(([k, v]) => d.labels[k] && v.trim()).map(([k, v]) => (Object.keys(d.labels).length > 1 ? d.labels[k] + ': ' : '') + v.trim()).join('\n\n');
