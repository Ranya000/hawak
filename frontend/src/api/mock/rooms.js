// Room codes look like 2A03: floor 2, wing A, room 03.
const ROOM_SPACING_M = 6;   // between neighbouring doors
const WING_GAP_M = 30;      // walking from one wing to the next
const FLOOR_PENALTY_M = 30; // using the stairs

export function parseRoomCode(code) {
  const m = /^(\d)([A-Z])(\d{2})$/.exec(code);
  if (!m) return null;
  return { floor: Number(m[1]), wing: m[2], index: Number(m[3]) };
}

// Approximate walking distance in metres, rounded to 5 m.
// Real routes need the university's floor plans; this is enough to rank nearby rooms.
export function walkingDistance(fromCode, toCode) {
  const a = parseRoomCode(fromCode);
  const b = parseRoomCode(toCode);
  let d = Math.abs(a.index - b.index) * ROOM_SPACING_M;
  d += Math.abs(a.wing.charCodeAt(0) - b.wing.charCodeAt(0)) * WING_GAP_M;
  d += Math.abs(a.floor - b.floor) * FLOOR_PENALTY_M;
  return Math.max(5, Math.round(d / 5) * 5);
}
