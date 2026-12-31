"""HTTP API of the AI service. The platform asks it how many people are in each room.

Run from the repository root:  uvicorn backend.hawak_ai.app:app --port 8000
"""
from __future__ import annotations

import json
import os
import sys
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:          # simulator/ and model/ are imported as packages from the repo root
    sys.path.insert(0, str(ROOT))

from fastapi import FastAPI, HTTPException, Query, Request  # noqa: E402

from backend.hawak_ai.estimator import Estimator  # noqa: E402
from backend.hawak_ai.feed import build_feed, hhmm, load_demo  # noqa: E402
from backend.hawak_ai.presence import campus_networks, client_ip, network_of  # noqa: E402

app = FastAPI(title="Hawak AI service", version="0.1.0")


# Caution levels maintenance can choose in Settings. "balanced" is the threshold tuned in model/train.py.
CAUTION = {"cautious": 0.02, "balanced": None, "saving": 0.5}


@lru_cache(maxsize=1)
def predictions():
    """Today's readings and the model's predictions, computed once at start-up."""
    demo = load_demo()
    est = Estimator.load()
    return demo, est, est.predict(build_feed(demo))


@lru_cache(maxsize=len(CAUTION))
def decided(caution: str):
    demo, est, pred = predictions()
    thr = CAUTION[caution] if CAUTION[caution] is not None else est.threshold
    return demo, est, Estimator.decide(pred, thr), thr


def state(caution: str = "balanced"):
    if caution not in CAUTION:
        raise HTTPException(422, detail={"code": "invalid_caution"})
    demo, est, df, _ = decided(caution)
    return demo, est, df


def window(at: str | None) -> int:
    demo, _, df = state()
    t = hhmm(at or demo["demoNow"])
    first, last = int(df["minute"].min()), int(df["minute"].max())
    if not first <= t < last + 5:
        raise HTTPException(422, detail={"code": "outside_hours"})
    return first + (t - first) // 5 * 5


def as_room(row) -> dict:
    if row.missing:
        return {"estimated": None, "devices": None, "pOccupied": None, "empty": False, "emptyFor": 0, "noData": True}
    return {"estimated": int(row.estimated), "devices": int(row.devices), "pOccupied": float(row.p_occupied),
            "empty": bool(row.empty), "emptyFor": int(row.empty_for), "noData": False}


@app.get("/api/health")
def health():
    demo, est, df = state()
    seen = df[~df["missing"]]
    return {"ok": True, "rooms": int(df["room_id"].nunique()), "emptyThreshold": est.threshold,
            # Simulated truth is known for the demo day, so the service can say how close it is.
            "demoDayMaePeople": round(float((seen["estimated"] - seen["people"]).abs().mean()), 2)}


@app.get("/api/occupancy")
def occupancy(building: str = Query("all"), at: str | None = None, caution: str = "balanced"):
    """Every room's estimate at one moment (default: the demo moment)."""
    demo, est, df = state(caution)
    thr = decided(caution)[3]
    t = hhmm(at or demo["demoNow"])
    if not int(df["minute"].min()) <= t < int(df["minute"].max()) + 5:
        return {"at": at, "source": "model", "closed": True, "caution": caution, "emptyThreshold": thr, "rooms": {}}
    w = window(at)
    rows = df[df["minute"] == w]
    if building != "all":
        rows = rows[rows["room_id"].str.startswith(f"{building}-")]
        if rows.empty:
            raise HTTPException(404, detail={"code": "building_not_found"})
    return {"at": f"{w // 60:02d}:{w % 60:02d}", "source": "model", "caution": caution, "emptyThreshold": thr,
            "rooms": {r.room_id: as_room(r) for r in rows.itertuples()}}


def series_rows(rows, step: int) -> list[dict]:
    rows = rows[(rows["minute"] - rows["minute"].min()) % step == 0]
    out = []
    for r in rows.itertuples():
        x = as_room(r)
        out.append({"t": f"{r.minute // 60:02d}:{r.minute % 60:02d}", "estimated": x["estimated"], "devices": x["devices"]})
    return out


@app.get("/api/occupancy/day")
def day(building: str, until: str | None = None, step: int = Query(15, ge=5, le=60), caution: str = "balanced"):
    """Every room of a building from opening time, for the reports page."""
    _, _, df = state(caution)
    w = window(until)
    rows = df[df["room_id"].str.startswith(f"{building}-") & (df["minute"] <= w)]
    if rows.empty:
        raise HTTPException(404, detail={"code": "building_not_found"})
    return {"building": building, "rooms": {rid: series_rows(g, step) for rid, g in rows.groupby("room_id")}}


@app.get("/api/occupancy/{room_id}/series")
def series(room_id: str, until: str | None = None, step: int = Query(15, ge=5, le=60), caution: str = "balanced"):
    """One room's estimates and device counts from opening time, for the admin chart."""
    _, _, df = state(caution)
    w = window(until)
    rows = df[(df["room_id"] == room_id) & (df["minute"] <= w)]
    if rows.empty:
        raise HTTPException(404, detail={"code": "room_not_found"})
    return {"roomId": room_id, "series": series_rows(rows, step)}


@app.get("/api/model")
def model_info():
    """What the model is and how it scored on unseen simulated weeks."""
    _, est, _ = state()
    results = json.loads((ROOT / "model" / "results.json").read_text())
    curve = {round(c["threshold"], 2): c for c in results.get("_tradeoff", {}).get("curve", [])}
    levels = {}
    for name, thr in CAUTION.items():
        thr = est.threshold if thr is None else thr
        r = results["hawak"] if name == "balanced" else curve.get(round(thr, 2), {})
        levels[name] = {"threshold": thr, "acTimeSaved": r.get("ac_time_saved_vs_always_on"),
                        "wrongTurnOffsPerRoomDay": r.get("wrong_turn_off_events_per_room_day")}
    return {"type": "Gradient boosting (count) + RandomForest, 60 trees (occupied)", "features": est.features,
            "emptyThreshold": est.threshold, "levels": levels, "testResults": results.get("hawak"), "data": "simulated"}


@app.get("/api/network")
def network(request: Request):
    """Whether this request came through the university network (campus) or not (mobile).
    The platform's server asks the same question when a student sets a timer."""
    ip = client_ip(dict(request.headers), request.client.host if request.client else None,
                   int(os.environ.get("HAWAK_TRUSTED_PROXIES", "0")))
    return {"network": network_of(ip, campus_networks())}
