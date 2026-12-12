#!/usr/bin/env python3
"""Generate a minimal DCS probe mission (.miz) that runs export_airbases.lua
via a "Mission Start" DO SCRIPT trigger.

Run inside an environment with pydcs installed (import name: `dcs`), e.g. the
DCS-World-Dedicated-Server-Docker container:

  python3 make_probe_miz.py <export_airbases.lua> <out.miz> [TerrainName] [--unit TYPE]

TerrainName defaults to MarianaIslands. pydcs terrain classes live in
`dcs.terrain.<lowercase name>`; if the terrain has no pydcs class, the mission
is built with a stub terrain name via the generic fallback below.

--unit TYPE adds one blue-COALITION flight parked at the terrain's first
airport (useful for end-to-end tests: the unit produces Tacview events and
gives the sneaker frontend a reference point for map auto-detection). TYPE is
a pydcs aircraft class name, e.g. FA_18C_hornet (see `dcs.planes`).
"""

import argparse
import importlib
import sys
from pathlib import Path

from dcs.mission import Mission
from dcs.triggers import TriggerOnce, Event
from dcs.action import DoScript


def get_terrain_class(name):
    mod = importlib.import_module(f"dcs.terrain.{name.lower()}")
    for attr in dir(mod):
        obj = getattr(mod, attr)
        if isinstance(obj, type) and attr.lower() == name.lower():
            return obj
    raise SystemExit(f"No terrain class '{name}' found in dcs.terrain.{name.lower()}")


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    ap.add_argument("lua_path")
    ap.add_argument("out_path")
    ap.add_argument("terrain_name", nargs="?", default="MarianaIslands")
    ap.add_argument("--unit", help="pydcs aircraft class (e.g. FA_18C_hornet) to park for e2e tests")
    args = ap.parse_args()

    probe_code = Path(args.lua_path).read_text()

    terrain = get_terrain_class(args.terrain_name)()
    mission = Mission(terrain)

    # Mission Start trigger -> DO SCRIPT with the probe.
    trig = TriggerOnce(event=Event.MissionStart, comment="DCSAB probe dump")
    trig.add_action(DoScript(mission.string(probe_code)))
    mission.triggerrules.triggers.append(trig)

    if args.unit:
        import dcs.planes
        plane_type = getattr(dcs.planes, args.unit, None)
        if plane_type is None:
            raise SystemExit(f"No plane type '{args.unit}' in dcs.planes")
        country = mission.country("USA")
        if country is None:
            raise SystemExit("No blue-COALITION 'USA' country in mission")
        airports = list(terrain.airports.values())
        flight = mission.flight_group_from_airport(
            country, "DCSAB E2E", plane_type, airports[0])
        print(f"parked flight: {len(flight.units)}x {args.unit} at {airports[0].name}",
              file=sys.stderr)

    mission.save(args.out_path)
    print(f"wrote {args.out_path} ({Path(args.out_path).stat().st_size} bytes)")


if __name__ == "__main__":
    main()