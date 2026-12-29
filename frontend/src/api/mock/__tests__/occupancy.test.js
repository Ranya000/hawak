import { describe, expect, it } from 'vitest';
import { applyOccupancy } from '../occupancy.js';

const room = (over) => ({ id: '6-2A04', code: '2A04', capacity: 30, ac: 'on', source: 'student', estimated: 3,
  devices: 5, schedule: [], onSince: '08:20', emptyFor: 0, noData: false, override: null, past: [], ...over });

describe('applyOccupancy', () => {
  it('takes the model estimate', () => {
    const r = room();
    applyOccupancy([r], { rooms: { '6-2A04': { estimated: 6, devices: 11, empty: false, emptyFor: 0, noData: false } } }, '09:35', () => {});
    expect([r.estimated, r.devices, r.ac]).toEqual([6, 11, 'on']);
  });

  it('turns the AC off when the model has seen the room empty for 10 minutes', () => {
    const r = room();
    const log = [];
    applyOccupancy([r], { rooms: { '6-2A04': { estimated: 0, devices: 1, empty: true, emptyFor: 15, noData: false } } }, '09:35', (id, e) => log.push(e));
    expect(r.ac).toBe('off');
    expect(r.past).toEqual([{ from: 500, to: 570, source: 'student' }]);
    expect(log).toEqual([{ at: '09:30', action: 'off', reason: 'empty', status: 'confirmed' }]);
  });

  it('keeps the AC on during a lecture and keeps a room with no Wi-Fi data as it is', () => {
    const lec = room({ schedule: [{ start: '09:00', end: '10:40' }] });
    const none = room({ id: '6-2B06', code: '2B06' });
    applyOccupancy([lec, none], { rooms: {
      '6-2A04': { estimated: 0, devices: 1, empty: true, emptyFor: 20, noData: false },
      '6-2B06': { estimated: null, devices: null, empty: false, emptyFor: 0, noData: true },
    } }, '09:35', () => {});
    expect(lec.ac).toBe('on');
    expect([none.noData, none.estimated]).toEqual([true, 3]);
  });
});

describe('saved model answers for hosting without a server', async () => {
  const { staticPath } = await import('../occupancy.js');
  it('maps each AI call to a saved file, only for the demo moment', () => {
    expect(staticPath('/occupancy?at=09:35&caution=saving')).toBe('occupancy-saving.json');
    expect(staticPath('/occupancy?at=11:00&caution=saving')).toBeNull();
    expect(staticPath('/occupancy/day?building=7&until=09:35&caution=balanced')).toBe('day-7-balanced.json');
    expect(staticPath('/occupancy/6-2A04/series?until=09:35&caution=cautious')).toEqual({ file: 'day-6-cautious.json', room: '6-2A04' });
    expect(staticPath('/model')).toBe('model.json');
  });
});
