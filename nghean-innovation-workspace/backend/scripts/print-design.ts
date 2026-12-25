/* In bảng quyền và máy trạng thái thành Markdown, để đọc và review: node scripts/print-design.ts */
import {PERMISSIONS, ROLES, type Role, type Action, scopeOf} from '../contracts/permissions.ts';
import * as S from '../contracts/states.ts';
const line = (cells: string[]) => '| ' + cells.join(' | ') + ' |', head = (cells: string[]) => [line(cells), line(cells.map(() => '---'))];
const out: string[] = [];
for (const [app, roles] of [['portal', ['visitor', 'author']], ['staff', ['coordinator', 'authority', 'expert', 'tech_admin']]] as [string, Role[]][]) {
  out.push('', '**`APP=' + app + '`**', '', ...head(['Lệnh', 'Nội dung', ...roles.map(r => ROLES[r])]));
  for (const [id, p] of Object.entries(PERMISSIONS)) if (p.app === app) out.push(line(['`' + id + '`', p.label, ...roles.map(r => scopeOf(r, id as Action) ?? '–')]));
}
const machine = (title: string, names: Record<string, string>, rows: Record<string, S.Transition<string>>) => {
  out.push('', '**' + title + '**: ' + Object.entries(names).map(([k, v]) => '`' + k + '` ' + v).join(', '), '', ...head(['Lệnh', 'Từ', 'Đến', 'Điều kiện', 'Kéo theo']));
  for (const [id, t] of Object.entries(rows)) out.push(line(['`' + id + '`', t.from.join(', '), t.to ?? (id === 'case.submit' ? Object.entries(S.SUBMIT_TO).map(([a, b]) => a + '→' + b).join(', ') : 'giữ nguyên'), t.needs ?? '', t.effects ?? '']));
};
machine('Bài toán', S.PROBLEM_STATES, S.PROBLEM_TRANSITIONS);
machine('Hồ sơ', S.CASE_STATES, S.CASE_TRANSITIONS);
machine('Thành viên', S.MEMBER_STATES, S.MEMBER_TRANSITIONS);
machine('Vòng thẩm định', S.ROUND_STATES, S.ROUND_TRANSITIONS);
machine('Phân công', S.ASSIGNMENT_STATES, S.ASSIGNMENT_TRANSITIONS);
console.log(out.join('\n'));
const g = (x: import('../db/grants.ts').Grant | null) => !x ? '–' : [x.r === true ? 'đọc' : x.r && 'đọc (' + x.r.join(', ') + ')', x.i && 'thêm', x.u === true ? 'sửa' : x.u && 'sửa (' + x.u.join(', ') + ')', x.d && 'xóa'].filter(Boolean).join(', ');
const {TABLES, VIEWS, FUNCTIONS} = await import('../db/grants.ts');
console.log(['', '**Quyền bảng**: S sửa được, T chỉ thêm, C chữ tự do', '', ...head(['Bảng', 'Loại', '`iw_portal`', '`iw_staff`']), ...Object.entries(TABLES).map(([t, x]) => line(['`' + t + '`', x.kind, g(x.portal), g(x.staff)])), '',
  ...head(['View, hàm', 'Bên gọi được', 'Việc']), ...Object.entries({...VIEWS, ...FUNCTIONS}).map(([n, x]) => line(['`' + n + '`', [x.portal && 'cổng', x.staff && 'cán bộ'].filter(Boolean).join(', '), x.what]))].join('\n'));
