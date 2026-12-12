import KolaAirBases from "../../data/airbases/kola.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Kola: DCSMap = {
  name: "Kola",
  center: [67, 26],
  magDec: 13,
  // Extent source: detection box in src/App.tsx.
  extents: [
    {
      minLat: 62,
      maxLat: 73,
      minLng: -4,
      maxLng: 40,
    },
  ],
  airports: convertRawAirBaseData(KolaAirBases),
};