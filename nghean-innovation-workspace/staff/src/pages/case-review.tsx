import {useState} from 'react';
import {FOLLOW_TYPES, RECORD_TYPES} from '../../../backend/contracts/catalog.ts';
import type {Schemas} from '../api/client.ts';
import {api, drafts} from '../app.ts';
import {ASSIGNED, DIMS, OUTCOME, OUTCOME_TONE, ready, ROUND, type CaseDetail, type Round} from '../rules/cases.ts';
import {day, moment, num} from '../rules/format.ts';
import {Empty, Facts, Failed, Lines, More, Tag} from '../ui/bits.tsx';
import {CommandDialog, CommandForm, type Command} from '../ui/form.tsx';
import {useAgain, useCan, useLoad, usePages, type Loaded} from '../ui/hooks.ts';
import {assignCommand, roundCommands, type caseCommands} from './case-commands.ts';
import {save} from './save.ts';

type Minutes = Schemas['Minutes']; type Written = Loaded<{items: Minutes[]; version: number}>; type Marks = Loaded<{items: Schemas['Review'][]; average: number | null; spread: number | null; version: number}>; type Me = {id: string; name: string}; type Ask = (c: Command<never>) => void;
const Outcome = ({value}: {value: keyof typeof OUTCOME}) => <Tag tone={OUTCOME_TONE[value]}>{OUTCOME[value]}</Tag>;

/* Biên bản đang có hiệu lực: bản mới nhất, chưa bị trả lại. */
export const standing = (list: Minutes[] | undefined) => list?.[0] && !list[0].returned ? list[0] : null;

