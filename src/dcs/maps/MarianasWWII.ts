import MarianasWWIIAirBases from "../../data/airbases/marianaislandswwii.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const MarianasWWII: DCSMap = {
  name: "MarianasWWII",
  center: [15.01, 145.48],
  magDec: 0,
  airports: convertRawAirBaseData(MarianasWWIIAirBases),
};