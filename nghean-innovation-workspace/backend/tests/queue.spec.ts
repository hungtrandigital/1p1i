import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {test} from 'node:test';
import {openQueue} from '../core/queue.ts';
import {author, inTx, onClose, portal, staff, url} from './pg.ts';
import {eraseAccount} from '../core/worker.ts';
import {sql} from 'kysely';

test('cổng gửi việc trong giao dịch, cán bộ nhận và dọn, không bên nào bị từ chối quyền', async () => {
  const errors: string[] = [], bad = (e: Error) => { errors.push(e.message); }, p = openQueue(url.portal, false, bad), s = openQueue(url.staff, true, bad, 1);
  await p.boss.start(); await s.boss.start(); onClose(() => Promise.all([p.boss.stop({graceful: false}), s.boss.stop({graceful: false})]));
  const got: string[] = []; await s.boss.work('account.erase', {pollingIntervalSeconds: 0.5}, async jobs => { for (const j of jobs) { const id = (j.data as {requestId: string}).requestId; got.push(id); await eraseAccount(staff, id); } });
  const a = await author(), request = async (fail: boolean) => inTx(portal, async tx => { const {rows: [r]} = await sql<{id: string}>`SELECT request_erasure(${a}::uuid) AS id`.execute(tx); await p.send(tx, 'account.erase', {requestId: r!.id}); if (fail) throw new Error('hủy'); return r!.id; });
  await assert.rejects(request(true)); await sleep(1200); assert.deepEqual(got, [], 'lệnh bị hủy thì việc không tồn tại');
  const id = await request(false); for (let i = 0; i < 40 && !got.length; i++) await sleep(100); assert.deepEqual(got, [id]);
  await sleep(300); assert.equal((await staff.selectFrom('erasure_log').select('request_id').execute()).length, 1);
  await s.boss.supervise(); await sleep(2500); assert.deepEqual(errors, []);
});
