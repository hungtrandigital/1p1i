/* Tên đăng nhập và số điện thoại ở một dạng duy nhất, để không trùng và so được giữa hai bên. */
import {isPlain} from '../contracts/models.ts';
export type LoginName = {kind: 'email' | 'phone' | 'name'; value: string};
/* Số trong nước thành 0xxxxxxxxx, số nước ngoài giữ dấu +. Không đúng dạng thì null. */
export function phone(text: string): string | null {
  const digits = text.normalize('NFKC').replace(/[\s.()\u2010-\u2015-]/g, ''), x = digits.replace(/^(?:\+?84|0084)0?(?=[1-9]\d{8,9}$)/, '0');
  /* +84 còn sót lại là số trong nước gõ sai độ dài, không phải số nước ngoài. */
  return /^(0[1-9]\d{8,9}|\+(?!84)[1-9]\d{7,14})$/.test(x) ? x : null;
}
/* Có @ là email, đọc được thành số là điện thoại, còn lại là tên ngắn. Tên ngắn bắt đầu bằng chữ nên không lẫn với số. */
export function loginName(text: string): LoginName | null {
  const x = text.normalize('NFKC').trim().toLowerCase();
  /* Kiểm cả ở đây vì lệnh tạo tài khoản không qua hợp đồng. Email có ký tự ẩn trông giống email khác, và PostgreSQL không lưu được NUL. */
  if (!isPlain(text) || !isPlain(x)) return null;
  if (x.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x) && x.length <= 254 ? {kind: 'email', value: x} : null;
  const p = phone(x); if (p) return {kind: 'phone', value: p};
  return /^[a-z][a-z0-9._-]{2,29}$/.test(x) ? {kind: 'name', value: x} : null;
}
