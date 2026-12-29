"""Save the AI service's answers for the demo moment as files, for hosting without a server (GitHub Pages).

The numbers are the model's own predictions, computed here once instead of on each request.
Run from the repository root after training:  python -m backend.hawak_ai.export_static
"""
from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from backend.hawak_ai.app import CAUTION, app
from backend.hawak_ai.feed import load_demo

OUT = Path(__file__).resolve().parents[2] / "frontend" / "public" / "ai"


def main() -> None:
    client = TestClient(app)
    demo = load_demo()
    now = demo["demoNow"]
    OUT.mkdir(parents=True, exist_ok=True)

    def save(name: str, path: str) -> None:
        res = client.get(path)
        res.raise_for_status()
        (OUT / name).write_text(json.dumps(res.json(), ensure_ascii=False, separators=(",", ":")))

    save("model.json", "/api/model")
    save("health.json", "/api/health")
    for caution in CAUTION:
        save(f"occupancy-{caution}.json", f"/api/occupancy?at={now}&caution={caution}")
        for b in demo["buildings"]:
            save(f"day-{b}-{caution}.json", f"/api/occupancy/day?building={b}&until={now}&caution={caution}")
    (OUT / "README.txt").write_text(f"Model predictions for the demo moment {now}, made by backend/hawak_ai/export_static.py.\n"
                                    "Simulated data only.\n")
    print(f"saved {len(list(OUT.glob('*.json')))} files to {OUT}")


if __name__ == "__main__":
    main()
