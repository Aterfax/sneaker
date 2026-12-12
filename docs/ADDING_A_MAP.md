# Adding a new map

Sneaker auto-detects which DCS map a server is running from the Tacview
reference point (`ReferenceLatitude`/`ReferenceLongitude` on the global object)
and matches it against decimal bounding boxes in `src/App.tsx`. Map support
lives in five places that must stay in sync:

| Piece | Path | Purpose |
| --- | --- | --- |
| Airbase data | `src/data/airbases/<name>.json` | Raw airbase export (see `src/types/airbase.ts`) |
| Map module | `src/dcs/maps/<Name>.ts` | `name`, `center` (initial view), `magDec`, `extents` (array of geographic bounds, drawn as outlines), airports |
| Detection | `src/App.tsx` | Import + `refLat`/`refLng` bounding-box branch |
| Notes | `map_sizes.txt` | Human-readable extent notes per map |
| Registry | `src/dcs/mapRegistry.ts` | Exploration mode (`/explore`) listing |

The scripts in this directory automate the first four and keep them consistent.
The registry entry is manual (`add-map.js` does not touch it); `check-maps`
warns when a map module is missing from it.

## 1. Scaffold the map

```sh
node scripts/add-map.js MapName \
  --lat-min N --lat-max N --lng-min N --lng-max N \
  [--center-lat N --center-lng N] [--mag-dec N] \
  [--airbases export.json] [--data-file name]
```

(or `yarn add-map MapName ...`)

This creates the map module and airbase data file, patches `src/App.tsx`
(import + detection branch, inserted before the "Failed to detect map"
fallback), and appends the box to `map_sizes.txt`. It refuses to run if the
map already exists, and validates any `--airbases` export against the shape
the UI actually consumes.

Notes:

- **MapName** must be PascalCase and match the module file name (the checker
  enforces this).
- **Bounding box**: the decimal extent used for auto-detection. Existing
  boxes are recorded in `map_sizes.txt`. Boxes that overlap are allowed but
  the *first* matching branch wins, so if two maps genuinely overlap (e.g.
  Normandy / The Channel), branch order decides — `check-maps` warns about
  overlaps so you can decide deliberately.
- **center** is only the initial map view (`src/components/Map.tsx`); it
  defaults to the box center.
- **magDec** (magnetic deviation) is added to bearings for BRAA display
  (`src/util.tsx`). Defaults to `0` — set it from a World Magnetic Model
  lookup for the map's region if you want accurate magnetic bearings.

## 2. Provide airbase data

The airbase file is a JSON object keyed by airbase name; each entry follows
`RawAirbaseData` in `src/types/airbase.ts`:

```json
{
  "Example Airfield": {
    "callsign": "Example Airfield",
    "cat": 4,
    "desc": { "...": "..." },
    "id": 1,
    "point": [latitude, longitude, elevation],
    "runways": [{ "Name": 9, "course": 1.57, "length": 2000, "width": 60, "position": {} }]
  }
}
```

Only `callsign`, `point` (`[lat, lng, elevation]`) and `runways[].course`
are consumed by the UI; extra fields are preserved but ignored. Without data
the scaffolded file is `{}` and the map will show no airports until you add
some — re-run nothing, just fill in the JSON and re-validate.

## 3. Validate

```sh
node scripts/check-maps.js        # or: yarn check-maps
```

- **Errors** (fail the run, and CI): missing/unresolvable imports, export
  name not matching file name, invalid airbase JSON or entry shape, detection
  branches referencing unknown maps.
- **Warnings** (reported, non-fatal): orphaned airbase files, maps with no
  detection branch, overlapping boxes, centers outside their box, maps
  missing from `map_sizes.txt`.

`scripts/validate_local.sh` runs the checker first, so both GitHub Actions
build workflows enforce map consistency on every PR.

## 4. Build and test against a live server

```sh
yarn build
./scripts/validate_local.sh
```

Then connect to a server running the new map and confirm:

1. The map is auto-detected (no "Failed to detect map" error).
2. Airports render from the airbase data.
3. BRAA bearings look right (this is where `magDec` matters).
4. Bullseye/coords behave as expected for the map's extent.

## 5. Extracting airbase data from a live DCS server

The authoritative source for airbase positions/runways is the running game
itself, not static terrain files. `scripts/extract-map/` contains the full
pipeline (see its README for details):

| Tool | Role |
| --- | --- |
| `export_airbases.lua` | Runtime probe: dumps `DCSAB;...` lines (airbases, runways, parking, desc) via `env.info` → DCS log |
| `make_probe_miz.py` | Builds a minimal `.miz` whose mission-start DO SCRIPT trigger runs the probe (the delivery mechanism that works on dedicated servers; `--unit` parks a jet for e2e tests) |
| `parse_extract.py` | `parse` (log → raw JSON), `convert` (raw → `RawAirbaseData` shape matching `src/data/airbases/*.json`), `compare` (fresh vs tracked) |
| `wmm_declination.py` | WMM magnetic declination for the map center → the `magDec` value |
| `WMM.COF` | WMM-2025 coefficients (NOAA) |

Workflow for a new map:

1. Run a DCS server with the target terrain (the Docker stack in
   `Gits/DCS-World-Dedicated-Server-Docker` works: set `DCSMODULES` in `.env`).
2. Generate the probe mission, deliver it, set `resume_mode = 1` in the
   server's `Config/serverSettings.lua` (bare `cfg = { ... }` global
   assignment; mission-list entries need the `.miz` extension) — the sim
   then auto-resumes and the probe fires with no intervention.
3. Collect the `DCSAB;` lines from `Logs/dcs.log`, then
   `parse → convert → compare`.
4. Feed the converted JSON to `add-map.js --airbases`, or (as with Marianas)
   replace the tracked `src/data/airbases/<name>.json` when the fresh data is
   authoritative. Live-server data wins over stale tracked exports; investigate
   every diff (e.g. DCS data changes between versions).
5. Compute `magDec` with `wmm_declination.py <center-lat> <center-lng>`
   (app convention: `bearing = true_bearing + magDec`, magDec = +D,
   east-positive) and set it in `src/dcs/maps/<Name>.ts`.

Field mapping (probe → `RawAirbaseData`): `callsign` ← `getCallsign()`,
`point` ← `coord.LOtoLL(getPoint())` as `[lat, lon, elev_m]`,
`runways[].course` ← `getRunways()` course (**radians, negative** — keep the
tracked-data convention), `Name` is the magnetic designator. ATC frequencies
are not available at runtime (parse `Mods/terrains/<Theatre>/Beacons.lua`
offline); `world.getAirbases()` includes ships/FARPs (filter by `cat`).

**Data policy**: freshly extracted map data is Eagle Dynamics IP — keep raw
extractions in the gitignored `extracted-data/` directory; only tooling and
deliberately-adopted tracked data are committed.
