/* Thông báo. */
import type {NOTIFICATIONS} from '../../contracts/portal/notifications.ts';
import {type Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import {now, type Kit} from './kit.ts';

export const notifications = ({db}: Kit): Handlers<typeof NOTIFICATIONS, null> => ({
  listNotifications: async c => list(db.notes.filter(n => n.to === c.actor!.accountId && (c.query.unread === undefined || (n.readAt === null) === c.query.unread)), c.query, n => n.at, ({to: _, ...n}) => n),
  readNotifications: async c => { for (const n of db.notes) if (n.to === c.actor!.accountId && c.body.ids.includes(n.id)) n.readAt ??= now(); return null; },
});
