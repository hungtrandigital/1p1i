import {api} from '../app.ts';
import type {CaseDetail} from '../rules/cases.ts';
import {FIELDS} from '../rules/cases.ts';
import type {Values} from '../rules/drafts.ts';
import {Failed, PageHead} from '../ui/bits.tsx';
import {CommandForm, type Field} from '../ui/form.tsx';
import {useCan, useLoad} from '../ui/hooks.ts';

const KEYS = (Object.keys(FIELDS) as (keyof typeof FIELDS)[]).sort((a, b) => Number(FIELDS[b].required) - Number(FIELDS[a].required));
type Content = NonNullable<CaseDetail['content']>;
/* Mục bắt buộc còn trống vẫn nhập được: hồ sơ giấy thiếu gì thì yêu cầu bổ sung ở bước rà soát. */
export const contentFields = (): Field[] => KEYS.map(k => ({name: k, label: FIELDS[k].label, optional: !FIELDS[k].required, kind: k === 'title' ? 'text' : 'area', rule: {required: FIELDS[k].required && k === 'title', max: k === 'title' ? 300 : 20000}}));
export const contentOf = (v: Values) => Object.fromEntries(KEYS.map(k => [k, v[k] ?? ''])) as Content;

export function NewCasePage() {
  const can = useCan(), problems = useLoad('open-problems', signal => api.get('/problems', {query: {status: ['published', 'testing'], limit: 100}, signal}));
  if (!can('case.create_direct')) return <PageHead title="Không mở được trang này" note="Tài khoản của bạn không nhập hồ sơ trực tiếp."><a className="btn secondary" href="#cases">Về danh sách hồ sơ</a></PageHead>;
  return <><a className="back" href="#cases">Hồ sơ sáng kiến</a><PageHead title="Nhập hồ sơ trực tiếp" note="Dùng cho hồ sơ giấy, email hoặc nộp tại quầy. Mục còn trống sẽ được yêu cầu bổ sung ở bước rà soát." />
    <section className="panel">{problems.error && <Failed error={problems.error} retry={() => void problems.reload()} what="Chưa tải được danh sách bài toán." />}
      <CommandForm pairs command={{id: 'new-case', scope: 'new-case', action: 'case.create_direct', title: 'Nhập hồ sơ trực tiếp', submit: 'Tiếp nhận hồ sơ', said: 'Đã tiếp nhận hồ sơ.',
        fields: [{name: 'author', label: 'Tác giả hoặc nhóm', rule: {required: true}}, {name: 'org', label: 'Đơn vị'}, {name: 'email', label: 'Email liên hệ', kind: 'email', rule: {like: 'email'}}, {name: 'phone', label: 'Số điện thoại', rule: {like: 'phone'}},
          {name: 'problemId', label: 'Giải bài toán', kind: 'select', blank: 'Sáng kiến tự đề xuất', options: problems.data?.items.map(p => ({value: p.id, label: p.code + ' · ' + (p.title ?? '')}))}, ...contentFields()],
        send: (v, {key}) => api.post('/cases', {body: {problemId: v.problemId || null, author: {name: v.author ?? '', org: v.org ?? '', email: v.email || null, phone: v.phone || null}, content: contentOf(v)}, key}),
        done: (c, here) => { if (here) location.hash = 'case/' + c.id; }}} /></section></>;
}
