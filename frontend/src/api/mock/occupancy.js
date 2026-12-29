// Occupancy comes from the AI service (backend/) when it is running: the model's estimate for every
// room at NOW, from Wi-Fi readings. Without the service, the fallback numbers in the demo building stay.
import { RULES } from './config.js';
import { currentLecture } from './schedule.js';
import { toMin, toHHMM } from './time.js';
import { current as settings } from './settings.js';

const AI_URL = (import.meta.env && import.meta.env.VITE_AI_URL) || '/api';
const TIMEOUT_MS = 2500;

export const source = { value: 'fallback' };   // 'model' once the service has answered

async function getJson(path) {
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
export function applyOccupancy(rooms, data, now, addLog) {
  for (const room of rooms) {
    const x = data.rooms[room.id];
    if (!x) continue;
    room.noData = room.noData || x.noData;
    if (x.noData) continue;
    room.estimated = x.estimated;
    room.devices = x.devices;
    room.modelEmpty = x.empty;
    room.emptyFor = x.empty ? x.emptyFor : 0;
    const autoOff = room.ac === 'on' && room.source === 'student' && !room.override && x.empty
      && x.emptyFor >= RULES.emptyOffMinutes && !currentLecture(room, now) && room.onSince;
    if (autoOff) {
      const offAt = toMin(now) - x.emptyFor + RULES.emptyOffMinutes;
      room.past.push({ from: toMin(room.onSince), to: offAt, source: 'student' });
      addLog(room.id, { at: toHHMM(offAt), action: 'off', reason: 'empty', status: 'confirmed' });
      Object.assign(room, { ac: 'off', source: null, onSince: null, emptyFor: 0 });
    }
  }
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
