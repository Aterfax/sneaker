import IraqAirBases from "../../data/airbases/iraq.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Iraq: DCSMap = {
  name: "Iraq",
  center: [33, 45],
  magDec: 5,
  // Extent source: detection box in src/App.tsx.
  extents: [
    {
      minLat: 29,
      maxLat: 37,
      minLng: 39,
      maxLng: 51,
    },
  ],
  airports: convertRawAirBaseData(IraqAirBases),
};
