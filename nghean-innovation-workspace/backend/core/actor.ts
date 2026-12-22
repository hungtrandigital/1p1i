import type {Role} from '../contracts/permissions.ts';
import type {App} from './config.ts';
/* Người đang gọi, đọc lại từ cơ sở dữ liệu ở mỗi yêu cầu nên khóa tài khoản hay đổi vai trò có hiệu lực ngay. */
export type Actor = {
  app: App; accountId: string; sessionId: string; roles: Exclude<Role, 'visitor'>[];
  /* Chỉ có ở cán bộ. seesAll: đơn vị được xem mọi hồ sơ. */
  unit?: {id: string; seesAll: boolean};
  /* Chỉ có ở chuyên gia. */
  expertId?: string;
  /* false: đã đúng mật khẩu nhưng còn phải qua hai lớp. */
  verified: boolean;
};
