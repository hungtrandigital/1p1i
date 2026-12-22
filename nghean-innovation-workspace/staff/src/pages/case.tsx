import {useCallback, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {api, drafts} from '../app.ts';
import {actionLabel, FIELDS, firstTab, goal, message, STATUS, steps, TONE, type CaseDetail, type Status, type Tab} from '../rules/cases.ts';
import {day, moment, size} from '../rules/format.ts';
import {Due, Empty, Facts, Failed, Lines, More, PageHead, Tabs, Tag, toast} from '../ui/bits.tsx';
import {CommandDialog, CommandForm, Rescue, type Command} from '../ui/form.tsx';
import {asError, useAgain, useCan, useLoad, useMe, usePages} from '../ui/hooks.ts';
import {caseCommands, roundCommands, type Lookup} from './case-commands.ts';
import {Evaluate, Result} from './case-review.tsx';

export function CasePage({id}: {id: string}) {
  const can = useCan(), me = useMe(), at = {id}, load = useLoad<CaseDetail>('case:' + id, signal => api.get('/cases/{id}', {params: at, signal})), c = load.data;
  const rounds = useLoad(can('assignment.read') ? 'rounds:' + id : null, signal => api.get('/cases/{id}/rounds', {params: at, signal})), round = rounds.data?.items.find(r => r.id === c?.round?.id) ?? null;
  /* Biên bản luôn hỏi sau vòng và ghi kèm version của vòng lúc hỏi: chỉ được ký trên đúng biên bản đang hiện. */
  const minutes = useLoad(round && can('minutes.read') ? 'minutes:' + round.id : null, async signal => { const {id, version} = round!; return {...await api.get('/rounds/{id}/minutes', {params: {id}, signal}), version}; });
  useAgain(minutes.reload, round?.version); const again = useRef(minutes.reload); again.current = minutes.reload; const read = !!round && !minutes.error && minutes.data?.version === round.version;
  const handlers = useLoad(can('case.set_handler') ? 'handlers' : null, signal => api.get('/handlers', {signal})), units = useLoad('units', signal => api.get('/units', {signal}));
  const [tab, setTab] = useState<Tab | null>(null), [open, setOpen] = useState<string | null>(() => drafts.of(id).find(([, d]) => d.dialog)?.[0] ?? null), [turn, setTurn] = useState(0);
  const around = useCallback(async () => { setTurn(n => n + 1); return await rounds.reload() && await again.current(); }, [rounds.reload]);
  const reload = useCallback(async () => { const ok = await load.reload(), rest = await around(); return ok && rest; }, [load.reload, around]);
  const status = c?.status; useEffect(() => { setTab(null); }, [status]);
  /* Mất quyền xem giữa chừng thì không để lại nội dung cũ trên màn hình. */
  if (!c || (load.error && ['not_found', 'forbidden', 'own_case'].includes(load.error.code))) return load.error ? <Refused error={load.error} retry={() => void load.reload()}><Rescue scope={id} actions={[]} /></Refused> : <><a className="back" href="#cases">Hồ sơ sáng kiến</a><p className="loading" role="status">Đang tải hồ sơ…</p></>;

  const look: Lookup = {handlers: handlers.data?.items.map(h => ({value: h.id, label: h.name})) ?? null, units: units.data?.items.map(u => ({value: u.id, label: u.name})) ?? null,
    handlersNote: handlers.error && <Failed error={handlers.error} retry={() => void handlers.reload()} what="Chưa tải được danh sách cán bộ." />, unitsNote: units.error && <Failed error={units.error} retry={() => void units.reload()} what="Chưa tải được danh sách đơn vị." />};
  const x = caseCommands(c, {changed: async d => { load.put(d); await around(); }, reload}, look), may = (cmd: {action: string}) => c.actions.includes(cmd.action), rc = round && roundCommands(c, round, {reload}, me.name, {minutes: read, reviews: true});
  /* Bảng bước của hồ sơ cũng có `decision.create`, nhưng quyết định được hay không là theo vòng. */
  const actions = [...c.actions.filter(a => a !== 'decision.create'), ...(round?.actions ?? []), ...(can('note.add') ? ['note.add'] : [])], ask = (cmd: Command<never>) => setOpen(cmd.id);
  /* Hộp thoại đang mở mà hồ sơ đã sang bước khác thì đóng lại; chữ trong đó hiện ở phần "chưa gửi được". */
  const dialogs = [...Object.values(x), ...(rc && round ? [rc.returnMinutes, rc.correct, ...round.assignments.flatMap(a => [rc.withdraw(a.id, a.expert.name), rc.paper(a.id, a.expert.name)])] : [])] as Command<unknown>[], opened = dialogs.find(d => d.id === open && actions.includes(d.action)) ?? null;
  const button = (cmd: Command<CaseDetail> | Command<{id: string}>, tone: 'primary' | 'secondary' | 'quiet' = 'secondary', label = cmd.title) => may(cmd) && <button key={cmd.id} type="button" className={'btn ' + tone} onClick={() => setOpen(cmd.id)}>{label}</button>;
  const returned = minutes.data?.items[0]?.returned?.reason ?? null, missing = c.missing.length > 0;
  const to = rounds.data ? goal(c, round) : null, jump = () => { setTab(to!.tab); requestAnimationFrame(() => requestAnimationFrame(() => { const box = document.getElementById(to!.id); box?.scrollIntoView({block: 'start'}); box?.focus({preventScroll: true}); })); };
  const now: ReactNode[] = [
    to && <button key="to" type="button" className="btn primary" onClick={jump}>{to.label}</button>,
    may(x.startReview) && <CommandForm key="start" command={x.startReview} />, may(x.markEligible) && !missing && c.classes && <CommandForm key="eligible" command={x.markEligible} />, button(x.addVersion, 'primary'),
    c.decision?.outcome !== 'rejected' && button(x.startFollow, 'primary'), button(x.addFollow, 'primary'), c.round?.state !== 'minuted' && button(x.requestSupplement, missing ? 'primary' : 'secondary'), button(x.reopen), button(x.close, 'quiet')].filter(Boolean);
  const tabs: [Tab, string][] = [['dossier', 'Hồ sơ'], ['classify', 'Phân loại'], ['evaluate', 'Thẩm định'], ['result', 'Kết quả'], ['history', 'Lịch sử']], shown = tab ?? firstTab(c);
  const classify = drafts.get(x.classify.id) && shown !== 'classify' && may(x.classify);
  return <>
    <a className="back" href="#cases">Hồ sơ sáng kiến</a>
    <PageHead title={c.title ?? 'Nội dung hồ sơ đã xóa'} note={`${c.code} · Phiên bản ${c.current} · Nhận ngày ${day(c.receivedAt)}`}><div className="row">{c.urgent && <Tag tone="red">Ưu tiên</Tag>}<Tag tone={TONE[c.status]}>{STATUS[c.status]}</Tag><Due at={c.dueAt} overdue={c.overdue} />{button(x.setHandler, 'secondary', c.handler ? 'Phụ trách: ' + c.handler.name : 'Giao phụ trách')}{button(x.extendDue, 'secondary', 'Gia hạn')}{look.units?.length !== 1 && button(x.transferUnit, 'secondary', 'Chuyển đơn vị')}</div></PageHead>
    {load.error && <section className="panel"><Failed error={load.error} retry={() => void reload()} what="Chưa cập nhật được hồ sơ." /></section>}
    <Rescue scope={id} actions={rounds.loading && !rounds.data ? drafts.of(id).map(([, d]) => d.action) : actions} />
    <ol className="steps" ref={showStep}>{steps(c).map(s => <li key={s.key} className={'step-' + s.state} aria-current={s.state === 'now' ? 'step' : undefined}>{s.label}{s.state === 'skipped' && <span className="sr"> (không qua bước này)</span>}</li>)}</ol>
    <section className="next"><p>{message(c, round, returned)}</p>{now.length > 0 && <div className="row">{now}</div>}</section>
    {classify && <p className="notice" role="status">Phần phân loại đang chọn dở, chưa lưu.</p>}
    <Tabs items={tabs} value={shown} pick={(k: Tab) => setTab(k)}>
      {shown === 'dossier' && <Dossier c={c} evaluated={round?.caseVersion ?? null} />}
      {shown === 'classify' && <section className="panel" id="do-classify" tabIndex={-1} aria-label="Phân loại nghiệp vụ"><h2>Phân loại nghiệp vụ</h2>{may(x.classify) ? <CommandForm pairs command={x.classify} /> : c.classes ? <Classes c={c} /> : <Empty>Hồ sơ chưa được phân loại. Phân loại được thực hiện ở bước rà soát.</Empty>}</section>}
      {shown === 'evaluate' && <Evaluate c={c} rounds={rounds} minutes={minutes} read={read} reload={reload} ask={ask} me={me} turn={turn} />}
      {shown === 'result' && <Result c={c} round={round} x={x} ask={ask} turn={turn} />}
      {shown === 'history' && <History id={id} turn={turn} />}
    </Tabs>
    {opened && <CommandDialog key={opened.id} command={opened} wide={opened.id === x.addVersion.id} close={() => setOpen(null)} />}
  </>;
}

/* Màn hình hẹp: kéo bước hiện tại vào tầm nhìn. */
const showStep = (list: HTMLOListElement | null) => { const now = list?.querySelector<HTMLElement>('[aria-current]'); if (list && now) list.scrollLeft = Math.max(0, now.offsetLeft - list.offsetLeft - 60); };
function Refused({error, retry, children}: {error: ReturnType<typeof asError>; retry(): void; children: ReactNode}) {
  const own = error.code === 'own_case', gone = error.code === 'not_found' || error.code === 'forbidden' || error.code === 'invalid_request';
  return <>{children}<PageHead title={own ? 'Bạn không xử lý được hồ sơ này' : gone ? 'Không mở được hồ sơ' : 'Chưa tải được hồ sơ'} note={own ? error.message : gone ? 'Hồ sơ không tồn tại hoặc không thuộc phạm vi của bạn.' : error.message}><div className="row">{!own && !gone && <button type="button" className="btn primary" onClick={retry}>Thử lại</button>}<a className="btn secondary" href="#cases">Về danh sách</a></div></PageHead></>;
}

function Classes({c}: {c: CaseDetail}) {
  const x = caseCommands(c, {changed: async () => {}, reload: async () => true}, {handlers: null, units: null}).classify;
  return <div className="dims">{x.fields!.map(f => <div key={f.name} className="dim"><span className="muted">{f.label}</span><b>{f.options!.find(o => o.value === x.initial![f.name])?.label}</b></div>)}</div>;
}

function Dossier({c, evaluated}: {c: CaseDetail; evaluated: number | null}) {
  const can = useCan(), [n, setN] = useState<number | null>(null), old = n !== null && n !== c.current ? n : null;
  const version = useLoad(old ? `version:${c.id}:${old}` : null, signal => api.get('/cases/{id}/versions/{n}', {params: {id: c.id, n: old!}, signal}));
  const content = old ? version.data?.content : c.content, files = old ? version.data?.files ?? [] : c.files, ids = Object.keys(FIELDS) as (keyof typeof FIELDS)[], filled = (need: boolean) => { const of = ids.filter(k => FIELDS[k].required === need); return of.filter(k => c.content?.[k].trim()).length + '/' + of.length; };
  return <div className="two"><section className={'panel' + (content ? ' reads' : '')} aria-busy={version.loading}>
    {old && version.error ? <Failed error={version.error} retry={() => void version.reload()} what="Chưa tải được phiên bản này." /> : old && !version.data ? <p className="loading">Đang tải phiên bản {old}…</p> : !content ? <Empty>Nội dung đã được xóa theo yêu cầu của tác giả.</Empty>
      : ids.map(k => <div key={k} className="read"><h3>{FIELDS[k].label}{!FIELDS[k].required && <span className="muted"> (tùy chọn)</span>}</h3>{content[k].trim() ? <p><Lines text={content[k]} /></p> : <p className={FIELDS[k].required ? 'missing' : 'muted'}>{FIELDS[k].required ? 'Còn thiếu' : 'Chưa cung cấp'}</p>}</div>)}</section>
    <div className="stack">{can('note.read') && <Notes id={c.id} />}
      <aside className="panel"><h2>Thông tin chung</h2><Facts rows={[c.content && ['Mức đầy đủ', <>{filled(true)} mục bắt buộc<br />{filled(false)} mục tùy chọn</>], ['Tác giả, nhóm', c.author.name ?? 'Đã xóa'], ['Đơn vị', c.author.org || 'Chưa cung cấp'], c.members.length > 1 && ['Thành viên', c.members.map(m => m.name).join(', ')], ['Liên hệ', c.contactEmail || c.contactPhone ? <>{c.contactEmail}{c.contactEmail && c.contactPhone && <br />}{c.contactPhone}</> : 'Chưa cung cấp'],
        ['Luồng tiếp nhận', c.problem ? 'Giải bài toán' : 'Sáng kiến tự đề xuất'], c.problem && ['Bài toán', c.problem.code + (c.problem.title ? ' · ' + c.problem.title : '')], ['Nguồn', c.source === 'portal' ? 'Gửi trên cổng' : 'Nộp trực tiếp'], ['Đơn vị quản lý', c.unit.name], c.supplementCount > 0 && ['Số lần bổ sung', c.supplementCount]]} />
        <h2>Tệp đính kèm</h2>{files.length ? <ul className="plain files">{files.map(f => <li key={f.id}><FileLink file={f} /></li>)}</ul> : <Empty>{old ? 'Phiên bản này không có tệp.' : 'Hồ sơ không có tệp.'}</Empty>}
        {c.versions.length > 1 && <label className="field gap"><span>Xem phiên bản</span><select value={n ?? c.current} onChange={e => setN(Number(e.target.value))}>{[...c.versions].reverse().map(v => <option key={v.n} value={v.n}>Phiên bản {v.n}, gửi {moment(v.submittedAt)}{v.n === evaluated ? ', đang thẩm định' : ''}</option>)}</select></label>}</aside></div></div>;
}
const SCAN = {pending: 'Đang quét an toàn, chưa tải được', infected: 'Tệp bị chặn vì không an toàn', failed: 'Chưa quét được tệp', clean: ''};
export async function save(path: '/files/{id}/content' | '/reviews/{id}/paper', id: string) {
  try { const {blob, name} = await api.download(path, id), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000); }
  catch (e) { toast('Chưa tải được tệp. ' + asError(e).message, true); }
}
const FileLink = ({file}: {file: CaseDetail['files'][number]}) => file.scan === 'clean' ? <><button type="button" className="link" onClick={() => void save('/files/{id}/content', file.id)}>{file.name}</button><small>{size(file.size)}</small></> : <>{file.name}<small>{SCAN[file.scan]}</small></>;

