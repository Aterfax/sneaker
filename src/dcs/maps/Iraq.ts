import IraqAirBases from "../../data/airbases/iraq.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const Iraq: DCSMap = {
  name: "Iraq",
  center: [33, 45],
  magDec: 5,
  airports: convertRawAirBaseData(IraqAirBases),
};
