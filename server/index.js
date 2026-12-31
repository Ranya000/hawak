// Hawak backend. It serves the API in docs/api.md to every phone and to the maintenance dashboard,
// so all of them see the same rooms, and it drives the ESP32 demo model over MQTT.
// The rules (timers, wings, suggestions, reports...) are the same modules the browser demo runs,
// in frontend/src/api/mock/: one implementation, tested once (npm test in frontend/).
import http from 'node:http';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { mockApi } from '../frontend/src/api/mock/server.js';
import { adminApi } from '../frontend/src/api/mock/admin.js';
import { pagesApi } from '../frontend/src/api/mock/admin-pages.js';
import { authApi, currentSession, setSessionStore, setTriesScope } from '../frontend/src/api/mock/auth.js';
import { rooms, timers, resetState, refreshOccupancy, runtime, ApiError, NOW } from '../frontend/src/api/mock/state.js';
import { RULES } from '../frontend/src/api/mock/config.js';
import { setAiLoader, staticPath, source as aiSource } from '../frontend/src/api/mock/occupancy.js';
import { clientIp, networkOf, parseNetworks } from './network.js';
import { startDevices } from './devices.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const PORT = Number(env.PORT || 8080);
const ORIGINS = (env.ALLOWED_ORIGINS || 'http://localhost:5173').split(',').map((s) => s.trim());
const CAMPUS = parseNetworks(env.HAWAK_CAMPUS_NETWORKS || '');
const TRUSTED_PROXIES = Number(env.TRUSTED_PROXIES || 0);
const DEMO_OVERRIDES = env.DEMO_OVERRIDES === '1'; // lets the demo page say "on campus Wi-Fi" (?net=campus) and restart the demo

runtime.latencyMs = 0;

// The AI's answers: from the AI service (backend/hawak_ai, AI_URL like https://.../api), which runs the
// model live. While it is waking up (free servers sleep) or down, the model's saved answers for the demo
// moment are used instead (frontend/public/ai, see export_static.py), so the site never waits on it.
const ai = { live: false, lastError: null, at: null };
async function savedAnswer(p) {
  const target = staticPath(p);
  if (!target) throw new Error('not_saved');
  const file = typeof target === 'string' ? target : target.file;
  const data = JSON.parse(await readFile(path.join(ROOT, 'frontend/public/ai', path.basename(file)), 'utf8'));
  if (typeof target === 'string') return data;
  if (!data.rooms[target.room]) throw new Error('404');
  return { roomId: target.room, series: data.rooms[target.room] };
}
setAiLoader(async (p) => {
  if (env.AI_URL) {
    try {
      const res = await fetch(`${env.AI_URL}${p}`, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) throw new Error(String(res.status));
      Object.assign(ai, { live: true, lastError: null, at: new Date().toISOString() });
      return await res.json();
    } catch (e) {
      Object.assign(ai, { live: false, lastError: e.message });
    }
  }
  return savedAnswer(p);
});
// Keep the AI service awake while this server is awake, and use its live answers once it is up.
if (env.AI_URL) {
  setInterval(async () => {
    const wasLive = ai.live;
    try {
      const res = await fetch(`${env.AI_URL}/health`, { signal: AbortSignal.timeout(60_000) });
      ai.live = res.ok;
    } catch { ai.live = false; }
    if (ai.live && !wasLive) refreshOccupancy().catch(() => {});
  }, 4 * 60_000).unref();
}

// Sessions live here; the shared sign-in code reads the one belonging to the request being handled.
const sessions = new Map(); // token -> session
const request = new AsyncLocalStorage();
setSessionStore({
  getItem: () => {
    const token = request.getStore()?.token;
    const s = token && sessions.get(token);
    return s ? JSON.stringify(s) : null;
  },
  setItem: (_k, json) => { const s = JSON.parse(json); sessions.set(s.token, s); },
  removeItem: () => { const token = request.getStore()?.token; if (token) sessions.delete(token); },
});

setTriesScope(() => request.getStore()?.ip || '');

// The demo moment stays at 09:35 for the rules, but the server still lets time pass for real,
// so nothing stays on forever after the demo: a timer ends after its minutes, and a room a student
// turned on with nobody counted and no timer turns off after it has been empty RULES.emptyOffMinutes.
const timerEnds = new Map(); // timerId -> real end time (ms)
const emptySince = new Map(); // roomId -> when it was first seen empty (ms)
export async function sweep(now = Date.now()) {
  for (const [roomId, list] of timers) {
    for (const tm of list) {
      if (!timerEnds.has(tm.id)) timerEnds.set(tm.id, now + tm.minutes * 60_000);
      if (timerEnds.get(tm.id) <= now) {
        timerEnds.delete(tm.id);
        await mockApi.turnOff(roomId, 'timer', tm.id).catch(() => {});
      }
    }
  }
  for (const room of rooms) {
    const idle = room.ac === 'on' && room.source === 'student' && !room.noData && room.estimated === 0 && !(timers.get(room.id) || []).length;
    if (!idle) { emptySince.delete(room.id); continue; }
    if (!emptySince.has(room.id)) emptySince.set(room.id, now);
    if (now - emptySince.get(room.id) >= RULES.emptyOffMinutes * 60_000) {
      emptySince.delete(room.id);
      await mockApi.turnOff(room.id, 'empty').catch(() => {});
    }
  }
}
setInterval(() => { sweep().then(() => devices.sync()); }, 15_000).unref();

