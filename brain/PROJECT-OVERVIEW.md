# ResQNet: Architecture, Data and Sources

ResQNet is a decision-support map for flood response teams (dispatchers of the State Emergency Service and regional administrations). It shows which roads are flooded, which are unverified, and builds an evacuation route that never claims a road is safe without data.

Demo case: the June 2020 flood in Chernivtsi oblast, Copernicus EMS activation EMSR444, area AOI02, replayed at 27.06.2020 00:00 UTC.

## Architecture

```
Satellite flood maps (Copernicus EMS)  ──┐
OpenStreetMap road network (OSMnx)     ──┼─► ingestion ─► PostGIS ─► FastAPI ─► React + Leaflet map
Field reports + Galileo OSNMA check    ──┘                                   └─► evacuation route
```

| Part | Technology | Where |
| --- | --- | --- |
| Storage | PostgreSQL 16 + PostGIS 3.4, SRID 4326 | `backend/models.py`, `backend/database.py` |
| Flood ingestion | CEMS vector package → `disaster_areas`, `analysis_coverage` with observation time and validity window | `backend/service/ingestion_flood.py`, [ingestion.md](03-architecture/ingestion.md) |
| Road ingestion | OSMnx drive graph → `roads` + connection tables | `backend/service/ingestion_roads.py` |
| Road status | `closed` / `mapped_option` / `unknown` with a reason, shared by map and route | `backend/services/road_status.py` |
| Live map API | `GET /api/map/live` GeoJSON + summary | `backend/api/live_map.py`, [live-map-and-people-estimate.md](03-architecture/live-map-and-people-estimate.md) |
| Evacuation route | `POST /api/evacuation-route`, two-pass Dijkstra, never through `closed` | `backend/services/evacuation.py`, [evacuation-routing.md](03-architecture/evacuation-routing.md) |
| People estimate | `GET /api/disasters/{id}/people-estimate`, area-weighted settlement population | `backend/services/people_estimate.py` |
| Field reports | `POST /api/reports` with a raw Galileo navigation recording, verified with OSNMA before it may close a road | `backend/services/osnma.py`, `backend/api/field_report.py` |
| Frontend | React 18, Vite, react-leaflet; live layers, legend, route card | `frontend/src/components/MapView.jsx` |
| Flood simulation (research branch) | SWE / SFINCS-based forecast, kept as a separate service | branch `feat/floodlab-integration` |

## Key decisions

- **Nothing is ever shown as safe without data.** A road is `closed` when a current satellite flood polygon touches it, `mapped_option` when the satellite product looked and saw no water, `unknown` everywhere else. A route is rated by its weakest segment.
- **Time model.** Every observation stores the image acquisition time and a validity window (`observed_at <= at < valid_until`); the map can be replayed at any moment.
- **Trust in field data.** A report from a rescuer changes a road only if its Galileo signal passes OSNMA authentication, so spoofed GNSS positions cannot close or open roads.
- **One status function** for the map and the route, so they never disagree.

## Data

- Copernicus Emergency Management Service, Rapid Mapping activation **EMSR444** (floods in Western Ukraine, June 2020), AOI02 delineation product, SPOT-6/7 post-event images of 26.06.2020.
- OpenStreetMap road network, downloaded with OSMnx.
- Real u-blox raw recording with Galileo I/NAV (09.03.2026) and a forged copy for the OSNMA demo (`backend/data/osnma/`).

## Scientific and technical sources

1. Copernicus Emergency Management Service. Rapid Mapping activation EMSR444: Flood in Western Ukraine, 2020. https://emergency.copernicus.eu/mapping/list-of-components/EMSR444
2. European Union. Galileo Open Service Navigation Message Authentication (OSNMA) Signal-in-Space Interface Control Document, Issue 1.1, 2023. https://www.gsc-europa.eu/electronic-library/programme-reference-documents
3. European Union. Galileo OSNMA Receiver Guidelines, Issue 1.3, 2023. https://www.gsc-europa.eu/electronic-library/programme-reference-documents
4. Galan A., Fernandez-Hernandez I., Cucchi L., Seco-Granados G. OSNMAlib: An Open Python Library for Galileo OSNMA. 2022 10th Workshop on Satellite Navigation Technology (NAVITEC). Library: https://github.com/Algafix/OSNMA
5. Boeing G. OSMnx: New methods for acquiring, constructing, analyzing, and visualizing complex street networks. Computers, Environment and Urban Systems, 65, 126–139, 2017. https://doi.org/10.1016/j.compenvurbsys.2017.05.004
6. Dijkstra E. W. A note on two problems in connexion with graphs. Numerische Mathematik, 1, 269–271, 1959. https://doi.org/10.1007/BF01386390
7. Leijnse T., van Ormondt M., Nederhoff K., van Dongeren A. Modeling compound flooding in coastal systems using a computationally efficient reduced-physics solver: Including fluvial, pluvial, tidal, wind- and wave-driven processes (SFINCS). Coastal Engineering, 163, 103796, 2021. https://doi.org/10.1016/j.coastaleng.2020.103796
8. Bates P. D., De Roo A. P. J. A simple raster-based model for flood inundation simulation (LISFLOOD-FP). Journal of Hydrology, 236(1–2), 54–77, 2000. https://doi.org/10.1016/S0022-1694(00)00278-X

## Run

See the root `README.md` (docker compose, tests) and `backend/demo/README.md` (demo database for EMSR444 AOI02).
