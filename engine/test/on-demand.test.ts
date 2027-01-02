import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onDemand } from '../apps/plaza/bounded-load.ts';

test('concurrent callers share the download and mount only once after retry', async () => {
  let loads = 0, mounts = 0;
  const open = onDemand('panel', async () => { if (++loads === 1) throw Error('offline'); return 42; }, n => { mounts++; return n; });
  assert.deepEqual(await Promise.all([open(), open()]), [null, null]);
  assert.deepEqual(await Promise.all([open(), open(), open()]), [42, 42, 42]);
  assert.equal(loads, 2);
  assert.equal(mounts, 1);
});

test('bounded downloads never remount a partially initialized panel', async () => {
  let loads = 0, mounts = 0;
  const missing = onDemand('missing', async () => { loads++; throw Error('offline'); }, () => 1);
  const broken = onDemand('broken', async () => 1, () => { mounts++; throw Error('mount failed'); });
  for (let i = 0; i < 5; i++) { assert.equal(await missing(), null); assert.equal(await broken(), null); }
  assert.equal(loads, 3);
  assert.equal(mounts, 1);
});
