# Hawak API contract

The frontend's in-browser mock (`frontend/src/api/mock/server.js`) follows this contract, so the real backend can replace it without changing the UI. Set `VITE_API_URL` to switch.

Room ids are `<building>-<room code>`, e.g. `6-2A03`. Times are `HH:MM`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/rooms/:id` | Room state, lecture info and suggestions |
| POST | `/rooms/:id/ac/on` | Ask to turn the AC on; returns a pending command |
| GET | `/commands/:commandId` | `pending`, `confirmed` or `failed` |
| PUT | `/rooms/:id/timer` | `{ minutes }`; only when the student is alone |
| DELETE | `/rooms/:id/timer` | Remove the timer |
| POST | `/rooms/:id/redirect` | `{ to }`; a student went to a suggested room (for reports) |
| POST | `/rooms/:id/reports` | `{ type, note }`; problem report |

`GET /rooms/:id` returns:

```json
{
  "room": { "id": "6-2A03", "code": "2A03", "building": 6, "floor": 2, "wing": "A", "capacity": 35 },
  "now": "09:35",
  "building": { "open": true, "hours": { "open": "07:00", "close": "21:00" } },
  "ac": { "state": "off", "source": null },
  "occupancy": { "estimated": 0 },
  "lecture": { "current": null, "next": { "start": "11:00", "end": "12:40", "minutesUntil": 85 }, "soon": false, "precoolAt": "10:50" },
  "suggestions": [
    { "id": "6-2A04", "code": "2A04", "floor": 2, "wing": "A", "distanceM": 5, "kind": "cooled", "estimated": 0, "capacity": 30 }
  ],
  "canTurnOn": true,
  "timer": null,
  "rules": { "emptyOffMinutes": 10, "minTimerMinutes": 10 }
}
```

Errors: `{ "code": "room_not_found" | "building_closed" | "lecture_in_progress" | "invalid_minutes" | "not_alone" }` with HTTP 404, 409 or 422.

## Suggestion rules
1. Same building, no lecture in the room right now.
2. Cooled rooms first: AC on, no lecture within 30 min, under 80% full.
3. Empty rooms free for at least 60 min are added only when the student cannot stay (lecture now or soon).
4. Nearest first (6 m per door, +30 m to the other wing, +30 m per floor), top 3.

## Admin

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/buildings/:b` | KPIs, floors, wings and room tiles, open alerts |
| GET | `/admin/rooms/:id` | Status, people/devices series, AC intervals today, command log |
| PUT | `/admin/rooms/:id/override` | `{ action: "on"|"off", minutes|null, reason, by }`; returns a pending command |
| DELETE | `/admin/rooms/:id/override` | Back to automatic control |

Tile `status.kind`: `lecture`, `student`, `precool`, `manual`, `off`, `manualOff`, `emptyOn` (on in an empty room, `offIn` minutes), `noData` (no Wi-Fi data, fallback timer), `failed`.

The savings figure is an estimate: cooled room-minutes compared with cooling every room from opening time, at an assumed load per room and tariff (`frontend/src/api/mock/config.js`). Replace with metered data when available.
