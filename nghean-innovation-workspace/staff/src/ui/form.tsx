import {useEffect, useId, useRef, useState, type FormEvent, type ReactNode} from 'react';
import type {ApiError} from '../api/client.ts';
import {drafts, session} from '../app.ts';
import {FIELD_LABELS} from '../rules/cases.ts';
import {plain, straight, tidy, draftText, orphans, rebase, same, type Pending, type Seen, type Values} from '../rules/drafts.ts';
import {check, explain, oneLine, prepare, signOn, unsure, visible, type Rule} from '../rules/submit.ts';
import {Dialog, settle, toast} from './bits.tsx';
import {asError, useDrafts} from './hooks.ts';

export type Option = {value: string; label: string; note?: ReactNode};
export type Field = {name: string; label: string; kind?: 'text' | 'area' | 'number' | 'date' | 'email' | 'select' | 'checks' | 'agree'; options?: Option[]; blank?: string; hint?: string; rule?: Rule; empty?: string; optional?: boolean};
type Sent = {version: number; round: number | null; basis: string[]; key: string; file: File | null;
  /* Bị ngắt khi người dùng hủy, hoặc khi tab không còn là của người đã bấm gửi. Lệnh nhiều bước phải kiểm trước mỗi bước, vì bước sau gửi bằng tài khoản đang mở lúc đó. */
  signal: AbortSignal;
  /* Bước đang chạy (tải tệp lên) có cho người dùng hủy không. */
  stoppable(on: boolean): void};
export type Command<T> = {
  /* Chữ đang gõ được nhớ theo id; scope là bản ghi chứa ô nhập. */
  id: string; scope: string; action: string; title: string; submit: string;
  version?: number; round?: number | null; /* Mã của thứ đang hiện mà lệnh này dựa vào. */ basis?: string[]; fields?: Field[]; initial?: Values; note?: ReactNode;
  /* Thứ biểu mẫu cần còn chưa tải được: chưa cho gửi. */
  blocked?: boolean;
  file?: {label: string; accept: string; hint: string};
  send(values: Values, sent: Sent): Promise<T>;
  /* Chạy xong trước khi biểu mẫu mở lại, để không bấm tiếp trên dữ liệu cũ. `here`: biểu mẫu còn trên màn hình. */
  done(result: T, here: boolean): Promise<unknown> | void;
  /* Lấy bản mới sau khi máy chủ báo bản đang xem đã cũ. */
  stale?(): Promise<boolean>; staleNote?: string; said?: string;
  /* Nói thêm khi chưa rõ lệnh đã chạy hay chưa. */
  unsureNote?: string;
  /* Điều nằm ngoài các ô nhập nhưng phải báo nếu đã đổi, ví dụ hạn hiện tại khi đang gia hạn. */
  seen?: {value: string | null; note: string};
};
const STALE = ['version_conflict', 'state_conflict', 'not_found', 'idempotency_mismatch'];

