import {useState} from 'react';
import {PERMISSIONS} from '../../../backend/contracts/permissions.ts';
import type {Schemas} from '../api/client.ts';
import {api, session} from '../app.ts';
import {moment} from '../rules/format.ts';
import {Empty, Failed, More, PageHead, Tag, toast} from '../ui/bits.tsx';
import {asError, usePages} from '../ui/hooks.ts';

type Notice = Schemas['Notification'];
/* Thông báo chỉ mang tên sự kiện; tên lệnh thì lấy đúng chữ đã dùng ở bảng quyền. */
const said = (event: string) => event === 'case.submit' ? 'Hồ sơ mới gửi đến' : (PERMISSIONS as Record<string, {label: string}>)[event]?.label ?? 'Có cập nhật mới';
export function NotificationsPage() {
  const list = usePages<Notice>('notifications', (page, signal) => api.get('/notifications', {query: page, signal})), [busy, setBusy] = useState(false), items = list.data?.items ?? [], fresh = items.filter(n => !n.readAt);
  const read = async () => { const who = session.account; setBusy(true); try { await api.post('/notifications/read', {body: {ids: fresh.slice(0, 100).map(n => n.id)}}); if (session.account === who) await list.reload(); } catch (x) { if (session.account === who) toast(asError(x).message, true); } finally { setBusy(false); } };
  return <><PageHead title="Thông báo">{fresh.length > 0 && <button type="button" className="btn secondary" aria-busy={busy} disabled={busy} onClick={() => void read()}>Đánh dấu đã đọc</button>}</PageHead>
    {list.error && <section className="panel"><Failed error={list.error} retry={() => void list.reload()} what="Chưa tải được thông báo." /></section>}
    {!list.data ? !list.error && <p className="loading" role="status">Đang tải thông báo…</p> : <section className="panel">{items.length === 0 ? <Empty>Chưa có thông báo nào.</Empty> : <ul className="plain">{items.map(n => <li key={n.id}><div className="split"><span>{n.caseId ? <a href={'#case/' + n.caseId}>{said(n.event)}</a> : said(n.event)}<small>{[n.code, moment(n.at)].filter(Boolean).join(' · ')}</small></span>{!n.readAt && <span><Tag tone="green">Mới</Tag></span>}</div></li>)}</ul>}<More list={list} bare /></section>}</>;
}
