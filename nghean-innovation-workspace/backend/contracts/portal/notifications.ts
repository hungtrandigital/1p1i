/* Thông báo. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {Empty, obj, pageOf, paging, routes, Uuid} from '../route.ts';

export const NOTIFICATIONS = routes({
  listNotifications: {method: 'GET', path: '/notifications', summary: 'Thông báo', access: 'notification.read', query: obj({...paging, unread: Type.Optional(Type.Boolean())}), response: pageOf(M.Notification), status: 200},
  readNotifications: {method: 'POST', path: '/notifications/read', summary: 'Đánh dấu đã đọc', access: 'notification.read', body: obj({ids: Type.Array(Uuid, {minItems: 1, maxItems: 100})}), response: Empty, status: 204},
});
