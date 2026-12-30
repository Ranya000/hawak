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
  NOW, FAIL_COMMANDS, CONFIRM_DELAY_MS, rooms, commands, timers, alerts, decisions,
  ApiError, respond, findRoom, nextId, addLog,
} from './state.js';

export { ApiError };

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
      ? { rooms: members.length, codes: members.map((m) => m.code), people: members.reduce((n, m) => n + (m.noData ? 0 : m.estimated), 0),
          reason: room.ac === 'on' ? unitReason(members, currentLecture, NOW) : null }
      : null,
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
      const people = unitRooms(room, rooms).reduce((n, m) => n + (m.noData ? 0 : m.estimated), 0);
      if (people > 1) throw new ApiError(409, 'not_alone');
      const timer = { minutes, endsAt: toHHMM(toMin(NOW) + minutes) };
      timers.set(id, timer);
      return { timer };
    }),

  cancelTimer: (id) =>
    respond(() => {
      timers.delete(findRoom(id).id);
      return { timer: null };
    }),

  // The student turns the AC off: their timer ended, or they left early.
  // In a wing building the wing stays on if another of its rooms still needs it.
  turnOff: (id, reason = 'left') =>
    respond(() => {
      const room = findRoom(id);
      if (!['timer', 'left'].includes(reason)) throw new ApiError(422, 'invalid_reason');
      if (room.ac !== 'on' || room.source !== 'student') throw new ApiError(409, 'not_started_by_student');
      const members = unitRooms(room, rooms);
      const people = members.reduce((n, m) => n + (m === room || m.noData ? 0 : m.estimated), 0);
      if (people > 0 && reason === 'left') throw new ApiError(409, 'not_alone');
      timers.delete(room.id);
      room.estimated = 0;
      const needed = members.some((m) => m !== room && (currentLecture(m, NOW) || ['lecture', 'precool', 'manual', 'student'].includes(m.source)));
      const off = (m) => {
        if (m.onSince) m.past = [...(m.past || []), { from: toMin(m.onSince), to: toMin(NOW), source: 'student' }];
        addLog(m.id, { at: NOW, action: 'off', reason, status: 'confirmed', ...(m === room ? {} : { note: room.code }) });
        Object.assign(m, { ac: 'off', source: null, onSince: null });
      };
      if (needed) Object.assign(room, { source: 'wing' });
      else for (const m of members) if (m.ac === 'on' && (m === room || m.source === 'wing')) off(m);
      return { ac: { state: room.ac, source: room.source } };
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
