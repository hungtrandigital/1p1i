import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import Fastify, {LogController, type FastifyReply, type FastifyRequest} from 'fastify';
import {widest, type Scope} from '../contracts/permissions.ts';
import type {Download, Input, Output, Route, Routes, Stored} from '../contracts/route.ts';
import type {Actor} from './actor.ts';
import type {Config} from './config.ts';
import {Problem} from './errors.ts';
import type {FileStore} from './files.ts';
import {validator} from './validate.ts';

export const API = '/api/v1', MAX_FILE = 20 * 1024 * 1024;
export type Call = {route: Route; name: string; actor: Actor | null; scope: Scope | null; requestId: string; ip: string; key: string | null; input: {params: unknown; query: unknown; body: unknown}; setCookie(value: string): void; prepared?: unknown};
/* Một hàm xử lý. Tx là kết nối đã mở giao dịch, do `run` bên dưới đưa vào. */
export type Context<R extends Route, Tx> = Input<R> & {tx: Tx; actor: Actor | null; scope: Scope | null; requestId: string; ip: string; setCookie(value: string): void; /* Kết quả bước chuẩn bị, xem `staged` ở run.ts. */ prepared?: unknown};
export type Handlers<R extends Routes, Tx> = {[K in keyof R]?: (c: Context<R[K], Tx>) => Promise<Output<R[K]>>};
export type Deps<Tx> = {
  config: Config;
  authenticate(cookie: string | undefined): Promise<Actor | null>;
  /* Mở giao dịch, giữ khóa chống gửi lặp, gọi hàm xử lý. */
  run(call: Call, handle: (tx: Tx) => Promise<unknown>): Promise<unknown>;
  /* Nơi nhận tệp gửi lên. Bỏ trống khi không có route nhận tệp. */
  store?: Pick<FileStore, 'put' | 'remove'>;
  healthy(): Promise<boolean>;
  log?: NodeJS.WritableStream | false;
};
declare module 'fastify' { interface FastifyRequest { actor: Actor | null; scope: Scope | null; failure?: unknown } }

