/* Các module của tiến trình cổng tác giả. Thêm module là thêm một dòng ở đây; main.ts không đổi. */
import type {PORTAL} from '../contracts/portal.ts';
import {join} from '../core/modules.ts';
import type {Services} from '../core/services.ts';
import {mePortal} from './me/portal.ts';
export const portalModules = (_: Services) => join<typeof PORTAL>([
  {handlers: mePortal},
]);
