import { RawAirbaseData } from "../../types/airbase";

// Geographic extent of a map in decimal degrees. Each map declares one
// rectangle per extent region (currently exactly one apiece); the "All Maps"
// fusion declares one per source map. Drawn as outlines when the
// "Show Map Extent" setting is enabled (Map Settings).
export type MapExtent = {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

export type DCSMap = {
  name: string;
  center: [number, number];
  magDec: number;
  extents: Array<MapExtent>;
  airports: Array<Airport>;
};

export type Airport = {
  name: string;
  // latitude, longitude, elevation (ft)
  position: [number, number, number];
  runways?: Array<Runway>;
};

export type Runway = {
  heading: number;
  ils?: number;
};

export function convertRawAirBaseData(
  airBaseData: Record<string, unknown>,
): Array<Airport> {
  return (Object.values(airBaseData) as Array<RawAirbaseData>)
    .map(
      (it) => {
        return {
          name: it.callsign,
          position: it.point,
          runways: it.runways.map((rw) => {
            return {
              heading: Math.round(rw.course),
            };
          }),
        };
      },
    );
}