function Notes({id}: {id: string}) {
  const can = useCan(), list = usePages('notes:' + id, (query, signal) => api.get('/cases/{id}/notes', {params: {id}, query, signal}), 10);
  const command = useMemo<Command<unknown>>(() => ({id: id + ':note.add', scope: id, action: 'note.add', title: 'Ghi chú nội bộ', submit: 'Thêm ghi chú', said: 'Đã thêm ghi chú.', fields: [{name: 'text', label: 'Thêm ghi chú', kind: 'area', rule: {required: true}, hint: 'Chỉ cán bộ thấy. Tác giả và chuyên gia không thấy ghi chú này.'}], send: (v, {key}) => api.post('/cases/{id}/notes', {params: {id}, body: {text: v.text!}, key}), done: list.reload}), [id, list.reload]);
  return <section className="panel"><h2>Ghi chú nội bộ</h2>{list.error && <Failed error={list.error} retry={() => void list.reload()} what="Chưa tải được ghi chú." />}{list.data && list.data.items.length > 0 && <><ul className="plain">{list.data.items.map(n => <li key={n.id}>{n.text === null ? <span className="muted">Nội dung đã xóa</span> : <Lines text={n.text} />}<small>{n.by.name} · {moment(n.at)}</small></li>)}</ul><More list={list} bare /></>}{can('note.add') && <CommandForm command={command} tone="secondary" />}</section>;
}
function History({id, turn}: {id: string; turn: number}) {
  const list = usePages(`audit:${id}:${turn}`, (query, signal) => api.get('/cases/{id}/audit', {params: {id}, query, signal})), state = (s: string | null) => s && (STATUS[s as Status] ?? null);
  return <section className="panel">{list.error ? <Failed error={list.error} retry={() => void list.reload()} what="Chưa tải được lịch sử." /> : !list.data ? <p className="loading">Đang tải lịch sử…</p> : list.data.items.length === 0 ? <Empty>Chưa có thao tác nào.</Empty>
    : <><ul className="plain">{list.data.items.map(l => { const from = state(l.from), to = state(l.to); return <li key={l.id}><b>{actionLabel(l.action)}</b>{to && from !== to && <span className="detail">{from ? `${from} → ${to}` : to}</span>}{l.fields.includes('same_person') && <span className="detail">Một người vừa lập biên bản vừa quyết định</span>}<small>{l.actor.name ?? {portal: 'Tác giả', staff: 'Cán bộ', system: 'Hệ thống'}[l.actor.kind]} · {moment(l.at)}</small></li>; })}</ul><More list={list} bare /></>}</section>;
}
