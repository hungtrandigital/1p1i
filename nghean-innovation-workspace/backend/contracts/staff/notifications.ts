/* Thông báo của cán bộ và chuyên gia. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {Empty, obj, pageOf, paging, routes, Uuid} from '../route.ts';
import {get, opt} from './common.ts';

/* Chuyên gia chỉ nhận thông báo về phân công của chính mình. Mọi sự kiện khác, kể cả trên hồ sơ họ đang chấm, đều kể ra việc nội bộ: ai cùng chấm, phiếu nào bị loại, đã có biên bản chưa.
   Module nào ghi `staff_notifications` cho chuyên gia thì chỉ được dùng các sự kiện này. */
export const EXPERT_EVENTS = ['assignment.create', 'assignment.withdraw'] as const;

export const NOTIFICATIONS = routes({
  listNotifications: {...get, path: '/notifications', summary: 'Thông báo. Chuyên gia chỉ nhận assignment.create và assignment.withdraw của chính mình, caseId là null', access: 'me.notifications', query: obj({...paging, unread: opt(Type.Boolean())}), response: pageOf(M.Notification)},
  readNotifications: {method: 'POST', path: '/notifications/read', summary: 'Đánh dấu đã đọc', access: 'me.notifications', body: obj({ids: Type.Array(Uuid, {minItems: 1, maxItems: 100})}), response: Empty, status: 204},
});
