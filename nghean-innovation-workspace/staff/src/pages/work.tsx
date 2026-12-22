import {useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode} from 'react';
import {api, drafts, session} from '../app.ts';
import {ApiError, type Schemas} from '../api/client.ts';
import {FIELDS, OUTCOME} from '../rules/cases.ts';
import {day, moment, num, size} from '../rules/format.ts';
import type {Route} from '../rules/route.ts';
import {draftBody, finalBody, gaps, LIMIT, resume, SCORES, Sheet, tooLong, total, unfinished, type Criterion, type Task} from '../rules/sheet.ts';
import {explain, prepare, unsure} from '../rules/submit.ts';
import {plain, same, type Pending, type Values, straight, tidy} from '../rules/drafts.ts';
import {Brand, Cover, Failed, hush, Lines, More, SignOut, Toast, useTitle} from '../ui/bits.tsx';
import {CommandForm, Rescue} from '../ui/form.tsx';
import {Help} from '../ui/help.tsx';
import {asError, useLoad, useMe, usePages, type Loaded} from '../ui/hooks.ts';
import {save} from './save.ts';
import {signOut} from './login.tsx';

type Card = Schemas['MyAssignment'] extends infer T ? Pick<T & Task, 'id' | 'own' | 'code' | 'title' | 'state' | 'live' | 'assignedAt' | 'dueAt' | 'overdue' | 'version'> : never;
const open = (c: Card) => c.live && (c.state === 'pending' || c.state === 'accepted'), go = (hash: string) => { location.hash = hash; };
const deadline = (c: Pick<Card, 'dueAt' | 'overdue'>) => c.dueAt && <p className={c.overdue ? 'late' : 'muted'}>{c.overdue ? 'Đã quá hạn ngày ' : 'Hạn nộp: '}{day(c.dueAt)}{c.overdue && '. Vẫn nộp được.'}</p>;

/* Trang của chuyên gia: không thanh điều hướng, chữ to, mỗi màn hình một việc. */
export function ExpertShell({route, hash}: {route: Route; hash: string}) {
  const me = useMe(), main = useRef<HTMLElement>(null), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } scrollTo(0, 0); main.current?.focus({preventScroll: true}); }, [hash]);
  useEffect(() => hush, []);
  return <><div className="easy"><header><Brand href="#work" /><p><b>{me.name}</b><SignOut signOut={signOut} className="btn secondary" id="signout" /></p></header>
    <main id="main" tabIndex={-1} ref={main}>{route.page === 'review' ? <ReviewPage key={route.id} id={route.id} step={route.step} /> : route.page === 'pause' ? <PausePage /> : /* Địa chỉ lạ hay của người dùng trước trên máy này: cứ đưa về việc được giao. */ <WorkPage straight={route.page !== 'work'} />}</main>
    <footer><Help /></footer></div><Cover signOut={signOut} /><Toast /></>;
}
function Screen({title, name, children}: {title: string; name?: string; children: ReactNode}) { useTitle(name ?? title); return <><h1>{title}</h1>{children}</>; }
const Back = () => <p><a className="btn secondary" href="#work">Về danh sách việc</a></p>;

