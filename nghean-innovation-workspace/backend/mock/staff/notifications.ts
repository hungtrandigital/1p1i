/* Thông báo của cán bộ và chuyên gia. */
import type {NOTIFICATIONS} from '../../contracts/staff/notifications.ts';
import type {Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import {type Kit} from './kit.ts';

export const notifications = ({db, by, seen, isOwn, mine}: Kit): Handlers<typeof NOTIFICATIONS, null> => ({
  listNotifications: async c => list(db.log.filter(l => l.kind === 'case' && by(db.cases, l.subjectId) && (c.actor!.expertId ? mine(c).some(m => m.c.id === l.subjectId) : c.actor!.unit && seen(c, by(db.cases, l.subjectId)!.unitId) && !isOwn(c, by(db.cases, l.subjectId)!))).slice(0, 20), c.query, l => l.at, l => ({id: l.id, event: l.action, caseId: c.actor!.expertId ? null : l.subjectId, problemId: null, code: isOwn(c, by(db.cases, l.subjectId)!) ? null : l.code, at: l.at, readAt: null})),
  readNotifications: async () => null,
});
