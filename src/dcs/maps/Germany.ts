import GermanyAirBases from "../../data/airbases/germany.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Germany: DCSMap = {
  name: "Germany",
  center: [51.5, 11],
  magDec: 4,
  // Extent source: detection box in src/App.tsx.
  extents: [
    {
      minLat: 47,
      maxLat: 56,
      minLng: 5,
      maxLng: 17,
    },
  ],
  airports: convertRawAirBaseData(GermanyAirBases),
};
