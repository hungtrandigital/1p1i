import type {TSchema} from 'typebox';
import {Compile} from 'typebox/compile';
import {Convert, Default} from 'typebox/value';
import {Problem} from './errors.ts';
/* Thân JSON phải đúng kiểu, không tự đổi. Đường dẫn và tham số luôn là chữ nên được đổi sang số, đúng/sai trước khi kiểm. */
export function validator(schema: TSchema, from: 'body' | 'query' | 'params') {
  const compiled = Compile(schema);
  return (value: unknown): unknown => {
    if (from !== 'body') value = Default(schema, Convert(schema, structuredClone(value)));
    if (compiled.Check(value)) return value;
    const fields = [...compiled.Errors(value)].slice(0, 20).flatMap(e => {
      const p = e.params as {requiredProperties?: string[]; additionalProperties?: string[]}, at = e.instancePath, names = p.requiredProperties ?? p.additionalProperties;
      return names ? names.map(n => ({path: at + '/' + n, code: e.keyword})) : [{path: at || '/', code: e.keyword}];
    });
    throw new Problem('invalid_request', {fields: fields.map(f => ({path: from + f.path, code: f.code}))});
  };
}
