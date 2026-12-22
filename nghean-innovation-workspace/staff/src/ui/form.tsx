import {useEffect, useId, useRef, useState, type FormEvent, type ReactNode} from 'react';
import type {ApiError} from '../api/client.ts';
import {drafts} from '../app.ts';
import {FIELD_LABELS} from '../rules/cases.ts';
import {draftText, orphans, type Pending, type Values} from '../rules/drafts.ts';
import {check, explain, prepare, unsure, type Rule} from '../rules/submit.ts';
import {Dialog, settle, toast} from './bits.tsx';
import {asError, useDrafts} from './hooks.ts';

export type Option = {value: string; label: string; note?: ReactNode};
export type Field = {name: string; label: string; kind?: 'text' | 'area' | 'number' | 'date' | 'email' | 'select' | 'checks' | 'agree'; options?: Option[]; blank?: string; hint?: string; rule?: Rule; empty?: string; optional?: boolean};
type Sent = {version: number; key: string; file: File | null};
export type Command<T> = {
  /* Chữ đang gõ được nhớ theo id; scope là bản ghi chứa ô nhập. */
  id: string; scope: string; action: string; title: string; submit: string;
  version?: number; fields?: Field[]; initial?: Values; note?: ReactNode;
  file?: {label: string; accept: string; hint: string};
  send(values: Values, sent: Sent): Promise<T>;
  /* Chạy xong trước khi biểu mẫu mở lại, để không bấm tiếp trên dữ liệu cũ. */
  done(result: T): Promise<unknown> | void;
  /* Lấy bản mới sau khi máy chủ báo bản đang xem đã cũ. */
  stale?(): Promise<boolean>; said?: string;
};
const STALE = ['version_conflict', 'state_conflict', 'not_found'], equal = (a: Values, b: Values) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => (a[k] ?? '') === (b[k] ?? ''));

