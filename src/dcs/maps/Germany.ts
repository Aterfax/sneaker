import GermanyAirBases from "../../data/airbases/germany.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Germany: DCSMap = {
  name: "Germany",
  center: [51.5, 11],
  magDec: 4,
  airports: convertRawAirBaseData(GermanyAirBases),
};
