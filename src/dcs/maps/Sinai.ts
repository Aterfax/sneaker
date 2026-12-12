import SinaiAirBases from "../../data/airbases/sinaimap.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Sinai: DCSMap = {
  name: "Sinai",
  center: [30, 32],
  magDec: 5,
  // Extent source: detection box in src/App.tsx.
  extents: [
    {
      minLat: 25,
      maxLat: 34,
      minLng: 27,
      maxLng: 37,
    },
  ],
  airports: convertRawAirBaseData(SinaiAirBases),
};
