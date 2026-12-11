from concurrent.futures import ThreadPoolExecutor
from unittest import TestCase

from f1sim2026 import RaceEngine
from server import CONFIG, GRID, SEED, InvalidCall, Race, StaleLap


def orders(lap, pace="BALANCED", tire=None):
    pia = {"pace_mode": "BALANCED", "pit_this_lap": tire is not None}
    if tire is not None:
        pia["next_compound"] = tire
    return {"lap": lap, "driver_orders": {
        "NOR": {"pace_mode": pace, "pit_this_lap": False},
        "PIA": pia,
    }}


class RaceTest(TestCase):
    def setUp(self):
        self.race = Race()

    def test_isolated_repeatable_grid(self):
        other = Race()
        grid = self.race.snapshot()
        self.assertNotEqual(grid["id"], other.id)
        self.assertEqual([c["driver_code"] for c in grid["state"]["cars"]], GRID)
        self.assertEqual(len(set(GRID)), 22)
        self.assertEqual(grid["state"]["total_laps"], 52)
        self.race.snapshot(orders(0))
        self.assertEqual(grid["state"], other.snapshot()["state"])

    def test_validate_before_stepping(self):
        with self.assertRaisesRegex(InvalidCall, "lap 2"):
            self.race.snapshot(orders(0, tire="HARD"))
        prior = self.race.snapshot(orders(0))
        wrong = orders(1)
        wrong["driver_orders"]["VER"] = wrong["driver_orders"].pop("NOR")
        for body in (wrong, orders(1, "AUTO"), orders(1, tire="UNKNOWN"), orders(1, tire=""), {}):
            with self.assertRaises(InvalidCall):
                self.race.snapshot(body)
            self.assertEqual(prior, self.race.snapshot())

    def test_standing_restart(self):
        self.race.engine.reset({**CONFIG, "red_flag_laps": [1]}, seed=SEED)
        self.assertIn("standing restart", self.race.snapshot(orders(0))["pit_closed"])
        with self.assertRaisesRegex(InvalidCall, "standing restart"):
            self.race.snapshot(orders(1, tire="HARD"))
        self.assertIsNone(self.race.snapshot(orders(1))["pit_closed"])

    def test_concurrent_stop_and_stale_retry(self):
        self.race.snapshot(orders(0))

        def attempt(_):
            try:
                return self.race.snapshot(orders(1, "PUSH", "HARD"))["state"]["lap"]
            except StaleLap:
                return None

        with ThreadPoolExecutor(8) as pool:
            outcomes = list(pool.map(attempt, range(8)))
        self.assertEqual(outcomes.count(2), 1)
        self.assertEqual(outcomes.count(None), 7)
        state = self.race.snapshot(orders(2, "PUSH"))["state"]
        cars = {c["driver_code"]: c for c in state["cars"]}
        self.assertEqual(cars["NOR"]["pace_mode"], "PUSH")
        self.assertEqual(cars["NOR"]["pit_laps"], [])
        self.assertEqual(cars["PIA"]["pace_mode"], "BALANCED")
        self.assertEqual(cars["PIA"]["pit_laps"], [2])
        self.assertEqual(cars["PIA"]["compound"], "HARD")
        self.assertEqual(cars["PIA"]["tire_age_laps"], 1)

    def test_pace_changes_timing(self):
        baseline = Race()
        for lap in (0, 1):
            a = baseline.snapshot(orders(lap))["state"]
            b = self.race.snapshot(orders(lap, "PUSH" if lap else "BALANCED"))["state"]
        def norris(s):
            return next(c for c in s["cars"] if c["driver_code"] == "NOR")
        self.assertNotEqual(norris(a)["last_lap_time_s"], norris(b)["last_lap_time_s"])

    def test_exact_engine_parity_to_finish(self):
        reference = RaceEngine()
        reference.reset(CONFIG, seed=SEED)
        for lap in range(52):
            call = orders(lap, "PUSH" if lap else "BALANCED", "HARD" if lap == 1 else None)
            if lap == 19:
                call["driver_orders"]["NOR"].update(pit_this_lap=True, next_compound="HARD")
            actual = self.race.snapshot(call)["state"]
            expected = reference.step({"driver_orders": call["driver_orders"]})
            self.assertEqual(actual, expected)
        self.assertTrue(actual["finished"])
        with self.assertRaisesRegex(InvalidCall, "finished"):
            self.race.snapshot(orders(52))
