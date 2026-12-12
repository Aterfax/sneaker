import create from "zustand";
import { DEFAULT_ESRI_BASE_LAYER, EsriBaseLayerId } from "../layers/esriLayers";

export enum GroundUnitMode {
  FRIENDLY = "friendly",
  ENEMY = "enemy",
}

export type SettingsStoreData = {
  map: {
    showTrackIcons?: boolean;
    showTrackLabels?: boolean;
    trackTrailLength?: number;
    groundUnitMode?: GroundUnitMode;
    baseLayer?: EsriBaseLayerId;
    showLabelsOverlay?: boolean;
    showRoadsOverlay?: boolean;
    showMapExtent?: boolean;
  };
};

const DEFAULT_MAP_SETTINGS: SettingsStoreData["map"] = {
  showTrackIcons: true,
  showTrackLabels: true,
  trackTrailLength: 9,
  groundUnitMode: GroundUnitMode.ENEMY,
  baseLayer: DEFAULT_ESRI_BASE_LAYER,
  showLabelsOverlay: false,
  showRoadsOverlay: false,
  showMapExtent: true,
};

export const settingsStore = create<SettingsStoreData>(() => {
  const localData = localStorage.getItem("settings");
  if (localData) {
    const parsed = JSON.parse(localData) as SettingsStoreData;
    return {
      ...parsed,
      map: {
        ...DEFAULT_MAP_SETTINGS,
        ...parsed.map,
      },
    };
  }
  return {
    map: { ...DEFAULT_MAP_SETTINGS },
  };
});

settingsStore.subscribe((state) => {
  localStorage.setItem("settings", JSON.stringify(state));
});
