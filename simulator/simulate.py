"""Synthetic Wi-Fi occupancy data for one building, with ground truth.

Each row is one room in one 5-minute window. `people` is the truth; every other
column is something a Wi-Fi controller and the timetable can actually provide.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd

OPEN, CLOSE, STEP = 7 * 60, 21 * 60, 5
WINDOWS = np.arange(OPEN, CLOSE, STEP)            # window start, minutes since midnight
SLOTS = [8 * 60, 10 * 60, 12 * 60, 13 * 60 + 30, 15 * 60 + 30]
LECTURE_MIN = 100
DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu"]


@dataclass
class Room:
    code: str
    floor: int
    wing: str
    index: int
    capacity: int
    fixed_devices: int
    popularity: float  # how attractive the room is for self-study


def building(rng: np.random.Generator) -> list[Room]:
    rooms = []
    for floor in (1, 2):
        for wing in "AB":
            for i in range(1, 9):
                rooms.append(Room(
                    code=f"{floor}{wing}{i:02d}", floor=floor, wing=wing, index=i,
                    capacity=int(rng.choice([25, 30, 35, 40, 45])),
                    fixed_devices=int(rng.choice([0, 1, 2, 3], p=[0.2, 0.35, 0.3, 0.15])),
                    popularity=float(rng.uniform(0.3, 1.0)),
                ))
    return rooms


def neighbours(rooms: list[Room]) -> dict[str, list[str]]:
    by_pos = {(r.floor, r.wing, r.index): r.code for r in rooms}
    return {
        r.code: [by_pos[k] for k in ((r.floor, r.wing, r.index - 1), (r.floor, r.wing, r.index + 1)) if k in by_pos]
        for r in rooms
    }


def timetable(rooms: list[Room], rng: np.random.Generator) -> dict[tuple[str, int], list[tuple[int, int]]]:
    """Weekly schedule: (room, weekday) -> [(start, enrolled)]. Same every week."""
    tt = {}
    for r in rooms:
        for d in range(len(DAYS)):
            busy = 0.35 if d == 4 else 0.55        # Thursdays are lighter
            chosen = []
            for s in SLOTS:
                if chosen and s < chosen[-1][0] + LECTURE_MIN:
                    continue                        # slots overlap
                if rng.random() < busy:
                    chosen.append((s, int(r.capacity * rng.uniform(0.5, 1.0))))
            tt[(r.code, d)] = chosen
    return tt


def people_sessions(r: Room, lectures, cancelled, rng) -> list[tuple[int, int]]:
    """(arrive, leave) minutes for every person who uses the room that day."""
    sessions = []
    for (start, enrolled), off in zip(lectures, cancelled):
        if off:
            continue
        n = rng.binomial(enrolled, rng.uniform(0.65, 0.95))
        arrive = start + np.clip(rng.normal(-3, 6, n), -15, 25)
        late = rng.random(n) < 0.1
        arrive[late] = start + rng.uniform(10, 30, late.sum())
        leave = start + LECTURE_MIN + rng.normal(2, 3, n)
        early = rng.random(n) < 0.07
        leave[early] = start + rng.uniform(40, LECTURE_MIN, early.sum())
        sessions += list(zip(arrive.astype(int), leave.astype(int)))

    # Self-study outside lectures: groups of 1-4, more in the afternoon.
    busy = [(s - 10, s + LECTURE_MIN + 5) for (s, _), off in zip(lectures, cancelled) if not off]
    t = OPEN
    while t < CLOSE - 20:
        hour = t / 60
        rate = r.popularity * (0.010 if hour < 11 else 0.022 if hour < 17 else 0.012)  # groups per minute
        t += int(rng.exponential(1 / rate)) + 1
        if t >= CLOSE - 20 or any(a <= t < b for a, b in busy):
            continue
        stay = int(np.clip(rng.lognormal(np.log(55), 0.5), 15, 180))
        end = min(t + stay, CLOSE)
        nxt = [a for a, _ in busy if a > t]
        if nxt:
            end = min(end, nxt[0] + 5)              # they leave when the next lecture arrives
        size = int(rng.choice([1, 2, 3, 4], p=[0.5, 0.3, 0.13, 0.07]))
        sessions += [(t + int(rng.integers(0, 4)), end - int(rng.integers(0, 4))) for _ in range(size)]
    return [(a, b) for a, b in sessions if b > a]


def device_sessions(people, rng) -> list[tuple[int, int]]:
    out = []
    for a, b in people:
        k = int(rng.choice([1, 2, 3], p=[0.40, 0.45, 0.15]))
        for _ in range(k):
            if rng.random() < 0.9:                  # some devices stay on mobile data
                out.append((a + int(rng.integers(0, 3)), b))
    return out


def passer_sessions(lectures_all_rooms_starts, rng) -> list[tuple[int, int]]:
    """Corridor phones that briefly connect; busiest around lecture changeovers."""
    out = []
    for t in range(OPEN, CLOSE):
        near = any(abs(t - s) <= 10 or abs(t - (s + LECTURE_MIN)) <= 10 for s in lectures_all_rooms_starts)
        lam = 0.45 if near else 0.06
        for _ in range(rng.poisson(lam)):
            out.append((t, t + int(rng.integers(1, 5))))
    return out


def counts(sessions, at: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Connected now, connected >= 10 min, connected < 5 min, connected >= 5 min, at each window start."""
    if not sessions:
        z = np.zeros(len(at), int)
        return z, z, z, z
    s = np.array(sessions)
    a, b = s[:, :1], s[:, 1:2]
    on = (a <= at) & (at < b)
    age = at - a
    return on.sum(0), (on & (age >= 10)).sum(0), (on & (age < 5)).sum(0), (on & (age >= 5)).sum(0)


