import MarianasAirBases from "../../data/airbases/marianaislands.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Marianas: DCSMap = {
  name: "Marianas",
  center: [16.21, 145.40],
  magDec: 0,
  // Extent source: DMS corner coords in map_sizes.txt.
  extents: [
    {
      minLat: 10.739167,
      maxLat: 22.220833,
      minLng: 136.973333,
      maxLng: 152.123889,
    },
  ],
  airports: convertRawAirBaseData(MarianasAirBases),
};
