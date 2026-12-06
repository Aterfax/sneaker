import * as maptalks from "maptalks";

export type EsriBaseLayerId =
  | "dark-gray"
  | "light-gray"
  | "imagery"
  | "topo"
  | "streets"
  | "terrain"
  | "natgeo";

export type EsriBaseLayerDef = {
  id: EsriBaseLayerId;
  name: string;
  description: string;
  isLight: boolean;
  urlTemplate: string;
  maxAvailableZoom: number;
  referenceUrlTemplate: string;
  referenceMaxAvailableZoom: number;
};

const ESRI_ATTRIBUTION = '&copy; <a href="https://www.arcgis.com">ESRI</a>';

const ESRI_BOUNDARIES_AND_PLACES_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";

export const ESRI_TRANSPORTATION_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}";

export const DEFAULT_ESRI_BASE_LAYER: EsriBaseLayerId = "dark-gray";

export const ESRI_BASE_LAYERS: Array<EsriBaseLayerDef> = [
  {
    id: "dark-gray",
    name: "Dark Gray",
    description: "ESRI Dark Gray Canvas",
    isLight: false,
    urlTemplate:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    maxAvailableZoom: 16,
    referenceUrlTemplate:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
    referenceMaxAvailableZoom: 16,
  },
  {
    id: "light-gray",
    name: "Light Gray",
    description: "ESRI Light Gray Canvas",
    isLight: true,
    urlTemplate:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    maxAvailableZoom: 16,
    referenceUrlTemplate:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
    referenceMaxAvailableZoom: 16,
  },
  {
    id: "imagery",
    name: "Satellite",
    description: "ESRI World Imagery",
    isLight: false,
    urlTemplate:
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    maxAvailableZoom: 18,
    referenceUrlTemplate: ESRI_BOUNDARIES_AND_PLACES_URL,
    referenceMaxAvailableZoom: 18,
  },
  {
    id: "topo",
    name: "Topographic",
    description: "ESRI World Topographic Map",
    isLight: true,
    urlTemplate:
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    maxAvailableZoom: 18,
    referenceUrlTemplate: ESRI_BOUNDARIES_AND_PLACES_URL,
    referenceMaxAvailableZoom: 18,
  },
  {
    id: "streets",
    name: "Streets",
    description: "ESRI World Street Map",
    isLight: true,
    urlTemplate:
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    maxAvailableZoom: 18,
    referenceUrlTemplate: ESRI_BOUNDARIES_AND_PLACES_URL,
    referenceMaxAvailableZoom: 18,
  },
  {
    id: "terrain",
    name: "Terrain",
    description: "ESRI World Shaded Relief",
    isLight: true,
    urlTemplate:
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}",
    maxAvailableZoom: 13,
    referenceUrlTemplate: ESRI_BOUNDARIES_AND_PLACES_URL,
    referenceMaxAvailableZoom: 18,
  },
  {
    id: "natgeo",
    name: "NatGeo",
    description: "ESRI National Geographic World Map",
    isLight: true,
    urlTemplate:
      "https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}",
    maxAvailableZoom: 16,
    referenceUrlTemplate: ESRI_BOUNDARIES_AND_PLACES_URL,
    referenceMaxAvailableZoom: 18,
  },
];

export function resolveEsriBaseLayer(
  id?: string
): EsriBaseLayerDef {
  return (
    ESRI_BASE_LAYERS.find((layer) => layer.id === id) || ESRI_BASE_LAYERS[0]
  );
}

export function isLightEsriBaseLayer(id?: string): boolean {
  return resolveEsriBaseLayer(id).isLight;
}

export function getEsriLayerConfigKey(
  baseLayerId?: string,
  showLabelsOverlay?: boolean,
  showRoadsOverlay?: boolean
): string {
  const def = resolveEsriBaseLayer(baseLayerId);
  return `${def.id}:${Boolean(showLabelsOverlay)}:${Boolean(showRoadsOverlay)}`;
}

export function buildEsriBaseLayer(
  baseLayerId?: string,
  showLabelsOverlay?: boolean,
  showRoadsOverlay?: boolean
): maptalks.Layer {
  const def = resolveEsriBaseLayer(baseLayerId);
  const baseTileLayer = new maptalks.TileLayer(`esri-base-${def.id}`, {
    urlTemplate: def.urlTemplate,
    maxAvailableZoom: def.maxAvailableZoom,
    maxCacheSize: 2048,
    hitDetect: false,
    attribution: ESRI_ATTRIBUTION,
  });

  const overlayLayers: Array<maptalks.TileLayer> = [];
  if (showRoadsOverlay) {
    overlayLayers.push(
      new maptalks.TileLayer("esri-overlay-roads", {
        urlTemplate: ESRI_TRANSPORTATION_URL,
        maxAvailableZoom: 18,
        maxCacheSize: 2048,
        hitDetect: false,
      })
    );
  }
  if (showLabelsOverlay) {
    overlayLayers.push(
      new maptalks.TileLayer(`esri-overlay-labels-${def.id}`, {
        urlTemplate: def.referenceUrlTemplate,
        maxAvailableZoom: def.referenceMaxAvailableZoom,
        maxCacheSize: 2048,
        hitDetect: false,
      })
    );
  }

  if (overlayLayers.length === 0) {
    return baseTileLayer;
  }

  return new maptalks.GroupTileLayer(
    "base",
    [baseTileLayer, ...overlayLayers],
    {
      maxCacheSize: 2048,
      hitDetect: false,
      attribution: ESRI_ATTRIBUTION,
    } as maptalks.TileLayerOptions
  );
}
