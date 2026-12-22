import {createHash} from 'node:crypto';
import {Problem} from './errors.ts';
/* Con trỏ phân trang: khóa sắp xếp của dòng cuối, gắn với bộ lọc đang dùng. Không chứa gì ngoài phần người gọi đã thấy. */
type Key = [sort: string, id: string];
const mark = (filter: unknown) => createHash('sha256').update(JSON.stringify(filter)).digest('base64url').slice(0, 10);
export const encodeCursor = (key: Key, filter: unknown) => Buffer.from(JSON.stringify([...key, mark(filter)])).toString('base64url');
export function decodeCursor(cursor: string | undefined, filter: unknown): Key | null {
  if (cursor === undefined) return null;
  try {
    const [sort, id, m] = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as unknown[];
    if (typeof sort === 'string' && typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id) && m === mark(filter)) return [sort, id];
  } catch { /* sai dạng */ }
  throw new Problem('cursor_invalid');
}
/* Đọc dư một dòng để biết còn trang sau không. */
export function page<T>(rows: T[], limit: number, key: (row: T) => Key, filter: unknown) {
  const items = rows.slice(0, limit), last = items.at(-1);
  return {items, nextCursor: rows.length > limit && last ? encodeCursor(key(last), filter) : null};
}
