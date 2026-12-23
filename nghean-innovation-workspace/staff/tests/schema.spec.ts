import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {render} from '../scripts/api.ts';
test('kiểu dữ liệu khớp OpenAPI của backend', async () => { assert.equal((await readFile(new URL('../src/api/schema.d.ts', import.meta.url), 'utf8')).replaceAll('\r\n', '\n'), await render(), 'chạy `npm run api`'); });
