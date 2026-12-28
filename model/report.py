"""Charts and the trade-off curve for the model report (reads results of train.py)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from train import turn_off_policy  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
FIG = Path(__file__).resolve().parent / "figures"
FIG.mkdir(exist_ok=True)
TEAL, INK, GREY, AMBER, BLUE = "#0B6E65", "#0F2E33", "#8A9599", "#E0A43A", "#2C4F7C"
plt.rcParams.update({"font.size": 11, "axes.spines.top": False, "axes.spines.right": False,
                     "axes.edgecolor": "#C9D1CF", "axes.labelcolor": INK, "xtick.color": INK, "ytick.color": INK})

res = json.loads((Path(__file__).resolve().parent / "results.json").read_text())
d = pd.read_csv(ROOT / "data" / "test_predictions.csv.gz").sort_values(["week", "day", "room", "minute"])

# 1) One room, one day.
pick = d[(d.week == 6) & (d.day == 1)].groupby("room").filter(lambda g: g.lecture_scheduled.sum() > 20 and (g.people[g.lecture_scheduled == 0] > 0).sum() > 15)
room = pick.room.iloc[0]
g = d[(d.week == 6) & (d.day == 1) & (d.room == room)]
h = g.minute / 60
fig, ax = plt.subplots(figsize=(9, 3.6))
ax.fill_between(h, 0, g.lecture_scheduled * g.capacity, step="post", color=BLUE, alpha=0.08, label="Lecture in timetable")
ax.plot(h, g.devices, color=GREY, lw=1.4, ls="--", label="Wi-Fi devices")
ax.plot(h, g.people, color=INK, lw=2.4, label="Real people")
ax.plot(h, np.round(g.pred), color=TEAL, lw=1.8, label="Model estimate")
ax.set_xlim(7, 21); ax.set_xticks(range(7, 22, 2)); ax.set_xlabel("Hour"); ax.set_ylabel("Count")
ax.set_title(f"Room {room}, one test day: devices overcount, the model follows real people", loc="left", fontsize=12, color=INK)
ax.legend(frameon=False, ncol=4, loc="upper left", bbox_to_anchor=(0, -0.2))
fig.tight_layout(); fig.savefig(FIG / "day_example.png", dpi=160); plt.close(fig)

# 2) Average counting error.
names = {"devices_as_people": "1 device = 1 person", "devices_ratio": "Fixed ratio rule", "count_model_only": "Hawak model"}
vals = [res[k]["mae_people"] for k in names]
fig, ax = plt.subplots(figsize=(6.5, 3.2))
bars = ax.barh(list(names.values()), vals, color=[GREY, GREY, TEAL])
ax.bar_label(bars, labels=[f"{v:.2f}" for v in vals], padding=4)
ax.invert_yaxis(); ax.set_xlabel("Average error (people per room), test weeks")
ax.set_title("How far off is the count?", loc="left", fontsize=12, color=INK)
fig.tight_layout(); fig.savefig(FIG / "count_error.png", dpi=160); plt.close(fig)

# 3) Trade-off: AC time saved vs wrong turn-offs, for different levels of caution.
curve = []
for thr in [0.02, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]:
    r = turn_off_policy(d, d.p_occupied.to_numpy() < thr)
    curve.append({"threshold": thr, **r})
model_pt = turn_off_policy(d, np.round(d.pred.to_numpy()) == 0)
ratio_pt = turn_off_policy(d, np.round(d.rule_ratio.to_numpy()) == 0)
perfect = res["perfect_knowledge"]
fig, ax = plt.subplots(figsize=(7.5, 4))
cx = [c["wrong_turn_off_events_per_room_day"] * 5 for c in curve]
cy = [c["ac_time_saved_vs_always_on"] * 100 for c in curve]
ax.plot(cx, cy, "-o", color=TEAL, ms=4, label="Hawak, cautious to relaxed")
ax.scatter([model_pt["wrong_turn_off_events_per_room_day"] * 5], [model_pt["ac_time_saved_vs_always_on"] * 100], color=INK, zorder=3, label="Hawak count model")
ax.scatter([ratio_pt["wrong_turn_off_events_per_room_day"] * 5], [ratio_pt["ac_time_saved_vs_always_on"] * 100], color=GREY, marker="s", zorder=3, label="Fixed ratio rule")
ax.axhline(perfect["ac_time_saved_vs_always_on"] * 100, color=AMBER, ls=":", lw=1.5, label="Perfect knowledge")
ax.set_xlabel("Wrong turn-offs per room per week (with people inside)"); ax.set_ylabel("AC time saved vs always on (%)")
ax.set_title("Saving more vs never turning off on someone", loc="left", fontsize=12, color=INK)
ax.legend(frameon=False, loc="lower right"); ax.set_ylim(0, 50)
fig.tight_layout(); fig.savefig(FIG / "tradeoff.png", dpi=160); plt.close(fig)

# 4) What the model relies on.
imp = list(res["_feature_importance"].items())[:8][::-1]
fig, ax = plt.subplots(figsize=(6.5, 3.6))
ax.barh([k for k, _ in imp], [v for _, v in imp], color=TEAL)
ax.set_xlabel("Importance"); ax.set_title("What the count model looks at most", loc="left", fontsize=12, color=INK)
fig.tight_layout(); fig.savefig(FIG / "features.png", dpi=160); plt.close(fig)

res["_tradeoff"] = {"curve": curve, "count_model": model_pt, "ratio_rule": ratio_pt}
(Path(__file__).resolve().parent / "results.json").write_text(json.dumps(res, indent=2, ensure_ascii=False))
print(json.dumps({"example_room": room, "count_model": model_pt, "curve": [(c["threshold"], c["wrong_turn_off_events_per_room_day"], c["ac_time_saved_vs_always_on"]) for c in curve]}, indent=1))
