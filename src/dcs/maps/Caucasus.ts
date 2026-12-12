import CaucasusAirBases from "../../data/airbases/caucasus.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Caucasus: DCSMap = {
  name: "Caucasus",
  center: [43.53, 41.11],
  magDec: -6,
  // Extent source: DMS corner coords in map_sizes.txt.
  extents: [
    {
      minLat: 38.868333,
      maxLat: 48.388056,
      minLng: 26.786389,
      maxLng: 47.136389,
    },
  ],
  airports: convertRawAirBaseData(CaucasusAirBases),
};
