// Shared in-memory state for the mock backend (student and admin sides).
import { DEMO_NOW, ON_SINCE, SEED_ALERTS, SPECIAL, seedRooms } from './building.js';
import { loadOccupancy } from './occupancy.js';
import { loadSettings } from './settings.js';

loadSettings();

const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
export const NOW = /^\d{2}:\d{2}$/.test(params.get('now') || '') ? params.get('now') : DEMO_NOW;
export const FAIL_COMMANDS = params.get('fail') === '1';
export const OFFLINE = params.get('offline') === '1';
export const CONFIRM_DELAY_MS = 1600;

export const rooms = seedRooms().map((r) => ({ ...r, onSince: ON_SINCE[r.id] || null, emptyFor: 0, noData: false, override: null, past: [], ...SPECIAL[r.id] }));
export const commands = new Map();
export const timers = new Map();
export const alerts = SEED_ALERTS.map((a) => ({ ...a, resolved: false }));
export const logs = new Map(); // roomId -> extra command log entries added during the session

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
  await Promise.all([wait(250), ready]);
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
