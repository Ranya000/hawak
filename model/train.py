"""Train the occupancy model on simulated Wi-Fi data and compare it with simple rules.

Train on weeks 1-6, test on weeks 7-8 (unseen days), so the numbers reflect new data.
"""
from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestClassifier

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "sim.csv.gz"
OUT = Path(__file__).resolve().parent
ARTIFACT = OUT / "artifacts" / "occupancy.joblib"   # small enough to keep in the repository (simulated data only)
TRAIN_WEEKS = 6
TUNE_WEEK = 5            # threshold is chosen on this week, never on the test weeks
MAX_WRONG_OFFS = 0.12    # balanced default: about one wrong turn-off per room every 9 school days (on the tuning week)

FEATURES = [
    "devices", "devices_dwell5", "devices_dwell10", "devices_new5", "neighbour_devices",
    "devices_lag5", "devices_lag10", "dwell_lag5", "devices_change",
    "room_baseline", "capacity", "minute", "day",
    "lecture_scheduled", "enrolled", "minutes_into_lecture", "minutes_to_next_lecture",
]


def add_features(df: pd.DataFrame, train_mask: pd.Series) -> pd.DataFrame:
    df = df.sort_values(["week", "day", "room", "minute"]).copy()
    g = df.groupby(["week", "day", "room"])
    df["devices_lag5"] = g["devices"].shift(1).fillna(df["devices"])
    df["devices_lag10"] = g["devices"].shift(2).fillna(df["devices_lag5"])
    df["dwell_lag5"] = g["devices_dwell10"].shift(1).fillna(df["devices_dwell10"])
    df["devices_change"] = df["devices"] - df["devices_lag5"]
    # Devices that are always there (PC, projector): learned per room from early mornings in the training weeks.
    early = df[train_mask.reindex(df.index) & (df["minute"] < 7 * 60 + 30)]
    baseline = early.groupby("room")["devices"].median()
    df["room_baseline"] = df["room"].map(baseline).fillna(0)
    return df


GRACE_WINDOWS = 3   # after a QR turn-on or a lecture start, no auto-off for 15 minutes
OFF_AFTER = 2       # empty for 2 windows (10 minutes) before turning off


def simulate_day(people: np.ndarray, empty: np.ndarray, sched: np.ndarray, to_next: np.ndarray) -> dict:
    """Run the AC rules for one room-day and count what happened."""
    ac, grace, run = False, 0, 0
    on_empty = wrong = without_ac = on_total = 0
    prev_people = 0
    for t in range(len(people)):
        if to_next[t] == 10 or (sched[t] and t and not sched[t - 1]):
            ac, grace = True, GRACE_WINDOWS                  # pre-cool / lecture start
        if people[t] > 0 and prev_people == 0 and not ac:
            ac, grace = True, GRACE_WINDOWS                  # someone walks in and scans the code
        run = run + 1 if empty[t] else 0
        if ac and grace == 0 and run >= OFF_AFTER:
            ac = False
            if people[t] > 0:
                wrong += 1
        if not ac and people[t] > 0 and prev_people > 0:
            without_ac += people[t] * 5
            ac, grace = True, GRACE_WINDOWS                  # they notice and scan again
        on_total += ac
        on_empty += ac and people[t] == 0
        grace = max(0, grace - 1)
        prev_people = people[t]
    return {"wrong": wrong, "without_ac": without_ac, "on_empty": on_empty * 5, "on": on_total * 5}


def turn_off_policy(df: pd.DataFrame, empty: np.ndarray) -> dict:
    d = df.assign(_empty=np.asarray(empty)).sort_values(["week", "day", "room", "minute"])
    tot = {"wrong": 0, "without_ac": 0, "on_empty": 0, "on": 0}
    n = 0
    for _, g in d.groupby(["week", "day", "room"], sort=False):
        r = simulate_day(g["people"].to_numpy(), g["_empty"].to_numpy(), g["lecture_scheduled"].to_numpy(),
                         g["minutes_to_next_lecture"].to_numpy())
        for k in tot:
            tot[k] += r[k]
        n += 1
    day_minutes = 14 * 60
    return {
        "wrong_turn_off_events_per_room_day": round(tot["wrong"] / n, 3),
        "people_minutes_without_ac_per_room_day": round(tot["without_ac"] / n, 1),
        "ac_on_minutes_in_empty_room_per_room_day": round(tot["on_empty"] / n, 1),
        "ac_on_minutes_per_room_day": round(tot["on"] / n, 1),
        "ac_time_saved_vs_always_on": round(1 - tot["on"] / (n * day_minutes), 3),
    }


def metrics(y: np.ndarray, p: np.ndarray, cap: np.ndarray) -> dict:
    err = np.abs(np.round(p) - y)
    occupied = y > 0
    full_true, full_pred = y >= 0.8 * cap, np.round(p) >= 0.8 * cap
    return {
        "mae_people": round(float(err.mean()), 2),
        "mae_when_occupied": round(float(err[occupied].mean()), 2),
        "within_2_people": round(float((err <= 2).mean()), 3),
        "empty_accuracy": round(float(((np.round(p) == 0) == (y == 0)).mean()), 3),
        "false_empty_rate": round(float((np.round(p)[occupied] == 0).mean()), 4),   # says empty, people inside
        "crowded_recall": round(float((full_pred & full_true).sum() / max(1, full_true.sum())), 3),
    }


