// Simulated data for the prototype. No real university data lives in this repository.
// Demo moment: Sunday 09:35. "estimated" is what the AI model would report from Wi-Fi devices.

const L = (start, end) => ({ start, end });

// [code, capacity, ac, source, estimated, devices, schedule]
const B6 = [
  ['2A01', 40, 'on', 'lecture', 31, 52, [L('08:00', '09:50'), L('11:00', '12:40')]],
  ['2A02', 30, 'off', null, 0, 1, [L('13:00', '14:40')]],
  ['2A03', 35, 'off', null, 0, 1, [L('11:00', '12:40')]],
  ['2A04', 30, 'on', 'student', 0, 1, [L('14:00', '15:40')]],
  ['2A05', 30, 'on', 'student', 4, 7, [L('12:00', '13:40')]],
  ['2A06', 35, 'off', null, 0, 2, [L('10:00', '11:40')]],
  ['2A07', 25, 'off', null, 0, 0, [L('12:00', '13:40')]],
  ['2A08', 40, 'on', 'lecture', 22, 35, [L('09:00', '10:40')]],
  ['2B01', 25, 'on', 'student', 2, 4, [L('13:00', '14:40')]],
  ['2B02', 30, 'off', null, 0, 0, []],
  ['2B03', 45, 'on', 'lecture', 38, 61, [L('09:00', '10:40')]],
  ['2B04', 30, 'on', 'precool', 3, 5, [L('09:40', '11:20')]],
  ['2B05', 30, 'on', 'lecture', 18, 27, [L('08:30', '10:10')]],
  ['2B06', 25, 'on', 'student', 0, 0, [L('15:00', '16:40')]],
  ['2B07', 25, 'on', 'student', 22, 34, []],
  ['2B08', 40, 'off', null, 0, 1, [L('12:00', '13:40')]],
  ['1A01', 40, 'on', 'lecture', 27, 44, [L('09:00', '10:40')]],
  ['1A02', 30, 'off', null, 0, 0, [L('11:00', '12:40')]],
  ['1A03', 35, 'on', 'student', 6, 10, []],
  ['1A04', 45, 'on', 'lecture', 40, 66, [L('08:00', '10:30')]],
  ['1A05', 30, 'off', null, 0, 1, []],
  ['1A06', 25, 'on', 'lecture', 12, 19, [L('09:30', '11:10')]],
  ['1A07', 30, 'off', null, 0, 0, [L('10:30', '12:10')]],
  ['1A08', 30, 'off', null, 0, 0, []],
  ['1B01', 30, 'off', null, 0, 0, [L('13:00', '14:40')]],
  ['1B02', 35, 'on', 'lecture', 29, 47, [L('09:00', '10:40')]],
  ['1B03', 30, 'off', null, 0, 1, []],
  ['1B04', 40, 'on', 'manual', 15, 20, [L('10:00', '12:00')]],
  ['1B05', 25, 'off', null, 0, 0, [L('14:00', '15:40')]],
  ['1B06', 40, 'on', 'lecture', 33, 50, [L('08:30', '10:10')]],
  ['1B07', 30, 'off', null, 0, 0, []],
  ['1B08', 30, 'off', null, 0, 0, [L('12:00', '13:40')]],
];

// A small building where nothing is cooled right now.
const B7 = [
  ['1A01', 30, 'off', null, 0, 0, [L('12:00', '13:40')]],
  ['1A02', 30, 'off', null, 0, 1, [L('13:00', '14:40')]],
  ['1A03', 25, 'off', null, 0, 0, []],
  ['1A04', 25, 'off', null, 0, 0, [L('11:30', '13:10')]],
];

const toRooms = (building, rows) =>
  rows.map(([code, capacity, ac, source, estimated, devices, schedule]) => ({
    id: `${building}-${code}`,
    building,
    code,
    capacity,
    ac,
    source,
    estimated,
    devices,
    schedule,
  }));

export const BUILDINGS = {
  6: { id: 6, open: '07:00', close: '21:00' },
  7: { id: 7, open: '07:00', close: '21:00' },
};

export const DEMO_NOW = '09:35';

// When rooms that are on outside lectures were turned on, and by what.
export const ON_SINCE = {
  '6-2A04': '08:20', '6-2A05': '08:45', '6-2B01': '09:12', '6-2B06': '09:05',
  '6-2B07': '08:30', '6-1A03': '09:00', '6-1B04': '08:55',
};

// Rooms with something unusual going on at the demo moment.
export const SPECIAL = {
  '6-2A04': { emptyFor: 7 },                                // on, empty: turns off in 3 minutes
  '6-2B06': { noData: true, fallbackUntil: '11:05' },        // Wi-Fi data missing: running on the fallback timer
  '6-1B04': { override: { action: 'on', until: '12:00', reason: 'اختبار نهائي', by: 'م. الصيانة' } },
};

export const SEED_ALERTS = [
  { id: 'seed-1', type: 'no_data', roomId: '6-2B06', at: '09:10' },
  { id: 'seed-2', type: 'student_report', roomId: '6-1A04', at: '09:25', report: 'notCooling' },
  { id: 'seed-3', type: 'manual_active', roomId: '6-1B04', at: '08:55' },
];

export const seedRooms = () => [...toRooms(6, B6), ...toRooms(7, B7)];
