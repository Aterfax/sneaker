#!/usr/bin/env python3
"""Parse DCSAB probe lines (see export_airbases.lua) from a DCS log file and
convert them into sneaker's airbase JSON format.

Usage:
  # 1. Parse a log file, save the raw faithful dump:
  python3 parse_extract.py parse <dcs.log> -o extracted-data/<map>.raw.json

  # 2. Convert the raw dump to sneaker's RawAirbaseData format:
  python3 parse_extract.py convert extracted-data/<map>.raw.json \
      -o extracted-data/<map>.json

  # 3. Compare a fresh extraction against the tracked 2022 data:
  python3 parse_extract.py compare extracted-data/<map>.json \
      src/data/airbases/<map>.json

Data policy: extraction output goes to gitignored local dirs only (user
decision 2026-12-11) — never commit freshly extracted DCS map data.
"""

import argparse
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

# env.info lines appear in dcs.log possibly prefixed with timestamps/log levels.
LINE_RE = re.compile(r"(DCSAB;.*)")


def _num(s):
    """Parse a numeric field; return int when integral, else float, else raw str."""
    if s is None or s == "?" or s == "":
        return None
    try:
        f = float(s)
    except ValueError:
        return s
    if f == int(f) and abs(f) < 2**53 and "." not in s and "e" not in s.lower():
        return int(f)
    return f


def parse_text(text):
    """Parse DCSAB lines -> structured dump."""
    out = {
        "version": None,
        "theatre": None,
        "counts": [],
        "errors": [],
        "airbases": {},  # id -> record
        "runways": defaultdict(list),  # id -> [record]
        "parking": defaultdict(list),  # id -> [record]
        "desc": {},  # id -> flat dict
        "line_count": 0,
    }
    for m in LINE_RE.finditer(text):
        line = m.group(1).strip()
        if not line:
            continue
        out["line_count"] += 1
        parts = line.split(";")
        tag = parts[1] if len(parts) > 1 else ""

        if tag == "VERSION":
            out["version"] = parts[2] if len(parts) > 2 else None
        elif tag == "THEATRE":
            out["theatre"] = parts[2] if len(parts) > 2 else None
        elif tag == "COUNT":
            out["counts"].append(_num(parts[2]) if len(parts) > 2 else None)
        elif tag == "ERROR":
            out["errors"].append(";".join(parts[2:]))
        elif tag == "AIRBASE":
            # AIRBASE;<id>;<cat>;<cat2>;<name>;<callsign>;<lat>;<lon>;<alt>
            if len(parts) < 9:
                out["errors"].append("short AIRBASE line: " + line)
                continue
            aid = parts[2]
            rec = {
                "id": _num(aid),
                "cat": _num(parts[3]),
                "cat2": _num(parts[4]) if parts[4] not in ("", "?") else None,
                "name": parts[5],
                "callsign": parts[6],
                "point": [_num(parts[7]), _num(parts[8]), _num(parts[9]) if len(parts) > 9 else None],
            }
            out["airbases"][aid] = rec
        elif tag == "RUNWAY":
            # RUNWAY;<airbase_id>;<name>;<course_rad>;<length>;<width>;<x>;<y>;<z>
            if len(parts) < 10:
                out["errors"].append("short RUNWAY line: " + line)
                continue
            out["runways"][parts[2]].append({
                "Name": _num(parts[3]),
                "course": _num(parts[4]),
                "length": _num(parts[5]),
                "width": _num(parts[6]),
                "position": {"x": _num(parts[7]), "y": _num(parts[8]), "z": _num(parts[9])},
            })
        elif tag == "PARKING":
            # PARKING;<airbase_id>;<term_index>;<term_type>;<dist_rw>;<x>;<y>;<z>
            if len(parts) < 9:
                continue
            out["parking"][parts[2]].append({
                "Term_Index": _num(parts[3]),
                "Term_Type": _num(parts[4]),
                "fDistToRW": _num(parts[5]),
                "position": {"x": _num(parts[6]), "y": _num(parts[7]), "z": _num(parts[8])},
            })
        elif tag == "DESC":
            # DESC;<airbase_id>;<path>=<value>;...  (segments may contain no ';')
            if len(parts) < 3:
                continue
            flat = out["desc"].setdefault(parts[2], {})
            for seg in parts[3:]:
                if "=" not in seg:
                    continue
                k, v = seg.split("=", 1)
                flat[k] = _num(v)
        # DONE and unknown tags ignored

    # Merge runways/parking/desc into airbase records.
    for aid, rec in out["airbases"].items():
        rec["runways"] = out["runways"].get(aid, [])
        rec["parking"] = out["parking"].get(aid, [])
        rec["desc"] = out["desc"].get(aid, {})
    return out


