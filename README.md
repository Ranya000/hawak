# هَواك · Hawak

التكييف على هواك، وقت الحاجة فقط.

A platform that turns classroom AC on only when it is needed: before lectures, or when a student scans the QR code on the door. It points students to nearby rooms that are already cooled, and an AI model estimates how many people are in each room from Wi-Fi devices so the AC turns off once a room is empty.

## Structure
- `frontend/`: student pages and admin dashboard (React + Vite), Arabic and English
- `server/`: the backend: the API every phone and the dashboard share, and the ESP32 link
- `backend/`: AI service: runs the occupancy model on Wi-Fi readings and tells the platform how many people are in each room
- `simulator/`, `model/`: simulated Wi-Fi data and the occupancy model ([results](model/README.md))
- `esp32/`: the demo model: an ESP32 with a fan and a light that stand for room 2A02's AC (code and wiring)
- `shared/demo-building.json`: the demo building, used by both the platform and the AI service
- `docs/api.md`: API contract between the frontend and the backend

## Backend
The API server is in `server/` (Node): every phone and the dashboard share the same rooms, and it drives the ESP32 demo model over MQTT. It runs the same rules as the browser demo. It deploys to Render for free (`render.yaml`); see `server/README.md`. The online site uses it at https://hawak-api.onrender.com.

## Online version
Every push to `main` publishes the platform to GitHub Pages (`.github/workflows/pages.yml`): https://ranya000.github.io/hawak/
Pages has no server, so the AI service runs on Render (`hawak-ai` in `render.yaml`) and the backend asks it live. The model's answers for the demo moment (09:35) were saved from the trained model into `frontend/public/ai/` by `python -m backend.hawak_ai.export_static`; the backend uses them while the AI service wakes up, and the site uses them when it runs without a backend; run it again after retraining. Other times (`?now=`) use the built-in fallback numbers.
The online build also sets `VITE_DEMO=1`, which puts the demo stories (the rooms on the QR signs) on the home page.

## Maintenance sign-in
The dashboard (`/admin`) asks for a username and password; students never sign in. Two demo accounts: `supervisor` (can change settings) and `tech` (AC technician, settings read-only). The online demo (built with `VITE_DEMO_LOGIN=1`) shows both accounts on the sign-in page with the password filled in, so a presentation is quick; these accounts protect nothing real. Without that setting the page shows empty fields.

## Run everything
```bash
python3 -m venv .venv && .venv/bin/pip install -r backend/requirements.txt
.venv/bin/python simulator/simulate.py          # simulated Wi-Fi data (data/, not in git)
.venv/bin/python model/train.py                 # trains the model (model/artifacts/, not in git)
.venv/bin/uvicorn backend.hawak_ai.app:app --port 8000   # AI service

cd frontend && npm install && npm run dev       # http://localhost:5173/r/6-2A03
```
With the AI service running, room counts come from the model and the admin page says "العدد من نموذج الذكاء الاصطناعي". Without it, the platform still runs on built-in numbers.

Tests: `cd frontend && npm test`, and `.venv/bin/python -m pytest backend/tests`.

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
