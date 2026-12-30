import '../../../test/storage.js';
import { describe, expect, it } from 'vitest';
import { mockApi } from '../server.js';
import { rooms, NOW } from '../state.js';
import { currentLecture } from '../schedule.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const emptyOff = (b, skip = []) => rooms.find((r) => r.building === b && r.ac === 'off' && r.estimated === 0 && !currentLecture(r, NOW) && !skip.includes(r.id));
const wingOf = (code) => rooms.filter((r) => r.building === 7 && r.code.startsWith(code));

async function start(room) {
  await mockApi.turnOn(room.id);
  await wait(2500);
}

describe('timers: one per student, reminder, turn-off', () => {
  it('tells the page when to remind the student', async () => {
    const v = await mockApi.getRoom(emptyOff(6).id);
    expect(v.rules.timerWarnMinutes).toBe(5);
  });

  it('adds time to the same timer, then turns the room off when it ends', async () => {
    const room = emptyOff(6);
    await start(room);
    const { timer } = await mockApi.setTimer(room.id, 30);
    const longer = await mockApi.setTimer(room.id, timer.minutes + 30, timer.id);
    expect(longer.timer).toMatchObject({ id: timer.id, minutes: 60 });
    expect((await mockApi.getRoom(room.id)).timers.count).toBe(1);
    const res = await mockApi.turnOff(room.id, 'timer', timer.id);
    expect(res).toMatchObject({ ac: { state: 'off' }, stays: null });
  });

  it('counts students on mobile data by their timers, and stays on until the last one ends', async () => {
    const room = emptyOff(6, [emptyOff(6).id]);
    await start(room);
    const a = (await mockApi.setTimer(room.id, 30)).timer;
    const b = (await mockApi.setTimer(room.id, 60)).timer; // a second student scans the code
    const v = await mockApi.getRoom(room.id);
    expect(v.occupancy).toMatchObject({ scans: 2, estimated: 2 });
    expect(v.canJoin).toBe(true);
    const first = await mockApi.turnOff(room.id, 'timer', a.id);
    expect(first).toMatchObject({ ac: { state: 'on' }, stays: 'others' });
    const last = await mockApi.turnOff(room.id, 'left', b.id);
    expect(last.ac.state).toBe('off');
  });

  it('keeps a wing on while a timer runs in any of its rooms', async () => {
    const starter = rooms.find((r) => r.id === '7-1D02');
    await start(starter);
    const mine = (await mockApi.setTimer('7-1D02', 30)).timer;
    const other = (await mockApi.setTimer('7-1D04', 60)).timer; // someone in another room of the wing
    expect((await mockApi.turnOff('7-1D02', 'left', mine.id)).stays).toBe('others');
    expect(wingOf('1D').every((r) => r.ac === 'on')).toBe(true);
    expect((await mockApi.turnOff('7-1D04', 'timer', other.id)).ac.state).toBe('off');
    expect(wingOf('1D').every((r) => r.ac === 'off')).toBe(true);
  });

  it('does not turn off for a student who has no timer and did not turn it on', async () => {
    await expect(mockApi.turnOff('7-2A02', 'left')).rejects.toMatchObject({ status: 409 });
  });
});
