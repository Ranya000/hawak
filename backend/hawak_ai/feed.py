"""Wi-Fi readings for the demo building, one row per room per 5-minute window.

In the real system these rows come from the university's Wi-Fi controller. Here they are
simulated, with the same device behaviour as the training data (simulator/simulate.py), from
the demo story in shared/demo-building.json. `people` is the simulated truth: the model never sees it.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from simulator.simulate import LECTURE_MIN, WINDOWS, counts, device_sessions, passer_sessions

ROOT = Path(__file__).resolve().parents[2]
DEMO = ROOT / "shared" / "demo-building.json"


def hhmm(s: str) -> int:
    h, m = s.split(":")
    return int(h) * 60 + int(m)


def load_demo(path: Path = DEMO) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def people_for(room: dict, room_id: str, demo: dict, now: int, rng: np.random.Generator) -> list[tuple[int, int]]:
    """(arrive, leave) minute for each person in the room today, following the demo story."""
    special = demo["special"].get(room_id, {})
    sessions: list[tuple[int, int]] = []
    for lec in room["schedule"]:
        s, e = hhmm(lec["start"]), hhmm(lec["end"])
        ongoing = s <= now < e
        n = room["estimated"] if ongoing else int(round(room["capacity"] * rng.uniform(0.6, 0.85)))
        arrive = s + np.clip(rng.normal(-3, 5, n), -12, 15)
        if ongoing:
            arrive = np.minimum(arrive, now - 1)
        leave = e + rng.normal(2, 3, n)
        sessions += list(zip(arrive.astype(int), leave.astype(int)))

    since = demo["onSince"].get(room_id)
    if room["source"] == "precool" and room["estimated"]:
        # People who came early for the next lecture.
        sessions += [(now - int(rng.integers(2, 8)), now + 120) for _ in range(room["estimated"])]
    elif since and room["ac"] == "on" and room["source"] in ("student", "manual"):
        start = hhmm(since)
        n = room["estimated"] or (2 if special.get("emptyFor") else 1)
        end = now - special["emptyFor"] if special.get("emptyFor") else now + int(rng.integers(50, 90))
        sessions += [(start + int(rng.integers(0, 4)), end - int(rng.integers(0, 2))) for _ in range(n)]
    return [(a, b) for a, b in sessions if b > a]


def build_feed(demo: dict | None = None, seed: int = 11) -> pd.DataFrame:
    demo = demo or load_demo()
    now = hhmm(demo["demoNow"])
    rng = np.random.default_rng(seed)
    rows = []
    for b, room_list in demo["rooms"].items():
        starts = sorted({hhmm(l["start"]) for r in room_list for l in r["schedule"]})
        by_code = {r["code"]: r for r in room_list}
        day = {}
        for r in room_list:
            rid = f"{b}-{r['code']}"
            ppl = people_for(r, rid, demo, now, rng)
            dev = device_sessions(ppl, rng)
            d_now, d_dwell, d_short, d_d5 = counts(dev, WINDOWS)
            p_now, p_dwell, p_short, p_d5 = counts(passer_sessions(starts, rng), WINDOWS)
            fixed_n = r["devices"] if not r["estimated"] else int(rng.choice([0, 1, 2], p=[0.3, 0.5, 0.2]))
            fixed = np.where(rng.random(len(WINDOWS)) < 0.03, 0, fixed_n)
            day[r["code"]] = dict(rid=rid, room=r, truth=counts(ppl, WINDOWS)[0], own=d_now,
                                  now=d_now + p_now + fixed, dwell=d_dwell + p_dwell + fixed,
                                  short=d_short + p_short, dwell5=d_d5 + p_d5 + fixed)
        for code, x in day.items():
            r = x["room"]
            floor, wing, idx = int(code[0]), code[1], int(code[2:])
            near = [c for c in (f"{floor}{wing}{idx - 1:02d}", f"{floor}{wing}{idx + 1:02d}") if c in by_code]
            bleed = sum(rng.binomial(day[n]["own"], 0.06) for n in near) if near else 0
            nb_mean = np.mean([day[n]["now"] for n in near], axis=0) if near else np.zeros(len(WINDOWS))
            sched = np.zeros(len(WINDOWS), int)
            enrol = np.zeros(len(WINDOWS), int)
            since = np.full(len(WINDOWS), -1)
            until_next = np.full(len(WINDOWS), 999)
            for lec in r["schedule"]:
                s, e = hhmm(lec["start"]), hhmm(lec["end"])
                m = (WINDOWS >= s) & (WINDOWS < e)
                sched[m], enrol[m], since[m] = 1, int(r["capacity"] * 0.8), WINDOWS[m] - s   # enrolment, from the registrar
                before = WINDOWS < s
                until_next[before] = np.minimum(until_next[before], s - WINDOWS[before])
            special = demo["special"].get(x["rid"], {})
            missing = np.zeros(len(WINDOWS), bool)
            if special.get("noData"):
                missing = WINDOWS >= hhmm(demo["onSince"].get(x["rid"], "07:00"))
            rows.append(pd.DataFrame({
                "room_id": x["rid"], "week": 0, "day": 0, "room": x["rid"], "capacity": r["capacity"],
                "minute": WINDOWS,
                "devices": x["now"] + bleed, "devices_dwell10": x["dwell"], "devices_dwell5": x["dwell5"],
                "devices_new5": x["short"], "neighbour_devices": np.round(nb_mean, 1),
                "lecture_scheduled": sched, "enrolled": enrol, "minutes_into_lecture": since,
                "minutes_to_next_lecture": until_next,
                "missing": missing, "people": x["truth"],
            }))
    return pd.concat(rows, ignore_index=True)


__all__ = ["build_feed", "load_demo", "hhmm", "LECTURE_MIN"]
