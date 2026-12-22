import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {render} from '../contracts/openapi.ts';
import {PERMISSIONS, STAFF_KINDS, scopeOf, type Action, type Role} from '../contracts/permissions.ts';
import {PORTAL} from '../contracts/portal.ts';
import {Done, type Routes} from '../contracts/route.ts';
import {STAFF} from '../contracts/staff.ts';
import * as S from '../contracts/states.ts';
import {FUNCTIONS, TABLES} from '../db/grants.ts';
const APPS = [['portal', PORTAL], ['staff', STAFF]] as [('portal' | 'staff'), Routes][], actions = Object.entries(PERMISSIONS);

test('mỗi route có quyền đúng bên, mỗi quyền có route', () => {
  for (const [app, routes] of APPS) {
    const used = new Set<string>(Object.values(routes).map(r => r.access));
    for (const a of used) if (a !== 'public' && a !== 'pre_mfa') assert.equal(PERMISSIONS[a as Action]?.app, app, a);
    for (const [a, p] of actions) if (p.app === app) assert.ok(used.has(a), 'chưa có route cho ' + a);
    const seen = Object.values(routes).map(r => r.method + ' ' + r.path); assert.equal(new Set(seen).size, seen.length);
  }
});
test('lệnh chuyển trạng thái đều có quyền, version và khóa chống gửi lặp', () => {
  const moves = {...S.MEMBER_TRANSITIONS, ...S.PROBLEM_TRANSITIONS, ...S.CASE_TRANSITIONS, ...S.ROUND_TRANSITIONS, ...S.ASSIGNMENT_TRANSITIONS} as Record<string, S.Transition<string>>;
  for (const a of Object.keys(moves)) assert.ok(a in PERMISSIONS, a);
  for (const [, routes] of APPS) for (const [name, r] of Object.entries(routes)) {
    const move = moves[r.access]; if (!move || r.method === 'GET' || r.upload || !r.params) continue;
    const has = (s: unknown) => 'version' in ((s as {properties?: object} | undefined)?.properties ?? {});
    if (r.access !== 'case.edit_draft') assert.ok(has(r.body) || has(r.query), name + ' thiếu version');
    if (move.to && r.method === 'POST') assert.equal(r.key, true, name + ' thiếu khóa');
  }
  for (const [, routes] of APPS) for (const [name, r] of Object.entries(routes)) { if (r.status === 201 || r.minimal) assert.equal(r.key, true, name); if (r.minimal) assert.ok(['null', JSON.stringify(Done)].includes(r.status === 204 || r.status === 202 ? 'null' : JSON.stringify(r.response)), name); }
});
test('danh sách đều phân trang bằng con trỏ', () => {
  for (const [, routes] of APPS) for (const [name, r] of Object.entries(routes)) {
    const out = (r.response as {properties?: object}).properties ?? {}, q = (r.query as {properties?: object} | undefined)?.properties ?? {};
    assert.equal('nextCursor' in out, 'cursor' in q, name);
  }
});
test('các ràng buộc vai trò cốt lõi', () => {
  const can = (r: Role) => actions.filter(([a]) => scopeOf(r, a as Action)).map(([a]) => a), content = /^(case|note|review|minutes|decision|assignment|problem|record|follow)\./;
  assert.deepEqual(can('tech_admin').filter(a => content.test(a)), [], 'quản trị kỹ thuật không xem nội dung');
  for (const a of ['decision.create', 'problem.publish', 'minutes.return', 'record.add_recognition', 'rules.publish'] as Action[]) assert.equal(scopeOf('coordinator', a), null, a);
  for (const a of ['assignment.create', 'minutes.create'] as Action[]) assert.equal(scopeOf('authority', a), null, a);
  assert.equal(scopeOf('authority', 'review.read'), 'unit_after_minutes');
  for (const a of ['case.read', 'review.read', 'minutes.read', 'note.read', 'expert.read'] as Action[]) assert.equal(scopeOf('expert', a), null, a);
  assert.deepEqual(actions.filter(([, p]) => p.app === 'staff' && p.own === 'ok').map(([a]) => a), ['assignment.recuse']);
  const all = Object.values(STAFF_KINDS).flat(); assert.equal(new Set(all).size, all.length, 'mỗi vai trò thuộc đúng một loại tài khoản');
});
test('ma trận bảng: chỉ-thêm không bao giờ sửa hay xóa được, cổng không chạm phần thẩm định', () => {
  for (const [t, x] of Object.entries(TABLES)) for (const g of [x.portal, x.staff]) if (x.kind !== 'S') assert.ok(!g?.u && !g?.d, t);
  for (const t of ['reviews', 'review_scores', 'review_drafts', 'minutes', 'decisions', 'assignments', 'staff_accounts', 'staff_sessions', 'experts', 'review_rounds']) assert.equal(TABLES[t]!.portal, null, t);
  assert.ok(!TABLES.case_texts!.portal!.r); assert.ok(!TABLES.cases!.portal!.d && !TABLES.cases!.staff!.d);
  assert.ok(!FUNCTIONS['erase_account(uuid)']!.portal && !FUNCTIONS['request_erasure(uuid)']!.staff);
});
test('OpenAPI đã khóa khớp với hợp đồng', () => {
  for (const app of ['portal', 'staff'] as const) assert.ok(readFileSync(new URL(`../contracts/${app}.openapi.json`, import.meta.url), 'utf8') === render(app), app + ' đã đổi: chạy npm run openapi rồi xem lại khác biệt');
});