def _round_g(v, sig=14):
    """Round a float to `sig` significant digits, matching the style of the
    tracked src/data/airbases/*.json exports (e.g. 14.174905098823)."""
    if isinstance(v, float):
        return float(f"%.{sig}g" % v)
    return v


def _desc_to_tracked(flat):
    """Convert the probe's flat DESC key/value map to the tracked desc shape:
    {_origin: "", attributes: {...}, category, displayName, life, typeName}.
    Flat keys of the form "attributes.X=v" nest under attributes; "true"/"false"
    strings become booleans (tracked files store real booleans)."""
    def conv(v):
        if isinstance(v, str):
            if v == "true":
                return True
            if v == "false":
                return False
        return _round_g(v)

    out = {}
    attributes = {}
    for k, v in flat.items():
        if k.startswith("attributes."):
            attributes[k[len("attributes."):]] = conv(v)
        else:
            out[k] = conv(v)
    # canonical key order used by the tracked files
    ordered = {}
    if "_origin" in out:
        v = out.pop("_origin")
        # tracked files store an empty string, not null
        ordered["_origin"] = "" if v is None else v
    if attributes:
        ordered["attributes"] = attributes
    for k in ("category", "displayName", "life", "typeName"):
        if k in out:
            ordered[k] = out.pop(k)
    for k in sorted(out):
        ordered[k] = out[k]
    return ordered


def _runway_to_tracked(rw):
    """Reorder runway keys to the tracked style: Name, course, length,
    position, width; round floats to 14 significant digits."""
    out = {"Name": rw.get("Name")}
    for k in ("course", "length"):
        if k in rw:
            out[k] = _round_g(rw[k])
    if "position" in rw:
        pos = rw["position"]
        out["position"] = {c: _round_g(pos[c]) for c in ("x", "y", "z") if c in pos}
    if "width" in rw:
        out["width"] = _round_g(rw["width"])
    for k in rw:
        if k not in out:
            out[k] = _round_g(rw[k])
    return out


def to_sneaker(parsed):
    """Convert a parsed dump to sneaker's airbase JSON format:
    { "<callsign>": { callsign, cat, desc, id, point:[lat,lng,elev],
                      runways:[{Name, course, length, position, width}] } }
    Matches the shape AND style of the tracked src/data/airbases/*.json files
    (compact single-line JSON, 14 significant digits, nested desc.attributes).
    """
    result = {}
    for rec in parsed["airbases"].values():
        cs = rec["callsign"]
        if cs in result:
            print(f"warning: duplicate callsign '{cs}' (ids {result[cs]['id']} / {rec['id']})", file=sys.stderr)
        result[cs] = {
            "callsign": cs,
            "cat": rec["cat"],
            "desc": _desc_to_tracked(rec["desc"]),
            "id": rec["id"],
            "point": [_round_g(p) for p in rec["point"]],
            "runways": [_runway_to_tracked(rw) for rw in rec["runways"]],
        }
    return result


def _dist_m(a, b):
    """Rough metres distance between two [lat,lng] pairs (equirectangular)."""
    import math
    lat1, lon1 = a
    lat2, lon2 = b
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    x = dlon * math.cos(math.radians((lat1 + lat2) / 2))
    y = dlat
    return math.hypot(x, y) * 6371000


