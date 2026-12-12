#!/usr/bin/env node
"use strict";

// Scaffold support for a new DCS map in Sneaker.
//
// Usage:
//   node scripts/add-map.js <MapName> [options]
//
// Options:
//   --lat-min N --lat-max N --lng-min N --lng-max N
//       Decimal bounding box used by App.tsx to auto-detect the map from
//       the Tacview reference point. Required.
//   --center-lat N --center-lng N
//       Initial map view center (default: center of the bounding box).
//   --mag-dec N
//       Magnetic deviation for bearing calculations (default: 0).
//   --airbases <file.json>
//       Raw airbase export (object keyed by airbase name, see
//       src/types/airbase.ts). Validated and installed as
//       src/data/airbases/<data-file>.json. Without it, an empty skeleton
//       is written and the map will show no airports until data is added.
//   --data-file <name>
//       Override the airbase JSON file name (default: lowercased <MapName>).
//
// The script creates src/dcs/maps/<MapName>.ts, the airbase data file,
// patches src/App.tsx (import + detection branch) and appends to
// map_sizes.txt. It refuses to run if the map already exists.

const fs = require("fs");
const path = require("path");
const {
  MAPS_DIR,
  AIRBASES_DIR,
  APP_TSX,
  SIZES_TXT,
  validateAirbases,
} = require("./maplib");

function fail(msg) {
  console.error(`error: ${msg}`);
  process.exit(1);
}

// --- argument parsing -----------------------------------------------------

const args = process.argv.slice(2);
const opts = {
  latMin: undefined,
  latMax: undefined,
  lngMin: undefined,
  lngMax: undefined,
  centerLat: undefined,
  centerLng: undefined,
  magDec: undefined,
  airbases: undefined,
  dataFile: undefined,
};

let mapName = null;
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (!arg.startsWith("--")) {
    if (mapName === null) {
      mapName = arg;
    } else {
      fail(`unexpected argument "${arg}"`);
    }
    continue;
  }

  const eq = arg.indexOf("=");
  const key = eq >= 0 ? arg.slice(2, eq) : arg.slice(2);
  let value;
  if (eq >= 0) {
    value = arg.slice(eq + 1);
  } else {
    value = args[i + 1];
    i++;
  }

  // Normalize --kebab-case flags to camelCase opts properties.
  const prop = key.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

  switch (prop) {
    case "latMin":
    case "latMax":
    case "lngMin":
    case "lngMax":
    case "centerLat":
    case "centerLng":
    case "magDec":
      opts[prop] = parseFloat(value);
      if (!Number.isFinite(opts[prop])) fail(`--${key} requires a number, got "${value}"`);
      break;
    case "airbases":
    case "dataFile":
      opts[prop] = value;
      break;
    case "help":
      usage();
      process.exit(0);
      break;
    default:
      fail(`unknown option --${key}`);
  }
}

function usage() {
  console.error(
    "Usage: node scripts/add-map.js <MapName> --lat-min N --lat-max N --lng-min N --lng-max N\n" +
    "       [--center-lat N --center-lng N] [--mag-dec N] [--airbases <file.json>] [--data-file <name>]",
  );
}

if (!mapName || opts.latMin === undefined || opts.latMax === undefined ||
    opts.lngMin === undefined || opts.lngMax === undefined) {
  usage();
  process.exit(1);
}

if (!/^[A-Z][A-Za-z0-9]*$/.test(mapName)) {
  fail(`map name "${mapName}" must be PascalCase (e.g. Caucasus, PersianGulf)`);
}
if (opts.latMin > opts.latMax) fail("--lat-min must be <= --lat-max");
if (opts.lngMin > opts.lngMax) fail("--lng-min must be <= --lng-max");
if (opts.latMin < -90 || opts.latMax > 90) fail("latitudes must be within [-90, 90]");
if (opts.lngMin < -180 || opts.lngMax > 180) fail("longitudes must be within [-180, 180]");

// --- guards -----------------------------------------------------------------

const mapFile = path.join(MAPS_DIR, `${mapName}.ts`);
if (fs.existsSync(mapFile)) {
  fail(`${path.relative(process.cwd(), mapFile)} already exists`);
}

let appSrc = fs.readFileSync(APP_TSX, "utf8");
const eol = appSrc.includes("\r\n") ? "\r\n" : "\n";
if (appSrc.includes(`import { ${mapName} } from "./dcs/maps/${mapName}";`)) {
  fail(`${mapName} is already imported in src/App.tsx`);
}
if (new RegExp(`dcsMap = ${mapName};`).test(appSrc)) {
  fail(`${mapName} already has a detection branch in src/App.tsx`);
}

// --- airbase data ----------------------------------------------------------------

const dataFileName = opts.dataFile || mapName.toLowerCase();
if (!/^[\w-]+$/.test(dataFileName)) {
  fail(`invalid --data-file "${dataFileName}"`);
}
const dataFile = path.join(AIRBASES_DIR, `${dataFileName}.json`);
if (fs.existsSync(dataFile)) {
  fail(`${path.relative(process.cwd(), dataFile)} already exists`);
}