const KEY = /^[\w-]{8,100}$/;
export function createServer<R extends Routes, Tx>(deps: Deps<Tx>, routes: R, handlers: Handlers<R, Tx>) {
  const {config} = deps;
  const app = Fastify({
    logger: deps.log === false ? false : {level: config.logLevel, base: {app: config.app}, ...(deps.log && {stream: deps.log})},
    logController: new LogController({disableRequestLogging: true}), trustProxy: (_address, hop) => hop < config.proxies, bodyLimit: 1024 * 1024, requestTimeout: 300_000, genReqId: () => randomUUID(), requestIdHeader: false,
    routerOptions: {ignoreTrailingSlash: false, maxParamLength: 200},
    /* Đường dẫn hỏng hoặc tham số quá dài bị bộ định tuyến chặn trước mọi hook, nên tự đặt đủ header và lỗi theo hợp đồng. */
    frameworkErrors: (_e, req, res) => { const p = new Problem('invalid_request'), reply = res as unknown as FastifyReply; head(req, reply); void reply.code(p.status).type('application/json; charset=utf-8').send(p.body(req.id)); },
  });
  function head(req: {id: string}, reply: {header(k: string, v: string): unknown}) { reply.header('X-Request-Id', req.id); reply.header('Cache-Control', 'no-store'); reply.header('X-Content-Type-Options', 'nosniff'); }
  app.decorateRequest('actor', null); app.decorateRequest('scope', null);

  app.addHook('onRequest', async (req, reply) => {
    head(req, reply);
    if (req.url === '/healthz') return;
    if (req.headers.host !== config.host) throw new Problem('wrong_host');
    if (!['GET', 'HEAD'].includes(req.method) && req.headers.origin !== config.origin) throw new Problem('origin_refused');
  });
  /* Log một dòng cho mỗi yêu cầu: mẫu đường dẫn chứ không phải đường dẫn thật, không có tham số, thân, cookie hay IP. */
  app.addHook('onResponse', async (req, reply) => {
    if (req.url === '/healthz' && reply.statusCode === 200) return;
    const at = {reqId: req.id, method: req.method, route: req.routeOptions.url ?? null, status: reply.statusCode, ms: Math.round(reply.elapsedTime), account: req.actor?.accountId ?? null};
    if (reply.statusCode >= 500 && req.failure) app.log.error({...at, err: safeError(req.failure)}, 'request'); else app.log.info(at, 'request');
  });
  app.setErrorHandler((e, req, reply) => {
    const p = toProblem(e); if (p.status >= 500) req.failure = e;
    return reply.code(p.status).type('application/json; charset=utf-8').send(p.body(req.id));
  });
  app.setNotFoundHandler(() => { throw new Problem('not_found'); });
  /* Chỉ nhận JSON; route gửi tệp nhận luồng thô. */
  app.removeContentTypeParser('text/plain');
  /* Lệnh không có thân vẫn hay gửi kèm Content-Type: coi thân rỗng là không có, route cần thân sẽ tự báo thiếu. */
  const json = app.getDefaultJsonParser('error', 'error');
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', {parseAs: 'string'}, (req, body, done) => { if (body === '') done(null, undefined); else json(req, body as string, done); });
  app.addContentTypeParser('application/octet-stream', (_req, body, done) => done(null, body));

  app.get('/healthz', async (_req, reply) => { const ok = await deps.healthy().catch(() => false); return reply.code(ok ? 200 : 503).send({ok, app: config.app}); });

  for (const [name, route] of Object.entries(routes)) {
    const check = {params: route.params && validator(route.params, 'params'), query: route.query && validator(route.query, 'query'), body: route.body && validator(route.body, 'body')};
    const handler = handlers[name as keyof R] as ((c: unknown) => Promise<unknown>) | undefined;
    if (route.upload && handler && !deps.store) throw new Error(name + ' nhận tệp nhưng chưa có kho');
    app.route({
      method: route.method, url: API + route.path.replace(/\{(\w+)\}/g, ':$1'), exposeHeadRoute: false, ...(route.upload && {bodyLimit: MAX_FILE}),
      /* Quyền kiểm trước khi đọc thân yêu cầu. */
      onRequest: async req => { await authorize(req, route); },
      handler: async (req: FastifyRequest, reply: FastifyReply) => {
        const key = req.headers['idempotency-key'];
        if (route.key && (typeof key !== 'string' || !KEY.test(key))) throw new Problem('idempotency_required');
        const raw = req.headers['content-type']?.split(';')[0]?.trim();
        if (route.upload ? raw !== 'application/octet-stream' : route.body && raw !== 'application/json') throw new Problem('unsupported_type');
        const head = {params: check.params?.(req.params), query: check.query?.(req.query)};
        if (!handler) throw new Problem('not_implemented');
        /* Ghi tệp vào kho xong mới mở giao dịch: đường truyền chậm không được giữ kết nối cơ sở dữ liệu. */
        const file = route.upload ? await receive(req) : null, input = {...head, body: file ?? check.body?.(req.body)};
        /* Cookie chỉ gửi khi giao dịch đã ghi xong. */
        const cookies: string[] = [], setCookie = (v: string) => { cookies.push(v); };
        const call: Call = {route, name, actor: req.actor, scope: req.scope, requestId: req.id, ip: req.ip, key: route.key ? key as string : null, input, setCookie};
        let used = false, out: unknown;
        /* Lỗi không rõ thì giữ tệp lại, vì giao dịch có thể đã ghi; việc dọn hằng ngày sẽ xét. */
        try { out = await deps.run(call, async tx => { const x = await handler({...input, tx, actor: req.actor, scope: req.scope, requestId: req.id, ip: req.ip, setCookie, prepared: call.prepared}); used = true; return x; }); } catch (e) { if (file && e instanceof Problem) await deps.store!.remove(file.key); throw e; }
        if (file && !used) await deps.store!.remove(file.key);
        for (const c of cookies) reply.header('Set-Cookie', c);
        reply.code(route.status);
        if (route.download) {
          const f = out as Download;
          return reply.type(f.mime).header('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(f.name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))).header('Content-Security-Policy', "sandbox; default-src 'none'").send(f.body);
        }
        return route.status === 204 ? reply.send() : reply.type('application/json; charset=utf-8').send(JSON.stringify(out ?? null));
      },
    });
  }
  async function receive(req: FastifyRequest): Promise<Stored> {
    const f = await deps.store!.put(req.body as Readable, MAX_FILE); if (f.size) return f;
    await deps.store!.remove(f.key); throw new Problem('invalid_request', {fields: [{path: 'body', code: 'empty'}]});
  }
  async function authorize(req: FastifyRequest, route: Route) {
    if (route.access === 'public') return;
    const actor = req.actor = await deps.authenticate(req.headers.cookie);
    /* Tab cũ còn mở sau khi trình duyệt đổi tài khoản: dừng trước khi đọc hay ghi nhầm người. */
    const shown = req.headers['x-account'];
    if (actor && shown !== undefined && shown !== actor.accountId) throw new Problem('account_changed');
    if (actor && shown === undefined && req.method !== 'GET') throw new Problem('invalid_request', {fields: [{path: 'headers/x-account', code: 'required'}]});
    if (route.access === 'pre_mfa') { if (!actor) throw new Problem('unauthenticated'); return; }
    if (actor && !actor.verified) throw new Problem('mfa_required');
    req.scope = widest(actor ?? {roles: ['visitor']}, route.access);
    if (!req.scope) throw new Problem(actor ? 'forbidden' : 'unauthenticated');
  }
  return app;
}

function toProblem(e: unknown): Problem {
  if (e instanceof Problem) return e;
  const x = e as {statusCode?: number; code?: string};
  if (x.statusCode === 413) return new Problem('too_large');
  if (x.statusCode === 415) return new Problem('unsupported_type');
  if (x.statusCode === 400) return new Problem('invalid_request');
  /* Khóa chờ quá lâu, kẹt khóa, truy vấn quá giờ: gửi lại cùng khóa là an toàn. */
  if (['40001', '40P01', '55P03', '57014', '25P03'].includes(x.code ?? '')) return new Problem('unavailable');
  /* Mất kết nối hoặc PostgreSQL đang khởi động lại: người gọi thử lại được. */
  if (/^(08|57P)/.test(x.code ?? '') || ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT'].includes(x.code ?? '')) return new Problem('unavailable');
  /* Lỗi của thư viện pg khi hết kết nối hoặc kết nối vừa đứt: không có mã, chỉ có câu. */
  if (/^(timeout exceeded when trying to connect|Connection terminated|Client has encountered a connection error)/.test((e as Error | undefined)?.message ?? '')) return new Problem('unavailable');
  return new Problem('internal');
}
/* Lỗi PostgreSQL kèm `detail` chứa dữ liệu của dòng bị lỗi: chỉ giữ phần không có nội dung người dùng. */
function safeError(e: unknown) {
  const x = e as {name?: string; code?: string; constraint?: string; table?: string; routine?: string; stack?: string};
  return {name: x.name, code: x.code, constraint: x.constraint, table: x.table, at: x.stack?.split('\n').filter(l => /^\s+at /.test(l)).slice(0, 6).map(l => l.trim())};
}