export function CommandForm<T>({command: c, tone = 'primary', dialog = false, pairs = false, cancel, children}: {command: Command<T>; pairs?: boolean; tone?: 'primary' | 'secondary' | 'quiet'; dialog?: boolean; cancel?(): void; children?: ReactNode}) {
  const fields = c.fields ?? [], initial = c.initial ?? {}, uid = useId(), form = useRef<HTMLFormElement>(null), loose = useRef<Pending | null>(null), picker = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState<Values | null>(() => drafts.get(c.id)?.values ?? null), [errors, setErrors] = useState<Record<string, string>>({}), [general, setGeneral] = useState(''), [saving, setSaving] = useState(false);
  const values = typed ?? initial;
  const store = (v: Values, version: number | null, pending: Pending | null) => drafts.set(c.id, {scope: c.scope, action: c.action, title: c.title, dialog, labels: Object.fromEntries(fields.filter(f => f.kind !== 'checks' && f.kind !== 'agree' && f.kind !== 'select').map(f => [f.name, f.label])), values: v, version, pending});
  const change = (name: string, value: string) => {
    const v = {...values, [name]: value}, d = drafts.get(c.id); setErrors(({[name]: _, ...rest}) => rest);
    if (equal(v, initial) && !d?.pending) { setTyped(null); drafts.drop(c.id); } else { setTyped(v); store(v, d ? d.version : c.version ?? null, d?.pending ?? null); }
  };
  async function submit(e: FormEvent) {
    e.preventDefault(); if (saving) return;
    const bad: Record<string, string> = {}; for (const f of fields) { const m = check(f.rule ?? {}, values[f.name] ?? ''); if (m) bad[f.name] = f.kind === 'select' ? 'Hãy chọn một mục.' : f.kind === 'agree' ? 'Cần xác nhận mục này.' : f.kind === 'checks' ? 'Hãy chọn ít nhất một người.' : m; }
    const file = picker.current?.files?.[0] ?? null; if (c.file && !file) bad.file = 'Hãy chọn tệp.'; else if (file && file.size > 20 * 1024 * 1024) bad.file = 'Tệp vượt quá 20 MB.';
    setErrors(bad); setGeneral('');
    if (Object.keys(bad).length) { form.current?.querySelector<HTMLElement>(Object.keys(bad).map(n => `[name="${n}"]`).join())?.focus(); return; }
    /* Tệp là một phần của lần gửi: đổi tệp thì phải là khóa mới. */
    const d = drafts.get(c.id), sent = prepare(d?.pending ?? loose.current, file ? {...values, '#file': [file.name, file.size, file.lastModified].join()} : values, d?.version ?? c.version ?? null, () => crypto.randomUUID());
    if (fields.length) store(values, sent.version, sent); else loose.current = sent;
    setSaving(true);
    try {
      const result = await c.send(trimmed(values), {version: sent.version ?? 0, key: sent.key, file});
      loose.current = null; drafts.drop(c.id); setTyped(null); toast(c.said ?? 'Đã lưu.'); await c.done(result); settle();
    } catch (x) { await failed(asError(x)); } finally { setSaving(false); }
  }
  async function failed(error: ApiError) {
    if (['unauthenticated', 'account_changed', 'mfa_required'].includes(error.code)) return; // trang đã khóa; lần gửi vẫn nằm trong Drafts
    const keep = unsure(error.code), d = drafts.get(c.id); if (!keep) loose.current = null;
    let version = d?.version ?? null, message: string;
    const why = explain(error, [...fields.map(f => f.name), 'file'], FIELD_LABELS);
    if (STALE.includes(error.code) && c.stale) {
      const fresh = await c.stale(); if (fresh) version = null; // từ đây dùng version của bản vừa tải
      message = why.general + (fresh ? ' Trang đã lấy bản mới' + (fields.length ? ', phần bạn gõ vẫn còn. Xem lại rồi gửi.' : '.') : '');
    } else message = why.general + (keep && fields.length && error.code !== 'too_many' ? ' Phần bạn gõ vẫn còn.' : '');
    if (d) drafts.set(c.id, {...d, version, pending: keep ? d.pending : null});
    setErrors(why.fields); setGeneral(message); if (!fields.length) toast(message, true);
    requestAnimationFrame(() => { const first = Object.keys(why.fields)[0]; (first ? form.current?.querySelector<HTMLElement>(`[name="${first}"]`) : form.current?.querySelector<HTMLElement>('[type=submit]'))?.focus(); });
  }
  const error = (name: string) => errors[name] && <span className="error" id={uid + name + '-error'}>{errors[name]}</span>;
  const wires = (f: {name: string; hint?: string}) => ({name: f.name, 'aria-invalid': !!errors[f.name] || undefined, 'aria-describedby': [f.hint && uid + f.name + '-hint', errors[f.name] && uid + f.name + '-error'].filter(Boolean).join(' ') || undefined});
  return <form ref={form} className={'command' + (fields.length || c.file ? '' : ' inline-form') + (pairs ? ' pairs' : '')} noValidate inert={saving} aria-busy={saving} onSubmit={submit}>
    {c.note}
    {fields.map(f => f.kind === 'checks' ? <fieldset key={f.name} className="checks field"><legend>{f.label}</legend>{f.hint && <p className="hint" id={uid + f.name + '-hint'}>{f.hint}</p>}{!f.options?.length && <Empty text={f.empty} />}
      {f.options?.map(o => { const on = (values[f.name] ?? '').split(',').filter(Boolean); return <label key={o.value} className="check"><input type="checkbox" {...wires(f)} value={o.value} checked={on.includes(o.value)} onChange={e => change(f.name, (e.target.checked ? [...on, o.value] : on.filter(x => x !== o.value)).join())} /><span>{o.label}{o.note}</span></label>; })}{error(f.name)}</fieldset>
      : f.kind === 'agree' ? <div key={f.name} className="field"><label className="check"><input type="checkbox" {...wires(f)} checked={values[f.name] === 'yes'} onChange={e => change(f.name, e.target.checked ? 'yes' : '')} /> {f.label}</label>{error(f.name)}</div>
      : <div key={f.name} className="field"><label htmlFor={uid + f.name}>{f.label}{(f.optional ?? (!f.rule?.required && f.kind !== 'select')) && <span className="muted"> (tùy chọn)</span>}</label>
        {f.kind === 'area' ? <textarea id={uid + f.name} {...wires(f)} value={values[f.name] ?? ''} onChange={e => change(f.name, e.target.value)} />
          : f.kind === 'select' ? <select id={uid + f.name} {...wires(f)} value={values[f.name] ?? ''} onChange={e => change(f.name, e.target.value)}>{f.blank !== undefined && <option value="">{f.blank}</option>}{f.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          : <input id={uid + f.name} {...wires(f)} type={f.kind === 'number' ? 'text' : f.kind ?? 'text'} inputMode={f.kind === 'number' ? 'numeric' : undefined} autoComplete="off" value={values[f.name] ?? ''} onChange={e => change(f.name, e.target.value)} />}
        {f.hint && <small className="hint" id={uid + f.name + '-hint'}>{f.hint}</small>}{error(f.name)}</div>)}
    {c.file && <div className="field"><label htmlFor={uid + 'file'}>{c.file.label}</label><input type="file" id={uid + 'file'} ref={picker} accept={c.file.accept} {...wires({name: 'file', hint: c.file.hint})} onChange={() => setErrors(({file: _, ...rest}) => rest)} /><small className="hint" id={uid + 'file-hint'}>{c.file.hint}</small>{error('file')}</div>}
    {general && fields.length > 0 && <p className="error" role="alert">{general}</p>}
    {dialog ? <div className="row end">{cancel && <button type="button" className="btn quiet" onClick={cancel}>Hủy</button>}<button className={'btn ' + tone}>{saving ? 'Đang lưu…' : c.submit}</button></div>
      : <>{fields.length || children ? <div className="row"><button className={'btn ' + tone}>{saving ? 'Đang lưu…' : c.submit}</button>{children}</div> : <button className={'btn ' + tone}>{saving ? 'Đang lưu…' : c.submit}</button>}</>}
  </form>;
}
const Empty = ({text}: {text?: string}) => <p className="empty">{text ?? 'Chưa có lựa chọn nào.'}</p>;
const trimmed = (v: Values) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()]));

