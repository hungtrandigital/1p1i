/* Ghi lại bản OpenAPI đã khóa sau khi đổi hợp đồng: npm run openapi */
import {writeFileSync} from 'node:fs';
import {render} from '../contracts/openapi.ts';
for (const app of ['portal', 'staff'] as const) writeFileSync(new URL(`../contracts/${app}.openapi.json`, import.meta.url), render(app));
