import {flushSync} from 'react-dom';
import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {ApiError} from '../api/client.ts';
import {drafts, session} from '../app.ts';
import {parse, type Route} from '../rules/route.ts';

export const useSession = () => useSyncExternalStore(session.subscribe, session.snapshot);
export const useDrafts = () => useSyncExternalStore(drafts.subscribe, drafts.snapshot);
export function useMe() { const me = useSession().me; if (!me) throw new Error('Chưa đăng nhập'); return me; }
export function useCan() { const {permissions} = useMe(); return (action: string) => permissions.includes(action); }

const onHash = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export function useRoute(): [Route, string] { const hash = useSyncExternalStore(onHash, () => location.hash); return [parse(hash), hash]; }

export type Loaded<T> = {data: T | null; error: ApiError | null; loading: boolean; reload(): Promise<boolean>; put(data: T): void};
export const asError = (e: unknown) => e instanceof ApiError ? e : new ApiError('internal', 'Có lỗi ngoài dự kiến trên trang.');
/* Tải một bản ghi. `key` null là chưa cần tải. Đổi key thì bỏ dữ liệu cũ; tải lại thì giữ tới khi có bản mới.
   Quay lại tab thì tự tải lại, vì người khác có thể đã xử lý hồ sơ trong lúc đó. */
export function useLoad<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>): Loaded<T> {
  const {seen} = useSession(), [state, setState] = useState<{key: string | null; data: T | null; error: ApiError | null; loading: boolean}>({key, data: null, error: null, loading: key !== null});
  const latest = useRef(load); latest.current = load; const running = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    running.current?.abort(); if (key === null) return true;
    const mine = running.current = new AbortController(); setState(s => s.key === key ? {...s, loading: true} : {key, data: null, error: null, loading: true});
    try { const data = await latest.current(mine.signal); if (mine.signal.aborted) return false; /* Vẽ xong mới báo đã tải, để nơi gọi thấy đúng bản mới. */ flushSync(() => setState({key, data, error: null, loading: false})); return true; }
    catch (e) { if (mine.signal.aborted) return false; setState(s => ({...s, error: asError(e), loading: false})); return false; }
  }, [key]);
  useEffect(() => { void reload(); return () => running.current?.abort(); }, [reload, seen]);
  const put = useCallback((data: T) => { running.current?.abort(); setState({key, data, error: null, loading: false}); }, [key]);
  const now = state.key === key ? state : {data: null, error: null, loading: key !== null};
  return {data: now.data, error: now.error, loading: now.loading, reload, put};
}

/* Tải lại khi hồ sơ vừa có thay đổi, giữ nội dung cũ trên màn hình trong lúc chờ. */
export function useAgain(reload: () => Promise<boolean>, when: unknown) { const last = useRef(when); useEffect(() => { if (last.current !== when) { last.current = when; void reload(); } }, [reload, when]); }

type Page<T> = {items: T[]; nextCursor: string | null};
/* Danh sách theo con trỏ, bấm "Xem thêm" thì nối tiếp. Tải lại thì lấy đủ số dòng đang hiện, tối đa 100. */
export function usePages<T extends {id: string}>(key: string | null, load: (page: {limit: number; cursor?: string}, signal?: AbortSignal) => Promise<Page<T>>, step = 25) {
  const count = useRef(0), [more, setMore] = useState<{busy: boolean; error: ApiError | null}>({busy: false, error: null});
  const list = useLoad<Page<T>>(key, signal => load({limit: Math.min(100, Math.max(step, count.current))}, signal)), {data, put, reload} = list, now = useRef(data); now.current = data;
  count.current = data?.items.length ?? 0;
  const next = async () => {
    const from = data; if (!from?.nextCursor || more.busy) return; setMore({busy: true, error: null});
    try {
      const p = await load({limit: step, cursor: from.nextCursor});
      /* Danh sách đã đổi trong lúc chờ (đổi bộ lọc, tải lại) thì bỏ trang này. */
      if (now.current === from) { const seen = new Set(from.items.map(x => x.id)); /* Vẽ xong hàng mới rồi mới trả về, để nơi gọi đưa được con trỏ tới đó. */ flushSync(() => put({items: [...from.items, ...p.items.filter(x => !seen.has(x.id))], nextCursor: p.nextCursor})); }
      setMore({busy: false, error: null});
    } catch (e) { const error = asError(e); setMore({busy: false, error}); if (error.code === 'cursor_invalid') { count.current = 0; await reload(); setMore({busy: false, error: null}); } }
  };
  return {...list, next, more};
}
export function useLater<T>(value: T, ms = 300) { const [late, set] = useState(value); useEffect(() => { const t = setTimeout(() => set(value), ms); return () => clearTimeout(t); }, [value, ms]); return late; }
