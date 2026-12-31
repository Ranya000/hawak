import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// A stand-in AI service that says every room has 3 people: the server must use the live answers.
const fake = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  res.setHeader('Content-Type', 'application/json');
  if (url.pathname === '/api/occupancy') return res.end(JSON.stringify({ rooms: { '6-2A02': { estimated: 3, devices: 5, empty: false, emptyFor: 0, noData: false } } }));
  res.statusCode = 404; res.end('{}');
});
await new Promise((r) => fake.listen(0, r));
process.env.PORT = '0';
process.env.AI_URL = `http://127.0.0.1:${fake.address().port}/api`;
const { default: server } = await import('../index.js');
after(() => { server.close(); fake.close(); });

test('uses the live AI service when it answers', async () => {
  await new Promise((r) => (server.listening ? r() : server.once('listening', r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const room = await (await fetch(`${base}/rooms/6-2A02`)).json();
  assert.equal(room.occupancy.wifi, 3);
  const health = await (await fetch(`${base}/health`)).json();
  assert.equal(health.ai.live, true);
});
