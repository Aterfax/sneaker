import NormandyAirBases from "../../data/airbases/normandy.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Normandy: DCSMap = {
  name: "Normandy",
  center: [50.12, 0.3],
  magDec: 1,
  // Extent source: DMS corner coords in map_sizes.txt.
  extents: [
    {
      minLat: 48.2325,
      maxLat: 51.488056,
      minLng: -4.213889,
      maxLng: 2.187222,
    },
  ],
  airports: convertRawAirBaseData(NormandyAirBases),
};
