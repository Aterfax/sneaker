# Adding a new map

Sneaker auto-detects which DCS map a server is running from the Tacview
reference point (`ReferenceLatitude`/`ReferenceLongitude` on the global object)
and matches it against decimal bounding boxes in `src/App.tsx`. Map support
lives in four places that must stay in sync:

| Piece | Path | Purpose |
| --- | --- | --- |
| Airbase data | `src/data/airbases/<name>.json` | Raw airbase export (see `src/types/airbase.ts`) |
| Map module | `src/dcs/maps/<Name>.ts` | `name`, `center` (initial view), `magDec`, airports |
| Detection | `src/App.tsx` | Import + `refLat`/`refLng` bounding-box branch |
| Notes | `map_sizes.txt` | Human-readable extent notes per map |

The scripts in this directory automate all four and keep them consistent.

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
