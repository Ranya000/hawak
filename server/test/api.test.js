import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.PORT = '0';
process.env.DEMO_OVERRIDES = '1';
process.env.ALLOWED_ORIGINS = 'https://example.test';
process.env.HAWAK_CAMPUS_NETWORKS = '192.0.2.0/24';
process.env.TRUSTED_PROXIES = '1';
const { default: server } = await import('../index.js');
let base;
before(async () => { await new Promise((r) => (server.listening ? r() : server.once('listening', r))); base = `http://127.0.0.1:${server.address().port}`; });
after(() => server.close());

const call = async (method, path, body, headers = {}) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json(), headers: res.headers };
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('health, with the model answers loaded', async () => {
  await call('GET', '/rooms/6-2A02');
  const { data } = await call('GET', '/health');
  assert.equal(data.ok, true);
  assert.equal(data.rooms, 64);
  assert.equal(data.ai.answers, 'model');
});

test('every phone sees the same room: turn on, then a second student joins', async () => {
  const on = await call('POST', '/rooms/6-2A02/ac/on');
  assert.equal(on.data.command.status, 'pending');
  await wait(1800);
  assert.equal((await call('GET', `/commands/${on.data.command.id}`)).data.command.status, 'confirmed');
  const a = await call('PUT', '/rooms/6-2A02/timer', { minutes: 30 }, { 'X-Forwarded-For': '203.0.113.5' });
  const b = await call('PUT', '/rooms/6-2A02/timer', { minutes: 60 }, { 'X-Forwarded-For': '192.0.2.40' });
  assert.equal(a.data.timer.network, 'mobile');
  assert.equal(b.data.timer.network, 'campus');
  const room = (await call('GET', '/rooms/6-2A02')).data;
  assert.equal(room.occupancy.scans, 2);
  assert.equal(room.occupancy.mobileScans, 1);
  assert.equal(room.occupancy.estimated, room.occupancy.wifi + 1); // the student on campus Wi-Fi is not counted twice
  const off = await call('POST', '/rooms/6-2A02/ac/off', { reason: 'timer', timerId: a.data.timer.id });
  assert.equal(off.data.stays, 'others');
});

test('the dashboard needs a session; a technician cannot change settings', async () => {
  assert.equal((await call('GET', '/admin/buildings/6')).status, 401);
  const bad = await call('POST', '/auth/login', { username: 'tech', password: 'nope' });
  assert.equal(bad.status, 401);
  assert.equal(bad.data.code, 'bad_credentials');
  assert.equal(typeof bad.data.triesLeft, 'number');
  const tech = (await call('POST', '/auth/login', { username: 'tech', password: 'Hawak@2026' })).data;
  const auth = { Authorization: `Bearer ${tech.token}` };
  assert.equal((await call('GET', '/admin/buildings/6', null, auth)).status, 200);
  const s = (await call('GET', '/admin/settings', null, auth)).data;
  assert.equal((await call('PUT', '/admin/settings', s, auth)).status, 403);
  await call('POST', '/auth/logout', null, auth);
  assert.equal((await call('GET', '/admin/buildings/6', null, auth)).status, 401);
});

test('wrong passwords lock only that address, not everyone', async () => {
  for (let i = 0; i < 5; i += 1) await call('POST', '/auth/login', { username: 'supervisor', password: 'x' }, { 'X-Forwarded-For': '203.0.113.66' });
  const locked = await call('POST', '/auth/login', { username: 'supervisor', password: 'Hawak@2026' }, { 'X-Forwarded-For': '203.0.113.66' });
  assert.equal(locked.status, 429);
  const other = await call('POST', '/auth/login', { username: 'supervisor', password: 'Hawak@2026' }, { 'X-Forwarded-For': '203.0.113.77' });
  assert.equal(other.status, 200);
});

test('CORS only for the allowed site', async () => {
  const ok = await call('GET', '/health', null, { Origin: 'https://example.test' });
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://example.test');
  const other = await call('GET', '/health', null, { Origin: 'https://evil.test' });
  assert.equal(other.headers.get('access-control-allow-origin'), null);
});

test('restart the demo', async () => {
  await call('POST', '/demo/reset');
  const room = (await call('GET', '/rooms/6-2A02')).data;
  assert.equal(room.ac.state, 'off');
  assert.equal(room.timers.count, 0);
});
