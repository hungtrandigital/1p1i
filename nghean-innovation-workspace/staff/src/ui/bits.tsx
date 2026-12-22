import {useEffect, useId, useLayoutEffect, useRef, useSyncExternalStore, type KeyboardEvent, type ReactNode} from 'react';
import type {ApiError} from '../api/client.ts';
import {session} from '../app.ts';
import type {Tone} from '../rules/cases.ts';
import {due} from '../rules/format.ts';
import {useSession} from './hooks.ts';

export const Tag = ({tone = 'gray', children}: {tone?: Tone; children: ReactNode}) => <span className={'tag ' + tone}>{children}</span>;
export const Empty = ({children}: {children: ReactNode}) => <p className="empty">{children}</p>;
/* Chữ người dùng gõ: giữ xuống dòng, không bao giờ chèn HTML. */
export const Lines = ({text}: {text: string}) => <>{text.split('\n').flatMap((l, i) => i ? [<br key={i} />, l] : [l])}</>;
export const Facts = ({rows}: {rows: ([string, ReactNode] | false | null | undefined)[]}) => <dl className="facts">{rows.filter(r => !!r).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
export function Due({at, overdue}: {at: string | null; overdue: boolean}) { const d = due(at, overdue); return !d ? null : d.late ? <Tag tone="red">{d.text}</Tag> : <span className="muted">{d.text}</span>; }

let title = '';
const applyTitle = () => { document.title = (!session.snapshot().covered && title || 'Quản trị') + ' · Quản trị InnovationWorks'; };
session.subscribe(applyTitle);
/* Tên hồ sơ nằm ở tiêu đề tab nên cũng phải bỏ khi rời màn hình. */
export function useTitle(text: string) { useLayoutEffect(() => { title = text; applyTitle(); return () => { title = ''; applyTitle(); }; }, [text]); }
export function PageHead({title, note, children}: {title: string; note?: ReactNode; children?: ReactNode}) {
  useTitle(title); return <div className="page-head"><div><h1>{title}</h1>{note && <p>{note}</p>}</div>{children}</div>;
}

/* ---------- Báo ngắn ---------- */
let shown: {text: string; bad: boolean} | null = null, timer = 0; const watchers = new Set<() => void>(), tell = () => { for (const f of watchers) f(); };
export function toast(text: string, bad = false) { clearTimeout(timer); shown = {text, bad}; tell(); timer = window.setTimeout(() => { shown = null; tell(); }, bad ? 6000 : 3500); }
export const hush = () => { clearTimeout(timer); shown = null; tell(); };
export function Toast() { const t = useSyncExternalStore(f => { watchers.add(f); return () => { watchers.delete(f); }; }, () => shown); return <div id="toast" role="status" className={t ? 'show' + (t.bad ? ' bad' : '') : ''}>{t?.text}</div>; }

/* Lỗi khi tải, luôn kèm cách làm tiếp. */
export function Failed({error, retry, what}: {error: ApiError; retry(): void; what: string}) {
  return <div role="alert"><p className="error">{what} {error.message}</p><button type="button" className="btn secondary" onClick={retry}>Thử lại</button></div>;
}
export function More({list, bare}: {list: {data: {nextCursor: string | null} | null; more: {busy: boolean; error: ApiError | null}; next(): void}; bare?: boolean}) {
  if (!list.data?.nextCursor) return null;
  return <div className={'more' + (bare ? ' bare' : '')}>{list.more.error && <p className="error" role="alert">{list.more.error.message}</p>}<button type="button" className="btn secondary" aria-busy={list.more.busy} onClick={list.next}>{list.more.busy ? 'Đang tải…' : 'Xem thêm'}</button></div>;
}

export function Dialog({title, wide, close, children}: {title: string; wide?: boolean; close(): void; children: ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  /* close() trước khi gỡ khỏi trang để trình duyệt trả con trỏ về nút đã mở hộp thoại. */
  useLayoutEffect(() => { const d = ref.current!; d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} className={wide ? 'wide' : ''} aria-labelledby={id} onCancel={e => { if (e.target === e.currentTarget) { e.preventDefault(); close(); } }} onClose={e => { if (e.target === e.currentTarget && e.currentTarget.isConnected && !e.currentTarget.open) { e.currentTarget.showModal(); close(); } }}><h2 id={id}>{title}</h2>{children}</dialog>;
}
/* Sau một lệnh, nút vừa bấm có thể không còn: đưa con trỏ về nội dung chính thay vì mất dấu. */
export const settle = () => requestAnimationFrame(() => { if (document.activeElement === document.body) document.getElementById('main')?.focus({preventScroll: true}); });

export function Tabs<K extends string>({items, value, pick, children}: {items: [K, string][]; value: K; pick(k: K): void; children: ReactNode}) {
  const id = useId(), row = useRef<HTMLDivElement>(null);
  const move = (e: KeyboardEvent) => {
    const at = items.findIndex(([k]) => k === value), to = {ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: items.length - 1}[e.key]; if (to === undefined) return;
    e.preventDefault(); const i = (to + items.length) % items.length; pick(items[i]![0]); (row.current!.children[i] as HTMLElement).focus();
  };
  /* Màn hình hẹp: kéo tab đang chọn vào tầm nhìn. */
  useEffect(() => { const r = row.current!, t = r.children[items.findIndex(([k]) => k === value)] as HTMLElement | undefined; if (t) r.scrollLeft = Math.max(0, t.offsetLeft - r.offsetLeft - 16); }, [items, value]);
  return <><div className="tabs" role="tablist" ref={row} onKeyDown={move}>{items.map(([k, l]) => <button key={k} type="button" role="tab" id={id + k} aria-selected={k === value} aria-controls={id + '-panel'} tabIndex={k === value ? 0 : -1} onClick={() => pick(k)}>{l}</button>)}</div>
    <div className="case-body" role="tabpanel" id={id + '-panel'} aria-labelledby={id + value}>{children}</div></>;
}

/* ---------- Logo ----------
   Dùng lại chuyển động trong dist/logo.js. Script đó tìm logo một lần, nên cả trang dùng chung một phần tử, màn nào hiện thì chuyển vào màn đó. */
let mark: HTMLElement | null = null;
export function Brand({note, href}: {note?: string; href?: string}) {
  const slot = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (mark) { slot.current!.append(mark); return; }
    mark = document.createElement('span'); mark.className = 'mark'; for (let i = 0; i < 4; i++) mark.append(document.createElement('i'));
    slot.current!.append(mark); void import('../../../dist/logo.js');
  }, []);
  const inside = <><span ref={slot} aria-hidden="true" /><span><b>Innovation<em>Works</em></b>{note && <small>{note}</small>}</span></>;
  return href ? <a className="brand" href={href} aria-label="InnovationWorks Nghệ An, trang quản trị">{inside}</a> : <p className="brand">{inside}</p>;
}

/* ---------- Màn che ---------- */
export function Cover({signOut}: {signOut(): Promise<string | null>}) {
  const {covered, problem} = useSession(), ref = useRef<HTMLDialogElement>(null), again = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { const d = ref.current!; if (covered && !d.open) d.showModal(); else if (!covered && d.open) d.close(); }, [covered]);
  useEffect(() => { if (problem) again.current?.focus(); }, [problem]);
  return <dialog id="cover" ref={ref} aria-labelledby="cover-title" onCancel={e => e.preventDefault()} onClose={e => { if (session.snapshot().covered) e.currentTarget.showModal(); }}>
    {!covered ? null : problem ? <><h2 id="cover-title">Chưa kiểm tra được phiên đăng nhập</h2><p role="alert">{problem} Nội dung được ẩn cho tới khi kết nối lại. Phần bạn đang gõ vẫn còn.</p>
      <div className="row end"><SignOut signOut={signOut} className="btn secondary" /><button type="button" className="btn primary" ref={again} onClick={() => void session.check()}>Thử lại</button></div></>
      : <h2 id="cover-title" className="soon">Đang kiểm tra phiên đăng nhập</h2>}
  </dialog>;
}
export function SignOut({signOut, className, id}: {signOut(): Promise<string | null>; className: string; id?: string}) {
  const busy = useRef(false);
  return <button type="button" className={className} id={id} onClick={async () => { if (busy.current) return; busy.current = true; try { const m = await signOut(); if (m) toast(m, true); } finally { busy.current = false; } }}>Đăng xuất</button>;
}
