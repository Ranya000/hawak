import { toMin } from './time.js';

export function currentLecture(room, now) {
  const t = toMin(now);
  return room.schedule.find((l) => toMin(l.start) <= t && t < toMin(l.end)) || null;
}

export function nextLecture(room, now) {
  const t = toMin(now);
  const upcoming = room.schedule
    .filter((l) => toMin(l.start) > t)
    .sort((x, y) => toMin(x.start) - toMin(y.start));
  if (!upcoming.length) return null;
  const l = upcoming[0];
  return { ...l, minutesUntil: toMin(l.start) - t };
}

export const lectureWithin = (room, now, minutes) => {
  const n = nextLecture(room, now);
  return Boolean(n && n.minutesUntil <= minutes);
};
