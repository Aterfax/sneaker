import TheChannelAirBases from "../../data/airbases/thechannel.json";
import { convertRawAirBaseData, DCSMap } from "./DCSMap";

export const TheChannel: DCSMap = {
  name: "TheChannel",
  center: [50.52, 1.35],
  magDec: 1,
  // Extent source: DMS corner coords in map_sizes.txt.
  extents: [
    {
      minLat: 49.716667,
      maxLat: 51.516111,
      minLng: -0.088056,
      maxLng: 3.421389,
    },
  ],
  airports: convertRawAirBaseData(TheChannelAirBases),
};
