import {useEffect, useRef, useState} from 'react';
import {api, drafts, session} from '../app.ts';
import type {Schemas} from '../api/client.ts';
import {ApiError} from '../api/client.ts';
import {plain} from '../rules/drafts.ts';
import {DIMS, type Tone} from '../rules/cases.ts';
import {inviteText, loginFor} from '../rules/account.ts';
import {unsure} from '../rules/submit.ts';
import {moment, num} from '../rules/format.ts';
import {Dialog, Empty, Facts, Failed, More, PageHead, Tag, toast} from '../ui/bits.tsx';
import {CommandDialog, CommandForm, Rescue, type Command, type Field} from '../ui/form.tsx';
import {supportText, useSupport} from '../ui/help.tsx';
import {useCan, useLater, useLoad, usePages} from '../ui/hooks.ts';

type Expert = Schemas['Expert']; type Made = {login: string; password: string | null; expert: Expert}; type Sector = Expert['sectors'][number];
/* Người ngoài trung tâm không được xem liên hệ và tài khoản: máy chủ để trống thì trang không hiện, không nói là “Chưa có”. */
const accountTag = (a: Expert['account']) => a && <Tag tone={ACCOUNT[a][1]}>{ACCOUNT[a][0]}</Tag>;
const ACCOUNT: Record<NonNullable<Expert['account']>, [string, Tone]> = {none: ['Chưa có tài khoản', 'amber'], invited: ['Đã gửi lời mời', 'blue'], expired: ['Lời mời hết hạn', 'amber'], linked: ['Đang dùng', 'green'], suspended: ['Đang khóa', 'red']};
const sectorOptions = Object.entries(DIMS.sector.items).map(([value, label]) => ({value, label}));
const fields = (twin: boolean): Field[] => [{name: 'name', label: 'Họ tên, học hàm, học vị', rule: {required: true}}, {name: 'phone', label: 'Số điện thoại', rule: {like: 'phone'}}, {name: 'email', label: 'Email', kind: 'email', rule: {like: 'email'}}, {name: 'title', label: 'Chức danh'}, {name: 'org', label: 'Đơn vị'}, {name: 'field', label: 'Chuyên môn'}, {name: 'sectors', label: 'Lĩnh vực chấm được', kind: 'checks', options: sectorOptions, rule: {required: true}},
  ...(twin ? [{name: 'twin', label: 'Đây là người khác, chỉ trùng tên và đơn vị', kind: 'agree', rule: {required: true}} as const] : [])];
const input = (v: Record<string, string>) => ({name: v.name ?? '', title: v.title ?? '', org: v.org ?? '', field: v.field ?? '', sectors: (v.sectors ?? '').split(',').filter(Boolean) as Sector[], email: v.email || null, phone: v.phone || null});