export function Evaluate({c, rounds, minutes, read, reload, ask, me, turn}: {c: CaseDetail; rounds: Loaded<{items: Round[]}>; minutes: Written; read: boolean; reload(): Promise<boolean>; ask: Ask; me: Me; turn: number}) {
  const can = useCan(), current = rounds.data?.items.find(r => r.id === c.round?.id) ?? null;
  /* Người chỉ có quyền quyết định xem phiếu sau khi có biên bản; máy chủ trả 404 nếu hỏi sớm hơn. */
  const see = !!current && can('review.read') && (can('minutes.create') || current.state === 'minuted' || current.state === 'decided');
  const marks: Marks = useLoad(see ? 'reviews:' + current.id : null, async signal => { const {id, version} = current!; return {...await api.get('/rounds/{id}/reviews', {params: {id}, signal}), version}; });
  useAgain(marks.reload, turn + ':' + current?.version);
  if (rounds.error && !rounds.data) return <section className="panel"><Failed error={rounds.error} retry={() => void reload()} what="Chưa tải được phần thẩm định." /></section>;
  if (!rounds.data) return <section className="panel"><p className="loading">Đang tải phần thẩm định…</p></section>;
  const past = rounds.data.items.filter(r => r !== current), assign = c.actions.includes('assignment.create') && (!current || current.actions.includes('assignment.create'));
  return <>{!current && !assign ? <section className="panel"><Empty>{c.status === 'eligible' ? 'Hồ sơ đang chờ điều phối viên phân công chuyên gia.' : 'Hồ sơ chưa được phân công thẩm định.'}</Empty></section>
    : <div className="two"><div className="stack">{current && <><Reviews c={c} r={current} reload={reload} see={see} list={marks} /><MinutesPanel c={c} r={current} minutes={minutes} read={read} marks={marks} reload={reload} ask={ask} me={me} /></>}{!current && <section className="panel"><h2>Phiếu đánh giá</h2><Empty>Phiếu xuất hiện ở đây sau khi chuyên gia nộp.</Empty></section>}</div>
      <section className="panel" id="do-assign" tabIndex={-1} aria-label="Phân công chuyên gia"><h2>Phân công chuyên gia</h2>{current && <Assigned c={c} r={current} reload={reload} ask={ask} />}{assign && <Assign c={c} r={current} reload={reload} turn={turn} />}</section></div>}
    {past.length > 0 && <section className="panel"><h2>Các vòng thẩm định trước</h2><ul className="plain">{past.map(r => <Past key={r.id} r={r} />)}</ul></section>}</>;
}
function Assigned({c, r, reload, ask}: {c: CaseDetail; r: Round; reload(): Promise<boolean>; ask: Ask}) {
  const x = roundCommands(c, r, {reload});
  return <ul className="plain">{r.assignments.map(a => { const open = a.state === 'pending' || a.state === 'accepted'; return <li key={a.id}><div className="split"><span>{a.expert.name}<small>Phân công {day(a.assignedAt)}{a.channel === 'paper' && ' · phiếu giấy'}</small></span><span>{a.excluded ? <Tag tone="red">Phiếu bị loại</Tag> : <Tag tone={ASSIGNED[a.state][1]}>{ASSIGNED[a.state][0]}</Tag>}</span></div>
    {open && (r.actions.includes('assignment.attach_paper') || r.actions.includes('assignment.withdraw')) && <div className="row">{r.actions.includes('assignment.attach_paper') && <button type="button" className="btn quiet" aria-label={'Đính kèm phiếu giấy của ' + a.expert.name} onClick={() => ask(x.paper(a.id, a.expert.name) as Command<never>)}>Đính kèm phiếu giấy</button>}{r.actions.includes('assignment.withdraw') && <button type="button" className="btn quiet" aria-label={'Thu hồi phân công của ' + a.expert.name} onClick={() => ask(x.withdraw(a.id, a.expert.name) as Command<never>)}>Thu hồi</button>}</div>}</li>; })}</ul>;
}
function Assign({c, r, reload, turn}: {c: CaseDetail; r: Round | null; reload(): Promise<boolean>; turn: number}) {
  const experts = useLoad(`for-case:${c.id}`, signal => api.get('/experts', {query: {forCase: c.id, limit: 100}, signal})), rules = useLoad(r ? null : 'rules', signal => api.get('/rules', {signal})), sector = c.classes?.sector, least = r?.minReviews ?? rules.data?.minReviews;
  useAgain(experts.reload, turn);
  if (experts.error && !experts.data) return <Failed error={experts.error} retry={() => void experts.reload()} what="Chưa tải được danh sách chuyên gia." />;
  if (!experts.data) return <p className="loading">Đang tải danh sách chuyên gia…</p>;
  const options = experts.data.items.map(e => ({value: e.id, label: e.name, note: <>{sector && e.sectors.includes(sector) && <> <Tag tone="green">Đúng lĩnh vực</Tag></>}<small>{[e.title, e.field, e.org, e.phone].filter(Boolean).join(' · ')}</small><small>{e.openAssignments ? `Đang chấm ${e.openAssignments} hồ sơ` : 'Chưa có hồ sơ đang chấm'}</small></>}));
  return <>{!r && least && <p>Mỗi hồ sơ cần ít nhất {least} chuyên gia{sector ? `. Lĩnh vực hồ sơ: ${DIMS.sector.items[sector]}` : ''}.</p>}<CommandForm command={assignCommand(c, r, options, {reload})} />{experts.data.nextCursor && <p className="hint">Danh sách chỉ hiện 100 người phù hợp nhất.</p>}</>;
}
function Reviews({c, r, reload, see, list}: {c: CaseDetail; r: Round; reload(): Promise<boolean>; see: boolean; list: Marks}) {
  const [drop, setDrop] = useState<string | null>(() => drafts.of(c.id).find(([, x]) => x.action === 'review.exclude')?.[0].split(':')[0] ?? null);
  const x = roundCommands(c, r, {reload}), d = list.data, target = d?.items.find(v => v.id === drop);
  return <section className="panel"><h2>Phiếu đánh giá</h2>{!see ? <Empty>Phiếu đánh giá hiển thị sau khi điều phối viên lập biên bản.</Empty> : list.error && !d ? <Failed error={list.error} retry={() => void list.reload()} what="Chưa tải được phiếu." /> : !d ? <p className="loading">Đang tải phiếu…</p> : d.items.length === 0 ? <Empty>Chưa có phiếu nào được nộp.</Empty> : <>
    {list.error && <Failed error={list.error} retry={() => void list.reload()} what="Chưa lấy được phiếu mới nhất, phần dưới có thể đã cũ." />}
    {d.average !== null && <p>Điểm trung bình <b>{num(d.average)}/100</b>{d.spread !== null && `, chênh lệch ${num(d.spread)} điểm`}. Điểm số để tham khảo, không tự động thành kết quả.</p>}
    {d.items.map(v => <article key={v.id} className="review"><header><b>{v.expert.name}{v.channel === 'paper' && <> <Tag>Phiếu giấy</Tag></>}{v.excluded && <> <Tag tone="red">Đã loại</Tag></>}</b><span>{v.total !== null && <><b>{num(v.total)}</b>/100 </>}{v.recommend ? <Outcome value={v.recommend} /> : <span className="muted">Không ghi khuyến nghị</span>}</span></header>
      {v.excluded && <p className="notice">Loại ngày {day(v.excluded.at)}, {v.excluded.by.name}: {v.excluded.reason}</p>}
      {v.scores.length > 0 && <div className="scroll"><table><thead className="sr"><tr><th>Tiêu chí</th><th>Điểm</th><th>Căn cứ</th></tr></thead><tbody>{r.criteria.map(k => { const s = v.scores.find(y => y.criterion === k.id); return s && <tr key={k.id}><td>{k.name} <span className="muted">{k.weight}%</span></td><td className="n">{s.score}/5</td><td>{s.reason}</td></tr>; })}</tbody></table></div>}
      {v.comment && <p><Lines text={v.comment} /></p>}
      {v.signedIn && <p className="hint">Nộp {moment(v.submittedAt)}, đăng nhập lúc {moment(v.signedIn.at)}{v.signedIn.password && (['issued', 'reissued'].includes(v.signedIn.password.how) ? `, mật khẩu do ${v.signedIn.password.by.name} cấp` : ', mật khẩu do chuyên gia tự đặt')}.</p>}
      {(v.hasPaper || (r.actions.includes('review.exclude') && !v.excluded)) && <div className="row">{v.hasPaper && <button type="button" className="btn quiet" onClick={() => void save('/reviews/{id}/paper', v.id)}>Tải bản quét</button>}{r.actions.includes('review.exclude') && !v.excluded && <button type="button" className="btn quiet" aria-label={'Loại phiếu của ' + v.expert.name} onClick={() => setDrop(v.id)}>Loại phiếu</button>}</div>}</article>)}</>}
    {target && r.actions.includes('review.exclude') && <CommandDialog command={x.exclude(target.id, target.expert.name)} close={() => setDrop(null)} />}</section>;
}
function MinutesPanel({c, r, minutes, read, marks, reload, ask, me}: {c: CaseDetail; r: Round; minutes: Written; read: boolean; marks: Marks; reload(): Promise<boolean>; ask: Ask; me: Me}) {
  const /* Biên bản của version cũ không được hiện như bản hiện tại. */ list = minutes.data?.version === r.version ? minutes.data.items : [], older = list.slice(1), live = standing(list), x = roundCommands(c, r, {reload}, me.name, {minutes: read ? live?.id ?? null : null, reviews: !marks.error && marks.data?.version === r.version ? marks.data.items.filter(v => !v.excluded).map(v => v.id) : null}), decide = r.actions.includes('decision.create');
  return <>{minutes.error ? <section className="panel"><Failed error={minutes.error} retry={() => void minutes.reload()} what={'Chưa tải được biên bản mới nhất.' + (decide ? ' Cần xem biên bản rồi mới quyết định được.' : '')} /></section> : !read && r.state === 'minuted' && <section className="panel"><p className="loading" role="status">Đang tải biên bản…</p></section>}
    {live && <section className="panel"><h2>Biên bản thẩm định</h2><MinutesView m={live} />{r.actions.includes('minutes.return') && !decide && read && <div className="row gap"><button type="button" className="btn secondary" onClick={() => ask(x.returnMinutes as Command<never>)}>Trả lại biên bản</button></div>}</section>}
    {(live ? older : list).length > 0 && <details className="panel"><summary>Biên bản đã trả lại ({(live ? older : list).length})</summary>{(live ? older : list).map(m => <MinutesView key={m.id} m={m} />)}</details>}
    {r.actions.includes('minutes.create') && ready(r) && <section className="panel" id="do-minutes" tabIndex={-1} aria-label="Lập biên bản thẩm định"><h2>Lập biên bản thẩm định</h2>{marks.error && <p className="notice">Cần tải được phiếu đánh giá mới nhất rồi mới lập biên bản được.</p>}<CommandForm command={x.minutes} /></section>}
    {/* Ẩn chứ không gỡ, để lời báo xung đột và chữ đang gõ còn nguyên trong lúc tải lại biên bản. */}
    {decide && <section className="panel" hidden={!read || !live} id="do-decide" tabIndex={-1} aria-label="Quyết định kết quả thẩm định"><h2>Quyết định kết quả thẩm định</h2>{live?.by.id === me.id && <p className="notice">Bạn cũng là người lập biên bản này. Hồ sơ sẽ ghi rõ một người làm cả hai bước.</p>}
      <CommandForm command={x.decide}><button type="button" className="btn secondary" onClick={() => ask(x.returnMinutes as Command<never>)}>Trả lại biên bản</button></CommandForm></section>}</>;
}
const MinutesView = ({m}: {m: Minutes}) => <><p>{m.summary === null ? <span className="muted">Nội dung đã xóa</span> : <Lines text={m.summary} />}</p><Facts rows={[['Đề xuất', <Outcome value={m.recommend} />], ['Căn cứ trên', `${m.reviewCount} phiếu${m.paperCount ? `, trong đó ${m.paperCount} phiếu giấy` : ''}${m.average === null ? '' : `, trung bình ${num(m.average)}/100`}`], ['Người lập', `${m.by.name}, ${moment(m.at)}`], m.returned && ['Trả lại', `${m.returned.by.name}, ${moment(m.returned.at)}: ${m.returned.reason ?? ''}`]]} /></>;
const Past = ({r}: {r: Round}) => <li>Vòng {r.n}, phiên bản {r.caseVersion}: {r.decision ? OUTCOME[r.decision.outcome] : ROUND[r.state].toLowerCase()}, {r.assignments.filter(a => a.state === 'submitted').length} phiếu<small>{day(r.openedAt)}{r.closedAt && ' đến ' + day(r.closedAt)}</small></li>;

