-- export_airbases.lua — DCSAB runtime probe for DCS map data extraction.
--
-- Dumps airbase / runway / parking data from a running DCS instance (client or
-- dedicated server) as tagged "DCSAB;..." lines via env.info(), which land in
-- the DCS log file:
--   client:          <Saved Games>/DCS/logs/dcs.log
--   dedicated server: <Saved Games>/DCS.dcs_serverrelease/logs/dcs.log
--
-- Delivery (see README.md): the mechanism that works is a mission with a
-- mission-start DO SCRIPT trigger running this file's contents (built by
-- make_probe_miz.py). The mission environment has `world` + `timer`, so the
-- self-scheduling poll at the bottom of this file fires the dump.
-- NOTE: Scripts/Hooks files load at startup but never receive mission-lifecycle
-- callbacks (onSimulationStart does not fire for hooks) — do not use that route.
--
-- Output line formats (fields ";"-separated; float precision %.17g for exact
-- round-trip; strings are emitted raw — DCS object names do not contain ";"):
--   DCSAB;VERSION;<probe>;<dcs_version?>
--   DCSAB;THEATRE;<theatre>
--   DCSAB;AIRBASE;<id>;<cat>;<cat2>;<name>;<callsign>;<lat>;<lon>;<alt>
--   DCSAB;RUNWAY;<airbase_id>;<name>;<course_rad>;<length>;<width>;<x>;<y>;<z>
--   DCSAB;PARKING;<airbase_id>;<term_index>;<term_type>;<dist_rw>;<x>;<y>;<z>
--   DCSAB;DESC;<airbase_id>;<path>=<value>;<path>=<value>;...
--   DCSAB;ERROR;<context>;<message>
--
-- Semantics (verified against DCS scripting API docs + VEAF/dcs-maps#5):
--   * runway course is in RADIANS, negative (multiply by -1 for a usable
--     heading); Name is the magnetic runway designator (e.g. 9 => 090 mag).
--   * Airbase.getPoint() => Vec3 {x=North, y=alt(m), z=East}; lat/lon via
--     coord.LOtoLL (returns latitude, longitude, altitude).
--   * world.getAirbases() also returns ships/FARPs — filter on category.
--   * getParking() is WIP API (best effort, pcall-guarded).

local DCSAB_PROBE_VERSION = "1.1"
local dumped = false

-- ---------------------------------------------------------------- utilities

local function f17(v)
  if type(v) == "number" then
    return string.format("%.17g", v)
  end
  return tostring(v)
end

local lines = {}      -- drain queue
local all_lines = {}  -- full snapshot (for the best-effort file channel)

local function emit(...)
  local ok, line = pcall(string.format, ...)
  if not ok then line = "DCSAB;ERROR;fmt;" .. tostring(...) end
  lines[#lines + 1] = line
  all_lines[#all_lines + 1] = line
end

-- Output pacing: DCS's log system DROPS messages when env.info is called in a
-- tight burst (observed 2026-12-12: ~19% loss + lost DCSAB;DONE line on a
-- ~1700-line dump). Drain the queue in small paced batches via the mission
-- timer instead of emitting everything at once.
local BATCH = 25
local INTERVAL = 0.25 -- seconds between batches (~100 lines/s)
local draining = false

local function drain()
  if type(timer) ~= "table" or not timer.scheduleFunction then
    -- No timer available: fall back to synchronous full drain (old behaviour).
    for _, line in ipairs(lines) do
      pcall(env.info, line)
    end
    lines = {}
    draining = false
    pcall(env.info, "DCSAB;DONE")
    return
  end
  local n = 0
  while #lines > 0 and n < BATCH do
    pcall(env.info, table.remove(lines, 1))
    n = n + 1
  end
  if #lines > 0 then
    timer.scheduleFunction(drain, {}, timer.getTime() + INTERVAL)
  else
    draining = false
    -- Best-effort direct file write (blocked by some sandboxes; harmless if it
    -- fails — env.info/dcs.log is the primary channel).
    local ok = pcall(function()
      local path = "DCSAB_dump.txt"
      local fh = assert(io.open(path, "a"))
      for _, line in ipairs(all_lines) do
        fh:write(line, "\n")
      end
      fh:close()
    end)
    if not ok then
      pcall(env.info, "DCSAB;ERROR;io_open;file write blocked by sandbox (env.info channel still works)")
    end
    pcall(env.info, "DCSAB;DONE")
  end
end

-- Write all accumulated lines (paced; see drain()).
local function flush()
  if draining then return end
  draining = true
  drain()
end

local function err(context, msg)
  emit("DCSAB;ERROR;%s;%s", tostring(context), tostring(msg))
end

-- ---------------------------------------------------------------- dumping

local function dumpDesc(airbaseId, desc)
  if type(desc) ~= "table" then
    emit("DCSAB;DESC;%s;=", tostring(airbaseId))
    return
  end
  -- Flatten nested tables into dotted paths, one "<path>=<value>" segment per
  -- leaf, all on one DCSAB;DESC line.
  local segs = {}
  local function walk(prefix, t, depth)
    if depth > 6 then return end
    for k, v in pairs(t) do
      local key = tostring(k)
      local path = (prefix == "" and key or (prefix .. "." .. key))
      local vt = type(v)
      if vt == "table" then
        walk(path, v, depth + 1)
      elseif vt == "function" then
        -- skip
      else
        segs[#segs + 1] = path .. "=" .. tostring(v)
      end
    end
  end
  walk("", desc, 0)
  table.sort(segs)
  emit("DCSAB;DESC;%s;%s", tostring(airbaseId), table.concat(segs, ";"))
end

local function dumpAirbase(ab)
  local id = "?"
  pcall(function() id = tostring(ab:getID()) end)

  -- Category (numeric enum). In DCS 2.9.x calling getCategory() on an Airbase
  -- may return a second value (sub-category); capture both when present.
  local cat, cat2 = "?", ""
  local okc, c1, c2 = pcall(function() return ab:getCategory() end)
  if okc then cat, cat2 = tostring(c1), (c2 ~= nil and tostring(c2) or "") end

  local name, callsign = "?", "?"
  pcall(function() name = tostring(ab:getName()) end)
  pcall(function() callsign = tostring(ab:getCallsign()) end)

  -- Position: Vec3 {x=North, y=alt, z=East} -> lat/lon/alt
  local lat, lon, alt = "?", "?", "?"
  local okp, p = pcall(function() return ab:getPoint() end)
  if okp and type(p) == "table" then
    local okll, la, lo, al = pcall(coord.LOtoLL, p)
    if okll then
      lat, lon, alt = f17(la), f17(lo), f17(al)
    else
      lat, lon, alt = f17(p.x), f17(p.z), f17(p.y) -- raw LO coords as fallback
      err("LOtoLL", "coord.LOtoLL failed for airbase " .. id .. " — dumped raw LO x/z/y")
    end
  else
    err("getPoint", "getPoint failed for airbase " .. id)
  end

  emit("DCSAB;AIRBASE;%s;%s;%s;%s;%s;%s;%s;%s", id, cat, cat2, name, callsign, lat, lon, alt)

  local okd, desc = pcall(function() return ab:getDesc() end)
  if okd then dumpDesc(id, desc) end

  -- Runways (DCS 2.7+). Method-style call on the airbase object.
  local okrwy, rwy = pcall(function() return ab:getRunways() end)
  if okrwy and type(rwy) == "table" then
    for _, rw in ipairs(rwy) do
      local pos = rw.position or {}
      emit("DCSAB;RUNWAY;%s;%s;%s;%s;%s;%s;%s;%s",
        id,
        tostring(rw.Name),
        f17(rw.course),
        f17(rw.length),
        f17(rw.width),
        f17(pos.x), f17(pos.y), f17(pos.z))
    end
  else
    err("getRunways", "getRunways failed/absent for airbase " .. id .. " (needs DCS 2.7+): " .. tostring(rwy))
  end

  -- Parking (WIP API — best effort).
  local okpk, pk = pcall(function() return ab:getParking() end)
  if okpk and type(pk) == "table" then
    for _, t in ipairs(pk) do
      local pos = t.vTerminalPos or {}
      emit("DCSAB;PARKING;%s;%s;%s;%s;%s;%s;%s",
        id,
        tostring(t.Term_Index),
        tostring(t.Term_Type),
        f17(t.fDistToRW),
        f17(pos.x), f17(pos.y), f17(pos.z))
    end
  end
end

local function dumpAll()
  if dumped then
    pcall(env.info, "DCSAB;ERROR;duplicate;dumpAll called twice — ignored")
    return
  end
  dumped = true

  emit("DCSAB;VERSION;%s", DCSAB_PROBE_VERSION)

  -- Theatre name, if available.
  local okw, theatre = pcall(function()
    if world and world.getTheatre and world.getTheatre() then
      return world.getTheatre()
    end
    return nil
  end)
  if okw and theatre then
    emit("DCSAB;THEATRE;%s", tostring(theatre))
  end

  local ok, bases = pcall(function() return world.getAirbases() end)
  if not ok or type(bases) ~= "table" then
    err("world.getAirbases", tostring(bases))
    flush()
    return
  end

  emit("DCSAB;COUNT;%d", #bases)
  for _, ab in ipairs(bases) do
    local okb, e = pcall(dumpAirbase, ab)
    if not okb then err("dumpAirbase", tostring(e)) end
  end
  flush()
  -- NOTE: the DCSAB;DONE marker is emitted by the paced drain() when the
  -- queue empties — do not emit it here (would duplicate / race ahead).
end

-- ---------------------------------------------------------------- entry points

-- Exposed for DO SCRIPT triggers / mission scripts: DCSAB_Dump()
_DCSAB_Dump = dumpAll
if type(env) == "table" then env.DCSAB_Dump = dumpAll end

-- If we're loaded into an environment that already has the mission scripting
-- world (Scripts/Hooks loaded per-mission-start, or eval'd as a mission
-- script), self-schedule: poll until airbases appear (terrain may still be
-- loading), then dump once.
if type(world) == "table" and type(world.getAirbases) == "function" then
  local attempts = 0
  local maxAttempts = 90 -- ~3 minutes at 2 s intervals
  local function poll()
    attempts = attempts + 1
    local ok, bases = pcall(function() return world.getAirbases() end)
    if ok and type(bases) == "table" and #bases > 0 then
      dumpAll()
      return
    end
    if attempts < maxAttempts and type(timer) == "table" and timer.scheduleFunction then
      timer.scheduleFunction(poll, {}, timer.getTime() + 2)
    elseif attempts >= maxAttempts then
      err("poll", "no airbases after " .. maxAttempts .. " attempts — mission/terrain may not be loaded")
      dumpAll() -- dump whatever state exists (likely nothing)
    end
  end
  if type(timer) == "table" and timer.scheduleFunction then
    timer.scheduleFunction(poll, {}, timer.getTime() + 2)
  else
    -- No timer available: try once immediately.
    poll()
  end
end
