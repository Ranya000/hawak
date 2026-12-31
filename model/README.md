# Occupancy model

Estimates how many people are in a classroom from Wi-Fi data, and decides when a room is empty enough to turn the AC off.

**All results below are on simulated data** (see `simulator/`). They show the method works under the assumptions listed there; real numbers need a pilot in one building.

## Run
```bash
python simulator/simulate.py --weeks 8 --seed 7   # data/sim.csv.gz
python model/train.py                             # results.json, artifacts/occupancy.joblib
python model/report.py                            # figures/
```

## Setup
- 32 rooms, 8 weeks, 5-minute windows from 07:00 to 21:00 (215,040 rows).
- Train on weeks 1–6, tune the caution level on week 6 only, test on weeks 7–8 (days the model never saw).
- Inputs are only what a Wi-Fi controller and the timetable give: connected devices, how long they have been connected, neighbouring rooms, time, and the scheduled lecture.

Two models, about 3 MB together, so the AI service runs on a free server:
1. **Count model** (gradient boosting): how many people (used for room suggestions and reports).
2. **Occupied model** (random forest, 60 trees): is anyone here? Tuned to be cautious, because turning the AC off on people is the worst mistake.

The first version used two 200-tree random forests (100 MB). The smaller pair was compared on the same test weeks: counting error 0.55 vs 0.57, AC time saved 36.6% vs 36.0%, wrong turn-offs 0.106 vs 0.097 per room per day, minutes people spent without AC the same (0.6). Spotting full rooms is a little weaker (57% vs 63%).

## Results (test weeks)

| | 1 device = 1 person | Fixed ratio rule | **Hawak** | Perfect knowledge |
|---|---|---|---|---|
| Average counting error (people) | 6.26 | 1.05 | **0.55** | 0 |
| Count within ±2 people | 34% | 88% | **95%** | 100% |
| AC time saved vs always on | 14% | 33% | **37%** | 43% |
| Wrong turn-offs per room per week | 0.05 | 0.61 | **0.53** | 0 |
| AC on in an empty room (min per room per day) | 266 | 106 | **75** | 20 |

The day simulation behind the last three rows: the AC turns on 10 minutes before a lecture and when someone walks in and scans the code; it turns off after the room has been empty for 10 minutes; for 15 minutes after a turn-on it is not turned off automatically.

![One day](figures/day_example.png)

## The trade-off
More saving means more risk of turning off on someone. The curve shows each caution level. The default (`MAX_WRONG_OFFS` in `train.py`) is balanced; maintenance can move it.

![Trade-off](figures/tradeoff.png)

## What still goes wrong, and why
Every remaining wrong turn-off in the test weeks is one or two people **with no device connected to the Wi-Fi** (phones on mobile data). No Wi-Fi method can see them. In the product they scan the code again and the AC comes back on; the student page can also ask people to keep Wi-Fi on.

## Limits
- Simulated data: device habits, passers-by and timetables are assumptions. A pilot with a short manual head-count is needed to calibrate.
- The model sees counts and connection times only. No names, no device identities.
