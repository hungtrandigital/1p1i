/* Tạo tài khoản cán bộ hoặc quản trị kỹ thuật từ dòng lệnh máy chủ, cho người đầu tiên của mỗi loại khi chưa ai mời được ai. Đã có người đang hoạt động thì lệnh từ chối: người sau được mời trong trang quản trị:
   npm run staff-account -- --email a@don-vi.vn --name "Họ tên" --roles coordinator,authority --unit "Tên đơn vị" [--create-centre]
   Mật khẩu do lệnh sinh, ghi vào một tệp chỉ chủ tiến trình đọc được; không nhận qua tham số, không in ra màn hình. */
import {mkdir, rm, writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {parseArgs} from 'node:util';
import {sql} from 'kysely';
import {Value} from 'typebox/value';
import {line} from '../contracts/models.ts';
import {audit} from '../core/audit.ts';
import {loginName} from '../core/identity.ts';
import {hashPassword, newPassword} from '../core/password.ts';
import {connect, type Db} from '../db/client.ts';

export type NewStaff = {email: string; name: string; roles: string[]; unit: string | null; createCentre: boolean};
/* Lỗi do người gõ lệnh; lỗi khác giữ nguyên để thấy chỗ hỏng. */
export class Refused extends Error {}
export async function createStaff(db: Db, x: NewStaff, save: (login: string, password: string) => Promise<void>): Promise<string> {
  const login = loginName(x.email), name = x.name.trim(), roles = [...new Set(x.roles)], unitName = x.unit?.trim() || null;
  if (login?.kind !== 'email') throw new Refused('--email không phải địa chỉ email'); if (!Value.Check(line(), name)) throw new Refused('Thiếu --name, dài quá 200 ký tự, hoặc có ký tự xuống dòng');
  const tech = roles.includes('tech_admin'); if (!roles.length || roles.some(r => !['coordinator', 'authority', 'tech_admin'].includes(r))) throw new Refused('--roles nhận coordinator, authority hoặc tech_admin');
  if (tech && roles.length > 1) throw new Refused('Quản trị kỹ thuật không kiêm vai trò nghiệp vụ: tạo hai tài khoản với hai email');
  if (tech && (unitName || x.createCentre)) throw new Refused('Quản trị kỹ thuật không thuộc đơn vị nào: bỏ --unit và --create-centre'); if (!tech && !unitName) throw new Refused('Cán bộ phải có --unit');
  const password = newPassword(), hash = await hashPassword(password), by = {actor: null, requestId: null};
  return db.transaction().execute(async tx => {
    /* Hai lệnh chạy cùng lúc không tạo hai đơn vị trùng tên. */
    await sql`SELECT pg_advisory_xact_lock(hashtext('iw_staff_account'))`.execute(tx);
    if (await tx.selectFrom('staff_accounts').select('id').where(q => q.or([q('email', '=', login.value), q('login', '=', login.value)])).executeTakeFirst()) throw new Refused('Email này đã có tài khoản làm việc');
    /* Hai loại tính riêng: quản trị kỹ thuật là người duy nhất mời được cán bộ, nên có cán bộ rồi vẫn phải tạo được quản trị kỹ thuật đầu tiên, và ngược lại. */
    const kind = tech ? 'tech' as const : 'officer' as const; if (await tx.selectFrom('staff_accounts').select('id').where('kind', '=', kind).where('status', '=', 'active').limit(1).executeTakeFirst()) throw new Refused(`Đã có ${tech ? 'quản trị kỹ thuật' : 'cán bộ'} đang hoạt động. Lệnh này chỉ tạo người đầu tiên; người sau được mời trong trang quản trị`);
    let unit: string | null = null;
    if (unitName) {
      const found = await tx.selectFrom('org_units').select('id').where('name', '=', unitName).where('active', '=', true).execute(); if (found.length > 1) throw new Refused('Có nhiều đơn vị cùng tên này');
      if (found.length && x.createCentre) throw new Refused('Đơn vị này đã có: bỏ --create-centre');
      if (!found.length && !x.createCentre) throw new Refused('Chưa có đơn vị này. Kiểm lại tên, hoặc thêm --create-centre để tạo trung tâm mới, nơi được xem mọi hồ sơ');
      unit = found[0]?.id ?? (await tx.insertInto('org_units').values({name: unitName, kind: 'centre', sees_all: true}).returning('id').executeTakeFirstOrThrow()).id;
      if (!found.length) await audit(tx, by, {action: 'unit.create', subject: ['unit', unit]});
    }
    const {id} = await tx.insertInto('staff_accounts').values({kind, login: login.value, email: login.value, name, org_unit_id: unit, status: 'active', password_hash: hash}).returning('id').executeTakeFirstOrThrow();
    await tx.insertInto('staff_roles').values(roles.map(role => ({account_id: id, kind, role}))).execute(); await audit(tx, by, {action: 'staff.create', subject: ['staff', id], fields: roles});
    /* Ghi tệp trước khi xong giao dịch: không ghi được thì tài khoản cũng không tồn tại. */
    await save(login.value, password); return id;
  });
}
if (import.meta.main) {
  const env = process.env, file = env.STAFF_ACCOUNT_FILE || 'var/staff-account.txt'; let db: Db | null = null, written = false;
  try {
    const {values: v} = parseArgs({options: {email: {type: 'string'}, name: {type: 'string'}, roles: {type: 'string'}, unit: {type: 'string'}, 'create-centre': {type: 'boolean'}}});
    if (!env.STAFF_DATABASE_URL) throw new Refused('Thiếu biến STAFF_DATABASE_URL'); db = connect(env.STAFF_DATABASE_URL, 'iw-staff-account', () => { /* lệnh chạy một lần */ }, 1);
    await createStaff(db, {email: v.email ?? '', name: v.name ?? '', roles: (v.roles ?? '').split(',').map(r => r.trim()).filter(Boolean), unit: v.unit ?? null, createCentre: !!v['create-centre']}, async (login, password) => {
      await mkdir(dirname(file), {recursive: true});
      /* wx: không ghi đè mật khẩu của người trước chưa kịp giao. */
      try { await writeFile(file, login + '\t' + password + '\n', {flag: 'wx', mode: 0o600}); written = true; } catch (e) { throw (e as {code?: string}).code === 'EEXIST' ? new Refused(`Còn tệp ${file} của lần trước: giao mật khẩu rồi xóa tệp, sau đó chạy lại`) : e; }
    });
    console.log(`Đã tạo tài khoản. Tên đăng nhập và mật khẩu nằm ở ${file}: giao cho người dùng rồi xóa tệp.`);
  } catch (e) {
    if (written) await rm(file, {force: true}); const code = (e as {code?: string}).code;
    if (!(e instanceof Refused) && !code?.startsWith('ERR_PARSE_ARGS')) throw e; console.error('Không tạo gì: ' + (e as Error).message); process.exitCode = 1;
  } finally { await db?.destroy(); }
}
