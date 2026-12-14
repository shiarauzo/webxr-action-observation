# Observation vs practice in 3D pointing

Planned WebXR study. **There is no participant data yet.** Nothing in this repository is a result.

Question: when someone watches a movement, does that update the same internal model as practice (the *what* and the *how*), or only the goal (the *what*)?

Human behaviour only. No EEG.

Built with Three.js, WebXR, TypeScript and Vite. Desktop mouse is a first-class fallback so the protocol can be run without a headset. Pointing, Fitts-style kinematics and the Quest HUD pattern are adapted from [web-trajectory-feedback](https://github.com/shiarauzo/web-trajectory-feedback) (ISO 9241-411 3D pointing). The task here is a **fixed 8-target sequence**, not a Fitts ring.

![Consent on desktop](docs/screenshots/consent.png)

## Design

```mermaid
flowchart TD
  C[Consent] --> ID[Anonymous code]
  ID --> ASG[Counterbalanced group]
  ASG --> T[Training]
  T --> D0[Unassisted test, day 0]
  D0 --> SSQ0[SSQ]
  SSQ0 --> D1["/day1 same code"]
  D1 --> TEST1[Unassisted test, day 1]
  TEST1 --> SSQ1[SSQ]
```

| Group | Training | Test (day 0 and day 1) |
| --- | --- | --- |
| Observe | Watches a first-person ghost hand play the recorded expert sequence, `N` times | Produces the 8-target sequence without cues |
| Practice | Performs the same sequence `N` times, next target marked | Same unassisted test |
| Control | Rests for the duration of the Observe playback | Same unassisted test |

Assignment is round-robin (Observe, Practice, Control) and sticky per code.

```mermaid
sequenceDiagram
  participant P as Participant
  participant App
  P->>App: Consent
  App->>P: Code + group task
  alt Observe
    App->>P: Ghost hand, first person, N loops
  else Practice
    P->>App: N cued sequences
  else Control
    App->>P: Rest, same duration as ghost
  end
  P->>App: Unassisted test
  P->>App: SSQ
  Note over P,App: Next day, /day1 with the same code
  P->>App: Unassisted test + SSQ
```

Default `N = 8` training sequences and 4 test sequences (`?demo=1` uses 2 and 1).

## Task

Eight spheres in a fixed 3D layout, always in the same order (0→7). In VR the controller tip is the cursor; trigger selects. On desktop, move the mouse, scroll for depth, click a sphere.

The task does **not** start in VR until the XR session is active **and** the participant confirms Ready.

## Measures

Recorded on every reach, then analysed separately.

| Kind | Measure | Meaning |
| --- | --- | --- |
| What | `order_error` | 1 if the touched target is not the next in the sequence |
| How | `movement_time_ms` | Movement time |
| How | `endpoint_error` | Distance from target centre at selection, metres |
| How | `path_ratio` | Path length / straight line (≥ 1) |
| How | `smoothness_jerk` | Dimensionless jerk; lower is smoother |

## Models (planned analysis)

No real data. The `/analysis` pipeline is tested on a simulator.

| Model | Claim | What | How |
| --- | --- | --- | --- |
| A | Observation updates the same internal model as practice | Observe ≈ Practice | Observe ≈ Practice |
| B | Observation only teaches the goal / order | Observe ≈ Practice | Observe ≈ Control |

Fits exponential learning curves. Compares A vs B with AIC and BIC.

```bash
python3 -m analysis.cli --simulate A
python3 -m analysis.cli --simulate B
python3 -m analysis.cli --csv ao_trials.csv
```

## Run

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. Desktop is enough to walk the whole protocol.

| Route | Who |
| --- | --- |
| `/` | Day 0 |
| `/day1` | Day 1, same code |
| `/researcher` | Record / replay the expert trajectory |
| `/data` | CSV and JSON export |

Query flags: `?demo=1` short session, `?group=observe\|practice\|control` override assignment, `?fps=1` frame counter.

### Quest 3S

Target: stable **72 fps** or better. Serve over HTTPS (Vercel) or `http://127.0.0.1` with `adb reverse`. WebXR needs a secure context. `vercel.json` sends `Permissions-Policy: xr-spatial-tracking=(self)` and SPA-rewrites every route to `index.html`.

## Data

Sessions live in `localStorage` and as downloads. Optional Supabase: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (anon key only, never `service_role`) and run `schema.sql`. The app is complete without Supabase.

Do not commit participant files.

## Tests

```bash
npm test
npm run build
pip install -r analysis/requirements.txt
pytest analysis/tests -q
```

## Screenshots

Desktop fallback, same protocol as the headset.

| Screen | |
| --- | --- |
| Consent | ![Consent](docs/screenshots/consent.png) |
| Code | ![Code](docs/screenshots/code.png) |
| Practice | ![Practice](docs/screenshots/practice.png) |
| Observe ghost | ![Observe](docs/screenshots/observe.png) |
| Control rest | ![Control](docs/screenshots/control.png) |
| Unassisted test | ![Test](docs/screenshots/test.png) |
| SSQ | ![SSQ](docs/screenshots/ssq.png) |
| Day 1 | ![Day 1](docs/screenshots/day1.png) |
| Researcher | ![Researcher](docs/screenshots/researcher.png) |
| Data export | ![Data](docs/screenshots/data.png) |
