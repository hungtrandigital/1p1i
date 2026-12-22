import {randomBytes, randomInt, scrypt, timingSafeEqual, type ScryptOptions} from 'node:crypto';
/* Mật khẩu cấp cho chuyên gia: ba nhóm bốn ký tự, ví dụ bk7m-q4xt-9hcp.
   Không có 0 1 i l o vì dễ nhầm; không có nguyên âm, d, w, z vì bộ gõ Telex và VNI biến chúng thành chữ có dấu. 24 ký tự, 12 chỗ: khoảng 55 bit. */
const LETTERS = 'bcfghjkmnpqrstvx23456789';
export const newPassword = () => Array.from({length: 3}, () => Array.from({length: 4}, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');
/* Người dùng hay bỏ dấu gạch, thêm dấu cách, hoặc điện thoại tự viết hoa chữ đầu. Chỉ áp dụng cho đúng dạng mật khẩu được cấp. */
const issued = new RegExp(`^[${LETTERS}]{12}$`);
export const spellings = (typed: string): string[] => { const x = typed.toLowerCase().replace(/[\s\u2010-\u2015-]/g, ''), y = issued.test(x) ? x.replace(/(.{4})(.{4})/, '$1-$2-') : typed; return y === typed ? [typed] : [typed, y]; };

const COST = {ln: 16, r: 8, p: 2};
const derive = (password: string, salt: Buffer, {ln, r, p}: typeof COST) => new Promise<Buffer>((ok, no) => { const o: ScryptOptions = {N: 2 ** ln, r, p, maxmem: 2 ** ln * r * 256}; scrypt(password.normalize('NFC'), salt, 32, o, (e, k) => e ? no(e) : ok(k)); });
export async function hashPassword(password: string): Promise<string> { const salt = randomBytes(16), k = await derive(password, salt, COST); return ['scrypt', COST.ln, COST.r, COST.p, salt.toString('base64'), k.toString('base64')].join('$'); }
/* Không có tài khoản thì vẫn băm một lần, để thời gian trả lời không cho biết tên đăng nhập có thật hay không. */
const NOBODY = hashPassword(randomBytes(16).toString('hex'));
export async function checkPassword(typed: string, stored: string | null): Promise<boolean> {
  const [, ln, r, p, salt, key] = (stored ?? await NOBODY).split('$'), want = Buffer.from(key!, 'base64'); let ok = false;
  for (const s of spellings(typed)) if (timingSafeEqual(await derive(s, Buffer.from(salt!, 'base64'), {ln: +ln!, r: +r!, p: +p!}), want)) ok = true;
  return ok && stored !== null;
}
