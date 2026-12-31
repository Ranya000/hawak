import { test, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.PORT = '0';
process.env.DEMO_OVERRIDES = '1';
const { default: server, sweep } = await import('../index.js');
const { mockApi } = await import('../../frontend/src/api/mock/server.js');
const { resetState } = await import('../../frontend/src/api/mock/state.js');
after(() => server.close());
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const on = async (id) => { await mockApi.turnOn(id); await wait(1800); };

test('a timer ends in real time, then the empty room turns off after the empty rule', async () => {
  resetState();
  await on('6-2A02');
  const { timer } = await mockApi.setTimer('6-2A02', 30);
  const t0 = Date.now();
  await sweep(t0);
  await sweep(t0 + 29 * 60_000);
  assert.equal((await mockApi.getRoom('6-2A02')).ac.state, 'on');
  await sweep(t0 + 30 * 60_000);
  const room = await mockApi.getRoom('6-2A02');
  assert.equal(room.timers.count, 0);
  assert.equal(room.ac.state, 'off'); // nobody counted, so the end of the last timer turns it off
  assert.ok(timer.id);
});

test('a room turned on with no timer turns off after it has been empty 10 minutes', async () => {
  resetState();
  await on('6-2A02');
  const t0 = Date.now();
  await sweep(t0);
  await sweep(t0 + 9 * 60_000);
  assert.equal((await mockApi.getRoom('6-2A02')).ac.state, 'on');
  await sweep(t0 + 10 * 60_000);
  assert.equal((await mockApi.getRoom('6-2A02')).ac.state, 'off');
});

test('turning on a room that is already on keeps why it is on', async () => {
  resetState();
  const before = await mockApi.getRoom('6-2B04'); // pre-cooling for a lecture
  assert.equal(before.ac.state, 'on');
  const { command } = await mockApi.turnOn('6-2B04');
  assert.equal(command.status, 'confirmed');
  await wait(1800);
  assert.equal((await mockApi.getRoom('6-2B04')).ac.source, before.ac.source);
});

test('no more timers than seats', async () => {
  resetState();
  await on('6-2A02');
  const cap = (await mockApi.getRoom('6-2A02')).room.capacity;
  for (let i = 0; i < cap; i += 1) await mockApi.setTimer('6-2A02', 30);
  await assert.rejects(mockApi.setTimer('6-2A02', 30), (e) => e.code === 'room_full');
});

test('restarting the demo restores the settings', async () => {
  resetState();
  const { save } = await import('../../frontend/src/api/mock/settings.js');
  const { RULES } = await import('../../frontend/src/api/mock/config.js');
  const def = RULES.emptyOffMinutes;
  save({ rules: { emptyOffMinutes: def + 5 } });
  assert.equal(RULES.emptyOffMinutes, def + 5);
  resetState();
  assert.equal(RULES.emptyOffMinutes, def);
});
