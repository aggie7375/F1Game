# F1Game · Silverstone Quick Race

Run McLaren's two-car pit wall through a dry, 52-lap British Grand Prix. You control Lando Norris and Oscar Piastri against 20 engine-controlled cars. This is an unofficial strategy game with simulated results. It has no affiliation with Formula 1, the FIA, the teams or the drivers.

## Run locally

Use Git, Python 3.11–3.14 and a current Node.js with npm (tested with Python 3.14 and Node 26 on macOS). From a macOS or Linux terminal, run the following once.

```sh
git clone https://github.com/aggie7375/F1Game.git
cd F1Game
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm ci
npm start
```

Open [127.0.0.1:8000](http://127.0.0.1:8000). On subsequent runs, use `npm start` from F1Game. It builds the TypeScript client and serves the UI and Python API together on loopback. Stop with Ctrl+C. Installation needs internet access. Racing needs no API keys or external services.

## Try the first race

1. On the grid, check NOR in P3 on Mediums and PIA in P6 on Softs. Click **Advance lap** or press Space. The header counts completed laps.
2. With lap 1 complete, set Norris to **Push**. On Piastri's card select **Box this lap → Hard**. The orange call is queued. **Stay out** cancels it before you advance.
3. Advance to lap 2. Check for **Stop complete**, Hards aged zero laps and one stop for Piastri. On lap 3 his tires should be one lap old. Norris stays on Push until you change the order.
4. After lap 19, box Norris for Hards. Advance through lap 52 to see classification, then click **Restart race**. In the tested run Russell won, Norris finished seventh and Piastri eighth. These early stops demonstrate the controls and do not establish an optimal strategy.

Click **Interval** to switch between the car ahead and the leader. Tire badges show the compound initial and Age counts laps on that set. The tower's pace arrows show engine-reported Push, Balanced (dash) or Conserve. The cards show orders for the next lap. Push trades wear and mistake risk for speed. Conserve does the reverse. For a dry strategy use at least two different slick compounds per car to avoid a tire-rule disqualification. The engine checks legality at the finish.

## Vercel

Use the repository root with Vite. The included vercel.json builds dist with npm run build. Vercel runs [api/races.py](api/races.py) as a [file-based Python function](https://vercel.com/docs/functions/runtimes/python/api-directory) on the same origin. Python 3.12 and the engine archive are pinned. No database, separate backend, environment variables or API keys are required. Do not deploy only the dist directory or rewrite /api/* to index.html.

The [hosted game](https://f1game-xi.vercel.app/) should show all 22 drivers. If a lap request fails, retry in the same tab to keep your queued calls. A missing function shows the HTTP status. A successful POST to /api/races with an empty JSON object returns HTTP 201 with the grid.

## Scope and engine behavior

- Each tab keeps its race ID and confirmed order history in memory. Refresh or restart begins a new race with the same custom 22-car grid and seed 2026. Every request replays the orders in the real engine, up to 52 laps. This makes retries deterministic even when Vercel routes them to a different instance.
- The engine supplies results, race control, timing, AI, compounds, tire age and available sets. The map spaces running cars by rank, with the leader nearest the line. It shows neither physical gaps nor live telemetry. The feed highlights selected events.
- The engine skips ordinary pit processing on the opening lap and on a red-flag standing restart. Calls are blocked then. The engine may retain the previous reported pace during a standing launch. Both selected pace orders are explicitly resent on every lap. Compound calls use the engine's fresh-first selection, which may return a used set. Special red-flag tire swaps are outside this milestone.
- POST /api/races with an empty JSON object to start. For a snapshot, send the returned id, the completed lap count as lap and an array named history with one two-car order map per completed lap. Include driver_orders to advance once. A conflicting history length returns HTTP 409. Invalid orders return HTTP 422. The API accepts no client-provided engine state. Clients can replay different strategies independently from the same history.

## Checks

```sh
.venv/bin/f1sim2026-demo --circuit Silverstone --seed 42 --wet-late
npm test
npx playwright install chromium --only-shell
npm run test:browser
```

The Python tests include contention, validation and a 52-step comparison with a separate engine instance. Playwright starts a separate local server on port 8097, clicks through a race, compares the rendered classification with a fresh engine replay and verifies the restart. A second test exercises HTTP 404 and a lost pit confirmation. To test an existing Vercel build, run `RACE_TEST_URL=https://f1game-xi.vercel.app npx playwright test`. Screenshots go under test-results/.

## Credits

[F1 Pitwall Lab 1.1.0](https://github.com/aggie7375/f1-pitwall-lab/tree/c47044d2d074f42adc354ad029b70affc3160e61) by Agathiya Ramalingam is pinned in requirements.txt with the upstream dependency versions. See [engine MIT license](ENGINE-LICENSE), [API](https://github.com/aggie7375/f1-pitwall-lab/blob/c47044d2d074f42adc354ad029b70affc3160e61/docs/api.md) and [upstream data and licensing notes](https://github.com/aggie7375/f1-pitwall-lab/blob/c47044d2d074f42adc354ad029b70affc3160e61/DATA_AND_LICENSING.md). The engine uses fitted data derived from OpenF1 / Bruno Godefroy (CC BY-NC-SA 4.0) and FastF1 / Jolpica. No raw timing data is included here.

Original SVG helmets and track illustration. Layout references include [Silverstone's circuit map](https://www.fia.com/sites/default/files/decision-document/2022%20Silverstone%20Event%20-%20Circuit%20map%20-%20Silverstone%202022.pdf) and [f1-circuits geography](https://github.com/bacinger/f1-circuits). Barlow, Barlow Condensed and Inter are self-hosted through Fontsource. Interface symbols use Lucide. See [third-party notices](public/licenses).

See [Milestones](MILESTONES.md) for the current stopping point.
