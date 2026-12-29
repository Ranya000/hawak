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
import { source as occupancySource, modelSeries } from './occupancy.js';

const STEP = 15;

// Small deterministic noise so charts look realistic but stay the same on every load.
function noise(seed, i) {
  let h = 2166136261;
  for (const c of `${seed}:${i}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

// Intervals when the AC was on today, with why it went on and off.
export function acIntervals(room) {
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
  const looksEmpty = room.modelEmpty ?? room.estimated === 0;
  if (room.ac === 'on' && looksEmpty && !lec && room.source !== 'precool') {
    return { tone: 'warn', kind: 'emptyOn', offIn: Math.max(0, RULES.emptyOffMinutes - room.emptyFor) };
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
      const floors = [...new Set(briefs.map((r) => r.floor))].sort((a, b2) => b2 - a).map((floor) => ({
        floor,
        control: 'room',
        wings: [...new Set(briefs.filter((r) => r.floor === floor).map((r) => r.wing))].sort().map((wing) => ({
          wing,
          rooms: briefs.filter((r) => r.floor === floor && r.wing === wing).sort((x, y) => x.code.localeCompare(y.code)),
        })),
      }));
      const open = alerts.filter((a) => !a.resolved && list.some((r) => r.id === a.roomId));
      return {
        building: { id: b.id, hours: { open: b.open, close: b.close } },
        now: NOW,
        estimateSource: occupancySource.value,
        kpis: {
          on: briefs.filter((r) => r.ac === 'on').length,
          total: briefs.length,
          onEmpty: briefs.filter((r) => r.status.kind === 'emptyOn').length,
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
      return {
        room: roomBrief(room),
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
        room.override = { action, until, reason: reason.trim(), by };
        if (action === 'off' && room.onSince) room.past.push({ from: toMin(room.onSince), to: toMin(NOW), source: room.source === 'manual' ? 'manual' : 'student' });
        room.ac = action;
        room.source = action === 'on' ? 'manual' : null;
        room.onSince = action === 'on' ? room.onSince || NOW : null;
        addLog(id, { at: NOW, action, reason: 'manual', status: 'confirmed', by, note: reason.trim() });
        alerts.unshift({ id: nextId('a'), type: 'manual_active', roomId: id, at: NOW, resolved: false });
      }, CONFIRM_DELAY_MS);
      return { command: { ...command } };
    }),

  clearOverride: (id, { by }) =>
    respond(() => {
      const room = findRoom(id);
      room.override = null;
      const lec = currentLecture(room, NOW);
      if (lec) { room.ac = 'on'; room.source = 'lecture'; }
      else if (room.estimated > 0) { room.ac = 'on'; room.source = 'student'; }
      else {
        if (room.onSince) room.past.push({ from: toMin(room.onSince), to: toMin(NOW), source: 'manual' });
        room.ac = 'off'; room.source = null; room.onSince = null;
      }
      alerts.forEach((a) => { if (a.type === 'manual_active' && a.roomId === id) a.resolved = true; });
      addLog(id, { at: NOW, action: room.ac, reason: 'auto', status: 'confirmed', by });
      return { ok: true };
    }),

  getCommand: (cid) =>
    respond(() => {
      const c = commands.get(cid);
      if (!c) throw new ApiError(404, 'command_not_found');
      return { command: { ...c } };
    }),
};