function WorkPage({straight}: {straight: boolean}) {
  const me = useMe(), list = usePages<Card>('my-work', (query, signal) => api.get('/my/assignments', {query, signal})), items = list.data?.items, todo = items?.filter(open) ?? [], rest = items?.filter(c => !open(c)) ?? [], only = straight && list.data && !list.data.nextCursor && todo.length === 1 ? todo[0]!.id : null;
  /* Chỉ có một việc thì vào thẳng việc đó, khỏi phải chọn. */
  useEffect(() => { if (only) location.replace('#review/' + only); }, [only]);
  if (!items) return list.error ? <Screen title="Chưa tải được danh sách hồ sơ"><Failed error={list.error} retry={() => void list.reload()} what="" /></Screen> : <p className="loading" role="status">Đang tải…</p>;
  if (only) return <p className="loading" role="status">Đang mở hồ sơ…</p>;
  return <Screen title={'Kính chào ' + me.name}><p className="lead">{todo.length ? `Có ${todo.length} hồ sơ cần chấm.` : 'Hiện không có hồ sơ nào cần chấm. Khi có, hồ sơ sẽ hiện ở đây.'}</p>
    {list.error && <Failed error={list.error} retry={() => void list.reload()} what="Chưa cập nhật được danh sách." />}
    {todo.map(c => <section key={c.id} className="panel"><h2>{c.own ? 'Một hồ sơ có liên quan tới Quý chuyên gia' : c.title ?? 'Hồ sơ ' + c.code}</h2>{c.own ? <p>Tác giả hoặc người trong nhóm không chấm hồ sơ này. Hãy báo lại để ban tổ chức chọn người khác.</p> : deadline(c)}<a className="btn primary" href={'#review/' + c.id}>{c.own ? 'Báo lại' : c.state === 'accepted' ? 'Chấm tiếp' : 'Xem và chấm'}<span className="sr">: {c.title}</span></a></section>)}
    {rest.length > 0 && <section><h2>Hồ sơ trước đây</h2><ul className="plain">{rest.map(c => <li key={c.id}>{c.state === 'submitted' && !c.own ? <a href={'#review/' + c.id}>{c.title ?? 'Hồ sơ ' + c.code}</a> : <span>{c.own ? 'Hồ sơ có liên quan tới Quý chuyên gia' : c.title ?? 'Hồ sơ ' + c.code}</span>}<small>{c.state === 'submitted' ? 'Đã nộp phiếu' : c.state === 'recused' ? 'Đã báo không chấm' : 'Không còn được giao'}</small></li>)}</ul></section>}
    <More list={list} bare /><p className="quiet-link"><a href="#pause">Tạm ngừng nhận hồ sơ mới</a></p></Screen>;
}

function ReviewPage({id, step}: {id: string; step: string}) {
  const load = useLoad<Task>('my:' + id, signal => api.get('/my/assignments/{id}', {params: {id}, signal})), t = load.data, own = load.error?.code === 'own_case', card = useLoad(own ? 'my-card:' + id : null, signal => api.get('/my/assignments', {query: {limit: 100}, signal}));
  if (own) { const c = card.data?.items.find(x => x.id === id); return card.error ? <Failed error={card.error} retry={() => void card.reload()} what="Chưa tải được việc này." /> : !card.data ? <p className="loading" role="status">Đang tải…</p> : c && open(c) ? <Conflict id={id} version={c.version} own reload={card.reload} /> : <Over text="Hồ sơ này không còn được giao để chấm." />; }
  if (load.error && (!t || load.error.code === 'not_found')) return load.error.code === 'not_found' ? <><Rescue scope={id} actions={[]} /><Over text="Hồ sơ này không còn được giao để chấm." /></> : <Screen title="Chưa mở được hồ sơ"><Failed error={load.error} retry={() => void load.reload()} what="" /></Screen>;
  if (!t) return <p className="loading" role="status">Đang mở hồ sơ…</p>;
  if (t.review) return <><Rescue scope={id} actions={[]} /><Done t={t} /></>;
  if (!open(t)) return <><Rescue scope={id} actions={[]} /><Over text={t.state === 'recused' ? 'Đã báo không chấm hồ sơ này.' : 'Hồ sơ này không còn được giao để chấm.'} /></>;
  /* Đang hiện bản cũ vì tải lại chưa được: nói ra, đừng để người dùng tưởng là mới nhất. */
  const old = load.error && <Failed error={load.error} retry={() => void load.reload()} what="Chưa cập nhật được hồ sơ này." />;
  return <>{old}{page()}</>;
  function page() { if (!t) return null;
  if (step === 'conflict') return <Conflict id={id} version={t.version} reload={load.reload} back={`#review/${id}/read`} />;
  if (t.state === 'pending') return <Ask t={t} load={load} />;
  return <Marking t={t} load={load} step={step} />; }
}
const Over = ({text}: {text: string}) => <Screen title={text}><p>Không cần làm gì thêm. Trân trọng cảm ơn Quý chuyên gia.</p><Back /></Screen>;

