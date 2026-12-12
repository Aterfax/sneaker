import React from "react";
import { Link, Redirect } from "react-router-dom";
import { allMaps, getMapById } from "../dcs/mapRegistry";
import { Map } from "./Map";

// Map exploration mode: browse any supported DCS map — airports, the BRAA
// tool, draw and layers tools — without connecting to a live server. No live
// data is fetched or displayed; the live-only overlays (mission timer, radar
// tracks, entity info) stay empty because the server store is never populated.

export function MapExplorer(): JSX.Element {
  return (
    <div
      className="flex flex-col overflow-x-hidden overflow-y-auto absolute inset-0 z-50 bg-gray-100 mx-auto my-auto max-w-3xl border border-gray-200 rounded-sm shadow-md"
      style={{ maxHeight: "50%" }}
    >
      <div className="flex flex-row items-center p-2 border-b border-gray-400">
        <div className="text-2xl">Explore Maps</div>
        <Link
          to="/"
          className="ml-auto text-sm text-gray-600 hover:text-gray-900"
        >
          ← server list
        </Link>
      </div>
      <div className="p-2 flex flex-col gap-1">
        {allMaps.map(({ id, map }) => (
          <Link
            key={id}
            to={`/explore/${id}`}
            className="p-2 bg-gray-100 hover:bg-gray-200 border-gray-400 border rounded-sm shadow-sm w-full items-center flex flex-row"
          >
            <span className="text-3xl font-bold flex-grow">{map.name}</span>
            <span className="text-gray-600 text-sm font-light text-right">
              {map.airports.length} airbases
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function ExploreMapView({ mapId }: { mapId: string }): JSX.Element {
  const map = getMapById(mapId);
  if (!map) {
    return <Redirect to="/explore" />;
  }
  return (
    <>
      <Map dcsMap={map} />
      <Link
        to="/explore"
        className="absolute top-2 left-2 z-50 bg-gray-200 border border-gray-500 rounded-sm shadow px-2 py-1 text-sm hover:bg-gray-300"
      >
        ← All maps
      </Link>
    </>
  );
}