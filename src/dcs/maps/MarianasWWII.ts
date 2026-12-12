import MarianasWWIIAirBases from "../../data/airbases/marianaislandswwii.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const MarianasWWII: DCSMap = {
  name: "MarianasWWII",
  center: [15.01, 145.48],
  magDec: 0,
  // Extent source: airbase footprint (no detection branch).
  extents: [
    {
      minLat: 13.4398,
      maxLat: 18.1244,
      minLng: 144.6336,
      maxLng: 145.8092,
    },
  ],
  airports: convertRawAirBaseData(MarianasWWIIAirBases),
};