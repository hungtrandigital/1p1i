import assert from 'node:assert/strict';
import {errorsOf, type ErrorCode} from '../contracts/errors.ts';
import type {Routes} from '../contracts/route.ts';
/* Lỗi vừa nhận phải nằm trong danh sách lỗi của route, là thứ OpenAPI in ra. */
export function listed(app: 'portal' | 'staff', routes: Routes, method: string, url: string, r: {statusCode: number; body: string}) {
  if (r.statusCode < 400 || r.statusCode >= 500) return; const path = url.split('?')[0]!, code = (JSON.parse(r.body) as {code: ErrorCode}).code;
  /* Đường dẫn cố định thắng đường dẫn có tham số, như bộ định tuyến. */
  const hit = Object.entries(routes).filter(([, x]) => x.method === method && new RegExp('^' + x.path.replace(/\{\w+\}/g, '[^/]+') + '$').test(path)).toSorted(([, a], [, b]) => a.path.split('{').length - b.path.split('{').length)[0];
  if (hit) assert.ok(errorsOf(app, hit[1]).includes(code), `${hit[0]} trả ${code} nhưng OpenAPI không ghi`);
}
