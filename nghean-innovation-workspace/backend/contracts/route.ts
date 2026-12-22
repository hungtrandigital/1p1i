import type {Readable} from 'node:stream';
import {Type, type Static, type TSchema} from 'typebox';
import type {Action} from './permissions.ts';
/* Một route là dữ liệu: máy chủ đăng ký, OpenAPI, API giả và test quyền đều đọc từ đây.
   access: mã quyền trong permissions.ts; hoặc `public`; hoặc `pre_mfa`: đã qua mật khẩu nhưng có thể chưa qua hai lớp. */
export type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
export type Route = {
  method: Method; path: `/${string}`; summary: string; access: Action | 'public' | 'pre_mfa';
  params?: TSchema; query?: TSchema; body?: TSchema; response: TSchema; status: 200 | 201 | 202 | 204;
  /* Lệnh tạo và chuyển trạng thái: bắt buộc Idempotency-Key. */
  key?: true;
  /* Lệnh làm người gọi mất quyền xem bản ghi: trả tối giản (chỉ ID hoặc rỗng), và gửi lại cùng khóa cũng trả đúng như vậy thay vì 404. */
  minimal?: true;
  /* Nội dung thô, không phải JSON: gửi tệp lên hoặc tải tệp về. */
  upload?: true; download?: true;
};
export type Routes = Record<string, Route>;
export const routes = <const R extends Routes>(r: R) => r;
type In<S> = S extends TSchema ? Static<S> : undefined;
/* Tệp gửi lên đã nằm trong kho khi hàm xử lý chạy. */
export type Stored = {key: string; size: number; sha256: string};
export type Input<R extends Route> = {params: In<R['params']>; query: In<R['query']>; body: R['upload'] extends true ? Stored : In<R['body']>};
/* Tệp tải về: máy chủ tự đặt header, trình duyệt luôn lưu xuống chứ không mở. */
export type Download = {body: Readable | Buffer; name: string; mime: string};
export type Output<R extends Route> = R['download'] extends true ? Download : Static<R['response']>;

export const Uuid = Type.String({format: 'uuid'});
export const Time = Type.String({format: 'date-time'});
export const Version = Type.Integer({minimum: 1, description: 'Số phiên bản đang xem; lệch thì 409 version_conflict'});
export const Empty = Type.Null();
export const obj = <P extends Record<string, TSchema>>(p: P) => Type.Object(p, {additionalProperties: false});
export const Id = obj({id: Uuid});
export const Done = obj({id: Uuid});
export const paging = {limit: Type.Optional(Type.Integer({minimum: 1, maximum: 100, default: 25})), cursor: Type.Optional(Type.String({maxLength: 500}))};
export const pageOf = <T extends TSchema>(item: T) => obj({items: Type.Array(item), nextCursor: Type.Union([Type.String(), Type.Null()])});
