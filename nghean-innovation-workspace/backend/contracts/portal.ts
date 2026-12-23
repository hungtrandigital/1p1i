/* Hợp đồng của cổng tác giả. Mỗi module một tệp trong contracts/portal/; ở đây chỉ gộp lại. */
import {ME} from './portal/me.ts';
import {PROBLEMS} from './portal/problems.ts';
import {CASES} from './portal/cases.ts';
import {MEMBERS} from './portal/members.ts';
import {FILES} from './portal/files.ts';
import {NOTIFICATIONS} from './portal/notifications.ts';
export {PortalAccount} from './portal/me.ts';
export {OwnCase} from './portal/cases.ts';

export const PORTAL = {...ME, ...PROBLEMS, ...CASES, ...MEMBERS, ...FILES, ...NOTIFICATIONS};
