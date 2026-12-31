// In-browser stand-in for the backend. It follows the same contract as the real API
// (see docs/api.md) so the frontend does not change when the backend is ready.
import { RULES, TIMER_WARN_MINUTES } from './config.js';
import { BUILDINGS } from './building.js';
import { parseRoomCode } from './rooms.js';
import { currentLecture, nextLecture } from './schedule.js';
import { suggestRooms } from './suggest.js';
import { toMin, toHHMM } from './time.js';
import { controlOf, unitReason, unitRooms } from './units.js';
import {
  NOW, NETWORK, FAIL_COMMANDS, CONFIRM_DELAY_MS, rooms, commands, timers, alerts, decisions,
  ApiError, respond, findRoom, nextId, addLog,
} from './state.js';

export { ApiError };

// Every student who scans the code can set their own timer, whether or not others are there.
// A timer set from mobile data counts its student until it ends or they leave, because Wi-Fi cannot see
// them; one set from the university network does not, because Wi-Fi already counts that phone.
// people = Wi-Fi estimate + timers from mobile data (see backend/hawak_ai/presence.py).
const roomTimers = (room) => timers.get(room.id) || [];
function syncScans(room) {
  if (room.wifi === undefined) room.wifi = room.estimated; // keep the Wi-Fi count apart before timers are added
  room.scans = roomTimers(room).length;
  room.mobileScans = roomTimers(room).filter((x) => x.network === 'mobile').length;
  room.estimated = room.wifi + room.mobileScans;
}
const unitPeople = (members) => members.reduce((n, m) => n + (m.noData ? 0 : m.estimated), 0);

