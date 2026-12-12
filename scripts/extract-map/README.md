# extract-map — DCS map data extraction tooling

Extracts authoritative map data (airbases, runways, positions, elevations) from a
**running DCS instance** (client or dedicated server) via the mission-scripting
Lua engine, and converts it into the JSON format sneaker's map workflow consumes.

This is the runtime-probe approach (same mechanism as VEAF/dcs-maps#5 and
MirabelleBenou/dcs-airfield-charts): DCS exposes map data at runtime through
`world.getAirbases()` — no offline decryption of terrain files required.

## Files

- `export_airbases.lua` — the probe. Dumps tagged `DCSAB;...` lines via
  `env.info()` (which land in DCS's log file).
- `make_probe_miz.py` — builds a minimal `.miz` whose only content is a
  mission-start **DO SCRIPT trigger** running the probe. This is the delivery
  mechanism that actually works on a dedicated server (see Workflow).
- `parse_extract.py` — parses the log, converts to sneaker's airbase JSON
  format, and compares against tracked data.
- `wmm_declination.py` — WMM magnetic-declination calculator (WMM.COF), for
  the `magDec` value of a map center. Verified: reproduces the tracked
  `magDec` of every sneaker map (round(D) matches, east-positive).
- `WMM.COF` — official WMM-2025 coefficients (NOAA).

## Data policy

Freshly extracted DCS map data is **Eagle Dynamics IP and stays local only**
(user decision 2026-12-11): output goes to `sneaker/extracted-data/` (gitignored).
Do not commit extracted data files. Tooling (this directory) may be committed.

## Workflow (validated end-to-end on Marianas, DCS 2.9.33, Dec 2026)

Reusability check: the same probe mission + parser ran unmodified against
Caucasus (free map) — 21/21 airbases matched the tracked `caucasus.json`
within float noise (max course drift 0.00066°, length 1.8 cm), confirming
the pipeline is map-agnostic.

The mechanism that works is a **mission with a DO SCRIPT trigger** — the mission
environment is the only place where the probe reliably runs on a dedicated server.
(Scripts/Hooks files load at server startup but **never receive mission-lifecycle
callbacks**: `onSimulationStart` does not fire for hook files. Don't bother.)

1. **Build the probe mission**:
   ```sh
   python3 scripts/extract-map/make_probe_miz.py extracted-data/<map>Probe.miz
   ```
2. **Deliver + auto-start on the dedicated server** (Docker stack in
   `Gits/DCS-World-Dedicated-Server-Docker`). Server config lives at
   `<Saved Games>/DCS.dcs_serverrelease/` in the container:
   - Copy the `.miz` to `Missions/`.
   - Write `Config/serverSettings.lua` — **must** be a bare global assignment
     `cfg = { ... }`, *not* `return { ... }`: `Tools.safeDoFile` returns the
     chunk's env table, discarding return values.
     ```lua
     cfg = {
         ["missionList"] = {
             [1] = "<map>Probe.miz",   -- entries are used verbatim as
         },                              -- filenames: include the extension!
         ["listLoop"] = false,
         ["listShuffle"] = false,
         ["advanced"] = {
             ["pause_on_load"] = false,  -- ignored on load; sim still pauses
             ["resume_mode"] = 1,         -- 1 = auto-resume on load. WORKS.
         },
     }
     ```
     Without `resume_mode=1` the sim sits in `ssPaused` forever and the mission
     script's timer never advances. With it, the log shows
     `ssPaused → ssStarting → ssRunning` and the probe fires with no
     intervention.
   - Restart the server process (`pkill -f DCS_server.exe` under wine) and wait
     for the probe dump.
3. **Collect**: the `DCSAB;` lines land in
   - dedicated server: `<Saved Games>/DCS.dcs_serverrelease/Logs/dcs.log`
   - client: `<Saved Games>/DCS/logs/dcs.log`
   - mission-env sandbox blocks `io.open`, so the probe's file-write attempt
     fails with one expected `DCSAB;ERROR` line — `env.info` is the channel.
3. **Parse**:
   ```sh
   python3 scripts/extract-map/parse_extract.py parse <dcs.log> -o extracted-data/<map>.raw.json
   ```
4. **Convert** to sneaker's `RawAirbaseData` format (dict keyed by callsign,
   matching `src/data/airbases/*.json`):
   ```sh
   python3 scripts/extract-map/parse_extract.py convert extracted-data/<map>.raw.json -o extracted-data/<map>.json
   ```
5. **Compare** against the tracked 2022 export (sanity check):
   ```sh
   python3 scripts/extract-map/parse_extract.py compare extracted-data/<map>.json src/data/airbases/<map>.json
   ```
6. Feed `extracted-data/<map>.json` into the map-registration workflow
   (`scripts/add-map.js` scaffolds; `src/dcs/maps/<Name>.ts` imports via
   `convertRawAirBaseData`). See `docs/ADDING_A_MAP.md`.

## Line formats (probe output)

```
DCSAB;VERSION;<probe>
DCSAB;THEATRE;<theatre>
DCSAB;COUNT;<n>
DCSAB;AIRBASE;<id>;<cat>;<cat2>;<name>;<callsign>;<lat>;<lon>;<alt>
DCSAB;RUNWAY;<airbase_id>;<name>;<course_rad>;<length>;<width>;<x>;<y>;<z>
DCSAB;PARKING;<airbase_id>;<term_index>;<term_type>;<dist_rw>;<x>;<y>;<z>
DCSAB;DESC;<airbase_id>;<path>=<value>;...
DCSAB;ERROR;<context>;<message>
DCSAB;DONE
```

## Field semantics (verified against DCS docs, Dec 2026)

- Runway `course`: **radians, negative** (× −1 for a usable heading).
  `Name` is the **magnetic** runway designator (e.g. `9` ⇒ 090° mag).
  Tracked sneaker JSONs store the raw negative-radian value — keep that convention.
- Runway `length`/`width`: metres. `position`: runway centre in DCS LO coords
  (`x`=North, `y`=alt m, `z`=East).
- `point`: `[lat, lon, elev_m]` via `coord.LOtoLL`. (Note: `DCSMap.ts` comments
  say elevation is in ft, but tracked data values are metres — keep consistent
  with tracked data.)
- `cat`: numeric airbase-category enum from `getCategory()` (tracked Marianas
  data uses `4` for airdromes). `world.getAirbases()` also returns ships/FARPs —
  filter by category when converting for a specific use.
- Parking (`getParking()`) is a WIP API — best effort; stripped from the raw
  dump unless `--include-parking`.
- Not available at runtime: ATC frequencies (offline-parse
  `Mods/terrains/<Theatre>/Beacons.lua`) and magnetic declination (compute via
  `wmm_declination.py <center-lat> <center-lng>` → round D; app convention is
  `bearing = true_bearing + magDec`, i.e. magDec = +D east-positive).