export function Result({c, round, read, x, ask, turn}: {c: CaseDetail; round: Round | null; read: boolean; x: ReturnType<typeof caseCommands>; ask: Ask; turn: number}) {
  const at = {id: c.id}, records = usePages(`records:${c.id}:${turn}`, (query, signal) => api.get('/cases/{id}/records', {params: at, query, signal})), follows = usePages(`follows:${c.id}:${turn}`, (query, signal) => api.get('/cases/{id}/followups', {params: at, query, signal}));
  const d = c.decision, may = (k: Command<CaseDetail>) => c.actions.includes(k.action), recognized = records.data?.items.some(r => r.type === 'recognition'), name = (t: string) => t === 'recognition' ? 'Quyết định công nhận' : RECORD_TYPES[t as keyof typeof RECORD_TYPES];
  if (!d) return <section className="panel"><Empty>Chưa có kết quả thẩm định.</Empty></section>;
  return <div className="two"><div className="stack"><section className="panel"><h2>Kết quả thẩm định</h2><Facts rows={[['Kết quả', <Outcome value={d.outcome} />], ['Căn cứ', d.reason === null ? 'Đã xóa' : <Lines text={d.reason} />], ['Số văn bản', d.ref || 'Chưa nhập'], ['Lời nhắn cho tác giả', d.authorNote ? <Lines text={d.authorNote} /> : 'Không có'], ['Người quyết định', `${d.by.name}, ${moment(d.at)}${d.corrected ? ' (đã đính chính)' : ''}${d.samePerson ? ', cũng là người lập biên bản' : ''}`]]} />{/* Đính chính cũng là ký trên biên bản, nên cũng phải thấy đúng biên bản trước. */ read && round?.actions.includes('decision.correct') && <div className="row gap"><button type="button" className="btn secondary" onClick={() => ask(roundCommands(c, round, {reload: async () => true}).correct as Command<never>)}>Đính chính</button></div>}</section>
    {follows.data && follows.data.items.length > 0 && <section className="panel"><h2>Theo dõi sau đánh giá</h2><ul className="plain">{follows.data.items.map(f => <li key={f.id}><b>{FOLLOW_TYPES[f.type]}</b>{f.note && <p><Lines text={f.note} /></p>}<small>{f.by.name} · {moment(f.at)}</small></li>)}</ul><More list={follows} bare /></section>}</div>
    <section className="panel"><h2>Bản ghi liên quan</h2><p className="hint">Công nhận, ghi danh, bảo hộ và hỗ trợ là các bản ghi riêng, không tự sinh từ kết quả thẩm định.</p>
      {records.error ? <Failed error={records.error} retry={() => void records.reload()} what="Chưa tải được bản ghi." /> : records.data?.items.length === 0 ? <Empty>Chưa có bản ghi nào.</Empty> : <ul className="plain">{records.data?.items.map(r => <li key={r.id}><b>{name(r.type)}</b><p>{r.ref} · {day(r.date)}</p>{r.note && <p className="muted">{r.note}</p>}<small>{r.by.name} · {moment(r.at)}</small></li>)}</ul>}<More list={records} bare />
      <div className="row gap">{may(x.addRecognition) && d.outcome === 'approved' && recognized === false && <button type="button" className="btn primary" onClick={() => ask(x.addRecognition as Command<never>)}>Ghi quyết định công nhận</button>}{may(x.addRecord) && <button type="button" className="btn secondary" onClick={() => ask(x.addRecord as Command<never>)}>Thêm bản ghi</button>}</div></section></div>;
}
