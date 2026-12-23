import type {TSchema} from 'typebox';
import {Compile} from 'typebox/compile';
import {Convert, Default} from 'typebox/value';
import {Problem} from './errors.ts';
/* Chữ có dấu gõ kiểu tổ hợp (NFD, hay gặp khi dán từ macOS) về một dạng NFC trước khi kiểm: đếm độ dài đúng số chữ người dùng thấy, và lưu, tìm, so trùng chỉ có một dạng. Tên ô giữ nguyên. Hợp đồng không ô nào lồng quá vài tầng; sâu hơn 20 thì để nguyên cho bước kiểm từ chối. */
const nfc = (x: unknown, deep = 0): unknown => deep > 20 ? x : typeof x === 'string' ? x.normalize('NFC') : Array.isArray(x) ? x.map(v => nfc(v, deep + 1)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, nfc(v, deep + 1)])) : x;
/* Thân JSON phải đúng kiểu, không tự đổi, trừ chuẩn hóa NFC. Đường dẫn và tham số luôn là chữ nên được đổi sang số, đúng/sai trước khi kiểm. */
export function validator(schema: TSchema, from: 'body' | 'query' | 'params') {
  const compiled = Compile(schema);
  return (raw: unknown): unknown => {
    let value = nfc(raw); if (from !== 'body') value = Default(schema, Convert(schema, value));
    if (compiled.Check(value)) return value;
    const fields = [...compiled.Errors(value)].slice(0, 20).flatMap(e => {
      const p = e.params as {requiredProperties?: string[]; additionalProperties?: string[]}, at = e.instancePath, names = p.requiredProperties ?? p.additionalProperties;
      return names ? names.map(n => ({path: at + '/' + n, code: e.keyword})) : [{path: at || '/', code: e.keyword}];
    });
    throw new Problem('invalid_request', {fields: fields.map(f => ({path: from + f.path, code: f.code}))});
  };
}