export function CommandForm<T>({command: c, tone = 'primary', dialog = false, pairs = false, cancel, busy, children}: {command: Command<T>; pairs?: boolean; tone?: 'primary' | 'secondary' | 'quiet'; dialog?: boolean; cancel?(): void; busy?(on: boolean, stop?: (() => void) | null): void; children?: ReactNode}) {
  const fields = c.fields ?? [], initial = c.initial ?? {}, uid = useId(), form = useRef<HTMLFormElement>(null), loose = useRef<Pending | null>(null), picker = useRef<HTMLInputElement>(null);
  useDrafts(); const draft = drafts.get(c.id), values = draft?.values ?? initial, at: Seen = {version: c.version ?? null, round: c.round ?? null, basis: c.basis}, here = useRef(false), latest = useRef(c), aim = useRef<string | null>(null); latest.current = c;
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const [errors, setErrors] = useState<Record<string, string>>({}), [saving, setSaving] = useState(false);
  /* Đang gửi thì biểu mẫu bị khóa, nên chỉ đặt con trỏ khi đã mở lại. */
  useEffect(() => { if (!saving && aim.current) { form.current?.querySelector<HTMLElement>(aim.current)?.focus(); aim.current = null; } }, [saving]);
  const named = (keys: string[]) => keys.map(k => fields.find(f => f.name === k)?.label).filter(Boolean).join(', ');
  useEffect(() => {
    const d = drafts.get(c.id); if (!d || saving) return;
    /* Thứ đang được ký vừa đổi, hoặc giờ mới tải được: dấu xác nhận cũ không còn đúng. Bỏ dấu và nói rõ, chữ đã gõ thì giữ.
       So cả version: danh sách phiếu mới có thể tới trước version mới của vòng, nên chỉ so căn cứ thì giữ lại version cũ. */
    /* Lần gửi chưa rõ kết quả cũng bỏ khi version đã đổi: nếu nó đã chạy thì lệnh này không còn hiện, hoặc biên bản đó đã bị trả lại; nếu chưa thì máy chủ chắc chắn từ chối. */
    if (c.basis?.length && (d.at.version !== at.version || (!d.pending && d.at.basis?.join() !== c.basis.join()))) {
      const signs = fields.filter(f => f.kind === 'agree' && d.values[f.name]), had = !!d.at.basis?.length;
      drafts.set(c.id, {...d, at, pending: null, note: signs.length ? [c.staleNote, 'Hãy đánh dấu xác nhận lại.'].filter(Boolean).join(' ') : (d.pending ? undefined : d.note) ?? (had ? c.staleNote : undefined), values: {...d.values, ...Object.fromEntries(signs.map(f => [f.name, '']))}}); return;
    }
    if (d.pending) return;
    /* Lựa chọn không còn trong danh sách thì không bỏ chọn được, nên phải tự bỏ và nói rõ. */
    for (const f of fields) if (f.kind === 'checks' && f.options) {
      const on = (d.values[f.name] ?? '').split(',').filter(Boolean), left = on.filter(v => f.options!.some(o => o.value === v));
      if (left.length < on.length) { drafts.set(c.id, {...d, values: {...d.values, [f.name]: left.join()}, note: [d.note, 'Một lựa chọn không còn trong danh sách nên đã được bỏ.'].filter(Boolean).join(' ')}); return; }
    }
  });
  /* Giá trị người khác vừa lưu, viết như trên trang. */
  const theirs = (list: Field[], key: string, value = '') => { const f = list.find(x => x.name === key), name = (v: string) => f?.options?.find(o => o.value === v)?.label ?? v, shown = !value ? f?.blank ?? 'để trống' : f?.kind === 'checks' ? value.split(',').map(name).join(', ') : name(value); return f && f.kind !== 'agree' ? `${f.label} thành “${shown.length > 300 ? shown.slice(0, 300) + '…' : shown}”` : ''; };
  const store = (v: Values, pending: Pending | null, note?: string) => drafts.set(c.id, {note, scope: c.scope, action: c.action, title: c.title, dialog, labels: Object.fromEntries(fields.filter(f => f.kind !== 'checks' && f.kind !== 'agree' && f.kind !== 'select').map(f => [f.name, f.label])), values: v, base: drafts.get(c.id)?.base ?? initial, at: drafts.get(c.id)?.at ?? at, seen: drafts.get(c.id) ? drafts.get(c.id)!.seen : c.seen?.value, pending});
  const change = (name: string, value: string) => {
    const v = {...values, [name]: value}, d = drafts.get(c.id); setErrors(({[name]: _, ...rest}) => rest);
    if (same(v, initial) && !d?.pending && !d?.note) drafts.drop(c.id); else store(v, d?.pending ?? null, d?.note);
  };
  async function submit(e: FormEvent) {
    e.preventDefault(); if (saving || c.blocked) return; const who = session.account;
    const clean = {...values}; for (const f of fields) if (clean[f.name]) clean[f.name] = ['text', 'email', 'number'].includes(f.kind ?? 'text') ? visible(clean[f.name]!) : plain(clean[f.name]!);
    const bad: Record<string, string> = {}; for (const f of fields) { const m = check(f.rule ?? {}, clean[f.name] ?? ''); if (m) bad[f.name] = f.kind === 'select' ? 'Hãy chọn một mục.' : f.kind === 'agree' ? 'Cần xác nhận mục này.' : f.kind === 'checks' ? 'Hãy chọn ít nhất một mục.' : m; }
    const file = picker.current?.files?.[0] ?? null; if (c.file && !file) bad.file = 'Hãy chọn tệp.'; else if (file && file.size > 20 * 1024 * 1024) bad.file = 'Tệp vượt quá 20 MB.';
    setErrors(bad); if (draft?.note) drafts.set(c.id, {...draft, note: undefined});
    if (Object.keys(bad).length) { form.current?.querySelector<HTMLElement>(Object.keys(bad).map(n => `[name="${n}"]`).join())?.focus(); return; }
    /* Tệp là một phần của lần gửi: đổi tệp thì phải là khóa mới. */
    const d = drafts.get(c.id), sent = prepare(d?.pending ?? loose.current, file ? {...values, '#file': [file.name, file.size, file.lastModified].join()} : values, signOn(d?.at, at), () => crypto.randomUUID());
    if (fields.length) store(values, sent); else loose.current = sent;
    setSaving(true); busy?.(true);
    const stop = new AbortController(), off = session.subscribe(() => { if (session.account !== who) stop.abort(); });
    try {
      const result = await c.send(trimmed(clean), {version: sent.at.version ?? 0, round: sent.at.round ?? null, basis: sent.at.basis ?? [], key: sent.key, file, signal: stop.signal, stoppable: on => busy?.(true, on ? () => stop.abort() : null)});
      /* Trong lúc chờ, tab đã sang người khác: chữ của họ không được đụng tới. */
      if (session.account !== who) return;
      loose.current = null; drafts.drop(c.id); if (c.said !== '') toast(c.said ?? 'Đã lưu.'); await c.done(result, here.current); settle();
    } catch (x) { if (session.account === who && !stop.signal.aborted) await failed(asError(x)); } finally { off(); setSaving(false); busy?.(false); }
  }
  async function failed(error: ApiError) {
    if (['unauthenticated', 'account_suspended', 'account_changed', 'mfa_required'].includes(error.code)) return; // trang đã khóa; lần gửi vẫn nằm trong Drafts
    const keep = unsure(error.code); if (!keep) loose.current = null;
    let message: string, fresh = false;
    const why = explain(error, [...fields.map(f => f.name), 'file'], FIELD_LABELS);
    if (STALE.includes(error.code) && c.stale) {
      fresh = await c.stale();
      message = why.general + (fresh ? ' Trang đã lấy bản mới' + (fields.length ? ', phần đã gõ vẫn còn. Xem lại rồi gửi.' : '.') : '');
    } else message = why.general + (keep && fields.length && error.code !== 'too_many' ? ' Phần đã gõ vẫn còn.' : '') + (keep && c.unsureNote ? ' ' + c.unsureNote : '');
    let now = drafts.get(c.id);
    /* Gộp ngay với bản vừa tải, đúng một lần. Biểu mẫu đã rời màn hình thì để nguyên version cũ, lần gửi sau sẽ lại được báo. */
    if (now && fresh && here.current) {
      const n = latest.current, {values, base, taken, clash} = rebase(now, n.initial ?? {}), signs = fields.filter(f => f.kind === 'agree' && values[f.name]); for (const f of signs) values[f.name] = '';
      const moved = n.seen && now.seen !== undefined && now.seen !== n.seen.value ? n.seen.note : '';
      now = {...now, values, base, seen: n.seen?.value, at: {version: n.version ?? null, round: n.round ?? null, basis: n.basis}};
      message = [message, taken.length && `Đã cập nhật theo bản mới: ${named(taken)}.`, clash.length && `Người khác vừa sửa ${clash.map(k => theirs(n.fields ?? [], k, base[k])).filter(Boolean).join('; ')}. Đang giữ phần vừa nhập ở đây, gửi sẽ thay phần của họ.`, moved, c.staleNote, signs.length && 'Hãy đánh dấu xác nhận lại.'].filter(Boolean).join(' ');
    }
    if (now) drafts.set(c.id, {...now, pending: keep ? now.pending : null, note: message});
    setErrors(why.fields); if (!fields.length || !here.current) toast(message, true);
    const first = Object.keys(why.fields)[0]; aim.current = first ? `[name="${first}"]` : '[type=submit]';
  }
  const error = (name: string) => errors[name] && <span className="error" id={uid + name + '-error'}>{errors[name]}</span>;
  const wires = (f: {name: string; hint?: string}) => ({name: f.name, 'aria-invalid': !!errors[f.name] || undefined, 'aria-describedby': [f.hint && uid + f.name + '-hint', errors[f.name] && uid + f.name + '-error'].filter(Boolean).join(' ') || undefined});
  const go = <button type="submit" className={'btn ' + tone} disabled={c.blocked}>{saving ? c.file ? 'Đang tải lên…' : 'Đang lưu…' : c.submit}</button>;
  return <form ref={form} className={'command' + (fields.length || c.file ? '' : ' inline-form') + (pairs ? ' pairs' : '')} noValidate inert={saving} aria-busy={saving} onSubmit={submit}>
    {c.note}
    {fields.map(f => f.kind === 'checks' ? <fieldset key={f.name} className="checks field"><legend>{f.label}</legend>{f.hint && <p className="hint" id={uid + f.name + '-hint'}>{f.hint}</p>}{!f.options?.length && <Empty text={f.empty} />}
      {f.options?.map(o => { const on = (values[f.name] ?? '').split(',').filter(v => f.options!.some(x => x.value === v)); return <label key={o.value} className="check"><input type="checkbox" {...wires(f)} value={o.value} checked={on.includes(o.value)} onChange={e => change(f.name, (e.target.checked ? [...on, o.value] : on.filter(x => x !== o.value)).join())} /><span>{o.label}{o.note}</span></label>; })}{error(f.name)}</fieldset>
      : f.kind === 'agree' ? <div key={f.name} className="field"><label className="check"><input type="checkbox" {...wires(f)} checked={values[f.name] === 'yes'} onChange={e => change(f.name, e.target.checked ? 'yes' : '')} /> {f.label}</label>{error(f.name)}</div>
      : <div key={f.name} className="field"><label htmlFor={uid + f.name}>{f.label}{(f.optional ?? (!f.rule?.required && f.kind !== 'select')) && <span className="muted"> (tùy chọn)</span>}</label>
        {f.kind === 'area' ? <textarea id={uid + f.name} {...wires(f)} value={values[f.name] ?? ''} onChange={e => change(f.name, tidy(e.target, straight))} />
          : f.kind === 'select' ? <select id={uid + f.name} {...wires(f)} value={values[f.name] ?? ''} onChange={e => change(f.name, e.target.value)}>{f.blank !== undefined && <option value="">{f.blank}</option>}{f.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          : <input id={uid + f.name} {...wires(f)} type={f.kind === 'number' ? 'text' : f.kind ?? 'text'} inputMode={f.kind === 'number' ? 'numeric' : undefined} autoComplete="off" value={values[f.name] ?? ''} onChange={e => change(f.name, tidy(e.target, v => straight(oneLine(v))))} />}
        {f.hint && <small className="hint" id={uid + f.name + '-hint'}>{f.hint}</small>}{error(f.name)}</div>)}
    {c.file && <div className="field"><label htmlFor={uid + 'file'}>{c.file.label}</label><input type="file" id={uid + 'file'} ref={picker} accept={c.file.accept} {...wires({name: 'file', hint: c.file.hint})} onChange={() => setErrors(({file: _, ...rest}) => rest)} /><small className="hint" id={uid + 'file-hint'}>{c.file.hint}</small>{error('file')}</div>}
    {draft?.note && fields.length > 0 && <p className="error" role="alert">{draft.note}</p>}
    {dialog ? <div className="row end">{cancel && <button type="button" className="btn quiet" onClick={cancel}>Hủy</button>}{go}</div>
      : <>{fields.length || children ? <div className="row">{go}{children}</div> : go}</>}
  </form>;
}
const Empty = ({text}: {text?: string}) => <p className="empty">{text ?? 'Chưa có lựa chọn nào.'}</p>;
const trimmed = (v: Values) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()]));

