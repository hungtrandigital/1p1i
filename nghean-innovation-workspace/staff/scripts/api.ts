/* Sinh src/api/schema.d.ts từ OpenAPI của backend. Hợp đồng đổi thì chạy `npm run api`; tests/schema.spec.ts báo lỗi khi hai bên lệch. */
import {writeFile} from 'node:fs/promises';
import openapiTS, {astToString} from 'openapi-typescript';
const source = new URL('../../backend/contracts/staff.openapi.json', import.meta.url), target = new URL('../src/api/schema.d.ts', import.meta.url);
export const render = async () => '/* Sinh từ backend/contracts/staff.openapi.json bằng `npm run api`. Không sửa tay. */\n' + astToString(await openapiTS(source));
if (import.meta.main) await writeFile(target, await render());
