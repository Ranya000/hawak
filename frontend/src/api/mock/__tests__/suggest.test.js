import { describe, expect, it } from 'vitest';
import { seedRooms } from '../building.js';
import { suggestRooms } from '../suggest.js';
import { walkingDistance } from '../rooms.js';

const rooms = seedRooms();
const room = (id) => rooms.find((r) => r.id === id);
const ids = (list) => list.map((s) => s.room.id);

describe('walkingDistance', () => {
  it('is shorter inside the same wing than across wings or floors', () => {
    expect(walkingDistance('2A03', '2A05')).toBeLessThan(walkingDistance('2A03', '2B03'));
    expect(walkingDistance('2A03', '2A03'.replace('2', '1'))).toBeGreaterThan(walkingDistance('2A03', '2A04'));
  });
});

describe('suggestRooms', () => {
  it('offers only cooled rooms with space, those with people first, then nearest first', () => {
    const s = suggestRooms(room('6-2A03'), rooms, '09:35');
    expect(s.every((x) => x.kind === 'cooled')).toBe(true);
    // 2A04 is nearer but empty: sitting in 2A05 lets 2A04 turn off.
    expect(ids(s)[0]).toBe('6-2A05');
    expect(s.every((x) => x.room.estimated > 0)).toBe(true);
    expect(ids(s)).not.toContain('6-2A04');
  });

  it('never suggests rooms with a lecture now, a lecture soon (pre-cooling) or that are too full', () => {
    const s = ids(suggestRooms(room('6-2A03'), rooms, '09:35', { includeIdle: true }));
    expect(s).not.toContain('6-2A01'); // lecture now
    expect(s).not.toContain('6-2B04'); // pre-cooling for 09:40
    expect(s).not.toContain('6-2B07'); // 22 of 25
  });

  it('adds empty rooms that stay free after cooled ones when the student cannot stay', () => {
    const few = rooms.map((r) => (r.source === 'student' && r.id !== '6-2A05' ? { ...r, ac: 'off', estimated: 0 } : r));
    const s = suggestRooms(few.find((r) => r.id === '6-2A06'), few, '09:35', { includeIdle: true });
    expect(s[0]).toMatchObject({ kind: 'cooled' });
    expect(s.slice(1).every((x) => x.kind === 'idle')).toBe(true);
    expect(s).toHaveLength(3);
  });

  it('stays inside the same building and returns nothing when nothing is cooled', () => {
    const s = suggestRooms(room('7-2B03'), rooms, '09:35');
    expect(s.length).toBeGreaterThan(0);
    expect(s.every((x) => x.room.building === 7)).toBe(true);
    const allOff = rooms.filter((r) => r.building === 7).map((r) => ({ ...r, ac: 'off', source: null }));
    expect(suggestRooms(allOff.find((r) => r.code === '2B03'), allOff, '09:35')).toEqual([]);
  });

  it('in a wing building, suggests the empty rooms of an already cooled wing first', () => {
    const s = suggestRooms(room('7-2B03'), rooms, '09:35');
    // 2A is cooled for a lecture in 2A02; its other rooms are empty and cost nothing extra.
    expect(ids(s)[0].startsWith('7-2A')).toBe(true);
    expect(s[0].kind).toBe('cooled');
  });

  it('counts walking distance by how far apart the wings are', () => {
    expect(walkingDistance('2A01', '2D01')).toBeGreaterThan(walkingDistance('2A01', '2B01'));
  });
});
