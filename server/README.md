# Hawak backend

The platform's API (`docs/api.md`), shared by every phone and the maintenance dashboard, so all of them see the same rooms. It also sends the ESP32 demo model ON or OFF over MQTT.

The rules (timers, wings, suggestions, reports, sign-in) are the same modules the browser demo runs, in `frontend/src/api/mock/`: one implementation, tested by `npm test` in `frontend/` and here.

- `index.js`: HTTP routes, sessions (kept on the server), CORS for the site, the AI's answers.
- `network.js`: whether a request came through the university network or mobile data (see "Counting students on mobile data" in `docs/api.md`).
- `devices.js`: MQTT for the ESP32: `hawak-demo/<room>/ac` gets `ON`/`OFF` (retained), the ESP32 answers on `hawak-demo/<room>/state`.

## Run
```bash
cd server && npm ci
PORT=8080 ALLOWED_ORIGINS=http://localhost:5173 DEMO_OVERRIDES=1 node index.js
npm test
```
Then run the site against it: `cd frontend && VITE_API_URL=http://localhost:8080 npm run dev`.

## Settings (environment variables)
| Name | What |
|---|---|
| `ALLOWED_ORIGINS` | Sites allowed to call the API, comma-separated |
| `HAWAK_CAMPUS_NETWORKS` | The university's address ranges (CIDR). Not stored in the repository |
| `TRUSTED_PROXIES` | Proxies in front of the server (Render: 1) |
| `AI_URL` | The AI service (`backend/hawak_ai`), which runs the model live. While it wakes up or is down, the model's saved answers for the demo day are used. `GET /health` says which (`ai.live`) |
| `MQTT_URL`, `MQTT_PREFIX`, `ESP32_ROOMS` | The ESP32 demo model |
| `DEMO_OVERRIDES` | Demo only: `POST /demo/reset` and the `X-Demo-Network` header (`?net=campus`) |

## Deploy on Render (free)
1. Sign in to render.com with GitHub, then New > Blueprint, pick this repository, Apply (`render.yaml`). It creates two free services: `hawak-api` (this server) and `hawak-ai` (the model).
2. When it is live, copy its URL (like `https://hawak-api.onrender.com`).
3. The site uses `https://hawak-api.onrender.com` (`.github/workflows/pages.yml`). For another address, set the repository variable `HAWAK_API_URL` (Settings > Secrets and variables > Actions > Variables) and re-run the Pages workflow.

The free service sleeps after 15 minutes without requests and takes up to a minute to wake; the site shows a note meanwhile. Open the site a couple of minutes before a presentation.

## Limits of this version
- State is kept in memory: it starts again from the demo moment when the service restarts or sleeps. A database is the next step.
- The demo clock stays at Sunday 09:35, like the browser demo. Time still passes for real on the server, so nothing stays on after a demo: a timer ends after its minutes, and a room a student turned on with nobody counted and no timer turns off after it has been empty 10 minutes (`sweep` in `index.js`).
- Wrong passwords lock sign-in for that address only (5 tries, 1 minute), so one person cannot lock the account for everyone.
- Sign-in uses the demo accounts; in the university it would use the university's accounts.
- The public MQTT broker is open to anyone who knows the topic; in the university a private broker with a password.
