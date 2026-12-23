import {fileName} from '../rules/submit.ts';
import type {components, paths} from './schema.d.ts';

export type Schemas = components['schemas'];
export type ErrorCode = Schemas['Error']['code'] | 'offline';
type Method = 'get' | 'post' | 'put';
type Op<P extends keyof paths, M extends Method> = paths[P] extends Record<M, infer O> ? O : never;
type PathFor<M extends Method> = {[P in keyof paths]: paths[P] extends Record<M, object> ? P : never}[keyof paths];
type Json<R> = R extends {content: {'application/json': infer J}} ? J : never;
type Output<O> = O extends {responses: infer R} ? R extends {200: infer X} ? Json<X> : R extends {201: infer X} ? Json<X> : undefined : never;
type Body<O> = O extends {requestBody: {content: {'application/json': infer J}}} ? J : undefined;
type Query<O> = O extends {parameters: {query?: infer Q}} ? Q : never;
export type Params = Record<string, string | number>;
type Extra<O> = {params?: Params; query?: Query<O>; body?: Body<O>; key?: string; signal?: AbortSignal};

export class ApiError extends Error {
  readonly code: ErrorCode; readonly fields: {path: string; code: string}[]; readonly requestId: string;
  constructor(code: ErrorCode, message: string, fields: ApiError['fields'] = [], requestId = '') { super(message); this.code = code; this.fields = fields; this.requestId = requestId; }
}

/* Tệp tới 20 MB qua mạng di động chậm cần nhiều phút. */
const BASE = '/api/v1', TIMEOUT = 20_000, FILE_TIMEOUT = 15 * 60_000;
export const OFFLINE = 'Chưa kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.';

export function address(path: string, params: Params = {}, query: object = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) for (const x of Array.isArray(v) ? v : [v]) if (x !== undefined && x !== null && x !== '') q.append(k, String(x));
  const url = path.replace(/\{(\w+)\}/g, (_, name: string) => { const v = params[name]; if (v === undefined) throw new Error('Thiếu ' + name + ' cho ' + path); return encodeURIComponent(v); });
  return BASE + url + (q.size ? '?' + q : '');
}

type Hooks = {
  fetch: typeof fetch;
  /* Tài khoản đang hiện trên trang, gửi trong X-Account. */
  account(): string | null;
  /* Phiên không còn dùng được. `who` là tài khoản lúc gửi, để câu trả lời đến muộn không đóng nhầm phiên mới. */
  lost(code: ErrorCode, who: string | null): void;
};
const LOST: ErrorCode[] = ['unauthenticated', 'account_suspended', 'account_changed', 'mfa_required'];

export function createClient({fetch, account, lost}: Hooks) {
  async function raw(method: string, url: string, {body, key, signal, type = 'application/json', anonymous, timeout = TIMEOUT}: {timeout?: number; body?: BodyInit; key?: string; signal?: AbortSignal; type?: string; anonymous?: boolean} = {}) {
    const who = anonymous ? null : account(), limit = AbortSignal.timeout(timeout); let r: Response;
    try {
      r = await fetch(url, {method, cache: 'no-store', credentials: 'same-origin', redirect: 'error', body, signal: signal ? AbortSignal.any([signal, limit]) : limit,
        headers: {...(body !== undefined && {'Content-Type': type}), ...(who && {'X-Account': who}), ...(key && {'Idempotency-Key': key})}});
      if (r.ok) return r;
      const e = await r.json().catch(() => null) as Schemas['Error'] | null;
      /* Trang lỗi của proxy không theo hợp đồng: coi như máy chủ chưa sẵn sàng. */
      if (!e?.code) throw new ApiError('unavailable', 'Máy chủ tạm thời chưa sẵn sàng.');
      throw new ApiError(e.code, e.message, e.fields, e.requestId);
    } catch (e) {
      if (signal?.aborted) throw e;
      if (!(e instanceof ApiError)) throw new ApiError('offline', OFFLINE);
      if (!anonymous && LOST.includes(e.code)) lost(e.code, who);
      throw e;
    }
  }
  /* Đọc thân cũng có thể đứt giữa chừng. */
  const read = async (r: Response) => { if (r.status === 204 || r.headers.get('content-length') === '0') return undefined; const t = await r.text().catch(() => { throw new ApiError('offline', OFFLINE); }); return t ? JSON.parse(t) as unknown : undefined; };
  const call = <M extends Method>(method: M, anonymous = false) => async <P extends PathFor<M>>(path: P, {params, query, body, key, signal}: Extra<Op<P, M>> = {}) =>
    await read(await raw(method.toUpperCase(), address(path, params, query as object), {body: body === undefined ? undefined : JSON.stringify(body), key, signal, anonymous})) as Output<Op<P, M>>;
  return {
    get: call('get'), post: call('post'), put: call('put'),
    /* Đăng nhập và mở trang: chưa biết tài khoản nào, lỗi trả về cho nơi gọi tự xử lý. */
    open: {get: call('get', true), post: call('post', true)},
    upload: async (caseId: string, file: File, key: string, signal?: AbortSignal) => await read(await raw('POST', address('/cases/{id}/files', {id: caseId}, {name: fileName(file.name)}), {body: file, key, signal, type: 'application/octet-stream', timeout: FILE_TIMEOUT})) as Schemas['FileInfo'],
    download: async (path: '/files/{id}/content' | '/reviews/{id}/paper' | '/my/files/{id}/content', id: string) => {
      const r = await raw('GET', address(path, {id}), {timeout: FILE_TIMEOUT}), name = /filename\*=UTF-8''([^;]+)/.exec(r.headers.get('content-disposition') ?? '')?.[1];
      return {blob: await r.blob().catch(() => { throw new ApiError('offline', OFFLINE); }), name: name ? decodeURIComponent(name) : 'tep-dinh-kem'};
    },
  };
}
export type Client = ReturnType<typeof createClient>;
