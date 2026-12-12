# Maps

Sneaker supports 14 DCS maps. When connected to a server, the map is auto-detected from the server's Tacview reference point; maps can also be browsed without a server via [map exploration mode](#map-exploration-mode).

## Supported maps

| Map | Airbases |
| --- | --- |
| Afghanistan | 29 |
| Caucasus | 21 |
| Falklands | 27 |
| Germany | 247 |
| Iraq | 20 |
| Kola | 40 |
| Marianas | 8 |
| MarianasWWII | 11 |
| Nevada | 17 |
| Normandy | 90 |
| Persian Gulf | 30 |
| Sinai | 56 |
| Syria | 225 |
| The Channel | 12 |

833 airbases in total.

MarianasWWII and The Channel have no coordinate detection: detection cannot tell MarianasWWII apart from the modern Marianas map (same islands), and The Channel's extent lies inside Normandy's detection box. Both are fully browsable via exploration mode.

## Map exploration mode

Browse to `/explore` (or click "Explore maps" on the server-select screen) and pick a map. Exploration mode renders the same map view as live mode — airbases, the BRAA tool, the draw and layers tools — without connecting to a server. No live data is fetched; live-only overlays (radar tracks, mission timer, entity info) simply have nothing to show.

### All Maps

The first picker entry, "All Maps", fuses every map's data into one view: all 833 airbases, plus each map's own extent outline. Airbases listed by more than one map (Normandy/The Channel share 10 callsigns, Sinai/Syria share 8) appear once per map.

## Map extents

Each map declares its geographic extent. Map Settings → "Show Map Extent" (on by default) draws it as a red outline; in the All Maps view every map's extent is outlined individually.