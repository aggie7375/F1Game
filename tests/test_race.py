import json
from concurrent.futures import ThreadPoolExecutor
from unittest import TestCase
from unittest.mock import patch

from f1sim2026 import RaceEngine
from api.races import CONFIG, GRID, SEED, InvalidCall, StaleLap, simulate


def orders(pace="BALANCED", tire=None):
    pia = {"pace_mode": "BALANCED", "pit_this_lap": tire is not None}
    if tire is not None:
        pia["next_compound"] = tire
    return {
        "NOR": {"pace_mode": pace, "pit_this_lap": False},
        "PIA": pia,
    }


class RaceTest(TestCase):
    def setUp(self):
        self.grid = simulate({})
        self.race = {"id": self.grid["id"], "lap": 0, "history": []}

    def advance(self, call):
        snapshot = simulate({**self.race, "driver_orders": call})
        self.race["history"].append(call)
        self.race["lap"] += 1
        return snapshot["state"]

    def test_isolated_repeatable_grid(self):
        other = simulate({})
        self.assertNotEqual(self.grid["id"], other["id"])
        self.assertEqual([c["driver_code"] for c in self.grid["state"]["cars"]], GRID)
        self.assertEqual(len(set(GRID)), 22)
        self.assertEqual(self.grid["state"]["total_laps"], 52)
        self.advance(orders())
        self.assertEqual(self.grid["state"], other["state"])

    def test_validate_before_stepping(self):
        with self.assertRaisesRegex(InvalidCall, "lap 2"):
            self.advance(orders(tire="HARD"))
        prior = self.advance(orders())
        wrong = orders()
        wrong["VER"] = wrong.pop("NOR")
        for call in (wrong, orders("AUTO"), orders(tire="UNKNOWN"), orders(tire=""), {}, None):
            with self.assertRaises(InvalidCall):
                self.advance(call)
            self.assertEqual(prior, simulate(self.race)["state"])

    def test_no_unvalidated_replay(self):
        for body in ({"id": "invalid"}, {"history": None}, {"state": {}},
                     {"lap": 1, "history": [orders(tire="HARD")]},
                     {"lap": 53, "history": [orders()]*53}):
            with self.assertRaises(InvalidCall):
                simulate({**self.race, **body})
        with self.assertRaises(StaleLap):
            simulate({**self.race, "lap": 1})

    @patch.dict(CONFIG, red_flag_laps=[1])
    def test_standing_restart(self):
        self.advance(orders())
        self.assertIn("standing restart", simulate(self.race)["pit_closed"])
        with self.assertRaisesRegex(InvalidCall, "standing restart"):
            self.advance(orders(tire="HARD"))
        self.advance(orders())
        self.assertIsNone(simulate(self.race)["pit_closed"])

    def test_concurrent_retries_are_idempotent(self):
        self.advance(orders())
        call = orders("PUSH", "HARD")
        payload = json.dumps({**self.race, "driver_orders": call})
        with ThreadPoolExecutor(8) as pool:
            outcomes = list(pool.map(lambda _: simulate(json.loads(payload)), range(8)))
        expected = self.advance(call)
        self.assertEqual(expected["lap"], 2)
        self.assertTrue(all(s["state"] == expected for s in outcomes))
        state = self.advance(orders("PUSH"))
        cars = {c["driver_code"]: c for c in state["cars"]}
        self.assertEqual(cars["NOR"]["pace_mode"], "PUSH")
        self.assertEqual(cars["NOR"]["pit_laps"], [])
        self.assertEqual(cars["PIA"]["pace_mode"], "BALANCED")
        self.assertEqual(cars["PIA"]["pit_laps"], [2])
        self.assertEqual(cars["PIA"]["compound"], "HARD")
        self.assertEqual(cars["PIA"]["tire_age_laps"], 1)

    def test_pace_changes_timing(self):
        self.advance(orders())
        a = simulate({**self.race, "driver_orders": orders()})["state"]
        b = self.advance(orders("PUSH"))
        def norris(s):
            return next(c for c in s["cars"] if c["driver_code"] == "NOR")
        self.assertNotEqual(norris(a)["last_lap_time_s"], norris(b)["last_lap_time_s"])

    def test_exact_engine_parity_to_finish(self):
        reference = RaceEngine()
        reference.reset(CONFIG, seed=SEED)
        for lap in range(52):
            call = orders("PUSH" if lap else "BALANCED", "HARD" if lap == 1 else None)
            if lap == 19:
                call["NOR"].update(pit_this_lap=True, next_compound="HARD")
            actual = self.advance(call)
            expected = reference.step({"driver_orders": call})
            self.assertEqual(actual, expected)
        self.assertTrue(actual["finished"])
        with self.assertRaisesRegex(InvalidCall, "finished"):
            self.advance(orders())