def simulate(weeks: int, seed: int) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rooms = building(rng)
    near = neighbours(rooms)
    tt = timetable(rooms, rng)
    rows = []
    for w in range(weeks):
        for d in range(len(DAYS)):
            starts = sorted({s for r in rooms for s, _ in tt[(r.code, d)]})
            day = {}
            for r in rooms:
                lec = tt[(r.code, d)]
                cancelled = rng.random(len(lec)) < 0.04
                ppl = people_sessions(r, lec, cancelled, rng)
                dev = device_sessions(ppl, rng)
                passers = passer_sessions(starts, rng)
                truth = counts(ppl, WINDOWS)[0]
                d_now, d_dwell, d_short, d_d5 = counts(dev, WINDOWS)
                p_now, p_dwell, p_short, p_d5 = counts(passers, WINDOWS)
                fixed = np.where(rng.random(len(WINDOWS)) < 0.03, 0, r.fixed_devices)
                day[r.code] = dict(room=r, lec=lec, cancelled=cancelled, truth=truth,
                                   now=d_now + p_now + fixed, dwell=d_dwell + p_dwell + fixed,
                                   short=d_short + p_short, dwell5=d_d5 + p_d5 + fixed, own=d_now)
            for code, x in day.items():
                r = x["room"]
                bleed = sum(rng.binomial(day[n]["own"], 0.06) for n in near[code]) if near[code] else 0
                nb_mean = np.mean([day[n]["now"] for n in near[code]], axis=0) if near[code] else np.zeros(len(WINDOWS))
                sched = np.zeros(len(WINDOWS), int)
                enrol = np.zeros(len(WINDOWS), int)
                since = np.full(len(WINDOWS), -1)
                until_next = np.full(len(WINDOWS), 999)
                for (s, e), _off in zip(x["lec"], x["cancelled"]):
                    m = (WINDOWS >= s) & (WINDOWS < s + LECTURE_MIN)
                    sched[m], enrol[m], since[m] = 1, e, (WINDOWS[m] - s)
                    before = WINDOWS < s
                    until_next[before] = np.minimum(until_next[before], s - WINDOWS[before])
                rows.append(pd.DataFrame({
                    "week": w, "day": d, "room": code, "floor": r.floor, "wing": r.wing, "capacity": r.capacity,
                    "minute": WINDOWS,
                    "devices": x["now"] + bleed, "devices_dwell10": x["dwell"], "devices_dwell5": x["dwell5"], "devices_new5": x["short"],
                    "neighbour_devices": np.round(nb_mean, 1),
                    "lecture_scheduled": sched, "enrolled": enrol, "minutes_into_lecture": since,
                    "minutes_to_next_lecture": until_next,
                    "people": x["truth"],
                }))
    return pd.concat(rows, ignore_index=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--weeks", type=int, default=8)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--out", default=str(Path(__file__).resolve().parent.parent / "data" / "sim.csv.gz"))
    a = ap.parse_args()
    df = simulate(a.weeks, a.seed)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(a.out, index=False)
    print(f"{len(df):,} rows -> {a.out}")
    print(df[["devices", "people"]].describe().round(2).to_string())
