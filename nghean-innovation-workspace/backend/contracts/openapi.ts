import {ERRORS, ErrorBody, errorsOf} from './errors.ts';
import {PERMISSIONS, ROLES, type Role} from './permissions.ts';
import * as M from './models.ts';
import * as P from './portal.ts';
import type {Route, Routes} from './route.ts';
import * as T from './staff.ts';
/* OpenAPI 3.1 sinh thẳng từ hợp đồng: TypeBox đã là JSON Schema. */
type Json = Record<string, unknown> & {properties?: Record<string, Json>; required?: string[]};
const params = (schema: unknown, where: 'path' | 'query') => Object.entries((schema as Json | undefined)?.properties ?? {}).map(([name, s]) => ({name, in: where, required: where === 'path' || !!(schema as Json).required?.includes(name), ...(s.description ? {description: s.description} : {}), schema: s}));
const BINARY = {type: 'string', format: 'binary'};
const FAIL = {content: {'application/json': {schema: {$ref: '#/components/schemas/Error'}}}};
function operation(app: 'portal' | 'staff', name: string, r: Route) {
  const rule = r.access === 'public' || r.access === 'pre_mfa' ? null : PERMISSIONS[r.access], signed = r.access !== 'public' && !(rule && 'visitor' in rule.allow), write = r.method !== 'GET';
  const who = rule ? Object.keys(rule.allow).map(x => ROLES[x as Role]).join(', ') : r.access === 'public' ? 'Mọi người' : 'Tài khoản đã qua mật khẩu';
  const header = (n: string, d: string, s: unknown = {type: 'string'}) => ({name: n, in: 'header', required: true, description: d, schema: s});
  return {
    operationId: name, summary: r.summary, description: 'Ai gọi được: ' + who + '.', 'x-permission': r.access,
    parameters: [...params(r.params, 'path'), ...params(r.query, 'query'), ...(signed && write ? [header('X-Account', 'ID tài khoản đang hiện trên trang', {type: 'string', format: 'uuid'})] : []), ...(r.key ? [header('Idempotency-Key', 'Mới cho mỗi lần bấm, giữ nguyên khi gửi lại', {type: 'string', pattern: '^[\\w-]{8,100}$'})] : [])],
    ...(r.upload ? {requestBody: {required: true, content: {'application/octet-stream': {schema: BINARY}}}} : r.body ? {requestBody: {required: true, content: {'application/json': {schema: r.body}}}} : {}),
    responses: {
      [r.status]: {description: 'Thành công', ...(r.status === 204 || (r.response as Json).type === 'null' ? {} : {content: r.download ? {'application/octet-stream': {schema: BINARY}} : {'application/json': {schema: r.response}}})},
      ...Object.fromEntries([...Map.groupBy(errorsOf(app, r), c => ERRORS[c][0])].map(([status, codes]) => [status, {description: codes.map(c => '`' + c + '`').join(', '), ...FAIL}])),
      default: {description: 'Lỗi có ở mọi route: `wrong_host`, `internal`, `not_implemented`, `unavailable`', ...FAIL},
    },
    ...(signed ? {} : {security: []}),
  };
}
/* Mô hình được export thì thành schema có tên, nơi khác trỏ tới bằng $ref. */
const isSchema = (v: unknown): v is object => typeof v === 'object' && v !== null && (v as Json).type === 'object' && 'properties' in v;
function named(models: Record<string, unknown>, doc: Record<string, unknown>) {
  const names = new Map<unknown, string>(Object.entries(models).filter(([, v]) => isSchema(v)).map(([k, v]) => [v, k])), used: Record<string, unknown> = {};
  const walk = (v: unknown, top = false): unknown => {
    const name = top ? undefined : names.get(v);
    if (name) { if (!(name in used)) { used[name] = null; used[name] = walk(v, true); } return {$ref: '#/components/schemas/' + name}; }
    return Array.isArray(v) ? v.map(x => walk(x)) : typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
  };
  const out = walk(doc) as {components: {schemas: Record<string, unknown>}};
  out.components.schemas = Object.fromEntries(Object.entries({...out.components.schemas, ...used}).sort(([a], [b]) => a < b ? -1 : 1)); return out;
}
export function openapi(app: 'portal' | 'staff') {
  const routes: Routes = app === 'portal' ? P.PORTAL : T.STAFF, paths: Record<string, Record<string, unknown>> = {};
  for (const [name, r] of Object.entries(routes)) (paths[r.path] ??= {})[r.method.toLowerCase()] = operation(app, name, r);
  return named({...M, ...(app === 'portal' ? P : T)}, {
    openapi: '3.1.0', info: {title: app === 'portal' ? 'API cổng' : 'API cán bộ và chuyên gia', version: '1.0.0', description: 'Mã lỗi: ' + Object.entries(ERRORS).map(([c, [s]]) => c + ' ' + s).join(', ') + '.'},
    servers: [{url: '/api/v1'}], security: [{session: []}], paths,
    components: {securitySchemes: {session: {type: 'apiKey', in: 'cookie', name: app === 'portal' ? '__Host-iw_portal' : '__Host-iw_staff'}}, schemas: {Error: ErrorBody}},
  });
}
export const render = (app: 'portal' | 'staff') => JSON.stringify(openapi(app), null, 1) + '\n';
