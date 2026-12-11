"""Independent, uninterrupted engine run for the hosted browser test."""
import json
import sys

from f1sim2026 import RaceEngine
from api.races import CONFIG, SEED

engine = RaceEngine()
states = [engine.reset(CONFIG, seed=SEED)]
for orders in json.load(sys.stdin):
    states.append(engine.step({"driver_orders": orders}))
json.dump(states, sys.stdout, allow_nan=False)
