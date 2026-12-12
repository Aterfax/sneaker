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

export type MapRegistryEntry = { id: string; map: DCSMap };

export const allMaps: Array<MapRegistryEntry> = [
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

export function getMapById(id: string): DCSMap | undefined {
  const entry = allMaps.find((it) => it.id === id);
  return entry ? entry.map : undefined;
}