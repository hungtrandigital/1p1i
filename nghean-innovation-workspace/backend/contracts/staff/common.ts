/* Dùng chung cho hợp đồng của các module bên cán bộ. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {ROLES} from '../permissions.ts';
import {Id, obj, Time, Version} from '../route.ts';
import * as S from '../states.ts';

export const {orNull, line, words, Ref, Count} = M, V = {version: Version}, opt = Type.Optional, Reason = obj({...V, reason: words});
export const Binary = Type.Unsafe<string>({type: 'string', format: 'binary'}), Token = Type.String({minLength: 20, maxLength: 200});
export const Actions = Type.Array(Type.String(), {description: 'Mã lệnh người gọi làm được lúc này'});
export const StaffRole = Type.Enum(M.keys(ROLES).filter(r => r !== 'visitor' && r !== 'author') as ('coordinator' | 'authority' | 'expert' | 'tech_admin')[]);
export const PasswordIssue = obj({how: Type.Enum(['issued', 'reissued', 'invite', 'reset', 'self'], {description: 'issued, reissued: cán bộ cấp nên từng biết mật khẩu; còn lại: người dùng tự đặt'}), by: Ref, at: Time});
export const RoundState = M.oneOf(S.ROUND_STATES), Decision = obj({outcome: M.Outcome, ref: orNull(Type.String()), reason: orNull(Type.String()), authorNote: orNull(Type.String()), by: Ref, at: Time, corrected: Type.Boolean(), samePerson: Type.Boolean({description: 'Người quyết định cũng là người lập biên bản này'})});
export const Criterion = obj({id: Type.String({pattern: '^[a-z_]{2,30}$'}), name: line(100), description: Type.String({maxLength: 500}), weight: Type.Integer({minimum: 0, maximum: 100})});
export const Score = obj({criterion: Type.String(), score: Type.Integer({minimum: 0, maximum: 5}), reason: orNull(Type.String())});
export const cmd = {method: 'POST', key: true, params: Id, status: 200} as const;
export const get = {method: 'GET', status: 200} as const, make = {method: 'POST', key: true, status: 201} as const;
