# Hawak API contract

The backend (`server/`) serves this contract; the frontend's in-browser demo (`frontend/src/api/mock/`) follows it too, and the server runs those same modules. Set `VITE_API_URL` to use the server. Admin routes need `Authorization: Bearer <token>` from `POST /auth/login`. The server also has `GET /health`, `GET /network`, and, in the demo, `POST /demo/reset`.

Room ids are `<building>-<room code>`, e.g. `6-2A03`. Times are `HH:MM`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/rooms/:id` | Room state, lecture info and suggestions |
| POST | `/rooms/:id/ac/on` | Ask to turn the AC on; returns a pending command |
| GET | `/commands/:commandId` | `pending`, `confirmed` or `failed` |
| PUT | `/rooms/:id/timer` | `{ minutes, timerId? }`; adds a timer for this student (any student in a room whose AC is on), or changes theirs. Returns `{ timer: { id, minutes, endsAt } }` |
| DELETE | `/rooms/:id/timer/:timerId` | Remove this student's timer |
| POST | `/rooms/:id/ac/off` | `{ reason: "timer" \| "left", timerId }`; this student's timer ended or they left. Their timer is removed; the AC (or wing) turns off only if nobody else is counted and nothing is scheduled. Returns `{ ac, stays: null \| "others" \| "schedule" }` |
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
  // rules.timerWarnMinutes: the page reminds the student this long before the timer ends and offers more time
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

## Sign-in (maintenance dashboard)
Students never sign in. Every `/admin/*` call needs `Authorization: Bearer <token>`; without it → `401 signed_out`.
- `POST /auth/login` `{ username, password }` → `{ token, user: { username, role }, expiresAt }`. Sessions last 8 hours.
  Wrong username or password → `401 bad_credentials` with `triesLeft` (the answer never says which one was wrong). After 5 wrong tries → `429 locked` with `retryAfter` (seconds).
- `POST /auth/logout` → `{ ok }`.
- Roles: `supervisor` (everything) and `technician` (monitoring, manual control, alerts, reports; settings read-only). `PUT`/`DELETE /admin/settings` by a technician → `403 forbidden`.
- In the prototype the check runs in the browser against demo accounts (only password hashes are in the code), so it shows the flow but is not real protection. At the university the server checks the credentials, ideally through the university's own staff sign-in, and the browser never sees a hash.

## Admin: alerts, reports, settings
- `GET /admin/buildings/:b/alerts` → `{ counts: { open, resolved }, alerts: [{ id, type, roomId, roomCode, at, resolved, resolvedAt, resolvedBy, resolvedNote, detail }] }`. Open first, newest first. `detail` depends on `type`: `no_data` → `fallbackUntil`; `student_report` → `report`, `note`; `manual_active` → `action`, `until`, `reason`, `by`.
- `POST /admin/alerts/:id/resolve` `{ by, note? }` → `{ ok }`. `409 already_resolved`.
- `GET /admin/buildings/:b/report` → today from opening time to now: `totals` (`acMinutes`, `baselineMinutes`, `saved`, `qrRooms`), `hourly` (`hour`, `cooled`, `people`), `busiestHour`, `unused` (room codes with no AC and nobody seen), `rooms` (minutes by `lecture` / `student` (QR) / `manual`, `peak`, `lectures`).
- `GET /admin/settings` → `rules`, `energy`, `caution` (`cautious` | `balanced` | `saving`), `limits`, `levels` (saving and wrong turn-offs per caution level, from `GET /api/model`).
- `PUT /admin/settings` `{ rules?, energy?, caution? }` → `{ ok }`; a value outside `limits` → `422 invalid_setting:<field>`. `DELETE /admin/settings` restores the defaults.

## Counting students on mobile data
Wi-Fi only sees phones connected to the university network. Every student who scans the code can set their own timer. The server records, from the address the request came from, whether it came through the university network (`network: "campus"`) or not (`"mobile"`): only the network is checked, never the device (`backend/hawak_ai/presence.py`; the university's address ranges are configuration, `HAWAK_CAMPUS_NETWORKS`). A room's count is the Wi-Fi estimate plus its running timers from mobile data, so a student on the university Wi-Fi is not counted twice (`occupancy: { estimated, wifi, scans, mobileScans }`). The AC, or a wing, does not turn off automatically while any timer runs. `canJoin` is true when the AC is already on, so a student can be counted and set a timer. `GET /api/network` on the AI service answers `{ network }` for the caller.

The online demo has no server, so it assumes mobile data; add `?net=campus` to a room link to try the university network.

## Buildings controlled by wing
`buildings[id].control` is `room` (one AC unit per classroom, building 6) or `wing` (one central unit per wing, building 7: 2 floors × 4 wings × 4 rooms).
In a `wing` building the unit turns on when any of its rooms needs it (a lecture, pre-cooling, a student, manual control) and turns off only when every room has been empty for `emptyOffMinutes`. Rooms cooled only because their wing is on have `ac.source = "wing"`.
- `GET /rooms/:id` adds `control` and, for a wing building, `unit: { rooms, codes, people, reason: { kind, code } }`. Turning on a room turns on its whole wing.
- Suggestions rank cooled rooms whose AC stays on anyway (lecture, pre-cooling, manual, people in the room or wing) before cooled rooms that are on for nobody, then by walking distance.
- `GET /admin/buildings/:b` adds `control`; each wing has `unit: { ac, reason, rooms, occupied, people, offIn }`. Manual control and back-to-automatic apply to the whole wing.
- `GET /admin/buildings/:b/report` adds `choices`: what students chose when an empty room had nearby cooled rooms: `accepted`, `declined` (turned on their room, or their whole wing), `noOption`, the extra room-minutes and kWh caused by declines, and `declinedList`.

## AI service (occupancy)
Separate service in `backend/`. The platform asks it for the estimate of every room; it never sees names or device identities, only counts.

`GET /api/occupancy?at=09:35&building=6` (building optional, default all)
```json
{ "at": "09:35", "source": "model", "emptyThreshold": 0.04,
  "rooms": { "6-2A04": { "estimated": 0, "devices": 2, "pOccupied": 0.033, "empty": true, "emptyFor": 0, "noData": false } } }
```
- `estimated`: people, from the count model. Shown to students and admins.
- `empty`: the cautious "is anyone here?" decision. Only this drives the automatic turn-off.
- `emptyFor`: minutes the room has been seen as empty. At 10 or more, the AC turns off.
- `noData`: no Wi-Fi readings for the room; the fallback timer applies.
- Outside opening hours: `{ "closed": true, "rooms": {} }`.

`caution=cautious|balanced|saving` (default balanced) picks how sure the model must be before calling a room empty.

`GET /api/occupancy/{roomId}/series?until=09:35&step=15`: estimate and devices since opening, for the admin chart.
`GET /api/occupancy/day?building=6&until=09:35`: the same for every room of a building, for the reports page.
`GET /api/model`: model type, features and its test results. `GET /api/health`.

In the prototype the Wi-Fi readings are simulated from `shared/demo-building.json` (`backend/hawak_ai/feed.py`). In the university, that module is replaced by a reader of the Wi-Fi controller; the model and the API stay the same.

## Shared-server rules
- `POST /rooms/:id/ac/on` on a room that is already on confirms at once and changes nothing (the reason it is on, such as a lecture, stays).
- `PUT /rooms/:id/timer` refuses a new timer with `409 room_full` when the room already has as many timers as seats.
- Each phone remembers its own timer per room, so scanning again or reloading shows that timer instead of adding a second one.
