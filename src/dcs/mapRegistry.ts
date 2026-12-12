import { DCSMap } from "./maps/DCSMap";
import { Afghanistan } from "./maps/Afghanistan";
import { Caucasus } from "./maps/Caucasus";
import { Falklands } from "./maps/Falklands";
import { Germany } from "./maps/Germany";
import { Iraq } from "./maps/Iraq";
import { Kola } from "./maps/Kola";
import { Marianas } from "./maps/Marianas";
import { MarianasWWII } from "./maps/MarianasWWII";
import { Nevada } from "./maps/Nevada";
import { Normandy } from "./maps/Normandy";
import { PersianGulf } from "./maps/PersianGulf";
import { Sinai } from "./maps/Sinai";
import { Syria } from "./maps/Syria";
import { TheChannel } from "./maps/TheChannel";

// Every supported DCS map, for the exploration mode (/explore). `id` is the
// URL-safe module name used in the /explore/:mapId route; `map.name` is the
// human-friendly display name (they differ for PersianGulf). Keep in sync with
// src/dcs/maps/ — check-maps.js warns about drift.
//
// Note: this is the only way to reach maps without a coordinate detection
// branch (TheChannel, MarianasWWII) — exploration mode lists them all.
//
// The first entry is the synthetic "All Maps" fusion (see allMapsFused below),
// which fuses every map's data into one view.

export type MapRegistryEntry = { id: string; map: DCSMap };

const mapEntries: Array<MapRegistryEntry> = [
  { id: "Afghanistan", map: Afghanistan },
  { id: "Caucasus", map: Caucasus },
  { id: "Falklands", map: Falklands },
  { id: "Germany", map: Germany },
  { id: "Iraq", map: Iraq },
  { id: "Kola", map: Kola },
  { id: "Marianas", map: Marianas },
  { id: "MarianasWWII", map: MarianasWWII },
  { id: "Nevada", map: Nevada },
  { id: "Normandy", map: Normandy },
  { id: "PersianGulf", map: PersianGulf },
  { id: "Sinai", map: Sinai },
  { id: "Syria", map: Syria },
  { id: "TheChannel", map: TheChannel },
];

// Synthetic fusion of every supported map: all airports in one view, and every
// map's own extent rectangles (per-map — the extents are NOT fused into one
// larger region), with magDec 0 (a single magnetic declaration is meaningless
// across the whole globe). Airbases listed by more than one map appear once
// per map (e.g. Normandy and TheChannel share 10 airfield callsigns); this is
// a faithful fusion of all map data, not a deduplicated gazetteer.
function fuseMaps(entries: Array<MapRegistryEntry>): DCSMap {
  const airports = entries.flatMap((it) => it.map.airports);
  const extents = entries.flatMap((it) => it.map.extents);
  // Center of the union of all extents, for the initial view.
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const { minLat: a, maxLat: b, minLng: c, maxLng: d } of extents) {
    if (a < minLat) minLat = a;
    if (b > maxLat) maxLat = b;
    if (c < minLng) minLng = c;
    if (d > maxLng) maxLng = d;
  }
  return {
    name: "All Maps",
    center: [(minLat + maxLat) / 2, (minLng + maxLng) / 2],
    magDec: 0,
    extents,
    airports,
  };
}

export const allMapsFused: DCSMap = fuseMaps(mapEntries);

export const allMaps: Array<MapRegistryEntry> = [
  { id: "AllMaps", map: allMapsFused },
  ...mapEntries,
];

export function getMapById(id: string): DCSMap | undefined {
  const entry = allMaps.find((it) => it.id === id);
  return entry ? entry.map : undefined;
}