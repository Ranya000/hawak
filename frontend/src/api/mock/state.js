// Shared in-memory state for the mock backend (student and admin sides).
import { DEMO_NOW, ON_SINCE, QR_DECISIONS, SEED_ALERTS, SPECIAL, seedRooms } from './building.js';
import { loadOccupancy } from './occupancy.js';
import { loadSettings, reset as resetSettings } from './settings.js';

loadSettings();

const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
export const NOW = /^\d{2}:\d{2}$/.test(params.get('now') || '') ? params.get('now') : DEMO_NOW;
export const FAIL_COMMANDS = params.get('fail') === '1';
export const OFFLINE = params.get('offline') === '1';
export const CONFIRM_DELAY_MS = 1600;
// The browser demo waits a little, as a network would; the real server (server/) sets this to 0.
export const runtime = { latencyMs: 250 };
// The real server tells from the request's address whether a phone is on the university network
// (backend/hawak_ai/presence.py). The browser cannot, so the demo assumes mobile data unless ?net=campus.
export const NETWORK = params.get('net') === 'campus' ? 'campus' : 'mobile';

const freshRooms = () => seedRooms().map((r) => ({ ...r, onSince: ON_SINCE[r.id] || null, emptyFor: 0, noData: false, override: null, past: [], ...SPECIAL[r.id] }));
export const rooms = freshRooms();
export const commands = new Map();
export const timers = new Map();
export const alerts = SEED_ALERTS.map((a) => ({ ...a, resolved: false }));
// Each time a student in an empty room was offered nearby cooled rooms: accepted, declined (turned on
// their own room or wing anyway) or noOption (nothing to suggest, so their room was turned on).
export const decisions = QR_DECISIONS.map((d) => ({ ...d }));
export const logs = new Map(); // roomId -> extra command log entries added during the session

// Back to the demo moment as it was at the start: used by the shared server's "restart the demo".
export function resetState() {
  rooms.splice(0, rooms.length, ...freshRooms());
  commands.clear();
  timers.clear();
  logs.clear();
  alerts.splice(0, alerts.length, ...SEED_ALERTS.map((a) => ({ ...a, resolved: false })));
  decisions.splice(0, decisions.length, ...QR_DECISIONS.map((d) => ({ ...d })));
  resetSettings();
  ready = null; // the AI's answers are applied again on the next request
}

let seq = 1;
export const nextId = (prefix) => `${prefix}${seq++}`;

export class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ready = null; // the AI service is asked once, on the first request
export const refreshOccupancy = () => { ready = loadOccupancy(rooms, NOW, addLog); return ready; };
export async function respond(fn) {
  ready = ready || loadOccupancy(rooms, NOW, addLog);
  await Promise.all([wait(runtime.latencyMs), ready]);
  if (OFFLINE) throw new ApiError(0, 'network');
  return fn();
}

export function findRoom(id) {
  const room = rooms.find((r) => r.id === id);
  if (!room) throw new ApiError(404, 'room_not_found');
  return room;
}

export function addLog(roomId, entry) {
  if (!logs.has(roomId)) logs.set(roomId, []);
  logs.get(roomId).push(entry);
}