function Ask({t, load}: {t: Task; load: Loaded<Task>}) {
  return <Screen title={t.title ?? 'Hồ sơ ' + t.code}><p>Tác giả: <b>{t.author?.name ?? 'Không ghi'}</b>{t.author?.org && <>, {t.author.org}</>}</p>{deadline(t)}
    <section className="panel"><h2>Có quen biết hoặc liên quan tới tác giả không?</h2><p>Ví dụ: người nhà, đồng nghiệp cùng nhóm, hoặc có lợi ích chung trong sáng kiến này.</p>
      <CommandForm command={{id: t.id + ':accept', scope: t.id, action: 'assignment.accept', title: 'Nhận chấm', submit: 'Không, tôi chấm được', said: '', version: t.version, send: (_, {version, key}) => api.post('/my/assignments/{id}/accept', {params: {id: t.id}, body: {version, noConflict: true}, key}), done: x => load.put(x), stale: load.reload}} />
      <a className="btn secondary" href={`#review/${t.id}/conflict`}>Có, tôi không chấm hồ sơ này</a></section></Screen>;
}
function Conflict({id, version, own = false, back, reload}: {id: string; version: number; own?: boolean; back?: string; reload(): Promise<boolean>}) {
  return <Screen title={own ? 'Hồ sơ này có liên quan tới Quý chuyên gia' : 'Báo không chấm hồ sơ này'}><p>{own ? 'Tác giả hoặc người trong nhóm không chấm được. ' : ''}Ban tổ chức sẽ chọn người khác. Không cần làm gì thêm.</p>
    <section className="panel"><CommandForm command={{id: id + ':recuse', scope: id, action: 'assignment.recuse', title: 'Báo không chấm', submit: 'Gửi', said: 'Đã báo ban tổ chức.', version, fields: [{name: 'reason', label: 'Lý do', kind: 'area', rule: {required: true, min: 10}, hint: 'Viết một câu, ví dụ: Tác giả là đồng nghiệp cùng phòng với tôi.'}], send: (v, {version, key}) => api.post('/my/assignments/{id}/recuse', {params: {id}, body: {version, reason: v.reason!}, key}), done: (_, here) => { drafts.drop('sheet:' + id); drafts.desk.delete('sheet:' + id); if (here) go('work'); }, stale: reload}}>{back && <a className="btn secondary" href={back}>Quay lại</a>}</CommandForm></section>{!back && <Back />}</Screen>;
}

