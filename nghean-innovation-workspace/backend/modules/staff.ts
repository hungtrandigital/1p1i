/* Các module của tiến trình cán bộ. Thêm module là thêm một dòng ở đây; main.ts không đổi. */
import type {STAFF} from '../contracts/staff.ts';
import {join} from '../core/modules.ts';
import type {Services} from '../core/services.ts';
import {accountsReplays, accountsStaff} from './accounts/staff.ts';
import {directoryStaff} from './directory/staff.ts';
import {meStaff} from './me/staff.ts';
export const staffModules = (s: Services) => join<typeof STAFF>([
  {handlers: meStaff},
  {handlers: accountsStaff(s), replays: accountsReplays},
  {handlers: directoryStaff},
]);