def main() -> None:
    raw = pd.read_csv(DATA)
    train_mask = raw["week"] < TRAIN_WEEKS
    df = add_features(raw, train_mask)
    tr, te = df[df["week"] < TRAIN_WEEKS], df[df["week"] >= TRAIN_WEEKS]

    # Rule 1: one person per device. Rule 2: fixed ratio of devices per person, minus fixed devices.
    ratio = float((tr.loc[tr.people > 0, "devices"] - tr.loc[tr.people > 0, "room_baseline"]).sum() / tr.loc[tr.people > 0, "people"].sum())
    rules = {
        "devices_as_people": te["devices"].to_numpy(float),
        "devices_ratio": np.clip((te["devices"] - te["room_baseline"]) / ratio, 0, None).to_numpy(),
    }

    # Model 1 counts people (for suggestions and reports). Gradient boosting: small (well under 1 MB) and as
    # accurate as a 200-tree random forest, so the service fits on a free server.
    model = HistGradientBoostingRegressor(loss="poisson", max_iter=400, learning_rate=0.05, max_leaf_nodes=31,
                                          min_samples_leaf=20, random_state=0)
    model.fit(tr[FEATURES], tr["people"])
    pred = np.clip(model.predict(te[FEATURES]), 0, None)

    # Model 2 decides "is anyone here?" and is tuned to be cautious, because turning off on people is the worst mistake.
    def occupied_model():
        # 60 trees with larger leaves: about 3 MB, and the same savings and wrong turn-offs as 200 trees (100 MB).
        return RandomForestClassifier(n_estimators=60, min_samples_leaf=20, max_features=0.6, n_jobs=-1, random_state=0,
                                      class_weight={0: 1, 1: 3})
    fit, tune = tr[tr["week"] < TUNE_WEEK], tr[tr["week"] == TUNE_WEEK]
    clf = occupied_model().fit(fit[FEATURES], fit["people"] > 0)
    p_tune = clf.predict_proba(tune[FEATURES])[:, 1]
    threshold = 0.5
    for thr in np.round(np.arange(0.50, 0.0, -0.01), 2):   # lower = needs more certainty before calling a room empty
        threshold = float(thr)
        if turn_off_policy(tune, p_tune < thr)["wrong_turn_off_events_per_room_day"] <= MAX_WRONG_OFFS:
            break
    clf = occupied_model().fit(tr[FEATURES], tr["people"] > 0)
    p_occ = clf.predict_proba(te[FEATURES])[:, 1]

    y, cap = te["people"].to_numpy(), te["capacity"].to_numpy()
    candidates = {**rules, "count_model_only": pred}
    results = {name: {**metrics(y, p, cap), **turn_off_policy(te, np.round(p) == 0)} for name, p in candidates.items()}
    results["perfect_knowledge"] = turn_off_policy(te, y == 0)
    hawak_empty = p_occ < threshold
    results["hawak"] = {**metrics(y, np.where(hawak_empty, 0, np.maximum(pred, 1)), cap), **turn_off_policy(te, hawak_empty)}
    results["_info"] = {
        "rows_train": int(len(tr)), "rows_test": int(len(te)), "rooms": int(df["room"].nunique()),
        "devices_per_person_ratio": round(ratio, 2), "features": FEATURES,
        "empty_share_test": round(float((y == 0).mean()), 3),
        "empty_threshold": threshold, "tune_week": TUNE_WEEK + 1, "test_weeks": [TRAIN_WEEKS + 1, TRAIN_WEEKS + 2],
    }
    imp = sorted(zip(FEATURES, clf.feature_importances_), key=lambda x: -x[1])   # of the "anyone here?" model
    results["_feature_importance"] = {k: round(float(v), 3) for k, v in imp}

    (OUT / "artifacts").mkdir(exist_ok=True)
    joblib.dump({"count_model": model, "occupied_model": clf, "empty_threshold": threshold, "features": FEATURES},
                ARTIFACT, compress=3)
    (OUT / "results.json").write_text(json.dumps(results, indent=2, ensure_ascii=False))
    te.assign(pred=pred, p_occupied=p_occ, hawak_empty=hawak_empty, rule_ratio=rules["devices_ratio"]).to_csv(ROOT / "data" / "test_predictions.csv.gz", index=False)
    show = ["mae_people", "within_2_people", "empty_accuracy", "wrong_turn_off_events_per_room_day",
            "people_minutes_without_ac_per_room_day", "ac_on_minutes_in_empty_room_per_room_day", "ac_time_saved_vs_always_on"]
    print(pd.DataFrame({k: {m: v.get(m) for m in show} for k, v in results.items() if not k.startswith("_")}).to_string())
    print("threshold", threshold)


if __name__ == "__main__":
    main()
