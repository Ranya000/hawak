// Admin pages beyond monitoring: alerts, reports and settings.
import { BUILDINGS } from './building.js';
import { ENERGY, RULES } from './config.js';
import { modelDay, modelLevels, source as occupancySource } from './occupancy.js';
import { toMin, toHHMM } from './time.js';
import { acIntervals, occupancySeries, savings } from './admin.js';
import { CAUTION_LEVELS, DEFAULTS, LEVELS_FALLBACK, LIMITS, current, reset, save, validate } from './settings.js';
import { requireRole } from './auth.js';
import { NOW, rooms, alerts, ApiError, respond, findRoom, refreshOccupancy } from './state.js';

function buildingRooms(buildingId) {
  if (!BUILDINGS[buildingId]) throw new ApiError(404, 'building_not_found');
  return rooms.filter((r) => r.building === Number(buildingId));
}

// What maintenance needs to know about each alert, beyond its type.
function alertDetail(a, room) {
  if (a.type === 'no_data') return { fallbackUntil: room.fallbackUntil || null };
  if (a.type === 'student_report') return { report: a.report, note: a.note || null };
  if (a.type === 'manual_active') return room.override ? { action: room.override.action, until: room.override.until, reason: room.override.reason, by: room.override.by } : {};
  return {};
}

export const pagesApi = {
  getAlerts: (buildingId) =>
    respond(() => {
      const list = buildingRooms(buildingId);
      const mine = alerts.filter((a) => list.some((r) => r.id === a.roomId));
      return {
        now: NOW,
        counts: { open: mine.filter((a) => !a.resolved).length, resolved: mine.filter((a) => a.resolved).length },
        alerts: mine
          .map((a) => {
            const room = findRoom(a.roomId);
            return { id: a.id, type: a.type, roomId: a.roomId, roomCode: room.code, at: a.at, resolved: a.resolved,
              resolvedAt: a.resolvedAt || null, resolvedBy: a.resolvedBy || null, resolvedNote: a.resolvedNote || null,
              detail: alertDetail(a, room) };
          })
          .sort((x, y) => Number(x.resolved) - Number(y.resolved) || toMin(y.at) - toMin(x.at)),
      };
    }),

  resolveAlert: (alertId, { by, note }) =>
    respond(() => {
      const a = alerts.find((x) => x.id === alertId);
      if (!a) throw new ApiError(404, 'alert_not_found');
      if (a.resolved) throw new ApiError(409, 'already_resolved');
      Object.assign(a, { resolved: true, resolvedAt: NOW, resolvedBy: by || null, resolvedNote: note?.trim() || null });
      return { ok: true };
    }),

  getReport: (buildingId) =>
    respond(async () => {
      const list = buildingRooms(buildingId);
      const b = BUILDINGS[buildingId];
      const now = toMin(NOW);
      const open = toMin(b.open);
      const day = await modelDay(buildingId, NOW);
      const perRoom = list.map((room) => {
        const ints = acIntervals(room);
        const by = { lecture: 0, student: 0, manual: 0 };
        for (const i of ints) by[i.source === 'lecture' || i.source === 'precool' ? 'lecture' : i.source === 'manual' ? 'manual' : 'student'] += i.to - i.from;
        const series = (day && day[room.id]) || occupancySeries(room);
        const counts = series.map((p) => p.estimated).filter((n) => n !== null);
        return { room, ints, series, row: {
          id: room.id, code: room.code, capacity: room.capacity,
          acMinutes: by.lecture + by.student + by.manual, lectureMinutes: by.lecture, studentMinutes: by.student, manualMinutes: by.manual,
          peak: counts.length ? Math.max(...counts) : null, lectures: room.schedule.filter((l) => toMin(l.start) < now).length,
          noData: room.noData,
        } };
      });

      const hourly = [];
      for (let h = Math.floor(open / 60); h * 60 <= now; h++) {
        const at = Math.min(h * 60 + 30, now);
        const point = toHHMM(Math.min(h * 60, now));
        hourly.push({
          hour: toHHMM(h * 60),
          cooled: perRoom.filter((x) => x.ints.some((i) => i.from <= at && at < Math.max(i.to, i.open ? now + 1 : i.to))).length,
          people: perRoom.reduce((s, x) => s + ((x.series.find((p) => p.t === point) || {}).estimated || 0), 0),
        });
      }

      const rows = perRoom.map((x) => x.row);
      const acMinutes = rows.reduce((s, r) => s + r.acMinutes, 0);
      const busiest = hourly.reduce((m, h) => (h.people > (m?.people ?? -1) ? h : m), null);
      return {
        now: NOW,
        period: { from: b.open, to: NOW },
        estimateSource: occupancySource.value,
        totals: {
          rooms: rows.length,
          acMinutes,
          baselineMinutes: rows.length * Math.max(0, now - toMin(ENERGY.baselineFrom)),
          saved: savings(list),
          qrRooms: rows.filter((r) => r.studentMinutes > 0).length,
        },
        busiestHour: busiest && busiest.people > 0 ? busiest.hour : null,
        unused: rows.filter((r) => r.acMinutes === 0 && !r.peak).map((r) => r.code),
        hourly,
        rooms: rows.sort((x, y) => y.acMinutes - x.acMinutes || x.code.localeCompare(y.code)),
      };
    }),

  getSettings: () =>
    respond(async () => ({
      rules: { ...RULES }, energy: { ...ENERGY }, caution: current.caution,
      defaults: DEFAULTS, limits: LIMITS, levels: (await modelLevels()) || LEVELS_FALLBACK,
      estimateSource: occupancySource.value, cautionLevels: CAUTION_LEVELS,
    })),

  saveSettings: (next) =>
    respond(async () => {
      requireRole('supervisor');
      const bad = validate(next);
      if (bad) throw new ApiError(422, `invalid_setting:${bad}`);
      const cautionChanged = next.caution && next.caution !== current.caution;
      save(next);
      if (cautionChanged) await refreshOccupancy();
      return { ok: true };
    }),

  resetSettings: () =>
    respond(async () => {
      requireRole('supervisor');
      reset();
      await refreshOccupancy();
      return { ok: true };
    }),
};