export function ExpertsPage() {
  const can = useCan(), manage = can('expert.manage'), [q, setQ] = useState(''), [sector, setSector] = useState(''), [adding, setAdding] = useState(false), [twin, setTwin] = useState(false), late = useLater(plain(q));
  const list = usePages<Expert>(`experts:${late}:${sector}`, (page, signal) => api.get('/experts', {query: {...page, q: late || undefined, sector: (sector || undefined) as Sector | undefined}, signal}));
  const add: Command<Expert> = {id: 'new-expert', scope: 'new-expert', action: 'expert.manage', title: 'Thêm chuyên gia', submit: 'Thêm chuyên gia', said: 'Đã thêm chuyên gia. Tiếp theo là tạo tài khoản.', fields: fields(twin),
    send: (v, {key}) => api.post('/experts', {body: {...input(v), allowDuplicate: v.twin === 'yes'}, key}).catch((e: unknown) => { if (e instanceof ApiError && e.code === 'duplicate') setTwin(true); throw e; }), done: (e, here) => { if (here) location.hash = 'expert/' + e.id; }};
  return <><PageHead title="Chuyên gia" note="Chuyên gia không phải tự đăng ký: cán bộ tạo tài khoản rồi gửi cho họ.">{can('expert.manage') && <button type="button" className="btn primary" onClick={() => { setTwin(false); setAdding(true); }}>Thêm chuyên gia</button>}</PageHead>
    <div className="filters open" role="search"><input type="search" value={q} maxLength={100} onChange={e => setQ(e.target.value)} placeholder="Tìm theo tên, đơn vị, chuyên môn" aria-label="Tìm chuyên gia" /><select value={sector} onChange={e => setSector(e.target.value)} aria-label="Lĩnh vực"><option value="">Mọi lĩnh vực</option>{sectorOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>
    {list.error && <section className="panel"><Failed error={list.error} retry={() => void list.reload()} what="Chưa tải được danh sách chuyên gia." /></section>}
    {!list.data ? !list.error && <p className="loading" role="status">Đang tải danh sách…</p> : list.data.items.length === 0 ? <section className="panel"><Empty>{late || sector ? 'Không có chuyên gia phù hợp.' : 'Chưa có chuyên gia nào.'}</Empty></section>
      : <div className={'panel flush' + (list.loading ? ' stale' : '')}><div className="scroll"><table className="list cards"><thead><tr>{['Chuyên gia', 'Chuyên môn', 'Việc đang chấm', 'Tham gia', ...(manage ? ['Tài khoản'] : [])].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{list.data.items.map(e => <tr key={e.id}><td><a href={'#expert/' + e.id}>{e.name}</a><small>{[e.title, e.org].filter(Boolean).join(' · ')}</small>{(e.phone || e.email) && <small>{e.phone ?? e.email}</small>}</td><td className="wide">{e.field || <span className="muted">Chưa ghi</span>}</td><td className="wide">{e.openAssignments ? num(e.openAssignments) + ' hồ sơ' : <span className="muted">Không có</span>}</td><td className={e.status === 'paused' ? undefined : 'wide'}>{e.status === 'paused' ? <Tag tone="gray">Tạm ngừng</Tag> : 'Đang nhận hồ sơ'}</td>{manage && <td>{accountTag(e.account)}</td>}</tr>)}</tbody></table></div><More list={list} /></div>}
    {adding && <CommandDialog command={add} wide close={() => setAdding(false)} />}</>;
}

export function ExpertPage({id}: {id: string}) {
  const can = useCan(), manage = can('expert.manage'), load = useLoad<Expert>('expert:' + id, signal => api.get('/experts/{id}', {params: {id}, signal})), support = useSupport(), e = load.data, [open, setOpen] = useState<string | null>(null), [made, setMade] = useState<Made | null>(null), [lost, setLost] = useState(false), at = {id};
  if (!e) return load.error ? <PageHead title="Không mở được chuyên gia" note={load.error.message}><div className="row"><button type="button" className="btn primary" onClick={() => void load.reload()}>Thử lại</button><a className="btn secondary" href="#experts">Về danh sách</a></div></PageHead> : <p className="loading" role="status">Đang tải…</p>;
  const base = (action: string, title: string, submit = title) => ({id: id + ':' + action, scope: id, action, title, submit, version: e.version, stale: load.reload}), put = (x: Expert) => load.put(x), got = (x: Made, here: boolean) => { load.put(x.expert); setLost(false); if (here) setMade(x); else toast('Tài khoản đã được cấp nhưng bạn đã rời trang nên mật khẩu không hiện được. Hãy mở lại chuyên gia này và cấp lại mật khẩu.', true); };
  /* Mất câu trả lời thì mật khẩu cũng mất: xem lại tình trạng tài khoản để chỉ đúng việc cần làm. */
  const secret = async (key: string, go: Promise<Made>) => { const who = session.account; try { return await go; } catch (x) { if (x instanceof ApiError && unsure(x.code) && session.account === who) { setLost(true); const now = await api.get('/experts/{id}', {params: at}).catch(() => null); if (now && session.account === who) { load.put(now); if (e.account !== 'linked' && now.account === 'linked') drafts.drop(key); } } throw x; } };
  const signin = (hint: string): Field => ({name: 'login', label: 'Tên đăng nhập', rule: {required: true}, hint});
  const x = {
    edit: {...base('updateExpert', 'Sửa thông tin', 'Lưu'), said: 'Đã lưu.', done: put, fields: fields(false), initial: {name: e.name, title: e.title, org: e.org, field: e.field, sectors: e.sectors.join(), email: e.email ?? '', phone: e.phone ?? ''}, send: (v, {version, key}) => api.put('/experts/{id}', {params: at, body: {version, ...input(v)}, key})} as Command<Expert>,
    pause: {...base('pauseExpert', 'Tạm ngừng giao việc', 'Tạm ngừng'), said: 'Đã tạm ngừng.', done: put, fields: [{name: 'reason', label: 'Lý do', kind: 'area', rule: {required: true, min: 10}}], send: (v, {version, key}) => api.post('/experts/{id}/pause', {params: at, body: {version, reason: v.reason!}, key})} as Command<Expert>,
    resume: {...base('resumeExpert', 'Giao việc trở lại'), said: 'Chuyên gia nhận hồ sơ trở lại.', done: put, send: (_, {version, key}) => api.post('/experts/{id}/resume', {params: at, body: {version}, key})} as Command<Expert>,
    create: {...base('createExpertAccount', 'Tạo tài khoản'), said: 'Đã tạo tài khoản.', unsureNote: 'Bấm lại lần nữa. Nếu trang báo không hiện được mật khẩu thì hãy cấp lại.', done: got, initial: {login: loginFor(e)}, fields: [signin('Số điện thoại, email, hoặc tên ngắn không dấu như hoangduy. Nên dùng số điện thoại vì dễ nhớ.')], send: (v, {version, key}) => secret(id + ':createExpertAccount', api.post('/experts/{id}/account', {params: at, body: {version, login: v.login!}, key}))} as Command<Made>,
    reissue: {...base('reissueExpertPassword', 'Cấp lại mật khẩu'), said: 'Đã cấp mật khẩu mới.', unsureNote: 'Bấm lại lần nữa. Nếu trang báo không hiện được mật khẩu thì hãy cấp lại.', done: got, initial: {login: e.login ?? ''}, fields: [signin('Mật khẩu cũ hết tác dụng ngay và chuyên gia phải đăng nhập lại. Phiếu đang chấm đã lưu vẫn còn.')], send: (v, {version, key}) => secret(id + ':reissueExpertPassword', api.post('/experts/{id}/account/password', {params: at, body: {version, login: v.login === e.login ? null : v.login!}, key}))} as Command<Made>,
    suspend: {...base('suspendExpertAccount', 'Khóa tài khoản'), said: 'Đã khóa tài khoản.', done: put, note: <p>{e.name} sẽ bị đăng xuất và không đăng nhập được cho tới khi mở lại. Phiếu đã nộp không bị ảnh hưởng.</p>, send: (_, {version, key}) => api.post('/experts/{id}/account/suspend', {params: at, body: {version}, key})} as Command<Expert>,
    restore: {...base('restoreExpertAccount', 'Mở lại tài khoản'), said: 'Đã mở lại tài khoản.', done: put, send: (_, {version, key}) => api.post('/experts/{id}/account/restore', {params: at, body: {version}, key})} as Command<Expert>,
    invite: {...base('inviteExpert', 'Gửi lời mời qua email', e.account === 'none' ? 'Gửi lời mời qua email' : 'Gửi lại lời mời'), said: 'Đã gửi lời mời.', done: put, send: (_, {version, key}) => api.post('/experts/{id}/invite', {params: at, body: {version}, key})} as Command<Expert>,
    revoke: {...base('revokeExpertInvite', 'Thu hồi lời mời'), said: 'Đã thu hồi lời mời.', done: put, send: (_, {version, key}) => api.post('/experts/{id}/revoke-invite', {params: at, body: {version}, key})} as Command<Expert>,
  };
  /* Nút nào hiện là do máy chủ trả về. */
  const may = (k: keyof typeof x) => (e.actions as string[]).includes(x[k].action), has = e.account === 'linked' || e.account === 'suspended', b = (k: keyof typeof x, tone = 'secondary') => may(k) && <button type="button" className={'btn ' + tone} onClick={() => setOpen(k)}>{x[k].title}</button>, opened = open && may(open as keyof typeof x) && x[open as keyof typeof x];
  return <><a className="back" href="#experts">Chuyên gia</a><PageHead title={e.name} note={[e.title, e.org].filter(Boolean).join(' · ')}><div className="row">{e.status === 'paused' && <Tag>Tạm ngừng</Tag>}{b('edit')}{may('resume') && <CommandForm command={x.resume} tone="secondary" />}{b('pause')}</div></PageHead>
    {load.error && <section className="panel"><Failed error={load.error} retry={() => void load.reload()} what="Chưa cập nhật được." /></section>}<Rescue scope={id} actions={e.actions} />
    <div className={manage ? 'two' : undefined}>{manage && <section className="panel"><h2>Tài khoản {accountTag(e.account)}</h2>
      {has ? <Facts rows={[['Tên đăng nhập', e.login], e.password && ['Mật khẩu', <>{{issued: 'Cán bộ cấp', reissued: 'Cán bộ cấp lại', invite: 'Tự đặt qua lời mời', reset: 'Tự đặt lại', self: 'Tự đổi'}[e.password.how]}, {moment(e.password.at)}{['issued', 'reissued'].includes(e.password.how) && ', ' + e.password.by.name}</>]]} /> : <p>{e.account === 'none' ? 'Tạo tài khoản rồi gửi cho chuyên gia qua Zalo, tin nhắn hoặc email. Họ chỉ việc đăng nhập.' : 'Chuyên gia chưa nhận lời mời. Có thể tạo tài khoản ngay, không cần chờ.'}</p>}
      {lost && has && !made && <p className="notice" role="alert">Kết nối bị đứt nên không nhận được mật khẩu vừa tạo. Hãy bấm “Cấp lại mật khẩu” để có mật khẩu mới.</p>}
      {has && <p className="hint">Mật khẩu không xem lại được. Chuyên gia quên thì cấp mật khẩu mới.</p>}
      <div className="row gap">{b('create', 'primary')}{b('reissue', 'primary')}{b('suspend')}{may('restore') && <CommandForm command={x.restore} tone="secondary" />}</div>
      {!has && can('expert.invite') && <details className="gap"><summary>Cách khác: mời qua email</summary>{e.email ? <><p>Chuyên gia nhận email và tự đặt mật khẩu. Hợp với người quen dùng web.</p><div className="row">{may('invite') && <CommandForm command={x.invite} tone="secondary" />}{may('revoke') && <CommandForm command={x.revoke} tone="quiet" />}</div></> : <p>Cần có email của chuyên gia trước.</p>}</details>}</section>}
      <aside className="panel"><h2>Thông tin</h2><Facts rows={[manage && ['Điện thoại', e.phone ?? 'Chưa có'], manage && ['Email', e.email ?? 'Chưa có'], ['Chuyên môn', e.field || 'Chưa ghi'], ['Lĩnh vực', e.sectors.map(s => DIMS.sector.items[s]).join(', ')], ['Đang chấm', e.openAssignments ? num(e.openAssignments) + ' hồ sơ' : 'Không có'], e.status === 'paused' && ['Tạm ngừng', (e.pausedBy === 'self' ? 'Chuyên gia tự đặt' : 'Cán bộ đặt') + (e.pauseReason ? ': ' + e.pauseReason : '')]]} /></aside></div>
    {opened && <CommandDialog key={open} command={opened as Command<unknown>} wide={open === 'edit'} close={() => setOpen(null)} />}{made && <Handover made={made} help={supportText(support.data)} close={() => setMade(null)} />}</>;
}

/* Mật khẩu chỉ nằm trong hộp thoại này, không vào Drafts, không ghi xuống máy. Đóng là hết. */
function Handover({made, help, close}: {made: Made; help: string | null; close(): void}) {
  const {login, password, expert} = made, [copied, setCopied] = useState(false), [away, setAway] = useState(() => !document.hasFocus()), box = useRef<HTMLTextAreaElement>(null), [text, setText] = useState(() => password ? inviteText({name: expert.name, address: location.origin, login, password, help}) : '');
  useEffect(() => { if (!password || copied) return; const stay = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', stay); return () => removeEventListener('beforeunload', stay); }, [password, copied]);
  useEffect(() => { const out = () => setAway(true), back = () => setAway(false); addEventListener('blur', out); addEventListener('focus', back); return () => { removeEventListener('blur', out); removeEventListener('focus', back); }; }, []);
  const settled = useRef(false); useEffect(() => { const who = session.account; return () => { if (password && !settled.current && session.account === who) toast('Hộp mật khẩu đã đóng khi chưa sao chép. Nếu chưa ghi lại, hãy cấp lại mật khẩu.', true); }; }, []);
  const shut = () => { if (copied || confirm('Bạn chưa sao chép. Đóng rồi thì không xem lại được mật khẩu này. Vẫn đóng?')) { settled.current = true; close(); } };
  if (!password) return <Dialog title="Tài khoản đã được tạo" close={close}><p>Kết nối bị đứt nên mật khẩu không hiện lại được. Hãy đóng hộp này rồi bấm “Cấp lại mật khẩu” để có mật khẩu mới.</p><div className="row end"><button type="button" className="btn primary" onClick={close}>Đã hiểu</button></div></Dialog>;
  /* Đang ở cửa sổ khác thì che mật khẩu, kể cả khi trang vẫn nằm cạnh bên. */
  const secret = (x: string) => <span className="secret">{away ? '••••••••' : x}</span>;
  const copy = () => navigator.clipboard.writeText(text).then(() => { setCopied(true); settled.current = true; toast('Đã sao chép. Dán vào Zalo hoặc email để gửi.'); }, () => { box.current?.select(); toast('Trình duyệt không cho sao chép tự động. Phần chữ đã được chọn, hãy sao chép bằng tay.', true); });
  return <Dialog title={'Gửi tài khoản cho ' + expert.name} close={shut}>
    <p className="notice"><b>Mật khẩu chỉ hiện một lần.</b> Đóng hộp này là không xem lại được, chỉ có thể cấp mật khẩu mới.</p>
    <Facts rows={[['Trang đăng nhập', location.origin], ['Tên đăng nhập', <span className="secret">{login}</span>], ['Mật khẩu', secret(password)]]} />
    {away && <p className="muted" role="status">Đang che mật khẩu vì cửa sổ khác được chọn. Bấm vào trang này để hiện lại.</p>}
    <div className="field gap"><label htmlFor="handover">Tin nhắn gửi chuyên gia</label><textarea id="handover" ref={box} rows={9} autoComplete="off" className={away ? 'veiled' : undefined} value={text} onChange={e => setText(e.target.value)} /></div>
    <div className="row end"><button type="button" className="btn primary" onClick={() => void copy()} autoFocus>Sao chép tin nhắn gửi chuyên gia</button><button type="button" className="btn secondary" onClick={shut}>Đóng</button></div></Dialog>;
}
