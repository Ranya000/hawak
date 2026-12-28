# Wi-Fi occupancy simulator

Generates synthetic Wi-Fi data for one building where the **true number of people is known**, so the model can be trained and checked. No real university data is used.

What it models, per room, in 5-minute windows from 07:00 to 21:00, Sunday to Thursday:

| Effect | How |
|---|---|
| Lectures | Weekly timetable; enrolment 50–100% of capacity; attendance 65–95%; arrivals spread around the start, some late, some leave early |
| Cancelled lectures | 4% of scheduled lectures have nobody, though the timetable says otherwise |
| Self-study | Small groups arrive outside lectures, more in the afternoon, and leave before the next lecture |
| Several devices per person | 1 device (40%), 2 (45%), 3 (15%); each is on Wi-Fi with 90% chance |
| Fixed devices | 0–3 per room (PC, projector, display), always connected, occasionally drop |
| Passers-by | Phones in the corridor that connect for 1–4 minutes, peaking between lectures |
| Neighbouring rooms | About 6% of devices in an adjacent room are heard by this room's access point |

Output: `data/sim.csv.gz` (generated, not committed). Run:

```bash
python simulator/simulate.py --weeks 8 --seed 7
```
