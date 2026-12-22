/* Hợp đồng của ứng dụng cán bộ và chuyên gia. Mỗi module một tệp trong contracts/staff/; ở đây chỉ gộp lại. */
import {ME} from './staff/me.ts';
import {PROBLEMS} from './staff/problems.ts';
import {CASES} from './staff/cases.ts';
import {RECORDS} from './staff/records.ts';
import {ROUNDS} from './staff/rounds.ts';
import {MY} from './staff/my.ts';
import {EXPERTS} from './staff/experts.ts';
import {RULES} from './staff/rules.ts';
import {ADMIN} from './staff/admin.ts';
import {FILES} from './staff/files.ts';
import {NOTIFICATIONS} from './staff/notifications.ts';
export {StaffMe} from './staff/me.ts';
export {StaffAccount, OrgUnit} from './staff/admin.ts';
export {ProblemDetail} from './staff/problems.ts';
export {CaseCard, CaseDetail} from './staff/cases.ts';
export {Criterion} from './staff/common.ts';
export {Assignment, Minutes, Round, Review} from './staff/rounds.ts';
export {Expert} from './staff/experts.ts';
export {MyAssignment} from './staff/my.ts';
export {Rules} from './staff/rules.ts';

export const STAFF = {...ME, ...PROBLEMS, ...CASES, ...RECORDS, ...ROUNDS, ...MY, ...EXPERTS, ...RULES, ...ADMIN, ...FILES, ...NOTIFICATIONS};