def compare(new, old):
    """Compare fresh extraction (new) vs tracked data (old). Returns report str."""
    lines = []
    new_keys, old_keys = set(new), set(old)
    only_new = sorted(new_keys - old_keys)
    only_old = sorted(old_keys - new_keys)
    if only_new:
        lines.append(f"In fresh extraction only ({len(only_new)}): {', '.join(only_new)}")
    if only_old:
        lines.append(f"In tracked data only ({len(only_old)}): {', '.join(only_old)}")

    for k in sorted(new_keys & old_keys):
        n, o = new[k], old[k]
        # position delta
        try:
            d = _dist_m(n["point"][:2], o["point"][:2])
            flag = "OK " if d < 500 else "DIFF"
            lines.append(f"{flag} {k}: position delta {d:.1f} m (fresh {n['point']} vs tracked {o['point']})")
        except Exception as e:  # noqa: BLE001
            lines.append(f"ERR  {k}: position compare failed: {e}")
        # runway count + courses
        nr, orr = n.get("runways", []), o.get("runways", [])
        if len(nr) != len(orr):
            lines.append(f"DIFF {k}: runway count {len(nr)} (fresh) vs {len(orr)} (tracked)")
        for i in range(min(len(nr), len(orr))):
            c1, c2 = nr[i].get("course"), orr[i].get("course")
            n1, n2 = nr[i].get("Name"), orr[i].get("Name")
            if isinstance(c1, (int, float)) and isinstance(c2, (int, float)):
                import math
                # course is negative radians; compare mod 2pi
                d = abs((c1 - c2 + math.pi) % (2 * math.pi) - math.pi)
                lines.append(f"     {k} rwy[{i}] Name {n1}/{n2} course diff {math.degrees(d):.2f} deg")
            else:
                lines.append(f"     {k} rwy[{i}] Name {n1}/{n2} course {c1}/{c2} (non-numeric)")
    return "\n".join(lines) if lines else "IDENTICAL key sets"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("parse", help="parse DCSAB lines from a log file")
    p.add_argument("log", help="path to dcs.log (or any file containing DCSAB; lines)")
    p.add_argument("-o", "--out", required=True, help="output raw JSON path")
    p.add_argument("--include-parking", action="store_true", help="keep parking records in raw output")

    p = sub.add_parser("convert", help="convert raw dump JSON to sneaker airbase format")
    p.add_argument("raw", help="raw JSON produced by 'parse'")
    p.add_argument("-o", "--out", required=True, help="output sneaker-format JSON path")

    p = sub.add_parser("compare", help="compare fresh extraction vs tracked sneaker data")
    p.add_argument("fresh", help="fresh sneaker-format JSON")
    p.add_argument("tracked", help="tracked src/data/airbases/*.json")

    args = ap.parse_args()

    if args.cmd == "parse":
        text = Path(args.log).read_text(errors="replace")
        parsed = parse_text(text)
        if not parsed["airbases"]:
            print("ERROR: no DCSAB;AIRBASE lines found — is the probe loaded and a mission running?", file=sys.stderr)
            sys.exit(1)
        print(f"theatre={parsed['theatre']} probe={parsed['version']} airbases={len(parsed['airbases'])} "
              f"lines={parsed['line_count']} errors={len(parsed['errors'])}", file=sys.stderr)
        for e in parsed["errors"][:10]:
            print(f"  probe error: {e}", file=sys.stderr)
        out = {
            "theatre": parsed["theatre"],
            "probe_version": parsed["version"],
            "airbases": list(parsed["airbases"].values()),
        }
        if args.include_parking:
            pass  # parking already embedded in airbase records
        else:
            for ab in out["airbases"]:
                ab.pop("parking", None)
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(json.dumps(out, indent=1) + "\n")
        print(f"wrote {args.out}", file=sys.stderr)

    elif args.cmd == "convert":
        raw = json.loads(Path(args.raw).read_text())
        # Rebuild a parsed-shaped dict from the raw file.
        parsed = {"airbases": {}}
        for rec in raw["airbases"]:
            parsed["airbases"][str(rec["id"])] = rec
        sneaker = to_sneaker(parsed)
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        # Compact single-line JSON, matching the tracked src/data/airbases style.
        Path(args.out).write_text(json.dumps(sneaker) + "\n")
        print(f"wrote {args.out} ({len(sneaker)} airbases)", file=sys.stderr)

    elif args.cmd == "compare":
        fresh = json.loads(Path(args.fresh).read_text())
        tracked = json.loads(Path(args.tracked).read_text())
        print(compare(fresh, tracked))


if __name__ == "__main__":
    main()