/* Hộp thoại chứa một biểu mẫu. Đóng khi đang có chữ thì hỏi lại, vì phím Esc rất dễ bấm nhầm. */
export function CommandDialog<T>({command, wide, close}: {command: Command<T>; wide?: boolean; close(): void}) {
  const leave = () => { if (drafts.get(command.id) && !confirm('Bỏ phần đang nhập trong hộp thoại này?')) return; drafts.drop(command.id); close(); };
  return <Dialog title={command.title} wide={wide} close={leave}><CommandForm command={{...command, done: async r => { await command.done(r); close(); }}} dialog cancel={leave} /></Dialog>;
}

/* Chữ không còn chỗ gửi vì bản ghi đã sang bước khác: để người dùng chép lại, không tự bỏ. */
export function Rescue({scope, actions}: {scope: string; actions: readonly string[]}) {
  useDrafts(); const list = orphans(drafts.of(scope), actions).map(([key, d]) => ({key, d, text: draftText(d)}));
  /* Chỉ có lựa chọn, không có chữ: không có gì đáng giữ. */
  useEffect(() => { for (const x of list) if (!x.text) drafts.drop(x.key); });
  return <>{list.filter(x => x.text).map(({key, d, text}) => <section key={key} className="notice" role="status"><b>Phần đang gõ chưa gửi được: {d.title}</b><p>Mục này đã sang bước khác nên không gửi được nữa. Hãy chép lại nếu cần.</p>
    <textarea className="rescue" readOnly value={text} aria-label={'Phần chưa gửi: ' + d.title} /><div className="row gap"><button type="button" className="btn secondary" onClick={() => navigator.clipboard.writeText(text).then(() => toast('Đã chép.'), () => toast('Trình duyệt không cho chép tự động. Hãy chọn chữ rồi chép.', true))}>Chép</button><button type="button" className="btn quiet" onClick={() => { drafts.drop(key); settle(); }}>Bỏ phần này</button></div></section>)}</>;
}
