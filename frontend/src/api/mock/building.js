// Simulated data for the prototype. No real university data lives in this repository.
// The demo building is shared with the AI service (backend/) so both describe the same rooms.
// Demo moment: Sunday 09:35. `estimated` and `devices` here are only the fallback used when
// the AI service is not running; when it is, the model's numbers replace them (see occupancy.js).
import demo from '../../../../shared/demo-building.json' with { type: 'json' };

export const BUILDINGS = Object.fromEntries(Object.entries(demo.buildings).map(([k, v]) => [Number(k), v]));
export const DEMO_NOW = demo.demoNow;

// When rooms that are on outside lectures were turned on, and by what.
export const ON_SINCE = demo.onSince;

// Rooms with something unusual going on at the demo moment.
export const SPECIAL = demo.special;

// What students chose when they scanned a code in an empty room, earlier today.
export const QR_DECISIONS = demo.qrDecisions || [];

export const SEED_ALERTS = [
  { id: 'seed-1', type: 'no_data', roomId: '6-2B06', at: '09:10' },
  { id: 'seed-2', type: 'student_report', roomId: '6-1A04', at: '09:25', report: 'notCooling' },
  { id: 'seed-3', type: 'manual_active', roomId: '6-1B04', at: '08:55' },
];

export const seedRooms = () =>
  Object.entries(demo.rooms).flatMap(([b, rows]) =>
    rows.map((r) => ({ id: `${b}-${r.code}`, building: Number(b), ...r, schedule: r.schedule.map((l) => ({ ...l })) })));
