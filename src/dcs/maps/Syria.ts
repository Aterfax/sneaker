import SyriaAirBases from "../../data/airbases/syria.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Syria: DCSMap = {
  name: "Syria",
  center: [35.57, 35.69],
  magDec: 5,
  // Extent source: DMS corner coords in map_sizes.txt.
  extents: [
    {
      minLat: 31.965,
      maxLat: 37.470556,
      minLng: 29.485,
      maxLng: 41.923333,
    },
  ],
  airports: convertRawAirBaseData(SyriaAirBases),
};
