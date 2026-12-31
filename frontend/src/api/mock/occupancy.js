// Occupancy comes from the AI service (backend/) when it is running: the model's estimate for every
// room at NOW, from Wi-Fi readings. Without the service, the fallback numbers in the demo building stay.
import { RULES } from './config.js';
import { currentLecture } from './schedule.js';
import { toMin, toHHMM } from './time.js';
import { current as settings } from './settings.js';
import { unitKey, unitRooms } from './units.js';

import { DEMO_NOW } from './building.js';

const env = (import.meta.env || {});
const AI_URL = env.VITE_AI_URL || '/api';
// On hosting without a server (GitHub Pages) the model's answers for the demo moment are read from files
// saved by backend/hawak_ai/export_static.py. Other times than the demo moment use the fallback numbers.
const STATIC = env.VITE_AI_STATIC === '1';
const TIMEOUT_MS = 2500;

export function staticPath(path) {
  const u = new URL(path, 'http://x');
  const q = u.searchParams;
  const caution = q.get('caution') || 'balanced';
  const at = q.get('at') || q.get('until');
  if (u.pathname === '/model') return 'model.json';
  if (at && at !== DEMO_NOW) return null;
  if (u.pathname === '/occupancy') return `occupancy-${caution}.json`;
  if (u.pathname === '/occupancy/day') return `day-${q.get('building')}-${caution}.json`;
  const m = u.pathname.match(/^\/occupancy\/((\d+)-[^/]+)\/series$/);
  if (m) return { file: `day-${m[2]}-${caution}.json`, room: m[1] };
  return null;
}

export const source = { value: 'fallback' };   // 'model' once the service has answered

// The server (server/) reads the AI's answers itself: from the AI service, or from the saved files.
let loader = null;
export const setAiLoader = (fn) => { loader = fn; };

async function getJson(path) {
  if (loader) return loader(path);
  if (STATIC) {
    const target = staticPath(path);
    if (!target) throw new Error('not_saved');
    const file = typeof target === 'string' ? target : target.file;
    const res = await fetch(`${env.BASE_URL || '/'}ai/${file}`);
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    if (typeof target === 'string') return data;
    if (!data.rooms[target.room]) throw new Error('404');
    return { roomId: target.room, series: data.rooms[target.room] };
  }
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${AI_URL}${path}`, { signal: ctl.signal });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

// Applies the model's answers to the mock's rooms. If a room the model sees as empty has been empty
// long enough, the AC turns off, as the real system would have done.
// In a wing building the whole wing must be empty: the wing turns off after its last room has been
// empty long enough, and stays on while any room has a lecture, pre-cooling or manual control.
export function applyOccupancy(rooms, data, now, addLog) {
  for (const room of rooms) {
    const x = data.rooms[room.id];
    if (!x) continue;
    room.noData = room.noData || x.noData;
    if (x.noData) continue;
    room.wifi = x.estimated;
    room.estimated = x.estimated + (room.mobileScans || 0); // students on mobile data are counted by their timers
    room.devices = x.devices;
    room.modelEmpty = x.empty;
    room.emptyFor = x.empty ? x.emptyFor : 0;
  }
  const seen = new Set();
  for (const room of rooms) {
    const key = unitKey(room);
    if (seen.has(key)) continue;
    seen.add(key);
    const members = unitRooms(room, rooms);
    const starter = members.find((m) => m.source === 'student' && m.onSince);
    if (!starter || starter.ac !== 'on') continue;
    const blocked = members.some((m) => m.noData || !m.modelEmpty || m.scans > 0 || m.override || currentLecture(m, now) || m.source === 'precool' || m.source === 'lecture');
    if (blocked) continue;
    const emptyFor = Math.min(...members.map((m) => m.emptyFor));
    if (emptyFor < RULES.emptyOffMinutes) continue;
    const offAt = toMin(now) - emptyFor + RULES.emptyOffMinutes;
    starter.past.push({ from: toMin(starter.onSince), to: offAt, source: 'student' });
    for (const m of members) {
      addLog(m.id, { at: toHHMM(offAt), action: 'off', reason: 'empty', status: 'confirmed' });
      Object.assign(m, { ac: 'off', source: null, onSince: null, emptyFor: 0 });
    }
  }
}

// How long a whole unit (a room, or a wing) has been empty, as the model sees it. null if anyone is there.
export function unitEmptyFor(room, rooms) {
  const members = unitRooms(room, rooms);
  if (members.some((m) => m.noData || m.scans > 0 || !(m.modelEmpty ?? m.estimated === 0))) return null;
  return Math.min(...members.map((m) => m.emptyFor || 0));
}

export async function loadOccupancy(rooms, now, addLog) {
  try {
    const data = await getJson(`/occupancy?at=${now}&caution=${settings.caution}`);
    applyOccupancy(rooms, data, now, addLog);
    source.value = 'model';
  } catch {
    source.value = 'fallback';
  }
}

export async function modelSeries(roomId, now) {
  if (source.value !== 'model') return null;
  try {
    return (await getJson(`/occupancy/${roomId}/series?until=${now}&caution=${settings.caution}`)).series;
  } catch {
    return null;
  }
}

export async function modelDay(building, now) {
  if (source.value !== 'model') return null;
  try {
    return (await getJson(`/occupancy/day?building=${building}&until=${now}&caution=${settings.caution}`)).rooms;
  } catch {
    return null;
  }
}

export async function modelLevels() {
  try {
    return (await getJson('/model')).levels;
  } catch {
    return null;
  }
}
