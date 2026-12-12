import NevadaAirBases from "../../data/airbases/nevada.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Nevada: DCSMap = {
  name: "Nevada",
  center: [37.5, -115.15],
  magDec: 11,
  // Extent source: DMS corner coords in map_sizes.txt.
  extents: [
    {
      minLat: 34.354167,
      maxLat: 39.801667,
      minLng: -119.986944,
      maxLng: -112.451389,
    },
  ],
  airports: convertRawAirBaseData(NevadaAirBases),
};
