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
  it('offers only cooled rooms with space, nearest first, when the room is just empty', () => {
    const s = suggestRooms(room('6-2A03'), rooms, '09:35');
    expect(s.every((x) => x.kind === 'cooled')).toBe(true);
    expect(ids(s)).toEqual(['6-2A04', '6-2A05', '6-1A03']);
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
    expect(suggestRooms(room('7-1A02'), rooms, '09:35')).toEqual([]);
  });
});