/* load: trang đang hiện phiếu, đổi theo mỗi lần mở lại. */
type Desk = {sheet: Sheet; load: Loaded<Task>; /* Đã lên trang: từ đó chỉ còn hiệu lực khi vẫn nằm trong drafts.desk. */ shown?: boolean};
function openDesk(t: Task, key: string, who: string, load: Loaded<Task>): Desk {
  /* Vòng lưu có thể còn chạy khi tab đã sang người khác, hoặc đã đăng xuất rồi vào lại. */
  const mine = () => session.account === who && (!desk.shown || drafts.desk.get(key) === desk), must = () => { if (!mine()) throw new ApiError('account_changed', ''); };
  const desk: Desk = {load, sheet: new Sheet(t, {save: async (version, v) => { must(); return api.put('/my/assignments/{id}/draft', {params: {id: t.id}, body: {version, ...draftBody(v, t.criteria)}}); }, load: async () => { must(); return api.get('/my/assignments/{id}', {params: {id: t.id}}); }, got: x => { if (mine() && x.version >= (desk.load.data?.version ?? 0)) desk.load.put(x); }, refused: async () => mine() && desk.load.reload(),
    keep: (values, base) => { if (!mine()) return; if (values) drafts.set(key, {scope: t.id, action: 'review.draft', title: 'Phiếu đang chấm', dialog: false, labels: {...Object.fromEntries(t.criteria.map(k => ['r.' + k.id, k.name])), comment: 'Ý kiến chung'}, values, base, at: {version: null}, pending: null}); else drafts.drop(key); }}, drafts.get(key) ?? null)};
  return desk;
}
function Marking({t, load, step: asked}: {t: Task; load: Loaded<Task>; step: string}) {
  const key = 'sheet:' + t.id, who = useMe().id;
  /* Mỗi hồ sơ chỉ có một phiếu đang mở. Rời trang khi còn việc dở rồi quay lại thì dùng tiếp phiếu đó; mở phiếu thứ hai thì hai bên ghi đè chữ của nhau. */
  const desk = useMemo(() => { const old = drafts.desk.get(key) as Desk | undefined; return old?.sheet.active ? old : openDesk(t, key, who, load); }, [t.id]), {sheet} = desk;
  useEffect(() => { if (!desk.shown || drafts.desk.has(key)) drafts.desk.set(key, desk); desk.shown = true; desk.load = load; });
  const s = useSyncExternalStore(sheet.subscribe, sheet.snapshot), {values} = s, n = t.criteria.length, [tried, setTried] = useState('');
  useEffect(() => { sheet.adopt(t); }, [sheet, t]);
  /* Ngừng gõ một lúc thì lưu; hỏng thì tự thử lại, không bắt người dùng bấm. */
  useEffect(() => { if (s.status !== 'dirty' && s.status !== 'failed') return; const timer = setTimeout(() => void sheet.flush(), s.status === 'failed' ? 8000 : 1200); return () => clearTimeout(timer); }, [sheet, s]);
  useEffect(() => { const again = () => { if (sheet.dirty) void sheet.flush(); }; const away = () => { if (document.hidden) again(); }; addEventListener('online', again); document.addEventListener('visibilitychange', away); return () => { removeEventListener('online', again); document.removeEventListener('visibilitychange', away); if (session.account === who) again(); }; }, [sheet, who]);
  const [start] = useState(() => resume(values, t.criteria)), step = asked || start, at = Number(step), k = Number.isInteger(at) ? t.criteria[at - 1] : undefined, to = (x: string) => { void sheet.flush(); go(`review/${t.id}/${x}`); }, set = (name: string) => (v: string) => sheet.change(name, v);
  const state = <p className="saved" role="status">{s.note && s.note + ' '}{{clash: 'Chưa lưu. Hãy chọn câu trả lời ở đầu trang.', saved: Object.values(values).some(Boolean) ? 'Đã lưu.' : '', dirty: 'Đang lưu…', saving: 'Đang lưu…', failed: s.problem ? 'Chưa lưu được. ' + s.problem + ' Phần đã nhập vẫn còn ở đây.' : 'Chưa lưu được vì mất kết nối. Phần đã nhập vẫn còn ở đây, đừng đóng trang; trang sẽ tự lưu lại.'}[s.status]}</p>;
  const choice = Object.keys(s.theirs).length > 0 && <section className="notice" role="alert"><b>Hai máy có câu trả lời khác nhau. Cần giữ câu nào?</b>{Object.entries(s.theirs).map(([name, other]) => { const [label, show] = answerOf(name, t.criteria); return <div key={name} className="gap"><p><b>{label}</b></p><p>Máy này: {show(values[name] ?? '')}</p><p>Máy kia: {show(other)}</p><div className="row"><button type="button" className="btn secondary" onClick={() => sheet.choose(name, true)}>Giữ của máy này</button><button type="button" className="btn secondary" onClick={() => sheet.choose(name, false)}>Lấy của máy kia</button></div></div>; })}</section>;
  if (k) {
    const bad = tried === step ? gaps(values, k.id) : {}, next = (e: FormEvent) => { e.preventDefault(); const g = gaps(values, k.id); if (g.score || g.reason) { setTried(step); const f = e.currentTarget as HTMLFormElement; f.querySelector<HTMLElement>(g.score ? 'input' : 'textarea')?.focus(); return; } to(at < n ? String(at + 1) : 'result'); };
    return <Screen key={step} title={k.name} name={t.title ?? ''}>{choice}<p className="lead">{k.description}</p><form className="panel" noValidate onSubmit={next}><p className="where">Câu {at} trên {n + 1}</p>
      <Choices name={'d.' + k.id} legend="Chọn mức điểm" value={values['d.' + k.id] ?? ''} set={set('d.' + k.id)} options={SCORES.map((l, i): [string, string] => [String(i), `${i} điểm: ${l}`]).reverse()} error={bad.score} />
      <Text name={'r.' + k.id} label="Lý do chọn mức này" hint="Một hai câu là đủ." value={values['r.' + k.id] ?? ''} set={set('r.' + k.id)} error={bad.reason} />
      {state}<div className="row"><button className="btn primary">Tiếp tục</button><button type="button" className="btn secondary" onClick={() => to(at > 1 ? String(at - 1) : 'read')}>Quay lại</button></div></form><Peek t={t} /></Screen>;
  }
  if (step === 'result') {
    const next = (e: FormEvent) => { e.preventDefault(); const f = e.currentTarget as HTMLFormElement; if (!values.recommend) { setTried(step); f.querySelector('input')?.focus(); return; } if (tooLong(values.comment ?? '')) { f.querySelector('textarea')?.focus(); return; } to('check'); };
    return <Screen title="Ý kiến chung" name={t.title ?? ''}>{choice}<p className="lead">Theo Quý chuyên gia, ban tổ chức nên làm gì với hồ sơ này?</p><form className="panel" noValidate onSubmit={next}><p className="where">Câu {n + 1} trên {n + 1}</p>
      <Choices name="recommend" legend="Đề nghị" value={values.recommend ?? ''} set={set('recommend')} options={Object.entries(OUTCOME)} error={tried === step && !values.recommend ? 'Hãy chọn một mục.' : undefined} />
      <Text name="comment" label="Góp ý thêm (không bắt buộc)" value={values.comment ?? ''} set={set('comment')} />{state}<div className="row"><button className="btn primary">Xem lại phiếu</button><button type="button" className="btn secondary" onClick={() => to(String(n))}>Quay lại</button></div></form><Peek t={t} /></Screen>;
  }
  if (step === 'check') return <Check t={t} load={load} sheet={sheet} values={values} state={state} choice={choice} to={to} />;
  return <Screen title={t.title ?? 'Hồ sơ ' + t.code}>{choice}<p>Tác giả: <b>{t.author?.name ?? 'Không ghi'}</b>{t.author?.org && <>, {t.author.org}</>}</p>{deadline(t)}<p className="lead">Kính mời Quý chuyên gia đọc hồ sơ, sau đó trả lời {n + 1} câu ngắn. Có thể dừng giữa chừng, phần đã làm được lưu lại.</p>
    <Dossier t={t} /><div className="row"><button type="button" className="btn primary" onClick={() => { const r = resume(values, t.criteria); to(r === 'read' ? '1' : r); }}>{Object.values(values).some(Boolean) ? 'Chấm tiếp' : 'Đọc xong, bắt đầu chấm'}</button></div><p className="quiet-link"><a href={`#review/${t.id}/conflict`}>Tôi có liên quan tới tác giả, không chấm được</a></p></Screen>;
}
/* Tên câu hỏi và cách đọc câu trả lời của một ô trong phiếu. */
function answerOf(name: string, criteria: Criterion[]): [string, (v: string) => string] {
  const k = criteria.find(x => name.endsWith('.' + x.id))?.name ?? '';
  return name.startsWith('d.') ? ['Điểm: ' + k, v => v ? `${v} điểm, ${SCORES[Number(v)]!.toLowerCase()}` : 'chưa chọn'] : name.startsWith('r.') ? ['Lý do: ' + k, v => v || 'chưa viết'] : name === 'recommend' ? ['Đề nghị', v => v ? OUTCOME[v as keyof typeof OUTCOME] : 'chưa chọn'] : ['Góp ý thêm', v => v || 'chưa viết'];
}
function Choices({name, legend, value, set, options, error}: {name: string; legend: string; value: string; set(v: string): void; options: [string, string][]; error?: string}) {
  return <fieldset className="choices"><legend>{legend}</legend>{options.map(([v, l]) => <label key={v}><input type="radio" name={name} value={v} checked={value === v} onChange={() => set(v)} aria-describedby={error && name + '-error'} /><span>{l}</span></label>)}{error && <p className="error" id={name + '-error'} role="alert">{error}</p>}</fieldset>;
}
function Text({name, label, hint, value, set, error: missing}: {name: string; label: string; hint?: string; value: string; set(v: string): void; error?: string}) {
  const error = tooLong(value) ? `Câu này dài ${plain(value).length} ký tự, tối đa ${LIMIT}. Xin viết ngắn lại.` : missing;
  return <div className="field"><label htmlFor={name}>{label}</label>{hint && <small className="hint" id={name + '-hint'}>{hint}</small>}<textarea id={name} name={name} value={value} onChange={e => set(tidy(e.target, straight))} aria-invalid={!!error || undefined} aria-describedby={[hint && name + '-hint', error && name + '-error'].filter(Boolean).join(' ') || undefined} />{error && <p className="error" id={name + '-error'} role="alert">{error}</p>}</div>;
}
const Peek = ({t}: {t: Task}) => <details className="panel"><summary>Xem lại hồ sơ</summary><Dossier t={t} /></details>;
function Dossier({t}: {t: Task}) {
  if (!t.content) return <p className="notice">Nội dung hồ sơ không còn.</p>; const c = t.content, keys = (Object.keys(FIELDS) as (keyof typeof FIELDS)[]).filter(k => k !== 'title' && c[k].trim());
  return <div className="dossier">{t.problem && <><h3>Bài toán được giải</h3><p><b>{t.problem.content.title}</b><br /><Lines text={t.problem.content.summary} /></p></>}{keys.map(k => <div key={k}><h3>{FIELDS[k].label}</h3><p><Lines text={c[k]} /></p></div>)}
    {t.files.length > 0 && <><h3>Tệp đính kèm</h3><ul className="plain">{t.files.map(f => <li key={f.id}>{f.scan === 'clean' ? <button type="button" className="link" onClick={() => void save('/my/files/{id}/content', f.id)}>Tải {f.name}</button> : f.name}<small>{f.scan === 'clean' ? size(f.size) : 'Tệp chưa tải được. Có thể chấm theo phần viết ở trên.'}</small></li>)}</ul></>}</div>;
}
const Answers = ({criteria, values, edit}: {criteria: Criterion[]; values: Values; edit?(step: string): void}) => <div className="answers">{criteria.map((k, i) => <section key={k.id}><h3>{k.name}</h3><p><b>{values['d.' + k.id] ? `${values['d.' + k.id]} điểm: ${SCORES[Number(values['d.' + k.id])]}` : 'Chưa chọn điểm'}</b><br />{values['r.' + k.id] ? <Lines text={values['r.' + k.id]!} /> : 'Chưa viết lý do'}</p>{edit && <button type="button" className="link" onClick={() => edit(String(i + 1))}>Sửa<span className="sr"> {k.name}</span></button>}</section>)}
  <section><h3>Ý kiến chung</h3><p><b>{values.recommend ? OUTCOME[values.recommend as keyof typeof OUTCOME] : 'Chưa chọn'}</b>{values.comment && <><br /><Lines text={values.comment} /></>}</p>{edit && <button type="button" className="link" onClick={() => edit('result')}>Sửa<span className="sr"> ý kiến chung</span></button>}</section></div>;

