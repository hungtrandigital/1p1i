/* Chữ đang gõ, giữ trong bộ nhớ của tab. Không ghi vào localStorage vì máy có thể dùng chung.
   Nhờ nằm ngoài các ô nhập, chữ còn nguyên khi mất mạng, khi hết phiên và khi mục bị người khác thay đổi. */
export type Values = Record<string, string>;
/* Lần gửi chưa rõ kết quả: gửi lại phải y nguyên khóa, nội dung và version. */
/* Bản mà người dùng đang nhìn khi gửi. Phân công chuyên gia còn kèm version của vòng thẩm định. */
/* basis: mã của thứ người dùng đang đọc khi điền, ví dụ biên bản hay các phiếu; máy chủ từ chối nếu khác thứ nó đang giữ. */
export type Seen = {version: number | null; round?: number | null; basis?: string[]};
export type Pending = {key: string; values: Values; at: Seen};
export type Draft = {
  /* Bản ghi chứa ô nhập, để hồ sơ biết chữ nào là của mình. */
  scope: string; action: string; title: string; dialog: boolean; labels: Record<string, string>;
  values: Values;
  /* Giá trị và version của bản đang hiện lúc bắt đầu gõ, để biết ô nào người dùng đã sửa. */
  base: Values; at: Seen; pending: Pending | null;
  /* Lời giải thích cho người đang gõ, nằm ở đây để không mất khi biểu mẫu vẽ lại. */
  note?: string;
  /* Giá trị của Command.seen lúc bắt đầu gõ. */
  seen?: string | null;
};
export class Drafts {
  #all = new Map<string, Draft>(); #owner: string | null = null; #listeners = new Set<() => void>(); #count = 0;
  /* Người khác đăng nhập trên cùng tab thì không được thấy chữ của người trước. */
  own(account: string) { if (this.#owner !== account) this.clear(); this.#owner = account; }
  /* Phiếu đang mở, để rời trang rồi quay lại vẫn là đúng phiếu đó cùng lần lưu đang chạy. Bỏ cùng lúc với chữ đang gõ khi đổi người. */
  readonly desk = new Map<string, unknown>();
  get(key: string) { return this.#all.get(key); }
  set(key: string, draft: Draft) { this.#all.set(key, draft); this.#changed(); }
  drop(key: string) { if (this.#all.delete(key)) this.#changed(); }
  clear() { this.#owner = null; this.desk.clear(); if (this.#all.size) { this.#all.clear(); this.#changed(); } }
  get size() { return this.#all.size; }
  of(scope: string) { return [...this.#all].filter(([, d]) => d.scope === scope); }
  subscribe = (f: () => void) => { this.#listeners.add(f); return () => { this.#listeners.delete(f); }; };
  snapshot = () => this.#count;
  #changed() { this.#count++; for (const f of this.#listeners) f(); }
}
/* Làm sạch ngay trong ô nhập mà con trỏ không nhảy về cuối. */
export function tidy(el: {value: string; selectionStart: number | null; setSelectionRange(a: number, b: number): void}, clean: (v: string) => string) {
  const raw = el.value, v = clean(raw); if (v === raw) return v;
  const at = el.selectionStart === null ? null : clean(raw.slice(0, el.selectionStart)).length; el.value = v; if (at !== null) el.setSelectionRange(at, at); return v;
}
/* Ký tự ép chiều làm chữ hiện ra khác với chữ được lưu, nên bỏ ngay khi nhập hay dán. */
export const straight = (v: string) => v.replace(/[\u202a-\u202e\u2066-\u2069]/g, '');
/* Đoạn văn đúng như máy chủ sẽ lưu: dạng NFC, không có ký tự ép chiều chữ, NUL hay nửa cặp thay thế. So sánh cũng dùng dạng này, để bản đọc lại không bị coi là nội dung khác. */
export const plain = (v: string) => v.replace(/[\u0000\p{Cs}\u202a-\u202e\u2066-\u2069]/gu, '').normalize('NFC').trim();
const trimmed = (v: Values) => JSON.stringify(Object.entries(v).map(([k, x]) => [k, plain(x)]).filter(([, x]) => x).sort(([a], [b]) => a! < b! ? -1 : 1));
export const same = (a: Values, b: Values) => trimmed(a) === trimmed(b);
const text = (v: Values, k: string) => plain(v[k] ?? '');
/* Gộp phần đang gõ vào bản vừa tải. Ô người dùng chưa đụng tới thì theo bản mới, để không ghi đè việc của người khác mà không hay.
   taken: ô vừa đổi theo bản mới. clash: ô cả hai cùng sửa, giữ chữ của người đang gõ nhưng phải báo. */
export function rebase(d: Pick<Draft, 'values' | 'base'>, fresh: Values) {
  const values: Values = {}, taken: string[] = [], clash: string[] = [];
  for (const k of new Set([...Object.keys(d.base), ...Object.keys(fresh), ...Object.keys(d.values)])) {
    const moved = text(fresh, k) !== text(d.base, k), touched = text(d.values, k) !== text(d.base, k);
    values[k] = (touched ? d.values[k] : fresh[k]) ?? '';
    if (moved && !touched) taken.push(k); else if (moved && text(d.values, k) !== text(fresh, k)) clash.push(k);
  }
  return {values, base: {...fresh}, taken, clash};
}
/* Chữ mà thao tác của nó không còn làm được, ví dụ biên bản đang gõ thì hồ sơ bị trả lại. */
export const orphans = (list: [string, Draft][], actions: readonly string[]) => list.filter(([, d]) => !actions.includes(d.action));
export const draftText = (d: Draft) => Object.entries(d.values).filter(([k, v]) => d.labels[k] && v.trim()).map(([k, v]) => (Object.keys(d.labels).length > 1 ? d.labels[k] + ': ' : '') + v.trim()).join('\n\n');