/* Hộp thoại chứa một biểu mẫu. Đóng khi đang có chữ thì hỏi lại, vì phím Esc rất dễ bấm nhầm. */
export function CommandDialog<T>({command, wide, close}: {command: Command<T>; wide?: boolean; close(): void}) {
  const [saving, setSaving] = useState<{stop: (() => void) | null} | null>(null), leave = (slip = false) => { if (saving?.stop) { /* Esc rất dễ bấm nhầm, nút Hủy thì không. */ if (slip && !confirm('Dừng tải tệp và đóng hộp thoại này?')) return; saving.stop(); drafts.drop(command.id); toast('Đã hủy tải tệp.'); close(); return; } if (saving) return; const d = drafts.get(command.id); if (d && (d.pending || !same(d.values, d.base)) && !confirm('Bỏ phần đang nhập trong hộp thoại này?')) return; drafts.drop(command.id); close(); };
  return <Dialog title={command.title} wide={wide} close={() => leave(true)}><CommandForm command={{...command, done: async (r, here) => { await command.done(r, here); close(); }}} dialog cancel={() => leave()} busy={(on, stop = null) => setSaving(on ? {stop} : null)} />{saving && <div className="row end"><p className="muted" role="status">{saving.stop ? 'Tệp lớn có thể mất vài phút.' : 'Đang lưu, chờ một chút.'}</p>{saving.stop && <button type="button" className="btn secondary" onClick={() => leave()}>Hủy tải lên</button>}</div>}</Dialog>;
}

