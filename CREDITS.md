# Credits

Third-party data, imagery, models, and software used by Space Map.
Every source must be listed here before it is committed (see `CLAUDE.md`).

This project's own code, procedural models, and artwork are under the MIT
License (`LICENSE`). Everything listed below keeps its own license or terms.

## Data

| Source | Used for | Terms |
|---|---|---|
| [Space-Track.org](https://www.space-track.org) (U.S. Space Force, 18th/19th Space Defense Squadrons) | Orbital elements (GP / OMM) for the full catalog | Redistribution of basic SSA data has "express blanket approval… conditioned on appropriate citation." Credited on screen. To confirm with SPOC.SPACE.DataSharing@spaceforce.mil before the site goes public. |
| [Launch Library 2](https://thespacedevs.com/llapi) (The Space Devs) | Launch history, pads, upcoming launches (`fetch_launches.py`) | Free tier: 15 requests/hour, used within that limit via a cache (as their FAQ recommends). No specific attribution terms found; credited on screen in Launches mode. |
| [GCAT](https://planet4589.org/space/gcat) (Jonathan McDowell) | Spacecraft bus and official payload names, used for version rules (Starlink v1.0/v1.5/v2 Mini/V3, GPS blocks, Galileo IOV/FOC, GLONASS-M/K, BeiDou generations, Iridium NEXT) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Citation: "data from GCAT (J. McDowell, planet4589.org/space/gcat)". |
| [GeoNames](https://www.geonames.org) | City names and coordinates for the location picker (cities with 15,000+ people) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): free to share and adapt with credit. |
| [CelesTrak](https://celestrak.org) (Dr. T.S. Kelso) | Supplemental GP (operator orbits: Starlink, OneWeb, Kuiper, Planet), SATCAT, fallback GP | Free to use; follow the [usage policy](https://celestrak.org/usage-policy.php). Credited on screen. |

## Imagery

| Source | Used for | Terms |
|---|---|---|
| [Cesium ion](https://cesium.com/platform/cesium-ion/) World Imagery (Bing Maps aerial) | Daytime globe | Cesium ion terms; credits shown on screen by Cesium. |
| NASA Earth at Night (Black Marble), via Cesium ion | Night-side city lights | NASA imagery; credits shown on screen by Cesium. |

## Software

Website (shipped to visitors):

| Library | Version | License |
|---|---|---|
| [CesiumJS](https://github.com/CesiumGS/cesium) | 1.147 | Apache 2.0 |
| [satellite.js](https://github.com/shashwatak/satellite-js) | 7.2 | MIT |
| [Inter](https://rsms.me/inter/) via [Fontsource](https://fontsource.org) | 5.3 | SIL Open Font License 1.1 |

Build and data pipeline (not shipped):

| Tool | Version | License |
|---|---|---|
| [Vite](https://vite.dev) | 8.4 | MIT |
| [vite-plugin-static-copy](https://github.com/sapphi-red/vite-plugin-static-copy) | 4.1 | MIT |
| [requests](https://requests.readthedocs.io) | 2.34 | Apache 2.0 |
| [pandas](https://pandas.pydata.org) | 3.1 | BSD 3-Clause |
| [pytest](https://pytest.org) (tests only) | 9.2 | MIT |
| [Blender](https://www.blender.org) (renders the models and preview image) | 4.5 LTS | GPL (applies to Blender itself, not to what it renders) |

## 3D models

| Model | Source | Author | License / terms |
|---|---|---|---|
| `hubble` | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources): "Hubble Space Telescope (A)" | NASA | "Free and without copyright"; [NASA media usage guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media) apply (no NASA insignia used to imply endorsement). Scaled to 13.2 m, textures re-encoded as JPEG. |
| `iss` | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources): "International Space Station (ISS) (D) (IGOAL)" | NASA | "Free and without copyright"; NASA media usage guidelines apply. Reduced for the web: small detail meshes and external payloads removed, color textures only (256 px JPEG), decimated to ~120k triangles, scaled to a 109 m truss. |
| `falcon9`, `falcon9_s2`, `gps_iii`, `starlink_v1`, `starlink_v2_mini`, and the generic models (`generic_cubesat`, `generic_smallsat`, `generic_comsat`, `generic_navsat`, `generic_upper_stage`, `generic_debris_a`, `generic_debris_b`) | Built procedurally by `models/build_<model_id>.py` from public dimensions and reference photos | This project | MIT (this repository's `LICENSE`). |

## Site artwork

The favicon, logo mark, and link-preview image (`models/render_og_image.py`) were made for this project.
