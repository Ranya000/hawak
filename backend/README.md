# AI service

Tells the platform how many people are in each room, from Wi-Fi readings, using the model in `model/`.

- `hawak_ai/feed.py`: Wi-Fi readings, one row per room per 5 minutes. Simulated for the demo building; in the university this is the part that reads the Wi-Fi controller.
- `hawak_ai/estimator.py`: runs the two models: one counts people, one decides when a room is empty (cautious, so the AC is rarely turned off on anyone).
- `hawak_ai/app.py`: the HTTP API (see `docs/api.md`, "AI service").

Run from the repository root, after training the model (see the main README):
```bash
.venv/bin/uvicorn backend.hawak_ai.app:app --port 8000
.venv/bin/python -m pytest backend/tests
```
