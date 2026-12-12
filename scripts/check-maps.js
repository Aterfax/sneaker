#!/usr/bin/env node
"use strict";

// Consistency checks for DCS map support.
//
// Verifies that the places map data lives stay in sync:
//   - src/dcs/maps/*.ts        (module exists, export name matches file, imports resolve, declares extents)
//   - src/data/airbases/*.json (valid JSON, entries match the RawAirbaseData shape)
//   - src/App.tsx              (every map is imported; detection branches reference real maps)
//   - map_sizes.txt            (every map is documented)
//   - src/dcs/mapRegistry.ts   (every map is listed for the /explore picker)
//
// Structural problems (missing files, invalid JSON, bad shape, unknown map in a
// branch) are errors and fail the run. Drift (orphaned data files, maps with no
// detection branch, overlapping bounding boxes) is reported as warnings.
//
// Usage: node scripts/check-maps.js

const fs = require("fs");
const path = require("path");
const {
  MAPS_DIR,
  AIRBASES_DIR,
  APP_TSX,
  SIZES_TXT,
  readFileOrNull,
  parseAppTsx,
  validateAirbaseEntry,
  AIRBASE_IMPORT_RE,
  EXPORT_RE,
  CENTER_RE,
  EXTENT_RE,
} = require("./maplib");

const rel = (p) => path.relative(process.cwd(), p);

const errors = [];
const warnings = [];
const err = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

// --- collect map modules -----------------------------------------------------------

const mapFiles = fs
  .readdirSync(MAPS_DIR)
  .filter((f) => f.endsWith(".ts") && f !== "DCSMap.ts")
  .sort();

const maps = new Map(); // exported name -> { file, dataFile }

for (const file of mapFiles) {
  const base = file.slice(0, -".ts".length);
  const src = fs.readFileSync(path.join(MAPS_DIR, file), "utf8");

  const exportMatch = src.match(EXPORT_RE);
  if (!exportMatch) {
    err(`${rel(path.join(MAPS_DIR, file))}: no "export const X: DCSMap" found`);
    continue;
  }
  if (exportMatch[1] !== base) {
    err(
      `${rel(path.join(MAPS_DIR, file))}: exports "${exportMatch[1]}" but file is named "${base}" ` +
        `(export name must match the file name)`,
    );
  }

  if (!CENTER_RE.test(src)) {
    warn(`${rel(path.join(MAPS_DIR, file))}: no "center: [lat, lng]" found`);
  }

  if (!EXTENT_RE.test(src)) {
    warn(
      `${rel(path.join(MAPS_DIR, file))}: no "extents" found (map extent outlines will not render)`,
    );
  }

  const airbaseMatch = src.match(AIRBASE_IMPORT_RE);
  if (airbaseMatch) {
    const dataFile = path.join(AIRBASES_DIR, `${airbaseMatch[1]}.json`);
    if (!fs.existsSync(dataFile)) {
      err(`${rel(path.join(MAPS_DIR, file))}: imports missing airbase data "${airbaseMatch[1]}.json"`);
    }
    maps.set(exportMatch[1], { file: path.join(MAPS_DIR, file), dataFile });
  } else {
    warn(`${rel(path.join(MAPS_DIR, file))}: does not import any airbase data (airports will be empty)`);
    maps.set(exportMatch[1], { file: path.join(MAPS_DIR, file), dataFile: null });
  }
}

// --- validate airbase data ----------------------------------------------------------------

const airbaseFiles = fs
  .readdirSync(AIRBASES_DIR)
  .filter((f) => f.endsWith(".json"))
  .sort();

const referencedDataFiles = new Set();
for (const map of maps.values()) {
  if (map.dataFile) referencedDataFiles.add(map.dataFile);
}

for (const file of airbaseFiles) {
  const full = path.join(AIRBASES_DIR, file);
  const text = readFileOrNull(full);

  let raw;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    err(`${rel(full)}: invalid JSON (${e.message})`);
    continue;
  }

  if (!referencedDataFiles.has(full)) {
    warn(`${rel(full)}: orphaned — not imported by any map module`);
  }

  const entries = Object.entries(raw || {});
  if (entries.length === 0) {
    warn(`${rel(full)}: empty — no airbases defined`);
    continue;
  }

  let entryProblems = 0;
  for (const [key, entry] of entries) {
    const problems = validateAirbaseEntry(key, entry);
    if (problems.length > 0) {
      entryProblems++;
      if (entryProblems <= 5) {
        for (const p of problems) err(rel(full) + ": " + p);
      }
    }
  }
  if (entryProblems > 5) {
    err(`${rel(full)}: ... and ${entryProblems - 5} more entries with problems`);
  }
}

// --- App.tsx wiring --------------------------------------------------------------------------------

const { imports, branches } = parseAppTsx();

