import {api} from '../app.ts';
import {toast} from '../ui/bits.tsx';
import {asError} from '../ui/hooks.ts';
export async function save(path: Parameters<typeof api.download>[0], id: string) {
  try { const {blob, name} = await api.download(path, id), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000); }
  catch (e) { toast('Chưa tải được tệp. ' + asError(e).message, true); }
}