export const isOpen = (b) => toMin(b.open) <= toMin(NOW) && toMin(NOW) < toMin(b.close);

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

  const members = unitRooms(room, rooms);
  const control = controlOf(room.building);
  return {
    room: { id: room.id, code: room.code, building: room.building, floor, wing, capacity: room.capacity },
    // In a wing building the AC is one unit for the whole wing.
    control,
    unit: control === 'wing'
      ? { rooms: members.length, codes: members.map((m) => m.code), people: unitPeople(members),
          reason: room.ac === 'on' ? unitReason(members, currentLecture, NOW) : null }
      : null,
    now: NOW,
    building: { open, hours: { open: building.open, close: building.close } },
    ac: { state: room.ac, source: room.source },
    occupancy: { estimated: room.estimated, wifi: room.wifi ?? room.estimated, scans: roomTimers(room).length, mobileScans: roomTimers(room).filter((x) => x.network === 'mobile').length },
    lecture: {
      current: lectureNow,
      next: next ? { start: next.start, end: next.end, minutesUntil: next.minutesUntil } : null,
      soon: lectureSoon,
      precoolAt: next ? toHHMM(toMin(next.start) - RULES.precoolMinutes) : null,
    },
    suggestions,
    canTurnOn: open && !lectureNow && room.ac === 'off',
    // A student in a room that is already on can still be counted and set a timer.
    canJoin: open && !lectureNow && room.ac === 'on',
    timers: { count: roomTimers(room).length, lastEndsAt: roomTimers(room).map((x) => x.endsAt).sort().pop() || null },
    rules: { emptyOffMinutes: RULES.emptyOffMinutes, minTimerMinutes: RULES.minTimerMinutes, timerWarnMinutes: TIMER_WARN_MINUTES },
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
      const command = { id: nextId('c'), roomId: id, action: 'on', status: 'pending' };
      commands.set(command.id, command);
      // Already on (another student was faster, or the page was old): nothing to switch, and the
      // reason it is on (a lecture, pre-cooling, manual control) stays as it is.
      if (room.ac === 'on') {
        command.status = 'confirmed';
        return { command: { ...command } };
      }
      if (room.ac === 'off') decisions.push({ at: NOW, room: id, choice: view.suggestions.some((x) => x.kind === 'cooled') ? 'declined' : 'noOption' });
      setTimeout(() => {
        if (FAIL_COMMANDS) {
          command.status = 'failed';
          addLog(id, { at: NOW, action: 'on', reason: 'qr', status: 'failed' });
          alerts.unshift({ id: nextId('a'), type: 'command_failed', roomId: id, at: NOW, resolved: false });
          return;
        }
        command.status = 'confirmed';
        for (const m of unitRooms(room, rooms)) {
          if (m === room || m.ac === 'off') addLog(m.id, { at: NOW, action: 'on', reason: m === room ? 'qr' : 'wing', status: 'confirmed', ...(m === room ? {} : { note: room.code }) });
          if (m !== room && m.ac === 'off') Object.assign(m, { ac: 'on', source: 'wing' });
        }
        room.ac = 'on';
        room.source = 'student';
        room.onSince = NOW;
        syncScans(room);
      }, CONFIRM_DELAY_MS);
      return { command: { ...command } };
    }),

  getCommand: (commandId) =>
    respond(() => {
      const c = commands.get(commandId);
      if (!c) throw new ApiError(404, 'command_not_found');
      return { command: { ...c } };
    }),

  // Add a timer for this student, or change theirs (timerId).
  setTimer: (id, minutes, timerId, network = NETWORK) =>
    respond(() => {
      const room = findRoom(id);
      const close = toMin(BUILDINGS[room.building].close);
      const max = close - toMin(NOW);
      if (!Number.isInteger(minutes) || minutes < RULES.minTimerMinutes || minutes > max) {
        throw new ApiError(422, 'invalid_minutes');
      }
      if (room.ac !== 'on') throw new ApiError(409, 'ac_off');
      const list = roomTimers(room);
      const i = list.findIndex((x) => x.id === timerId);
      const timer = { id: timerId || nextId('t'), minutes, endsAt: toHHMM(toMin(NOW) + minutes), network: i < 0 ? network : list[i].network };
      if (timerId && i < 0) throw new ApiError(404, 'timer_not_found');
      if (i < 0 && list.length >= room.capacity) throw new ApiError(409, 'room_full');
      timers.set(room.id, i < 0 ? [...list, timer] : list.map((x, k) => (k === i ? timer : x)));
      syncScans(room);
      return { timer };
    }),

  cancelTimer: (id, timerId) =>
    respond(() => {
      const room = findRoom(id);
      timers.set(room.id, roomTimers(room).filter((x) => x.id !== timerId));
      syncScans(room);
      return { timer: null };
    }),

  // The student's timer ended, or they left. Their timer is removed; the AC (or the wing) turns off
  // only if nobody else is counted there and nothing else needs it. `stays` says why it stays on.
  turnOff: (id, reason = 'left', timerId) =>
    respond(() => {
      const room = findRoom(id);
      if (!['timer', 'left', 'empty'].includes(reason)) throw new ApiError(422, 'invalid_reason');
      const mine = roomTimers(room).some((x) => x.id === timerId);
      if (!mine && !(room.ac === 'on' && room.source === 'student')) throw new ApiError(409, 'not_started_by_student');
      timers.set(room.id, roomTimers(room).filter((x) => x.id !== timerId));
      syncScans(room);
      const members = unitRooms(room, rooms);
      const scheduled = members.some((m) => currentLecture(m, NOW) || ['lecture', 'precool', 'manual'].includes(m.source));
      // Anyone else counted, or any timer still running (also one from campus Wi-Fi, not added to the count).
      const others = unitPeople(members) > 0 || members.some((m) => roomTimers(m).length > 0);
      const stays = room.ac !== 'on' ? null : scheduled ? 'schedule' : others ? 'others' : null;
      if (room.ac === 'on' && !stays) {
        for (const m of members) {
          if (m.ac !== 'on') continue;
          if (m.onSince) m.past = [...(m.past || []), { from: toMin(m.onSince), to: toMin(NOW), source: 'student' }];
          addLog(m.id, { at: NOW, action: 'off', reason, status: 'confirmed', ...(m === room ? {} : { note: room.code }) });
          Object.assign(m, { ac: 'off', source: null, onSince: null });
        }
      }
      return { ac: { state: room.ac, source: room.source }, stays };
    }),

  logRedirect: (fromId, toId) =>
    respond(() => {
      findRoom(fromId);
      findRoom(toId);
      decisions.push({ at: NOW, room: fromId, choice: 'accepted', to: toId });
      return { ok: true };
    }),

  report: (id, { type, note }) =>
    respond(() => {
      findRoom(id);
      if (!type) throw new ApiError(422, 'invalid_report');
      alerts.unshift({ id: nextId('a'), type: 'student_report', roomId: id, at: NOW, report: type, note, resolved: false });
      return { ok: true };
    }),

};
