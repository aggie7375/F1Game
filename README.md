# F1Game · Silverstone Quick Race

Run McLaren's two-car pit wall through a dry, 52-lap British Grand Prix. You control Lando Norris and Oscar Piastri against 20 engine-controlled cars. This is an unofficial strategy game with simulated results. It has no affiliation with Formula 1, the FIA, the teams or the drivers.

**[Play Silverstone on Vercel](https://f1game-xi.vercel.app/)**

Vercel runs the pinned Python `f1sim2026.RaceEngine` from F1 Pitwall Lab. The browser shows its state and submits two driver orders each lap. No installation or API keys are required to play.

## Try the first race

1. Select **1×**, **2×**, **4×** or **8×** and click **Start race**. The race runs continuously to the flag. Change speed at any time. Space starts, pauses or resumes the race. Switching tabs pauses it.
2. The header shows the lap in progress. On lap 2, set Norris to **Push** and choose **Box this lap → Hard** for Piastri. The timer beside the progress bar shows how many real seconds remain at the selected speed. The pit menu also shows the deadline and a pause button.
3. You can change either order until the line. **Stay out** cancels a queued stop. Choosing a tire confirms the order. Leaving the menu open at the deadline keeps the previous order. As lap 3 starts, watch PIA peel into the pit lane, hold in the box while the pack passes and rejoin in P22. Look for **Stop complete** and Hards aged zero laps. Compare the tight P20–P21 pair with the open track between P21 and PIA.
4. During lap 20, box Norris for Hards. At the finish, check classification and click **Restart race**. In the tested run Russell won, Norris finished seventh and Piastri eighth. This sequence demonstrates the controls and does not establish an optimal strategy.

Click **Interval** to switch between the car ahead and the leader. Tire badges show the compound initial and Age counts laps on that set. The tower's pace arrows show engine-reported Push, Balanced (dash) or Conserve. The cards show current calls. Pace persists until changed. Pit calls apply once. Push trades wear and mistake risk for speed. Conserve does the reverse. For a dry strategy use at least two different slick compounds per car to avoid a tire-rule disqualification. The engine checks legality at the finish.

## Vercel

Use the repository root with Vite. The included vercel.json builds dist with npm run build. Vercel runs [api/races.py](api/races.py) as a [file-based Python function](https://vercel.com/docs/functions/runtimes/python/api-directory) on the same origin. Python 3.12 and the engine archive are pinned. No database, separate backend, environment variables or API keys are required. Do not deploy only the dist directory or rewrite /api/* to index.html.

The [hosted game](https://f1game-xi.vercel.app/) should show all 22 drivers. If a lap request fails, retry in the same tab to keep your queued calls. A missing function shows the HTTP status. A successful POST to /api/races with an empty JSON object returns HTTP 201 with the grid.

## Scope and engine behavior

- Each tab keeps its race ID and confirmed order history in memory. Refresh or restart begins a new race with the same custom 22-car grid and seed 2026. Every request replays the orders in the real engine, up to 52 laps. This makes retries deterministic even when Vercel routes them to a different instance.
- The engine supplies results, race control, timing, AI, compounds, tire age and available sets. The circuit animates the engine’s order and events. The engine provides no corner timestamps, GPS data or exact stationary service times, so pass locations, spacing and dwell times are schematic.
- Map spacing follows each car’s interval to the car ahead, scaled by the leader’s lap time. The grid spreads into the first buffered intervals. From then on, gaps ease toward the latest confirmed timing or settle as cars merge after stops. Tight groups get extra room so numbers stay legible. When the field stretches out, longer gaps compress to keep everyone in order on one circuit. Read exact seconds in the tower.
- The map uses the buffered lap’s OVERTAKE events to show cars pulling alongside and swapping places. The tower and driver badges follow the illustrated positions. A dash replaces a timing value when the prior interval no longer fits the displayed order. New calls can revise an unconfirmed sequence. The engine’s completed lap remains authoritative.
- The leader reaches pit entry at the lap boundary. Once the engine confirms PIT_STOP, the car enters the separate lane as it reaches the fork. The animation continues into the next lap so a last-second cancellation can still be honored. Cars hold at separate boxes and merge through the same exit in the engine’s order. A final-lap stop plays out before the classification screen. Reduced motion shows confirmed positions without the moving sequence.
- Each lap runs for the change in the leader’s engine-reported cumulative race time, divided by the chosen speed. For example, a 96-second lap takes about 12 seconds at 8×. Changing speed preserves elapsed race time. The map timer shows simulated lap time and the deadline shows real seconds at the selected speed.
- Vercel computes the pending lap with both current orders. A mid-lap edit requests a replacement result from the same confirmed history. Only the latest result enters confirmed history at the line. Late responses hold the race at the line, and connection errors pause for retry. Playback speed never enters the simulation. Because the engine steps by lap, the final pace choice applies to the whole lap. True changes within a sector would require upstream engine support.
- The engine skips ordinary pit processing on the opening lap and on a red-flag standing restart. Calls are blocked then. The engine may retain the previous reported pace during a standing launch. Both selected pace orders are explicitly resent on every lap. Compound calls use the engine's fresh-first selection, which may return a used set. Special red-flag tire swaps are outside this milestone.
- POST /api/races with an empty JSON object to start. For a snapshot, send the returned id, the completed lap count as lap and an array named history with one two-car order map per completed lap. Include driver_orders to advance once. A conflicting history length returns HTTP 409. Invalid orders return HTTP 422. The API accepts no client-provided engine state. Clients can replay different strategies independently from the same history.

## Verification for contributors

Use a current Node.js and Python 3.12 or newer. These commands test the Vercel deployment and compare it with an independent engine run. They do not start a game server.

```sh
npm ci
npm run build
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/f1sim2026-demo --circuit Silverstone --seed 42 --wet-late
npm test
npx playwright install chromium --only-shell
npm run test:browser
```

The Python tests check duplicate requests, validation and parity with an uninterrupted engine run. Playwright advances the browser clock on the hosted site, checks all four speeds and pause, and captures the two accepted orders from each lap. A separate Python process runs those orders directly through the pinned engine. The test compares the grid, all 52 race states and the rendered classification, then checks restart. Spacing checks compare 0.6 and 4 second intervals, changes without a position swap, a field spanning multiple laps and actual SVG marker distances after pit exit. Motion checks sample every engine pass and pit stop, including side-by-side crossings, stationary boxes, merge rank and continuity across the timing line. Additional tests exercise HTTP 404, a lost pit confirmation and a late call that crosses the deadline. Set `RACE_TEST_URL` to target a different accessible Vercel deployment. Screenshots go under test-results/.

## Credits

[F1 Pitwall Lab 1.1.0](https://github.com/aggie7375/f1-pitwall-lab/tree/c47044d2d074f42adc354ad029b70affc3160e61) by Agathiya Ramalingam is pinned in requirements.txt with the upstream dependency versions. See [engine MIT license](ENGINE-LICENSE), [API](https://github.com/aggie7375/f1-pitwall-lab/blob/c47044d2d074f42adc354ad029b70affc3160e61/docs/api.md) and [upstream data and licensing notes](https://github.com/aggie7375/f1-pitwall-lab/blob/c47044d2d074f42adc354ad029b70affc3160e61/DATA_AND_LICENSING.md). The engine uses fitted data derived from OpenF1 / Bruno Godefroy (CC BY-NC-SA 4.0) and FastF1 / Jolpica. No raw timing data is included here.

Original SVG helmets and track illustration. Layout references include [Silverstone's circuit map](https://www.fia.com/sites/default/files/decision-document/2022%20Silverstone%20Event%20-%20Circuit%20map%20-%20Silverstone%202022.pdf) and [f1-circuits geography](https://github.com/bacinger/f1-circuits). Barlow, Barlow Condensed and Inter are self-hosted through Fontsource. Interface symbols use Lucide. See [third-party notices](public/licenses).

See [Milestones](MILESTONES.md) for the current stopping point.
