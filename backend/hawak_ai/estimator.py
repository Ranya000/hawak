"""Runs the trained occupancy model on Wi-Fi readings."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from model.train import add_features

ROOT = Path(__file__).resolve().parents[2]
ARTIFACT = ROOT / "model" / "artifacts" / "occupancy_rf.joblib"
STEP = 5


class ModelMissing(RuntimeError):
    pass


@dataclass
class Estimator:
    count_model: object
    occupied_model: object
    threshold: float
    features: list[str]

    @classmethod
    def load(cls, path: Path = ARTIFACT) -> "Estimator":
        if not path.exists():
            raise ModelMissing(
                f"{path} not found. Train it first:\n"
                "  python simulator/simulate.py && python model/train.py")
        a = joblib.load(path)
        return cls(a["count_model"], a["occupied_model"], float(a["empty_threshold"]), list(a["features"]))

    def run(self, feed: pd.DataFrame, threshold: float | None = None) -> pd.DataFrame:
        """Adds `estimated`, `p_occupied`, `empty` and `empty_for` (minutes) to every row."""
        return self.decide(self.predict(feed), self.threshold if threshold is None else threshold)

    def predict(self, feed: pd.DataFrame) -> pd.DataFrame:
        df = add_features(feed, pd.Series(True, index=feed.index))
        df["count"] = np.clip(self.count_model.predict(df[self.features]), 0, None)
        df["p_occupied"] = np.round(self.occupied_model.predict_proba(df[self.features])[:, 1], 3)
        return df

    @staticmethod
    def decide(pred: pd.DataFrame, threshold: float) -> pd.DataFrame:
        """The turn-off decision for one caution level: lower threshold = more certainty needed to call a room empty."""
        df = pred.copy()
        empty = (df["p_occupied"] < threshold).to_numpy()
        df["empty"] = empty
        # The count shown on screen comes from the count model; the cautious "empty" decision only drives turn-off.
        df["estimated"] = np.where(empty, 0, np.round(df["count"])).astype(int)
        # How long the model has seen the room as empty, in minutes (counted in whole windows).
        run = np.zeros(len(df), int)
        for _, idx in df.groupby("room_id", sort=False).groups.items():
            r = 0
            for i in sorted(idx, key=lambda k: df.at[k, "minute"]):
                r = r + 1 if df.at[i, "empty"] and not df.at[i, "missing"] else 0
                run[df.index.get_loc(i)] = r
        df["empty_for"] = np.maximum(0, run - 1) * STEP
        return df.sort_values(["room_id", "minute"]).reset_index(drop=True)
