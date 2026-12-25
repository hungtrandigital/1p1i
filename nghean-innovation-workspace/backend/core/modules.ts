import type {Routes} from '../contracts/route.ts';
import type {Tx} from '../db/client.ts';
import type {Replays} from './run.ts';
import type {Handlers} from './server.ts';
/* Một module: các hàm xử lý và cách đọc lại kết quả khi gửi lặp. Hai module cùng nhận một route thì không khởi động. */
export type Module<R extends Routes> = {handlers: Handlers<R, Tx>; replays?: Replays<R, Tx>};
export function join<R extends Routes>(modules: Module<R>[]): Required<Module<R>> {
  const handlers: Record<string, unknown> = {}, replays: Record<string, unknown> = {};
  for (const m of modules) for (const [to, from] of [[handlers, m.handlers], [replays, m.replays ?? {}]] as const) for (const [name, f] of Object.entries(from)) { if (name in to) throw new Error('Hai module cùng khai ' + name); to[name] = f; }
  return {handlers, replays} as Required<Module<R>>;
}
