import '../../../test/storage.js';
import { describe, expect, it } from 'vitest';
import { mockApi } from '../server.js';
import { rooms } from '../state.js';
import { currentLecture } from '../schedule.js';
import { NOW } from '../state.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const emptyOff = (b) => rooms.find((r) => r.building === b && r.ac === 'off' && r.estimated === 0 && !currentLecture(r, NOW));

async function startAlone(room) {
  await mockApi.turnOn(room.id);
  await wait(2500);
  return mockApi.getRoom(room.id);
}

describe('student timer: reminder, more time, turn-off', () => {
  it('tells the page when to remind the student', async () => {
    const v = await mockApi.getRoom(emptyOff(6).id);
    expect(v.rules.timerWarnMinutes).toBe(5);
  });

  it('adds time, then turns the room off when the timer ends', async () => {
    const room = emptyOff(6);
    const v = await startAlone(room);
    expect(v.ac.state).toBe('on');
    const { timer } = await mockApi.setTimer(room.id, 30);
    const longer = await mockApi.setTimer(room.id, timer.minutes + 30);
    expect(longer.timer.minutes).toBe(60);
    const res = await mockApi.turnOff(room.id, 'timer');
    expect(res.ac.state).toBe('off');
    const after = await mockApi.getRoom(room.id);
    expect(after.timer).toBe(null);
    expect(after.ac.state).toBe('off');
  });

  it('turns off a whole wing when the student who started it leaves', async () => {
    const room = rooms.find((r) => r.id === '7-1D02');
    await startAlone(room);
    expect(rooms.filter((r) => r.building === 7 && r.code.startsWith('1D')).every((r) => r.ac === 'on')).toBe(true);
    const res = await mockApi.turnOff(room.id, 'left');
    expect(res.ac.state).toBe('off');
    expect(rooms.filter((r) => r.building === 7 && r.code.startsWith('1D')).every((r) => r.ac === 'off')).toBe(true);
  });

  it('only lets a student turn off a room a student turned on', async () => {
    await expect(mockApi.turnOff('7-2A02', 'left')).rejects.toMatchObject({ status: 409 });
  });
});
