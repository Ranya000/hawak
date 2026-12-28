# هَواك · Hawak

التكييف على هواك، وقت الحاجة فقط.

A platform that turns classroom AC on only when it is needed: before lectures, or when a student scans the QR code on the door. It points students to nearby rooms that are already cooled, and an AI model estimates how many people are in each room from Wi-Fi devices so the AC turns off once a room is empty.

## Structure
- `frontend/`: student pages and admin dashboard (React + Vite), Arabic and English
- `docs/api.md`: API contract between the frontend and the backend

## Run the frontend
```bash
cd frontend
npm install
npm run dev     # http://localhost:5173/r/6-2A03
npm test
```

Demo rooms (simulated data, demo time 09:35):
- `/r/6-2A03` empty room, cooled rooms nearby
- `/r/6-2A06` lecture soon
- `/r/6-2A05` AC already on
- `/r/6-2A01` lecture in progress
- `/r/7-1A02` empty, nothing cooled nearby
- add `?now=22:00` for building closed, `?fail=1` for a failed command, `?offline=1` for no connection

Admin dashboard (demo account, no login yet):
- `/admin?b=6` monitoring; click a room for details and manual control

All data in this repository is simulated. No real university data.
