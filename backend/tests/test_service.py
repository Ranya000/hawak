import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend.hawak_ai.app import app  # noqa: E402

pytestmark = pytest.mark.skipif(not (ROOT / "model" / "artifacts" / "occupancy_rf.joblib").exists(),
                                reason="train the model first: python model/train.py")
client = TestClient(app)


def test_health_and_accuracy():
    h = client.get("/api/health").json()
    assert h["ok"] and h["rooms"] == 64        # buildings 6 and 7, 32 rooms each
    assert h["demoDayMaePeople"] < 1.5


def test_occupancy_at_demo_moment():
    r = client.get("/api/occupancy", params={"building": 6}).json()
    rooms = r["rooms"]
    assert r["at"] == "09:35" and len(rooms) == 32
    assert rooms["6-2A01"]["estimated"] > 15              # lecture in progress
    assert rooms["6-2A04"]["empty"] is True               # students left a few minutes ago
    assert rooms["6-2B06"]["noData"] is True              # Wi-Fi data missing for this room
    assert rooms["6-2B07"]["empty"] is False


def test_series_and_errors():
    s = client.get("/api/occupancy/6-2A01/series", params={"until": "09:35"}).json()["series"]
    assert s[0]["t"] == "07:00" and s[-1]["t"] == "09:30"
    assert client.get("/api/occupancy/6-9Z99/series").status_code == 404
    assert client.get("/api/occupancy", params={"at": "23:00"}).json()["closed"] is True
    assert client.get("/api/occupancy/6-2A01/series", params={"until": "23:00"}).status_code == 422


def test_caution_levels_and_day():
    bal = client.get("/api/occupancy", params={"building": 6}).json()
    sav = client.get("/api/occupancy", params={"building": 6, "caution": "saving"}).json()
    assert sav["emptyThreshold"] > bal["emptyThreshold"]
    n_empty = lambda r: sum(x["empty"] for x in r["rooms"].values())  # noqa: E731
    assert n_empty(sav) >= n_empty(bal)
    assert client.get("/api/occupancy", params={"caution": "nope"}).status_code == 422
    levels = client.get("/api/model").json()["levels"]
    assert levels["cautious"]["acTimeSaved"] < levels["balanced"]["acTimeSaved"] < levels["saving"]["acTimeSaved"]
    d = client.get("/api/occupancy/day", params={"building": 6, "until": "09:35"}).json()
    assert len(d["rooms"]) == 32 and d["rooms"]["6-2A01"][-1]["t"] == "09:30"
