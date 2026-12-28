// In-browser stand-in for the backend. It follows the same contract as the real API
// (see docs/api.md) so the frontend does not change when the backend is ready.
import { RULES } from './config.js';
import { BUILDINGS, DEMO_NOW, seedRooms } from './building.js';
import { parseRoomCode } from './rooms.js';
import { currentLecture, nextLecture } from './schedule.js';
import { suggestRooms } from './suggest.js';
import { toMin, toHHMM } from './time.js';

const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
const NOW = /^\d{2}:\d{2}$/.test(params.get('now') || '') ? params.get('now') : DEMO_NOW;
const FAIL_COMMANDS = params.get('fail') === '1';
const OFFLINE = params.get('offline') === '1';
const CONFIRM_DELAY_MS = 1600;

const rooms = seedRooms();
const commands = new Map();
const timers = new Map();
let nextCommandId = 1;

export class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function respond(fn) {
  await wait(250);
  if (OFFLINE) throw new ApiError(0, 'network');
  return fn();
}

const findRoom = (id) => {
  const room = rooms.find((r) => r.id === id);
  if (!room) throw new ApiError(404, 'room_not_found');
  return room;
};

const isOpen = (b) => toMin(b.open) <= toMin(NOW) && toMin(NOW) < toMin(b.close);

function roomView(room) {
  const building = BUILDINGS[room.building];
  const { floor, wing } = parseRoomCode(room.code);
  const lectureNow = currentLecture(room, NOW);
  const next = nextLecture(room, NOW);
  const lectureSoon = Boolean(next && next.minutesUntil <= RULES.lectureSoonMinutes);
  const open = isOpen(building);
  const needsOtherRoom = Boolean(lectureNow) || lectureSoon;

  const suggestions = open
    ? suggestRooms(room, rooms, NOW, { includeIdle: needsOtherRoom }).map(({ room: r, distanceM, kind }) => {
        const p = parseRoomCode(r.code);
        return { id: r.id, code: r.code, floor: p.floor, wing: p.wing, distanceM, kind,
          estimated: r.estimated, capacity: r.capacity };
      })
    : [];

  return {
    room: { id: room.id, code: room.code, building: room.building, floor, wing, capacity: room.capacity },
    now: NOW,
    building: { open, hours: { open: building.open, close: building.close } },
    ac: { state: room.ac, source: room.source },
    occupancy: { estimated: room.estimated },
    lecture: {
      current: lectureNow,
      next: next ? { start: next.start, end: next.end, minutesUntil: next.minutesUntil } : null,
      soon: lectureSoon,
      precoolAt: next ? toHHMM(toMin(next.start) - RULES.precoolMinutes) : null,
    },
    suggestions,
    canTurnOn: open && !lectureNow && room.ac === 'off',
    timer: timers.get(room.id) || null,
    rules: { emptyOffMinutes: RULES.emptyOffMinutes, minTimerMinutes: RULES.minTimerMinutes },
  };
}

export const mockApi = {
  getRoom: (id) => respond(() => roomView(findRoom(id))),

  turnOn: (id) =>
    respond(() => {
      const room = findRoom(id);
      const view = roomView(room);
      if (!view.building.open) throw new ApiError(409, 'building_closed');
      if (view.lecture.current) throw new ApiError(409, 'lecture_in_progress');
      const command = { id: String(nextCommandId++), roomId: id, action: 'on', status: 'pending' };
      commands.set(command.id, command);
      setTimeout(() => {
        if (FAIL_COMMANDS) {
          command.status = 'failed';
          return;
        }
        command.status = 'confirmed';
        room.ac = 'on';
        room.source = 'student';
        room.estimated = Math.max(1, room.estimated);
      }, CONFIRM_DELAY_MS);
      return { command: { ...command } };
    }),

  getCommand: (commandId) =>
    respond(() => {
      const c = commands.get(commandId);
      if (!c) throw new ApiError(404, 'command_not_found');
      return { command: { ...c } };
    }),

  setTimer: (id, minutes) =>
    respond(() => {
      const room = findRoom(id);
      const close = toMin(BUILDINGS[room.building].close);
      const max = close - toMin(NOW);
      if (!Number.isInteger(minutes) || minutes < RULES.minTimerMinutes || minutes > max) {
        throw new ApiError(422, 'invalid_minutes');
      }
      if (room.estimated > 1) throw new ApiError(409, 'not_alone');
      const timer = { minutes, endsAt: toHHMM(toMin(NOW) + minutes) };
      timers.set(id, timer);
      return { timer };
    }),

  cancelTimer: (id) =>
    respond(() => {
      timers.delete(findRoom(id).id);
      return { timer: null };
    }),

  logRedirect: (fromId, toId) => respond(() => ({ ok: Boolean(findRoom(fromId) && findRoom(toId)) })),

  report: (id, { type, note }) => respond(() => ({ ok: Boolean(findRoom(id) && type), note })),

};
