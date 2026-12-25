/* Thông báo của cán bộ và chuyên gia. */
import {createHash} from 'node:crypto';
import type {Static} from 'typebox';
import type {Notification} from '../../contracts/models.ts';
import type {EXPERT_EVENTS, NOTIFICATIONS} from '../../contracts/staff/notifications.ts';
import type {Handlers} from '../../core/server.ts';
import {list} from '../base.ts';
import type {Ctx, Kit} from './kit.ts';

/* ID ổn định, riêng cho thông báo thu hồi của một phân công. */
const other = (id: string) => { const h = createHash('sha256').update('withdraw ' + id).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
type Notice = Static<typeof Notification>;
export const notifications = ({db, by, seen, isOwn}: Kit): Handlers<typeof NOTIFICATIONS, null> => {
  /* Dựng từ phân công của chính chuyên gia, không lọc từ nhật ký: thêm loại nhật ký mới thì cũng không lộ sang đây. */
  const forExpert = (c: Ctx): Notice[] => db.cases.flatMap(x => x.rounds.flatMap(r => r.assignments.filter(a => a.expertId === c.actor!.expertId).flatMap(a => {
    const say = (id: string, event: typeof EXPERT_EVENTS[number], at: string): Notice => ({id, event, caseId: null, problemId: null, code: isOwn(c, x) ? null : x.code, at, readAt: null});
    return [say(a.id, 'assignment.create', a.at), ...(a.state === 'withdrawn' && a.endedAt ? [say(other(a.id), 'assignment.withdraw', a.endedAt)] : [])];
  })));
  return {
  listNotifications: async c => c.actor!.expertId ? list(forExpert(c), c.query, n => n.at, n => n) : list(db.log.filter(l => l.kind === 'case' && by(db.cases, l.subjectId) && (c.actor!.unit && seen(c, by(db.cases, l.subjectId)!.unitId) && !isOwn(c, by(db.cases, l.subjectId)!))).slice(0, 20), c.query, l => l.at, l => ({id: l.id, event: l.action, caseId: l.subjectId, problemId: null, code: isOwn(c, by(db.cases, l.subjectId)!) ? null : l.code, at: l.at, readAt: null})),
  readNotifications: async () => null,
  };
};
