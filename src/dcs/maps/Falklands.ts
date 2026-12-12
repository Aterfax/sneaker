import FalklandsAirBases from "../../data/airbases/falklands.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Falklands: DCSMap = {
  name: "Falklands",
  center: [-52.05, -64.42],
  magDec: 6,
  // Extent source: DMS corner coords in map_sizes.txt.
  extents: [
    {
      minLat: -56.437222,
      maxLat: -45.855,
      minLng: -84.717222,
      maxLng: -38.185833,
    },
  ],
  airports: convertRawAirBaseData(FalklandsAirBases),
};
