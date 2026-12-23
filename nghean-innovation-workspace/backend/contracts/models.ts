import {Type, type TSchema} from 'typebox';
import * as C from './catalog.ts';
import {obj, Time, Uuid} from './route.ts';
import * as S from './states.ts';
export const keys = <T extends object>(x: T) => Object.keys(x) as (keyof T & string)[];
export const oneOf = <T extends object>(x: T) => Type.Enum(keys(x));
export const orNull = <T extends TSchema>(s: T) => Type.Union([s, Type.Null()]);
/* Một dòng: không xuống dòng, không ký tự điều khiển, và không ký tự vô hình (Default_Ignorable_Code_Point và nhóm định dạng Cf của Unicode, cùng ô Braille trống: khoảng trắng rộng 0, đảo chiều chữ, gạch nối mềm, chữ Hangul trống, ký tự thẻ, cả ZWJ và ZWNJ vì tên tiếng Việt không dùng).
   Tên đi vào thư, nhật ký và danh sách nên không được tự tạo thêm dòng, giấu chữ hay trông giống tên khác. Tên phải có ít nhất một chữ hoặc số. Mẫu viết cho RegExp có cờ u. */
const CONTROL = '\\p{Cc}\\p{Cs}\\u2028\\u2029', PLAIN = '[^' + CONTROL + '\\p{Cf}\\p{Default_Ignorable_Code_Point}\\u2800]*$', PLAIN_ONLY = new RegExp('^' + PLAIN, 'u');
/* Có ký tự vô hình, điều khiển hay không; dùng chung cho hợp đồng và máy chủ. */
export const isPlain = (x: string) => PLAIN_ONLY.test(x);
export const line = (max = 200) => Type.String({minLength: 1, maxLength: max, pattern: '^(?=.*[\\p{L}\\p{N}])' + PLAIN});
export const lineOrEmpty = (max = 200) => Type.String({maxLength: max, pattern: '^' + PLAIN});
/* Đoạn văn nhiều dòng: được xuống dòng, thụt đầu dòng và dán từ nơi khác, kể cả biểu tượng ghép. Chỉ từ chối ký tự ép chiều chữ (U+202A–202E, 2066–2069), vì chúng làm câu hiện ra khác với câu đã lưu, và NUL, nửa cặp thay thế, vì PostgreSQL không lưu được. */
export const text = (max: number, min = 0, more: {description?: string} = {}) => Type.String({...(min && {minLength: min}), maxLength: max, pattern: '^[^\\u0000\\p{Cs}\\u202a-\\u202e\\u2066-\\u2069]*$', ...more});
export const words = text(5000, 10, {description: 'Ít nhất 10 ký tự'});
export const Email = Type.String({format: 'email', maxLength: 254});
/* Máy chủ chuẩn hóa: +84 và 84 thành 0, bỏ dấu cách và dấu chấm. Không đọc được thì rule_failed, code format. */
export const Phone = Type.String({minLength: 8, maxLength: 30, description: 'Số điện thoại, viết kiểu nào cũng được; trả về dạng 0xxxxxxxxx hoặc +xx'});
export const LoginName = Type.String({minLength: 3, maxLength: 254, pattern: '^' + PLAIN, description: 'Email, số điện thoại hoặc tên ngắn (3 đến 30 ký tự không dấu, bắt đầu bằng chữ). Không phân biệt hoa thường'});
export const Password = Type.String({minLength: 10, maxLength: 200});
const Text = text(20000), /* Tên sáng kiến, tên bài toán hiện trong danh sách nên là một dòng; các mục khác là đoạn văn. */ record = <T extends object>(x: T) => obj(Object.fromEntries(keys(x).map(k => [k, k === 'title' ? lineOrEmpty(300) : Text])) as Record<keyof T & string, typeof Text>);

/* Người và đơn vị. Chỉ có tên, không có liên hệ, trừ nơi cần. */
export const Ref = obj({id: Uuid, name: Type.String()});
export const CaseContent = record(C.CASE_FIELDS);
export const ProblemContent = record(C.PROBLEM_FIELDS);
const D = C.DIMENSIONS;
export const Classes = obj({sector: oneOf(D.sector.items), area: oneOf(D.area.items), beneficiary: oneOf(D.beneficiary.items), solution: oneOf(D.solution.items), maturity: oneOf(D.maturity.items), purpose: oneOf(D.purpose.items)});
export const Sector = oneOf(C.DIMENSIONS.sector.items), Area = oneOf(C.DIMENSIONS.area.items);
export const Outcome = oneOf(C.OUTCOMES);
export const CaseState = oneOf(S.CASE_STATES), ProblemState = oneOf(S.PROBLEM_STATES);
export const Count = Type.Integer({minimum: 0});
export const FileInfo = obj({id: Uuid, name: Type.String(), mime: Type.String(), size: Count, scan: Type.Enum(['pending', 'clean', 'infected', 'failed']), createdAt: Time});
/* Tên tệp do máy người dùng đặt, có thể có biểu tượng ghép bằng ZWJ: chỉ chặn ký tự điều khiển và ký tự đảo chiều, thứ làm .exe trông như .pdf. */
export const FileName = obj({name: Type.String({minLength: 1, maxLength: 200, pattern: '^(?=.*\\S)[^' + CONTROL + '\\u202a-\\u202e\\u2066-\\u2069]*$'})});
export const Notification = obj({id: Uuid, event: Type.String(), caseId: orNull(Uuid), problemId: orNull(Uuid), code: orNull(Type.String()), at: Time, readAt: orNull(Time)});
export const VersionInfo = obj({n: Type.Integer({minimum: 1}), submittedAt: Time});
/* erased: tác giả đã xóa tài khoản; mọi chữ là null, mã và kết quả vẫn còn. */
export const CatalogView = obj({
  dimensions: Type.Array(obj({id: Type.String(), label: Type.String(), items: Type.Array(obj({id: Type.String(), label: Type.String()}))})),
  caseFields: Type.Array(obj({id: Type.String(), label: Type.String(), required: Type.Boolean()})),
  problemFields: Type.Array(obj({id: Type.String(), label: Type.String(), required: Type.Boolean()})),
});
export const catalogView = () => ({
  dimensions: keys(C.DIMENSIONS).map(id => ({id, label: C.DIMENSIONS[id].label as string, items: Object.entries(C.DIMENSIONS[id].items).map(([i, label]) => ({id: i, label: label as string}))})),
  caseFields: keys(C.CASE_FIELDS).map(id => ({id, label: C.CASE_FIELDS[id].label as string, required: C.CASE_FIELDS[id].required as boolean})),
  problemFields: keys(C.PROBLEM_FIELDS).map(id => ({id, label: C.PROBLEM_FIELDS[id].label as string, required: C.PROBLEM_FIELDS[id].required as boolean})),
});