/* Chữ không còn chỗ gửi vì bản ghi đã sang bước khác: để người dùng chép lại, không tự bỏ. */
export function Rescue({scope, actions}: {scope: string; actions: readonly string[]}) {
  useDrafts(); const list = orphans(drafts.of(scope), actions).map(([key, d]) => ({key, d, text: draftText(d)}));
  /* Chỉ có lựa chọn, không có chữ: không có gì đáng giữ. */
  useEffect(() => { for (const x of list) if (!x.text) drafts.drop(x.key); });
  return <>{list.filter(x => x.text).map(({key, d, text}) => <section key={key} className="notice" role="status"><b>{d.pending ? 'Chưa rõ đã gửi được chưa' : 'Phần đang gõ chưa gửi được'}: {d.title}</b><p>{d.pending ? 'Kết nối bị đứt sau khi bấm gửi, máy chủ có thể đã nhận. Xem phần còn lại của trang: nếu đã có nội dung này thì bỏ, nếu chưa thì chép lại.' : 'Mục này đã sang bước khác nên không gửi được nữa. Hãy chép lại nếu cần.'}</p>
    <textarea className="rescue" readOnly value={text} aria-label={'Phần chưa gửi: ' + d.title} /><div className="row gap"><button type="button" className="btn secondary" onClick={() => navigator.clipboard.writeText(text).then(() => toast('Đã chép.'), () => toast('Trình duyệt không cho chép tự động. Hãy chọn chữ rồi chép.', true))}>Chép</button><button type="button" className="btn quiet" onClick={() => { drafts.drop(key); settle(); }}>Bỏ phần này</button></div></section>)}</>;
}