const importedNames = new Set();
for (const imp of imports) {
  const modFile = path.join(MAPS_DIR, `${imp.module}.ts`);
  // Case-sensitive existence check catches PersianGulf/Persiangulf style drift.
  const exists = fs.existsSync(modFile) || fs.existsSync(path.join(MAPS_DIR, imp.module + ".tsx"));
  if (!exists) {
    err(`${rel(APP_TSX)}: imports "./dcs/maps/${imp.module}" but no such file exists`);
    continue;
  }
  importedNames.add(imp.exported);

  const map = maps.get(imp.exported);
  if (map && path.basename(map.file, ".ts") !== imp.module) {
    err(
      `${rel(APP_TSX)}: imports ${imp.exported} from "./dcs/maps/${imp.module}" but the module ` +
        `file is named ${path.basename(map.file)}`,
    );
  }
}

const branchMapNames = new Set();
for (const b of branches) {
  branchMapNames.add(b.map);
  if (!importedNames.has(b.map)) {
    err(`${rel(APP_TSX)}: detection branch uses "${b.map}" which is not imported`);
  }
  if (b.latMin > b.latMax) err(`${rel(APP_TSX)}: ${b.map} branch has latMin > latMax`);
  if (b.lngMin > b.lngMax) err(`${rel(APP_TSX)}: ${b.map} branch has lngMin > lngMax`);
}

// Every map module should be imported and have a detection branch.
for (const [name, map] of maps) {
  if (!importedNames.has(name)) {
    warn(`${rel(map.file)}: map "${name}" is not imported by src/App.tsx (map is unreachable)`);
  }
  if (!branchMapNames.has(name)) {
    warn(`map "${name}" has no detection branch in src/App.tsx (map is unreachable)`);
  }
}

// Overlapping bounding boxes: the first matching branch wins, so an overlap can
// shadow a map entirely. Report pairs where one box contains another or they
// intersect.
for (let i = 0; i < branches.length; i++) {
  for (let j = i + 1; j < branches.length; j++) {
    const a = branches[i];
    const b = branches[j];
    const latOverlap = Math.min(a.latMax, b.latMax) - Math.max(a.latMin, b.latMin);
    const lngOverlap = Math.min(a.lngMax, b.lngMax) - Math.max(a.lngMin, b.lngMin);
    if (latOverlap > 0 && lngOverlap > 0) {
      const aBox = `(${a.latMin}..${a.latMax}, ${a.lngMin}..${a.lngMax})`;
      const bBox = `(${b.latMin}..${b.latMax}, ${b.lngMin}..${b.lngMax})`;
      const aInsideB = a.latMin >= b.latMin && a.latMax <= b.latMax && a.lngMin >= b.lngMin && a.lngMax <= b.lngMax;
      const bInsideA = b.latMin >= a.latMin && b.latMax <= a.latMax && b.lngMin >= a.lngMin && b.lngMax <= a.lngMax;
      if (aInsideB) {
        warn(`detection boxes overlap: ${a.map} ${aBox} is inside ${b.map} ${bBox} — branch order decides which wins`);
      } else if (bInsideA) {
        warn(`detection boxes overlap: ${b.map} ${bBox} is inside ${a.map} ${aBox} — branch order decides which wins`);
      } else {
        warn(`detection boxes overlap: ${a.map} ${aBox} and ${b.map} ${bBox}`);
      }
    }
  }
}

// Center sanity: each map's center should fall inside its detection box.
{
  const boxByMap = new Map(branches.map((b) => [b.map, b]));
  for (const [name, map] of maps) {
    const src = fs.readFileSync(map.file, "utf8");
    const cm = src.match(CENTER_RE);
    const box = boxByMap.get(name);
    if (cm && box) {
      const lat = parseFloat(cm[1]);
      const lng = parseFloat(cm[2]);
      if (lat < box.latMin || lat > box.latMax || lng < box.lngMin || lng > box.lngMax) {
        warn(`map "${name}": center [${lat}, ${lng}] lies outside its detection box`);
      }
    }
  }
}

// --- map_sizes.txt -------------------------------------------------------------------------------

const sizesText = readFileOrNull(SIZES_TXT) || "";
for (const name of maps.keys()) {
  if (!sizesText.includes(name)) {
    warn(`map "${name}" is not mentioned in map_sizes.txt`);
  }
}

// --- map registry (exploration mode) ---------------------------------------------------------------

// src/dcs/mapRegistry.ts lists every map for the /explore picker. It lives
// outside src/dcs/maps/ so the module scan above does not treat it as a map.
const registryText =
  readFileOrNull(path.join(MAPS_DIR, "..", "mapRegistry.ts")) || "";
for (const name of maps.keys()) {
  if (!registryText.includes(name)) {
    warn(`map "${name}" is not listed in src/dcs/mapRegistry.ts (missing from /explore)`);
  }
}

// --- report ----------------------------------------------------------------------------------------

if (warnings.length > 0) {
  console.log(`warnings (${warnings.length}):`);
  for (const w of warnings) console.log(`  warn: ${w}`);
}

if (errors.length > 0) {
  console.error(`\nerrors (${errors.length}):`);
  for (const e of errors) console.error(`  error: ${e}`);
  console.error(`\n${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exit(1);
}

console.log(`\nmap consistency OK (${mapFiles.length} map modules, ${airbaseFiles.length} airbase files, ${branches.length} detection branches, ${warnings.length} warning(s))`);