let airbaseCount = 0;
if (opts.airbases) {
  const rawText = fs.readFileSync(opts.airbases, "utf8");
  let raw;
  try {
    raw = JSON.parse(rawText);
  } catch (err) {
    fail(`could not parse ${opts.airbases}: ${err.message}`);
  }

  const { valid, problems } = validateAirbases(raw);
  if (!valid) {
    console.error(`error: ${path.relative(process.cwd(), opts.airbases)} failed validation:`);
    for (const p of problems.slice(0, 20)) console.error(`  - ${p}`);
    if (problems.length > 20) console.error(`  ... and ${problems.length - 20} more`);
    process.exit(1);
  }

  airbaseCount = Object.keys(raw).length;
  fs.writeFileSync(dataFile, JSON.stringify(raw, null, 2) + "\n");
} else {
  fs.writeFileSync(dataFile, "{}\n");
}

// --- map module --------------------------------------------------------------------

const round2 = (n) => Math.round(n * 100) / 100;
const centerLat = opts.centerLat !== undefined ? round2(opts.centerLat) : round2((opts.latMin + opts.latMax) / 2);
const centerLng = opts.centerLng !== undefined ? round2(opts.centerLng) : round2((opts.lngMin + opts.lngMax) / 2);
const magDec = opts.magDec !== undefined ? opts.magDec : 0;

const mapTs = `import ${mapName}AirBases from "../../data/airbases/${dataFileName}.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const ${mapName}: DCSMap = {
  name: "${mapName}",
  center: [${centerLat}, ${centerLng}],
  magDec: ${magDec},
  // Extent source: detection box (--lat-min/--lat-max/--lng-min/--lng-max).
  extents: [
    {
      minLat: ${opts.latMin},
      maxLat: ${opts.latMax},
      minLng: ${opts.lngMin},
      maxLng: ${opts.lngMax},
    },
  ],
  airports: convertRawAirBaseData(${mapName}AirBases),
};
`;
fs.writeFileSync(mapFile, mapTs);

// --- patch src/App.tsx ----------------------------------------------------------------

// 1. Add the import after the last existing map import.
const importLineRe = /^import \{ \w+ \} from "\.\/dcs\/maps\/\w+";\r?$/gm;
let lastImportEnd = -1;
let m;
while ((m = importLineRe.exec(appSrc)) !== null) {
  lastImportEnd = m.index + m[0].length;
}
if (lastImportEnd < 0) {
  fail("could not find any map imports in src/App.tsx to anchor the new import");
}
const newImport = `${eol}import { ${mapName} } from "./dcs/maps/${mapName}";`;
appSrc = appSrc.slice(0, lastImportEnd) + newImport + appSrc.slice(lastImportEnd);

// 2. Add the detection branch immediately before the "Failed to detect map"
//    fallback else-block, matching its indentation style.
const fallbackRe = /([ \t]*)\} else \{\r?\n([ \t]*)console\.log\(refLat, refLng\);\r?\n/;
const fb = appSrc.match(fallbackRe);
if (!fb) {
  fail("could not find the map detection fallback block in src/App.tsx");
}
const indent = fb[1];
const branch =
  `${indent}} else if (refLat >= ${opts.latMin} && refLat <= ${opts.latMax} && ` +
  `refLng >= ${opts.lngMin} && refLng <= ${opts.lngMax}) {${eol}` +
  `${indent}  dcsMap = ${mapName};${eol}`;
const fbIndex = appSrc.indexOf(fb[0]);
appSrc = appSrc.slice(0, fbIndex) + branch + appSrc.slice(fbIndex);

fs.writeFileSync(APP_TSX, appSrc);

// --- map_sizes.txt ---------------------------------------------------------------------

const sizesText = fs.existsSync(SIZES_TXT) ? fs.readFileSync(SIZES_TXT, "utf8") : "";
const sizesEol = sizesText.includes("\r\n") ? "\r\n" : "\n";
// Ensure the appended note starts on its own line even if the file lacks a
// trailing newline.
const sizesPrefix = sizesText.length > 0 && !sizesText.endsWith("\n") ? sizesEol : "";
fs.appendFileSync(
  SIZES_TXT,
  sizesPrefix +
    `${mapName}: (${opts.latMin}..${opts.latMax}, ${opts.lngMin}..${opts.lngMax})` +
    ` [decimal box, added by scripts/add-map.js; add DMS corner coords if known]${sizesEol}`,
);

// --- summary -----------------------------------------------------------------------------

console.log(`Added map "${mapName}":`);
console.log(`  ${path.relative(process.cwd(), mapFile)}`);
console.log(
  `  ${path.relative(process.cwd(), dataFile)}` +
    (opts.airbases ? ` (${airbaseCount} airbases)` : " (empty skeleton — add airbase data!)"),
);
console.log(`  ${path.relative(process.cwd(), APP_TSX)} (import + detection branch)`);
console.log(`  ${path.relative(process.cwd(), SIZES_TXT)} (box note)`);
console.log("");
console.log("Next steps:");
console.log("  1. Populate airbase data if not done yet (format: src/types/airbase.ts)");
console.log("  2. node scripts/check-maps.js");
console.log("  3. yarn build && run scripts/validate_local.sh");
console.log("  4. Verify against a live server running the new map");
