// Admin side of the mock backend: monitoring, room details and manual control.
import { BUILDINGS } from './building.js';
import { ENERGY, RULES } from './config.js';
import { parseRoomCode } from './rooms.js';
import { currentLecture, nextLecture } from './schedule.js';
import { toMin, toHHMM } from './time.js';
import {
  NOW, FAIL_COMMANDS, CONFIRM_DELAY_MS, rooms, commands, alerts, logs,
  ApiError, respond, findRoom, nextId, addLog,
} from './state.js';
import { source as occupancySource, modelSeries, unitEmptyFor } from './occupancy.js';
import { controlOf, isWingBuilding, unitReason, unitRooms } from './units.js';

const STEP = 15;

// Small deterministic noise so charts look realistic but stay the same on every load.
function noise(seed, i) {
  let h = 2166136261;
  for (const c of `${seed}:${i}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

// Intervals when this room's own needs kept the AC on today, with why it went on and off.
function ownIntervals(room) {
  const now = toMin(NOW);
  const out = [];
  for (const l of room.schedule) {
    const on = toMin(l.start) - RULES.precoolMinutes;
    if (on >= now) continue;
    const off = toMin(l.end) + RULES.emptyOffMinutes;
    const last = out[out.length - 1];
    if (last && on <= last.to) last.to = Math.max(last.to, off);
    else out.push({ from: on, to: off, source: 'lecture', onReason: 'precool', offReason: 'empty' });
  }
  for (const p of room.past) out.push({ ...p, onReason: p.source === 'manual' ? 'manual' : 'qr', offReason: null }); // the off command is already in the session log
  if (room.onSince) {
    const from = toMin(room.onSince);
    out.push({ from, to: Infinity, source: room.override ? 'manual' : 'student', onReason: room.override ? 'manual' : 'qr', offReason: null });
  }
  return out
    .map((i) => ({ ...i, to: i.to > now ? (room.ac === 'on' ? now : Math.min(i.to, now)) : i.to, open: i.to > now && room.ac === 'on' }))
    .sort((a, b) => a.from - b.from);
}

// When the AC serving this room was on. In a wing building that is the wing's unit: on whenever any
// of its rooms needed it, so every room in the wing shares the same intervals.
export function acIntervals(room) {
  if (!isWingBuilding(room.building)) return ownIntervals(room);
  const all = unitRooms(room, rooms)
    .flatMap((m) => ownIntervals(m).map((i) => ({ ...i, by: m.code })))
    .sort((a, b) => a.from - b.from);
  const merged = [];
  for (const i of all) {
    const last = merged[merged.length - 1];
    if (last && i.from <= last.to) {
      if (i.to > last.to) Object.assign(last, { to: i.to, offReason: i.offReason });
      last.open = last.open || i.open;
    } else merged.push({ ...i });
  }
  return merged;
}

export function occupancySeries(room) {
  const res = [];
  const end = toMin(NOW);
  const intervals = acIntervals(room);
  for (let t = toMin(BUILDINGS[room.building].open), i = 0; t <= end; t += STEP, i++) {
    const hhmm = toHHMM(t);
    const lec = room.schedule.find((l) => toMin(l.start) <= t && t < toMin(l.end));
    let est = 0;
    if (lec) {
      const base = currentLecture(room, NOW) === lec ? room.estimated : Math.round(room.capacity * 0.7);
      est = Math.max(0, Math.round(base * (0.85 + noise(room.id, i) * 0.25)));
    } else if ((room.onSince && t >= toMin(room.onSince)) || room.past.some((p) => p.from <= t && t < p.to)) {
      est = t >= end - room.emptyFor ? 0 : Math.max(1, Math.round(room.estimated * (0.7 + noise(room.id, i) * 0.5)) || 1);
    }
    const fixed = room.devices && !room.estimated ? room.devices : 1; // printers, projector, etc.
    const passers = noise(`${room.id}p`, i) > 0.75 ? 1 : 0;
    const devices = room.noData && t >= toMin(room.onSince || '23:59') ? null : Math.round(est * 1.6) + fixed + passers;
    res.push({ t: hhmm, estimated: room.noData && devices === null ? null : est, devices });
    void intervals;
  }
  return res;
}

function commandLog(room) {
  const seeded = [];
  for (const i of acIntervals(room)) {
    seeded.push({ at: toHHMM(i.from), action: 'on', reason: i.onReason, status: 'confirmed', by: i.onReason === 'manual' ? room.override?.by : null, note: i.onReason === 'manual' ? room.override?.reason : null });
    if (!i.open && i.offReason) seeded.push({ at: toHHMM(i.to), action: 'off', reason: i.offReason, status: 'confirmed' });
  }
  const extra = logs.get(room.id) || [];
  return [...seeded, ...extra].sort((a, b) => toMin(b.at) - toMin(a.at));
}

// What the monitoring tile shows. Every state has a tone, an icon key and a short line.
export function tileState(room) {
  const lec = currentLecture(room, NOW);
  const next = nextLecture(room, NOW);
  const failed = alerts.some((a) => !a.resolved && a.type === 'command_failed' && a.roomId === room.id);
  if (failed) return { tone: 'error', kind: 'failed' };
  if (room.noData) return { tone: 'warn', kind: 'noData', until: room.fallbackUntil };
  if (isWingBuilding(room.building)) {
    // In a wing building the warning belongs to the wing: it shows on the room that turned it on.
    const empty = unitEmptyFor(room, rooms);
    if (room.ac === 'on' && room.source === 'student' && empty !== null) {
      return { tone: 'warn', kind: 'emptyOn', offIn: Math.max(0, RULES.emptyOffMinutes - empty) };
    }
    if (!lec && room.ac === 'on' && room.source === 'wing') return { tone: 'on', kind: 'wing' };
  } else {
    const looksEmpty = room.modelEmpty ?? room.estimated === 0;
    if (room.ac === 'on' && looksEmpty && !lec && room.source !== 'precool') {
      return { tone: 'warn', kind: 'emptyOn', offIn: Math.max(0, RULES.emptyOffMinutes - room.emptyFor) };
    }
  }
  if (lec) return { tone: 'lecture', kind: 'lecture', until: lec.end };
  if (room.ac === 'on') return { tone: 'on', kind: room.override ? 'manual' : room.source === 'precool' ? 'precool' : 'student' };
  if (room.override) return { tone: 'off', kind: 'manualOff', until: room.override.until };
  return { tone: 'off', kind: 'off', next: next && next.minutesUntil <= 60 ? next.start : null };
}

export function savings(buildingRooms) {
  const now = toMin(NOW);
  const baseline = buildingRooms.length * Math.max(0, now - toMin(ENERGY.baselineFrom));
  const actual = buildingRooms.reduce((sum, r) => sum + acIntervals(r).reduce((s, i) => s + (i.to - i.from), 0), 0);
  const kwh = Math.max(0, Math.round(((baseline - actual) / 60) * ENERGY.kwPerCooledRoom));
  return { kwh, sar: Math.round(kwh * ENERGY.sarPerKwh), assumptions: ENERGY };
}

// One wing's AC unit: whether it is on, why, how many of its rooms have people, and when it turns off.
function wingUnit(room) {
  const members = unitRooms(room, rooms);
  const ac = room.ac;
  const empty = unitEmptyFor(room, rooms);
  const starter = members.find((m) => m.source === 'student');
  return {
    ac,
    reason: ac === 'on' ? unitReason(members, currentLecture, NOW) : null,
    rooms: members.length,
    occupied: members.filter((m) => !m.noData && m.estimated > 0).length,
    people: members.reduce((n, m) => n + (m.noData ? 0 : m.estimated), 0),
    offIn: ac === 'on' && starter && empty !== null && !members.some((m) => currentLecture(m, NOW) || ['lecture', 'precool'].includes(m.source) || m.override)
      ? Math.max(0, RULES.emptyOffMinutes - empty) : null,
  };
}

const roomBrief = (r) => {
  const { floor, wing } = parseRoomCode(r.code);
  return { id: r.id, code: r.code, floor, wing, capacity: r.capacity, ac: r.ac, estimated: r.noData ? null : r.estimated, status: tileState(r) };
};

export const adminApi = {
  getBuilding: (buildingId) =>
    respond(() => {
      const b = BUILDINGS[buildingId];
      if (!b) throw new ApiError(404, 'building_not_found');
      const list = rooms.filter((r) => r.building === Number(buildingId));
      const briefs = list.map(roomBrief);
      const control = controlOf(buildingId);
      const floors = [...new Set(briefs.map((r) => r.floor))].sort((a, b2) => b2 - a).map((floor) => ({
        floor,
        control,
        wings: [...new Set(briefs.filter((r) => r.floor === floor).map((r) => r.wing))].sort().map((wing) => {
          const wingRooms = briefs.filter((r) => r.floor === floor && r.wing === wing).sort((x, y) => x.code.localeCompare(y.code));
          return { wing, rooms: wingRooms, unit: control === 'wing' ? wingUnit(list.find((r) => r.code === wingRooms[0].code)) : null };
        }),
      }));
      const units = floors.flatMap((f) => f.wings.map((w) => w.unit)).filter(Boolean);
      const open = alerts.filter((a) => !a.resolved && list.some((r) => r.id === a.roomId));
      return {
        building: { id: b.id, hours: { open: b.open, close: b.close } },
        now: NOW,
        estimateSource: occupancySource.value,
        control,
        kpis: {
          on: control === 'wing' ? units.filter((u) => u.ac === 'on').length : briefs.filter((r) => r.ac === 'on').length,
          total: control === 'wing' ? units.length : briefs.length,
          roomsCooled: briefs.filter((r) => r.ac === 'on').length,
          rooms: briefs.length,
          onEmpty: control === 'wing' ? units.filter((u) => u.offIn !== null).length : briefs.filter((r) => r.status.kind === 'emptyOn').length,
          alerts: open.length,
          savedToday: savings(list),
        },
        floors,
        alerts: open.slice(0, 5).map((a) => ({ ...a, roomCode: findRoom(a.roomId).code })),
      };
    }),

  getRoomDetail: (id) =>
    respond(async () => {
      const room = findRoom(id);
      const b = BUILDINGS[room.building];
      const next = nextLecture(room, NOW);
      const members = unitRooms(room, rooms);
      return {
        room: roomBrief(room),
        control: controlOf(room.building),
        unit: isWingBuilding(room.building) ? { ...wingUnit(room), codes: members.map((m) => m.code) } : null,
        now: NOW,
        hours: { open: b.open, close: b.close },
        source: room.ac === 'on' ? (room.override ? 'manual' : room.source) : null,
        onSince: room.ac === 'on' ? room.onSince || (currentLecture(room, NOW) ? toHHMM(toMin(currentLecture(room, NOW).start) - RULES.precoolMinutes) : null) : null,
        nextLecture: next ? { start: next.start, end: next.end } : null,
        override: room.override,
        series: (await modelSeries(room.id, NOW)) || occupancySeries(room),
        estimateSource: occupancySource.value,
        intervals: acIntervals(room).map((i) => ({ from: toHHMM(i.from), to: toHHMM(i.to), source: i.source, open: i.open })),
        log: commandLog(room),
      };
    }),

  setOverride: (id, { action, minutes, reason, by }) =>
    respond(() => {
      const room = findRoom(id);
      if (!['on', 'off'].includes(action)) throw new ApiError(422, 'invalid_action');
      if (!reason || !reason.trim()) throw new ApiError(422, 'reason_required');
      const close = toMin(BUILDINGS[room.building].close);
      const until = minutes ? toHHMM(Math.min(close, toMin(NOW) + minutes)) : toHHMM(close);
      const command = { id: nextId('c'), roomId: id, action, status: 'pending' };
      commands.set(command.id, command);
      setTimeout(() => {
        if (FAIL_COMMANDS) {
          command.status = 'failed';
          addLog(id, { at: NOW, action, reason: 'manual', status: 'failed', by, note: reason });
          return;
        }
        command.status = 'confirmed';
        // In a wing building the command goes to the wing's unit, so every room in the wing follows.
        for (const m of unitRooms(room, rooms)) {
          if (action === 'off' && m.onSince) m.past.push({ from: toMin(m.onSince), to: toMin(NOW), source: m.source === 'manual' ? 'manual' : 'student' });
          m.override = { action, until, reason: reason.trim(), by };
          m.ac = action;
          m.source = action === 'on' ? (m === room ? 'manual' : 'wing') : null;
          m.onSince = action === 'on' && m === room ? m.onSince || NOW : action === 'on' ? m.onSince : null;
          addLog(m.id, { at: NOW, action, reason: 'manual', status: 'confirmed', by, note: m === room ? reason.trim() : `${reason.trim()} · ${room.code}` });
        }
        alerts.unshift({ id: nextId('a'), type: 'manual_active', roomId: id, at: NOW, resolved: false });
      }, CONFIRM_DELAY_MS);
      return { command: { ...command } };
    }),

  clearOverride: (id, { by }) =>
    respond(() => {
      const room = findRoom(id);
      const members = unitRooms(room, rooms);
      // Back to automatic: each room's own need decides, and in a wing the wing is on if any room needs it.
      for (const m of members) {
        m.override = null;
        if (currentLecture(m, NOW)) { m.ac = 'on'; m.source = 'lecture'; }
        else if (m.estimated > 0) { m.ac = 'on'; m.source = 'student'; m.onSince = m.onSince || NOW; }
        else {
          if (m.onSince) m.past.push({ from: toMin(m.onSince), to: toMin(NOW), source: 'manual' });
          m.ac = 'off'; m.source = null; m.onSince = null;
        }
      }
      if (members.length > 1 && members.some((m) => m.ac === 'on')) {
        for (const m of members) if (m.ac === 'off') Object.assign(m, { ac: 'on', source: 'wing' });
      }
      alerts.forEach((a) => { if (a.type === 'manual_active' && members.some((m) => m.id === a.roomId)) a.resolved = true; });
      for (const m of members) addLog(m.id, { at: NOW, action: m.ac, reason: 'auto', status: 'confirmed', by });
      return { ok: true };
    }),

  getCommand: (cid) =>
    respond(() => {
      const c = commands.get(cid);
      if (!c) throw new ApiError(404, 'command_not_found');
      return { command: { ...c } };
    }),
};
