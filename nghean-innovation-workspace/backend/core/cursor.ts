import {createHash} from 'node:crypto';
import {Problem} from './errors.ts';
/* Con trỏ phân trang: khóa sắp xếp của dòng cuối, gắn với bộ lọc đang dùng. Không chứa gì ngoài phần người gọi đã thấy. */
type Key = [sort: string, id: string];
/* Cùng bộ lọc thì cùng dấu, dù tham số đến theo thứ tự nào. */
const plain = (x: unknown): unknown => Array.isArray(x) ? x.map(plain).sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k, plain(v)])) : x;
const mark = (filter: unknown) => createHash('sha256').update(JSON.stringify(plain(filter))).digest('base64url').slice(0, 10);
export const encodeCursor = (key: Key, filter: unknown) => Buffer.from(JSON.stringify([...key, mark(filter)])).toString('base64url');
export function decodeCursor(cursor: string | undefined, filter: unknown): Key | null {
  if (cursor === undefined) return null;
  try {
    const [sort, id, m] = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as unknown[];
    if (typeof sort === 'string' && /^[^\0\p{Cs}]*$/u.test(sort) && typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id) && m === mark(filter)) return [sort, id];
  } catch { /* sai dạng */ }
  throw new Problem('cursor_invalid');
}
/* Dấu không có khóa nên ai cũng tự dựng được con trỏ; handler phải coi `sort` là dữ liệu lạ, đọc về đúng kiểu cột trước khi đưa vào SQL. */
/* Đọc dư một dòng để biết còn trang sau không. */
export function page<T>(rows: T[], limit: number, key: (row: T) => Key, filter: unknown) {
  const items = rows.slice(0, limit), last = items.at(-1);
  return {items, nextCursor: rows.length > limit && last ? encodeCursor(key(last), filter) : null};
}
