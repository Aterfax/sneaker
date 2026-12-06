import classNames from "classnames";
import React from "react";
import { BiCheck, BiCheckbox, BiCheckboxChecked } from "react-icons/bi";
import {
  ESRI_BASE_LAYERS,
  EsriBaseLayerId,
  resolveEsriBaseLayer,
} from "../layers/esriLayers";
import { settingsStore } from "../stores/SettingsStore";

export default function LayersConsoleTab() {
  const mapSettings = settingsStore((state) => state.map);
  const activeBaseLayer = resolveEsriBaseLayer(mapSettings.baseLayer).id;
  const showLabels = Boolean(mapSettings.showLabelsOverlay);
  const showRoads = Boolean(mapSettings.showRoadsOverlay);

  const selectBaseLayer = (id: EsriBaseLayerId) => {
    settingsStore.setState((state) => ({
      ...state,
      map: {
        ...state.map,
        baseLayer: id,
      },
    }));
  };

  const toggleOverlay = (key: "showLabelsOverlay" | "showRoadsOverlay") => {
    settingsStore.setState((state) => ({
      ...state,
      map: {
        ...state.map,
        [key]: !state.map[key],
      },
    }));
  };

  return (
    <div className="p-2 flex flex-col gap-2 text-sm">
      <div>
        <div className="text-xs font-bold text-gray-600 uppercase mb-1">
          ESRI Base Map
        </div>
        <div className="grid grid-cols-2 gap-1">
          {ESRI_BASE_LAYERS.map((layer) => {
            const isActive = layer.id === activeBaseLayer;
            return (
              <button
                key={layer.id}
                type="button"
                title={layer.description}
                aria-pressed={isActive}
                onClick={() => selectBaseLayer(layer.id)}
                className={classNames(
                  "p-1 border rounded-sm flex flex-row items-center justify-between text-left",
                  {
                    "bg-indigo-200 border-indigo-400 font-semibold": isActive,
                    "bg-indigo-100 hover:border-indigo-300 hover:bg-indigo-200 border-indigo-200":
                      !isActive,
                  }
                )}
              >
                <span>{layer.name}</span>
                {isActive && (
                  <BiCheck className="inline-block w-4 h-4 ml-1 flex-shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="text-xs font-bold text-gray-600 uppercase mb-1">
          ESRI Overlays
        </div>
        <div className="flex flex-row gap-2">
          <button
            type="button"
            aria-pressed={showLabels}
            onClick={() => toggleOverlay("showLabelsOverlay")}
            className={classNames(
              "p-1 border rounded-sm flex flex-row items-center justify-center gap-1 w-full",
              {
                "bg-green-100 hover:bg-green-200 border-green-400 text-green-700":
                  showLabels,
                "bg-gray-100 hover:bg-gray-200 border-gray-300 text-gray-700":
                  !showLabels,
              }
            )}
          >
            <span>Labels</span>
            {showLabels ? (
              <BiCheckboxChecked className="inline-block w-4 h-4" />
            ) : (
              <BiCheckbox className="inline-block w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            aria-pressed={showRoads}
            onClick={() => toggleOverlay("showRoadsOverlay")}
            className={classNames(
              "p-1 border rounded-sm flex flex-row items-center justify-center gap-1 w-full",
              {
                "bg-green-100 hover:bg-green-200 border-green-400 text-green-700":
                  showRoads,
                "bg-gray-100 hover:bg-gray-200 border-gray-300 text-gray-700":
                  !showRoads,
              }
            )}
          >
            <span>Roads</span>
            {showRoads ? (
              <BiCheckboxChecked className="inline-block w-4 h-4" />
            ) : (
              <BiCheckbox className="inline-block w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
