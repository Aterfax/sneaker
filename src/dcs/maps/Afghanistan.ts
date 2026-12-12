import AfghanistanAirBases from "../../data/airbases/afghanistan.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Afghanistan: DCSMap = {
  name: "Afghanistan",
  center: [33, 64],
  magDec: 3,
  // Extent source: detection box in src/App.tsx.
  extents: [
    {
      minLat: 28,
      maxLat: 39,
      minLng: 60,
      maxLng: 74,
    },
  ],
  airports: convertRawAirBaseData(AfghanistanAirBases),
};
