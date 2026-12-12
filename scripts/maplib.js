"use strict";

// Shared helpers for the map workflow scripts (add-map / check-maps).
//
// Map support in Sneaker lives in four places that must stay in sync:
//   1. src/data/airbases/<name>.json   raw airbase export data
//   2. src/dcs/maps/<Name>.ts          DCSMap module (name/center/magDec/airports)
//   3. src/App.tsx                     import + lat/lng bounding-box detection branch
//   4. map_sizes.txt                   human-readable notes on each map's extent

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const MAPS_DIR = path.join(ROOT, "src", "dcs", "maps");
const AIRBASES_DIR = path.join(ROOT, "src", "data", "airbases");
const APP_TSX = path.join(ROOT, "src", "App.tsx");
const SIZES_TXT = path.join(ROOT, "map_sizes.txt");

// import { X } from "./dcs/maps/X";
const MAP_IMPORT_RE = /^import \{ (\w+) \} from "\.\/dcs\/maps\/(\w+)";\r?$/gm;
// } else if (refLat >= A && refLat <= B && refLng >= C && refLng <= D) { dcsMap = X;
// Note: existing code uses both "<" and "<=" for the upper bounds.
const BRANCH_RE =
  /refLat >= (-?[\d.]+) && refLat <=? (-?[\d.]+) && refLng >= (-?[\d.]+) && refLng <=? (-?[\d.]+)\)\s*\{\s*dcsMap = (\w+);/g;
// import XAirBases from "../../data/airbases/x.json";
const AIRBASE_IMPORT_RE = /from "\.\.\/\.\.\/data\/airbases\/([\w-]+)\.json"/;
// export const X: DCSMap = {
const EXPORT_RE = /export const (\w+): DCSMap/;
// center: [lat, lng], magDec: N,
const CENTER_RE = /center:\s*\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]/;
// extents: [ { minLat: ..., maxLat: ..., minLng: ..., maxLng: ... } ],
const EXTENT_RE = /extents:\s*\[/;

function readFileOrNull(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (err) {
    return null;
  }
}

// Parse src/App.tsx for map imports and detection branches.
function parseAppTsx() {
  const src = fs.readFileSync(APP_TSX, "utf8");

  const imports = [];
  let m;
  const importRe = new RegExp(MAP_IMPORT_RE.source, MAP_IMPORT_RE.flags);
  while ((m = importRe.exec(src)) !== null) {
    imports.push({ exported: m[1], module: m[2] });
  }

  const branches = [];
  const branchRe = new RegExp(BRANCH_RE.source, BRANCH_RE.flags);
  while ((m = branchRe.exec(src)) !== null) {
    branches.push({
      latMin: parseFloat(m[1]),
      latMax: parseFloat(m[2]),
      lngMin: parseFloat(m[3]),
      lngMax: parseFloat(m[4]),
      map: m[5],
    });
  }

  return { src, imports, branches };
}

// Validate one raw airbase entry against src/types/airbase.ts.
// Only the fields actually consumed by convertRawAirBaseData() are enforced.
// Returns a list of human-readable problems (empty means valid).
function validateAirbaseEntry(key, entry) {
  const problems = [];

  if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
    return [`${key}: entry is not an object`];
  }

  if (typeof entry.callsign !== "string" || entry.callsign.length === 0) {
    problems.push(`${key}: missing or invalid "callsign" (string)`);
  }

  if (
    !Array.isArray(entry.point) ||
    entry.point.length !== 3 ||
    !entry.point.every((n) => typeof n === "number" && Number.isFinite(n))
  ) {
    problems.push(`${key}: "point" must be [latitude, longitude, elevation]`);
  } else {
    const [lat, lng] = entry.point;
    if (lat < -90 || lat > 90) problems.push(`${key}: point latitude ${lat} out of range`);
    if (lng < -180 || lng > 180) problems.push(`${key}: point longitude ${lng} out of range`);
  }

  if (!Array.isArray(entry.runways)) {
    problems.push(`${key}: missing "runways" array`);
  } else {
    entry.runways.forEach((rw, i) => {
      if (typeof rw !== "object" || rw === null || typeof rw.course !== "number") {
        problems.push(`${key}: runways[${i}].course must be a number`);
      }
    });
  }

  return problems;
}

// Validate a whole airbases export (an object keyed by airbase name).
// Returns { valid, problems }.
function validateAirbases(raw) {
  const problems = [];

  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { valid: false, problems: ["top-level value must be a JSON object keyed by airbase name"] };
  }

  for (const [key, entry] of Object.entries(raw)) {
    problems.push(...validateAirbaseEntry(key, entry));
  }

  return { valid: problems.length === 0, problems };
}

module.exports = {
  ROOT,
  MAPS_DIR,
  AIRBASES_DIR,
  APP_TSX,
  SIZES_TXT,
  readFileOrNull,
  parseAppTsx,
  validateAirbaseEntry,
  validateAirbases,
  AIRBASE_IMPORT_RE,
  EXPORT_RE,
  CENTER_RE,
  EXTENT_RE,
};
