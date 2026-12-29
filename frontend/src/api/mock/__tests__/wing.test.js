import '../../../test/storage.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { applyOccupancy } from '../occupancy.js';
import { mockApi } from '../server.js';
import { adminApi } from '../admin.js';
import { pagesApi } from '../admin-pages.js';
import { authApi } from '../auth.js';
import { rooms } from '../state.js';

const wing = (code) => rooms.filter((r) => r.building === 7 && r.code.startsWith(code));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('Building 7: one AC unit per wing', () => {
  beforeAll(() => authApi.login({ username: 'supervisor', password: 'Hawak@2026' }));

  it('keeps every room of a wing in the same state', () => {
    for (const w of ['1A', '1B', '1C', '1D', '2A', '2B', '2C', '2D']) {
      expect(new Set(wing(w).map((r) => r.ac)).size).toBe(1);
    }
    expect(wing('2A').find((r) => r.code === '2A01').source).toBe('wing');
  });

  it('tells the student that turning on cools the whole wing, and suggests a cooled wing first', async () => {
    const v = await mockApi.getRoom('7-2B03');
    expect(v.control).toBe('wing');
    expect(v.unit.rooms).toBe(4);
    expect(v.suggestions[0].code.startsWith('2A')).toBe(true);
  });

  it('turns on the whole wing and counts it as a decline', async () => {
    const before = (await pagesApi.getReport(7)).choices.declined;
    await mockApi.turnOn('7-2B03');
    await wait(1800);
    expect(wing('2B').every((r) => r.ac === 'on')).toBe(true);
    expect(wing('2B').filter((r) => r.source === 'student').map((r) => r.code)).toEqual(['2B03']);
    const report = (await pagesApi.getReport(7)).choices;
    expect(report.declined).toBe(before + 1);
    expect(report.declinedList.find((d) => d.code === '2B03').roomsCooled).toBe(4);
  }, 10000);

  it('turns a wing off only when all its rooms are empty', () => {
    const now = '09:35';
    const data = (empty) => ({ rooms: Object.fromEntries(wing('1B').map((r) => [r.id, { estimated: empty[r.code] ? 0 : 3, devices: 2, empty: !!empty[r.code], emptyFor: 15, noData: false }])) });
    applyOccupancy(rooms, data({ '1B01': true, '1B02': true, '1B03': true }), now, () => {});
    expect(wing('1B').every((r) => r.ac === 'on')).toBe(true); // 1B04 still has people
    applyOccupancy(rooms, data({ '1B01': true, '1B02': true, '1B03': true, '1B04': true }), now, () => {});
    expect(wing('1B').every((r) => r.ac === 'off')).toBe(true);
  });

  it('shows wings as units in the monitor', async () => {
    const b = await adminApi.getBuilding(7);
    expect(b.control).toBe('wing');
    expect(b.kpis.total).toBe(8);
    const w2a = b.floors.find((f) => f.floor === 2).wings.find((w) => w.wing === 'A');
    expect(w2a.unit).toMatchObject({ ac: 'on', reason: { kind: 'lecture', code: '2A02' }, rooms: 4 });
  });

  it('applies manual control to the whole wing', async () => {
    await adminApi.setOverride('7-1C02', { action: 'on', minutes: 30, reason: 'تجربة', by: 'test' });
    await wait(1800);
    expect(wing('1C').every((r) => r.ac === 'on' && r.override)).toBe(true);
    await adminApi.clearOverride('7-1C02', { by: 'test' });
    expect(wing('1C').every((r) => r.ac === 'off' && !r.override)).toBe(true);
  }, 10000);
});
