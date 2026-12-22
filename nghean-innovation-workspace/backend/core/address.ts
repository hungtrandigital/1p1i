import {isIP} from 'node:net';
/* Địa chỉ để đếm thử sai. IPv4 giữ nguyên, IPv4 viết trong IPv6 (::ffff:) về IPv4, IPv6 lấy phần /64: một nhà mạng cấp cho mỗi khách ít nhất một /64, nên đếm từng địa chỉ thì ai cũng có vô số lượt. */
export function addressKey(ip: string): string {
  const x = ip.split('%')[0]!; if (isIP(x) !== 6) return x;
  /* URL viết IPv6 về một dạng: chữ thường, bỏ số 0 đầu, đuôi IPv4 thành hai nhóm. */
  const [head, tail] = new URL(`http://[${x}]`).hostname.slice(1, -1).split('::') as [string, string?], a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  const g = tail === undefined ? a : [...a, ...Array<string>(8 - a.length - b.length).fill('0'), ...b];
  if (g.slice(0, 5).every(p => p === '0') && g[5] === 'ffff') { const n = parseInt(g[6]!, 16) * 65536 + parseInt(g[7]!, 16); return [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.'); }
  return g.slice(0, 4).join(':') + '::/64';
}
