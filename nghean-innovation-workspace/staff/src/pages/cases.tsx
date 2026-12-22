import {visible} from '../rules/submit.ts';
import {useEffect, useRef, useState} from 'react';
import {api} from '../app.ts';
import type {Schemas} from '../api/client.ts';
import {DIMS, LISTED, OPEN, STATUS, todo, TONE, type CaseCard, type Status, type Tone} from '../rules/cases.ts';
import {day, num} from '../rules/format.ts';
import {Due, Empty, Failed, More, PageHead, Tag} from '../ui/bits.tsx';
import {useCan, useLater, useLoad, useMe, usePages} from '../ui/hooks.ts';

type Counts = {total: number; overdue: number; byStatus: {status: Status; count: number; overdue: number}[]};
type Sort = '-changed' | 'due' | '-received' | 'received';
const SORTS: [Sort, string][] = [['-changed', 'Mới chuyển bước trước'], ['due', 'Sắp đến hạn trước'], ['-received', 'Mới nhận trước'], ['received', 'Nhận lâu nhất trước']];
type Filters = {q: string; status: Status | 'mine' | ''; sector: string; unitId: string; handlerId: string; sort: Sort; overdue: boolean; urgent: boolean};
const NONE: Filters = {q: '', status: '', sector: '', unitId: '', handlerId: '', sort: '-changed', overdue: false, urgent: false};
/* Nhớ bộ lọc khi mở một hồ sơ rồi quay lại; tài khoản khác thì bắt đầu lại. Không đưa lên địa chỉ vì ô tìm có thể chứa tên người. */
let last: {who: string; filters: Filters} | null = null;

const ICONS = {doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2', chat: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5', list: 'M9 4h6v3H9zM9 5H5v16h14V5h-4M8.5 14l2.5 2.5 4.5-5'};
const Kpi = ({icon, tone, label, value, note}: {icon: keyof typeof ICONS; tone: Tone; label: string; value: number | null; note: string}) => <div className={'kpi t-' + tone}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[icon]} /></svg><span>{label}</span><strong>{value === null ? '–' : num(value)}</strong><small>{note}</small></div>;

