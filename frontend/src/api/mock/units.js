// How a building's AC is controlled. In a "room" building every classroom has its own unit.
// In a "wing" building one central unit cools a whole wing (all rooms with the same floor and
// wing letter), so it turns on when any of its rooms needs it and off only when all are empty.
import { BUILDINGS } from './building.js';

export const controlOf = (buildingId) => BUILDINGS[buildingId]?.control || 'room';
export const isWingBuilding = (buildingId) => controlOf(buildingId) === 'wing';
const wingOf = (room) => room.code.slice(0, 2); // "2A" in 2A03

export const unitKey = (room) => (isWingBuilding(room.building) ? `${room.building}-${wingOf(room)}` : room.id);

export function unitRooms(room, rooms) {
  if (!isWingBuilding(room.building)) return [room];
  return rooms.filter((r) => r.building === room.building && wingOf(r) === wingOf(room));
}

// Why a unit is on, from the room that needs it most: a lecture, pre-cooling, manual control, then a student.
const PRIORITY = ['manual', 'lecture', 'precool', 'student'];
export function unitReason(members, currentLecture, now) {
  for (const kind of PRIORITY) {
    const r = members.find((m) => (kind === 'lecture' ? currentLecture(m, now) : kind === 'manual' ? m.override?.action === 'on' : m.source === kind));
    if (r) return { kind, roomId: r.id, code: r.code };
  }
  return null;
}
