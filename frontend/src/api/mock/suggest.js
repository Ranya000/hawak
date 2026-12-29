import { RULES } from './config.js';
import { walkingDistance } from './rooms.js';
import { currentLecture, lectureWithin } from './schedule.js';
import { unitRooms } from './units.js';

// A cooled room whose AC stays on anyway (a lecture, pre-cooling, manual control or people inside its
// room or wing) costs nothing extra. A cooled room that is on for nobody would turn off soon, so it comes after.
const staysOn = (r, rooms, now) => unitRooms(r, rooms).some((m) =>
  currentLecture(m, now) || ['lecture', 'precool', 'manual'].includes(m.source) || (!m.noData && m.estimated > 0));

// Suggest rooms a student can sit in instead of turning on a new one.
// 1) Cooled rooms with space and no lecture soon: those that stay on anyway first, then nearest first.
// 2) Only when includeIdle: empty rooms that stay free for a while, nearest first.
export function suggestRooms(target, rooms, now, { includeIdle = false, rules = RULES } = {}) {
  const others = rooms.filter(
    (r) => r.id !== target.id && r.building === target.building && !r.noData && !currentLecture(r, now),
  );
  const byDistance = (list) =>
    list
      .map((r) => ({ room: r, distanceM: walkingDistance(target.code, r.code) }))
      .sort((a, b) => a.distanceM - b.distanceM || a.room.code.localeCompare(b.room.code));

  const cooled = byDistance(
    others.filter(
      (r) =>
        r.ac === 'on' &&
        !lectureWithin(r, now, rules.lectureSoonMinutes) &&
        r.estimated / r.capacity < rules.maxFill,
    ),
  )
    .map((s) => ({ ...s, kind: 'cooled', busy: staysOn(s.room, rooms, now) }))
    .sort((a, b) => Number(b.busy) - Number(a.busy) || a.distanceM - b.distanceM || a.room.code.localeCompare(b.room.code))
    .map(({ busy, ...s }) => s);

  const idle = includeIdle
    ? byDistance(
        others.filter(
          (r) => r.ac === 'off' && r.estimated === 0 && !lectureWithin(r, now, rules.idleFreeMinutes),
        ),
      ).map((s) => ({ ...s, kind: 'idle' }))
    : [];

  return [...cooled, ...idle].slice(0, rules.maxSuggestions);
}
