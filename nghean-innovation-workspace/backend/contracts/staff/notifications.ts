/* Thông báo của cán bộ và chuyên gia. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {Empty, obj, pageOf, paging, routes, Uuid} from '../route.ts';
import {get, opt} from './common.ts';

export const NOTIFICATIONS = routes({
  listNotifications: {...get, path: '/notifications', summary: 'Thông báo', access: 'me.notifications', query: obj({...paging, unread: opt(Type.Boolean())}), response: pageOf(M.Notification)},
  readNotifications: {method: 'POST', path: '/notifications/read', summary: 'Đánh dấu đã đọc', access: 'me.notifications', body: obj({ids: Type.Array(Uuid, {minItems: 1, maxItems: 100})}), response: Empty, status: 204},
});
