/* Đường dẫn nằm sau dấu # như trang hiện tại, nên liên kết cũ dạng #cases vẫn quen tay. */
export type Route = {page: 'home'} | {page: 'cases'} | {page: 'case'; id: string} | {page: 'new-case'} | {page: 'experts'} | {page: 'expert'; id: string} | {page: 'settings'} | {page: 'work'} | {page: 'pause'} | {page: 'review'; id: string; step: string} | {page: 'missing'};
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, PLAIN = ['cases', 'new-case', 'experts', 'settings', 'work', 'pause'] as const;
export function parse(hash: string): Route {
  const [page = '', id = '', step = '', ...rest] = hash.replace(/^#/, '').split('/');
  if (rest.length || (step && page !== 'review')) return {page: 'missing'};
  if (page === '') return id ? {page: 'missing'} : {page: 'home'};
  const plain = PLAIN.find(p => p === page); if (plain && !id) return {page: plain};
  if (!ID.test(id)) return {page: 'missing'};
  return page === 'case' || page === 'expert' ? {page, id} : page === 'review' && /^[a-z0-9]*$/.test(step) ? {page, id, step} : {page: 'missing'};
}