export function CasesPage() {
  const me = useMe(), can = useCan(), [open, setOpen] = useState(false), [f, setF] = useState<Filters>(() => last?.who === me.id ? last.filters : NONE), q = useLater(visible(f.q).trim());
  useEffect(() => { last = {who: me.id, filters: f}; }, [f, me.id]);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF(x => ({...x, [k]: v}));
  const base = {q: q || undefined, sector: (f.sector || undefined) as Schemas['Classes']['sector'] | undefined, unitId: f.unitId || undefined, ...(f.handlerId === 'none' ? {unassigned: true} : {handlerId: f.handlerId || undefined}), overdue: f.overdue || undefined, urgent: f.urgent || undefined}, key = JSON.stringify(base);
  const all = useLoad<Counts>('counts', signal => api.get('/cases/counts', {signal})), counts = useLoad<Counts>('counts:' + key, signal => api.get('/cases/counts', {query: base, signal}));
  /* Máy chủ biết việc nào đang chờ đúng người này; trang không tự đoán từ trạng thái. */
  const my = useLoad<Counts>('counts-mine:' + key, signal => api.get('/cases/counts', {query: {...base, mine: true}, signal}));
  const list = usePages<CaseCard>(`cases:${key}:${f.status}:${f.sort}`, (page, signal) => api.get('/cases', {query: {...base, ...page, sort: f.sort, ...(f.status === 'mine' ? {mine: true} : {status: f.status ? [f.status] : undefined})}, signal}));
  const units = useLoad(me.unit?.seesAll ? 'units' : null, signal => api.get('/units', {signal})), handlers = useLoad(can('case.set_handler') ? 'handlers' : null, signal => api.get('/handlers', {signal}));
  const count = (s: Filters['status']) => s === '' ? counts.data?.total : s === 'mine' ? my.data?.total : counts.data?.byStatus.find(x => x.status === s)?.count, sum = (of: Status[]) => all.data && all.data.byStatus.filter(x => of.includes(x.status)).reduce((n, x) => n + x.count, 0);
  const narrowed = key !== '{}' || f.status !== '', total = count(f.status), chosen = Object.keys(JSON.parse(key) as object).filter(k => k !== 'q').length + Number(f.status !== '');
  const states: [Filters['status'], string][] = [['', 'Tất cả'], ['mine', 'Việc của tôi'], ...LISTED.map((s): [Status, string] => [s, STATUS[s]])];
  /* Bấm "Xem thêm" thì đưa con trỏ tới dòng mới đầu tiên. */
  const body = useRef<HTMLTableSectionElement>(null), next = async () => { const from = list.data?.items.length ?? 0; await list.next(); requestAnimationFrame(() => body.current?.rows[from]?.querySelector('a')?.focus()); };
  return <>
    <PageHead title="Hồ sơ sáng kiến" note={me.unit?.seesAll === false ? 'Hồ sơ do ' + me.unit.name + ' quản lý.' : 'Hồ sơ của tất cả đơn vị.'}>{can('case.create_direct') && <a className="btn primary" href="#new-case">Nhập hồ sơ trực tiếp</a>}</PageHead>
    <section className="kpis" aria-label="Số liệu chung">
      <Kpi icon="doc" tone="blue" label="Đang xử lý" value={sum(OPEN)} note={all.data ? `trong ${num(all.data.total)} hồ sơ` : 'chưa có số liệu'} />
      <Kpi icon="clock" tone="red" label="Quá hạn" value={all.data && all.data.overdue} note="quá hạn của bước hiện tại" />
      <Kpi icon="chat" tone="amber" label="Chờ bổ sung" value={sum(['supplement'])} note="đang chờ tác giả" />
      <Kpi icon="list" tone="violet" label="Đang thẩm định" value={sum(['evaluating'])} note="từ phân công đến quyết định" />
    </section>
    <div className="chips" role="group" aria-label="Lọc theo trạng thái">{states.map(([s, l]) => <button key={s} type="button" aria-pressed={f.status === s} onClick={() => set('status', s)}>{l} <b>{count(s) ?? ''}</b></button>)}</div>
    <div className={'filters' + (open ? ' open' : '')} role="search">
      <input type="search" value={f.q} maxLength={100} onChange={e => set('q', e.target.value)} placeholder="Tìm theo mã, tên, tác giả" aria-label="Tìm hồ sơ" />
      <button type="button" className="btn secondary narrow" aria-expanded={open} onClick={() => setOpen(!open)}>Lọc{chosen > 0 && ` (${chosen})`}</button>
      <select className="narrow" value={f.status} onChange={e => set('status', e.target.value as Filters['status'])} aria-label="Trạng thái">{states.map(([s, l]) => <option key={s} value={s}>{s ? l : 'Mọi trạng thái'}{count(s) !== undefined && ` (${count(s)})`}</option>)}</select>
      <select value={f.sector} onChange={e => set('sector', e.target.value)} aria-label="Lĩnh vực"><option value="">Mọi lĩnh vực</option>{Object.entries(DIMS.sector.items).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      {units.data && <select value={f.unitId} onChange={e => set('unitId', e.target.value)} aria-label="Đơn vị quản lý"><option value="">Mọi đơn vị</option>{units.data.items.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}
      {handlers.data && <select value={f.handlerId} onChange={e => set('handlerId', e.target.value)} aria-label="Cán bộ phụ trách"><option value="">Mọi cán bộ phụ trách</option><option value="none">Chưa giao</option>{handlers.data.items.map(u => <option key={u.id} value={u.id}>{u.id === me.id ? 'Tôi phụ trách' : u.name}</option>)}</select>}
      <select value={f.sort} onChange={e => set('sort', e.target.value as Sort)} aria-label="Sắp xếp">{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <label className="check"><input type="checkbox" checked={f.overdue} onChange={e => set('overdue', e.target.checked)} /> Quá hạn</label><label className="check"><input type="checkbox" checked={f.urgent} onChange={e => set('urgent', e.target.checked)} /> Ưu tiên</label>
      {narrowed && <button type="button" className="btn quiet" onClick={() => setF({...NONE, sort: f.sort})}>Bỏ lọc</button>}
    </div>
    <p className="muted count" role="status">{list.loading && !list.data ? 'Đang tải hồ sơ…' : total === undefined ? '' : num(total) + ' hồ sơ'}</p>
    {list.error && <section className="panel"><Failed error={list.error} retry={() => void list.reload()} what={list.data ? 'Chưa cập nhật được danh sách.' : 'Chưa tải được danh sách.'} /></section>}
    {list.data && (list.data.items.length === 0 ? <section className="panel"><Empty>{narrowed ? 'Không có hồ sơ phù hợp bộ lọc.' : 'Chưa có hồ sơ nào.'}</Empty></section>
      : <div className={'panel flush' + (list.loading ? ' stale' : '')} aria-busy={list.loading}><div className="scroll"><table className="list cards"><thead><tr>{['Hồ sơ', 'Bài toán', 'Lĩnh vực', 'Phụ trách', 'Ngày nhận', 'Trạng thái', 'Thời hạn bước', 'Việc của bạn'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody ref={body}>{list.data.items.map(c => <tr key={c.id}><td><a href={'#case/' + c.id}>{c.title ?? 'Nội dung đã xóa'}</a><small>{c.code}{c.author.name && ' · ' + c.author.name}</small></td>
          <td className="wide">{c.problem ? <span className="code" title={c.problem.title ?? undefined}>{c.problem.code}</span> : <span className="muted">Tự đề xuất</span>}</td><td className="wide">{c.sector ? DIMS.sector.items[c.sector] : <span className="muted">Chưa phân loại</span>}</td>
          <td className="wide"><span>{c.handler?.name ?? <span className="muted">Chưa giao</span>}{c.urgent && <> <Tag tone="red">Ưu tiên</Tag></>}</span></td><td className="wide">{day(c.receivedAt)}</td><td><span><Tag tone={TONE[c.status]}>{STATUS[c.status]}</Tag>{c.urgent && <span className="narrow"> <Tag tone="red">Ưu tiên</Tag></span>}</span></td>
          <td className={c.dueAt ? undefined : 'wide'}>{c.dueAt ? <span><Due at={c.dueAt} overdue={c.overdue} /></span> : <span className="muted">Không đặt hạn</span>}</td><td className={todo(c, can, me.id) ? 'todo' : 'wide'}>{todo(c, can, me.id) || <span className="muted">Không có</span>}</td></tr>)}</tbody></table></div><More list={{...list, next: () => void next()}} /></div>)}
  </>;
}
