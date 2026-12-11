"""One stateless Python function shared by Vercel and the local server."""
import json
import re
from http.server import BaseHTTPRequestHandler
from uuid import uuid4

from f1sim2026 import RaceEngine

GRID = "VER RUS NOR LEC ANT PIA HAM HAD GAS ALB SAI ALO BEA LAW HUL COL OCO LIN BOR STR PER BOT".split()
CONFIG = {
    "circuit": "Silverstone",
    "grid_mode": "custom",
    "custom_grid": GRID,
    "player_team": "McLaren",
    "starting_compounds": {"NOR": "MEDIUM", "PIA": "SOFT"},
}
SEED = 2026


class InvalidCall(ValueError):
    pass


class StaleLap(InvalidCall):
    pass


def pit_closure(state):
    # Standing launches bypass RaceEngine's normal pit processing.
    if state["finished"]:
        return "Race finished."
    if not state["lap"]:
        return "Pits open on lap 2."
    if state["track_status"] == "RED_FLAG":
        return "Pit stops unavailable on a standing restart."
    return None


def validate(state, orders):
    if state["finished"]:
        raise InvalidCall("Race finished. Restart to race again.")
    players = {d["driver_code"]: d for d in state["player_drivers"]}
    if not isinstance(orders, dict) or orders.keys() != players.keys():
        raise InvalidCall("Send one order for each McLaren driver.")
    for code, order in orders.items():
        if not isinstance(order, dict) or order.keys() - {"pace_mode", "pit_this_lap", "next_compound"}:
            raise InvalidCall(f"{code} • Invalid order.")
        if order.get("pace_mode") not in ("CONSERVE", "BALANCED", "PUSH"):
            raise InvalidCall(f"{code} • Select Conserve, Balanced or Push.")
        if type(order.get("pit_this_lap")) is not bool:
            raise InvalidCall(f"{code} • Choose stay out or box.")
        if order["pit_this_lap"]:
            driver = players[code]
            if driver["status"] != "RUNNING":
                raise InvalidCall(f"{code} has retired.")
            if reason := pit_closure(state):
                raise InvalidCall(reason)
            if order.get("next_compound") not in [s["compound"] for s in driver["available_tire_sets"]]:
                raise InvalidCall(f"{code} • Select an available tire compound.")
        elif order.get("next_compound") is not None:
            raise InvalidCall(f"{code} • Select Box to change tires.")
    return {"driver_orders": orders}


def simulate(body):
    """Rebuild only from validated orders. Never accept engine state or paths."""
    if not body:
        body = {"id": uuid4().hex, "lap": 0, "history": []}
    race_id = body.get("id")
    history = body.get("history")
    if not isinstance(race_id, str) or not re.fullmatch(r"[a-f0-9]{32}", race_id):
        raise InvalidCall("Missing or invalid race ID. Reload to start again.")
    if not isinstance(history, list) or body.keys() - {"id", "lap", "history", "driver_orders"}:
        raise InvalidCall("Expected a list of confirmed orders.")
    if type(body.get("lap")) is not int or body["lap"] != len(history):
        raise StaleLap("Lap and confirmed orders disagree. Retry the lap.")

    engine = RaceEngine()
    state = engine.reset(CONFIG, seed=SEED)
    if len(history) > state["total_laps"]:
        raise InvalidCall("Too many laps for Silverstone.")
    for orders in history:
        state = engine.step(validate(state, orders))
    if "driver_orders" in body:
        state = engine.step(validate(state, body["driver_orders"]))
    return {"id": race_id, "state": state, "pit_closed": pit_closure(state)}


def handle_post(request: BaseHTTPRequestHandler):
    try:
        if request.headers.get_content_type() != "application/json":
            raise ValueError()
        size = int(request.headers.get("Content-Length", "0"))
        if not 0 < size <= 32_768:
            raise ValueError()
        body = json.loads(request.rfile.read(size))
        if not isinstance(body, dict):
            raise ValueError()
    except (ValueError, RecursionError):
        status, data = 400, {"error": "Expected a JSON order under 32 KiB."}
    else:
        try:
            status, data = (200 if body else 201), simulate(body)
        except StaleLap as exc:
            status, data = 409, {"error": str(exc)}
        except InvalidCall as exc:
            status, data = 422, {"error": str(exc)}

    encoded = json.dumps(data, allow_nan=False, separators=(",", ":")).encode()
    request.send_response(status)
    request.send_header("Content-Type", "application/json")
    request.send_header("Cache-Control", "no-store")
    request.send_header("Content-Length", str(len(encoded)))
    request.end_headers()
    request.wfile.write(encoded)


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        handle_post(self)
