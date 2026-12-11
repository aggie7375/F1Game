"""Local, single-process HTTP adapter for F1 Pitwall Lab."""
import argparse
import json
import re
from collections import OrderedDict
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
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
DIST = Path(__file__).parent / "dist"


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


def validate(state, body):
    if type(body.get("lap")) is not int or body["lap"] != state["lap"]:
        raise StaleLap("Lap already advanced. Check the updated orders.")
    if state["finished"]:
        raise InvalidCall("Race finished. Restart to race again.")
    players = {d["driver_code"]: d for d in state["player_drivers"]}
    orders = body.get("driver_orders")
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


class Race:
    def __init__(self):
        self.id = uuid4().hex
        self.lock = Lock()
        self.engine = RaceEngine()
        self.engine.reset(CONFIG, seed=SEED)

    def snapshot(self, body=None):
        # The lap number is the revision. Only one request can consume it.
        with self.lock:
            state = self.engine.get_state()
            if body is not None:
                state = self.engine.step(validate(state, body))
            return {"id": self.id, "state": state, "pit_closed": pit_closure(state)}


sessions: OrderedDict[str, Race] = OrderedDict()
sessions_lock = Lock()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def respond(self, status, data):
        encoded = json.dumps(data, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        if self.path.startswith("/api/"):
            self.api(None)
        else:
            super().do_GET()

    def do_POST(self):
        try:
            if self.headers.get_content_type() != "application/json":
                raise ValueError()
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 4096:
                raise ValueError()
            body = json.loads(self.rfile.read(size))
            if not isinstance(body, dict):
                raise ValueError()
        except ValueError:
            return self.respond(400, {"error": "Expected a JSON order."})
        self.api(body)

    def api(self, body):
        if self.path == "/api/races" and body is not None:
            race = Race()
            with sessions_lock:
                sessions[race.id] = race
                if len(sessions) > 64:
                    sessions.popitem(last=False)
            return self.respond(201, race.snapshot())
        match = re.fullmatch(r"/api/races/([0-9a-f]{32})" + ("/advance" if body is not None else ""), self.path)
        with sessions_lock:
            race = sessions.get(match[1]) if match else None
            if race:
                sessions.move_to_end(race.id)
        if not race:
            return self.respond(404, {"error": "Session expired. Reload for a new race."})
        try:
            self.respond(200, race.snapshot(body))
        except StaleLap as exc:
            self.respond(409, {**race.snapshot(), "error": str(exc)})
        except InvalidCall as exc:
            self.respond(422, {"error": str(exc)})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8000)
    port = parser.parse_args().port
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        print(f"Quick Race • http://127.0.0.1:{port}", flush=True)
        server.serve_forever()
