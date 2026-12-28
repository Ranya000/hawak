import { RULES } from './config.js';
import { walkingDistance } from './rooms.js';
import { currentLecture, lectureWithin } from './schedule.js';

// Suggest rooms a student can sit in instead of turning on a new one.
// 1) Cooled rooms with space and no lecture soon, nearest first.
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
  ).map((s) => ({ ...s, kind: 'cooled' }));

  const idle = includeIdle
    ? byDistance(
        others.filter(
          (r) => r.ac === 'off' && r.estimated === 0 && !lectureWithin(r, now, rules.idleFreeMinutes),
        ),
      ).map((s) => ({ ...s, kind: 'idle' }))
    : [];

  return [...cooled, ...idle].slice(0, rules.maxSuggestions);
}
