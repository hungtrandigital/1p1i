/* Đường dẫn nằm sau dấu # như trang hiện tại, nên liên kết cũ dạng #cases vẫn quen tay. */
export type Route = {page: 'cases'} | {page: 'case'; id: string} | {page: 'new-case'} | {page: 'missing'};
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export function parse(hash: string): Route {
  const [page = '', id = '', ...rest] = hash.replace(/^#/, '').split('/');
  if (rest.length) return {page: 'missing'};
  if (page === '' || page === 'cases') return id ? {page: 'missing'} : {page: 'cases'};
  if (page === 'new-case' && !id) return {page};
  return page === 'case' && ID.test(id) ? {page, id} : {page: 'missing'};
}