const devices = startDevices({
  url: env.MQTT_URL,
  prefix: env.MQTT_PREFIX || 'hawak-demo',
  roomIds: (env.ESP32_ROOMS || '').split(',').map((s) => s.trim()).filter(Boolean),
  rooms,
});
setInterval(() => devices.sync(), 1000).unref();

const needSession = () => { if (!currentSession()) throw new ApiError(401, 'signed_out'); return currentSession().user; };

// Method, path pattern, handler(params, body, ctx).
const routes = [
  ['GET', '/health', () => ({ ok: true, now: NOW, rooms: rooms.length, ai: { answers: aiSource.value, live: ai.live, configured: Boolean(env.AI_URL), lastError: ai.lastError, at: ai.at }, esp32: devices.status })],
  ['GET', '/network', (_p, _b, ctx) => ({ network: ctx.network })],
  ['POST', '/demo/reset', () => { if (!DEMO_OVERRIDES) throw new ApiError(404, 'not_found'); resetState(); timerEnds.clear(); emptySince.clear(); return { ok: true }; }],

  ['GET', '/rooms/:id', (p) => mockApi.getRoom(p.id)],
  ['POST', '/rooms/:id/ac/on', (p) => mockApi.turnOn(p.id)],
  ['POST', '/rooms/:id/ac/off', (p, b) => mockApi.turnOff(p.id, b.reason === 'timer' ? 'timer' : 'left', b.timerId)],
  ['PUT', '/rooms/:id/timer', (p, b, ctx) => mockApi.setTimer(p.id, b.minutes, b.timerId, ctx.network)],
  ['DELETE', '/rooms/:id/timer/:timerId', (p) => mockApi.cancelTimer(p.id, p.timerId)],
  ['POST', '/rooms/:id/redirect', (p, b) => mockApi.logRedirect(p.id, b.to)],
  ['POST', '/rooms/:id/reports', (p, b) => mockApi.report(p.id, { type: b.type, note: b.note })],
  ['GET', '/commands/:cid', (p) => mockApi.getCommand(p.cid).catch(() => adminApi.getCommand(p.cid))],

  ['POST', '/auth/login', (_p, b) => authApi.login(b)],
  ['POST', '/auth/logout', () => authApi.logout()],

  ['GET', '/admin/buildings/:b', (p) => (needSession(), adminApi.getBuilding(Number(p.b)))],
  ['GET', '/admin/rooms/:id', (p) => (needSession(), adminApi.getRoomDetail(p.id))],
  ['PUT', '/admin/rooms/:id/override', (p, b) => adminApi.setOverride(p.id, { ...b, by: needSession().username })],
  ['DELETE', '/admin/rooms/:id/override', (p) => adminApi.clearOverride(p.id, { by: needSession().username })],
  ['GET', '/admin/buildings/:b/alerts', (p) => (needSession(), pagesApi.getAlerts(Number(p.b)))],
  ['POST', '/admin/alerts/:id/resolve', (p, b) => pagesApi.resolveAlert(p.id, { note: b.note, by: needSession().username })],
  ['GET', '/admin/buildings/:b/report', (p) => (needSession(), pagesApi.getReport(Number(p.b)))],
  ['GET', '/admin/settings', () => (needSession(), pagesApi.getSettings())],
  ['PUT', '/admin/settings', (_p, b) => (needSession(), pagesApi.saveSettings(b))],
  ['DELETE', '/admin/settings', () => (needSession(), pagesApi.resetSettings())],
].map(([method, pattern, handler]) => {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}$`);
  return { method, re, keys, handler };
});

function send(res, status, data, origin) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...(ORIGINS.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}),
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 16_384) throw new ApiError(413, 'too_large');
    chunks.push(c);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new ApiError(400, 'bad_json'); }
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (req.method === 'OPTIONS') {
    res.writeHead(204, ORIGINS.includes(origin) ? {
      'Access-Control-Allow-Origin': origin, Vary: 'Origin',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Demo-Network',
      'Access-Control-Max-Age': '600',
    } : {});
    return res.end();
  }
  const url = new URL(req.url, 'http://x');
  const route = routes.find((r) => r.method === req.method && r.re.test(url.pathname));
  if (!route) return send(res, 404, { code: 'not_found' }, origin);
  const params = Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(url.pathname.match(route.re)[i + 1])]));
  const auth = String(req.headers.authorization || '');
  let network = networkOf(clientIp(req.headers, req.socket.remoteAddress, TRUSTED_PROXIES), CAMPUS);
  if (DEMO_OVERRIDES && req.headers['x-demo-network'] === 'campus') network = 'campus';
  const ip = clientIp(req.headers, req.socket.remoteAddress, TRUSTED_PROXIES);
  const ctx = { token: auth.startsWith('Bearer ') ? auth.slice(7) : null, network, ip, id: randomUUID() };
  await request.run(ctx, async () => {
    try {
      const body = ['POST', 'PUT', 'DELETE'].includes(req.method) ? await readBody(req) : {};
      const data = await route.handler(params, body, ctx);
      send(res, 200, data ?? { ok: true }, origin);
      devices.sync();
    } catch (e) {
      if (e instanceof ApiError || typeof e?.status === 'number') {
        const { status, code, message, stack, ...extra } = e;
        send(res, status || 500, { code: code || message, ...extra }, origin);
      } else {
        console.error(e);
        send(res, 500, { code: 'error' }, origin);
      }
    }
  });
});

server.listen(PORT, () => console.log(`Hawak server on :${PORT}`));
export default server;