function Check({t, load, sheet, values, state, choice, to}: {t: Task; load: Loaded<Task>; sheet: Sheet; values: Values; state: ReactNode; choice: ReactNode; to(step: string): void}) {
  const left = unfinished(values, t.criteria), [busy, setBusy] = useState(false), /* Xác nhận gắn với đúng nội dung đang hiện: phiếu đổi, kể cả từ máy khác, thì phải xác nhận lại. */ [agreed, setAgreed] = useState<{values: Values; basis: string} | null>(null), basis = [String(t.caseVersion), t.rulesId], sure = !!agreed && agreed.basis === basis.join() && same(agreed.values, values), [error, setError] = useState(''), last = useRef<Pending | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return; const who = session.account; if (!sure) { setError('Hãy đánh dấu ô xác nhận trước khi nộp.'); (e.currentTarget as HTMLFormElement).querySelector('input')?.focus(); return; }
    setBusy(true); setError('');
    try {
      if (!await sheet.flush()) { if (session.account !== who) return; const {status, problem} = sheet.snapshot(); setError(status === 'clash' ? 'Phiếu vừa được sửa ở nơi khác. Hãy chọn câu trả lời ở đầu trang rồi nộp.' : problem ? 'Chưa nộp được. ' + problem : 'Chưa nộp được vì mất kết nối. Phiếu vẫn còn ở đây, hãy thử lại sau.'); return; }
      const now = sheet.snapshot().values; if (session.account !== who) return;
      if (!same(now, values)) { setAgreed(null); setError('Phiếu vừa được sửa ở nơi khác nên nội dung đã đổi. Hãy xem lại phần ở trên, đánh dấu lại rồi nộp.'); return; }
      const sent = last.current = prepare(last.current, now, {version: sheet.version, basis}, () => crypto.randomUUID());
      const done = await api.post('/my/assignments/{id}/submit', {params: {id: t.id}, body: {version: sent.at.version!, caseVersion: Number(sent.at.basis![0]), rulesId: sent.at.basis![1]!, ...finalBody(sent.values, t.criteria)}, key: sent.key});
      if (session.account === who) { drafts.drop('sheet:' + t.id); load.put(done); scrollTo(0, 0); }
    } catch (x) {
      const e = asError(x); if (session.account !== who) return; if (!unsure(e.code)) { last.current = null; if (e.code === 'version_conflict') setAgreed(null); await load.reload(); }
      setError(e.code === 'offline' ? 'Chưa rõ phiếu đã tới nơi chưa vì mất kết nối. Hãy bấm Nộp phiếu lần nữa, phiếu không bị nộp hai lần.' : e.code === 'version_conflict' ? 'Hồ sơ hoặc phiếu vừa có thay đổi. Hãy xem lại, đánh dấu lại rồi nộp.' : explain(e).general);
    } finally { setBusy(false); }
  }
  return <Screen title="Xem lại trước khi nộp" name={t.title ?? ''}><div inert={busy}>{choice}{left.length > 0 ? <section className="notice" role="status"><b>Còn {left.length} câu chưa xong</b><ul className="plain">{left.map(x => <li key={x.step}><button type="button" className="link" onClick={() => to(x.step)}>{x.label}</button></li>)}</ul></section> : <p className="lead">Điểm tổng: <b>{num(total(values, t.criteria))}/100</b></p>}
    <section className="panel"><Answers criteria={t.criteria} values={values} edit={to} /></section>
    {left.length === 0 && !choice && <form className="panel" noValidate onSubmit={submit} inert={busy} aria-busy={busy}><label className="check"><input type="checkbox" checked={sure} onChange={e => { setAgreed(e.target.checked ? {values, basis: basis.join()} : null); setError(''); }} /> Tôi đã xem lại. Nộp rồi thì không sửa được nữa.</label>{error && <p className="error" role="alert">{error}</p>}{state}<div className="row"><button className="btn primary">{busy ? 'Đang nộp…' : 'Nộp phiếu'}</button></div></form>}</div></Screen>;
}
function Done({t}: {t: Task}) {
  const r = t.review!, values = {...Object.fromEntries(r.scores.flatMap(s => [['d.' + s.criterion, String(s.score)], ['r.' + s.criterion, s.reason ?? '']])), recommend: r.recommend ?? '', comment: r.comment ?? ''};
  return <Screen title="Đã nộp phiếu" name={t.title ?? ''}><p className="lead">Trân trọng cảm ơn Quý chuyên gia. Phiếu cho hồ sơ <b>{t.title ?? t.code}</b> đã tới ban tổ chức lúc {moment(r.submittedAt)}.</p><Back />{r.scores.length > 0 && <details className="panel"><summary>Xem phiếu đã nộp</summary><Answers criteria={t.criteria} values={values} /></details>}</Screen>;
}
function PausePage() {
  const load = useLoad('my-availability', signal => api.get('/my/availability', {signal})), e = load.data; if (!e) return load.error ? <Failed error={load.error} retry={() => void load.reload()} what="Chưa tải được." /> : <p className="loading" role="status">Đang tải…</p>;
  const paused = e.status === 'paused', common = {scope: 'pause', action: 'expert.availability', version: e.version, done: (x: typeof e) => load.put(x), stale: load.reload};
  return <Screen title={paused ? 'Đang tạm ngừng nhận hồ sơ' : 'Tạm ngừng nhận hồ sơ mới'}>{e.pausedBy === 'staff' ? <p>Ban tổ chức đã đặt trạng thái này. Muốn nhận hồ sơ trở lại, hãy liên hệ cán bộ.</p> : paused ? <section className="panel"><CommandForm command={{...common, id: 'resume', title: 'Nhận trở lại', submit: 'Nhận hồ sơ trở lại', said: 'Đã nhận hồ sơ trở lại.', send: (_, {version, key}) => api.post('/my/availability', {body: {version, status: 'active', reason: ''}, key})}} /></section>
    : <><p>Trong lúc tạm ngừng sẽ không có thêm hồ sơ được giao. Hồ sơ đang chấm vẫn làm tiếp bình thường.</p><section className="panel"><CommandForm command={{...common, id: 'pause', title: 'Tạm ngừng', submit: 'Tạm ngừng', said: 'Đã tạm ngừng.', fields: [{name: 'reason', label: 'Lý do', kind: 'area', rule: {required: true, min: 10, max: 500}, hint: 'Ví dụ: Tôi đi công tác tới hết tháng.'}], send: (v, {version, key}) => api.post('/my/availability', {body: {version, status: 'paused', reason: v.reason!}, key})}} /></section></>}<Back /></Screen>;
}
