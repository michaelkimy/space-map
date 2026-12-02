# Space Map — Project Plan

A full-screen 3D Earth showing everything in orbit right now, past rocket launches replayed from the pad, and upcoming launches — built to look and feel professional.

**Owner:** Michael Kim
**Purpose:** Personal project and Claude Code learning. Professional look and feel.
**Platform:** Desktop browser first. Mobile is out of scope for v1.
**Status (2026-11-30):** All 8 phases built and live at https://michaelkimy.github.io/space-map/ (GitHub Pages, data refreshed every 2 hours). Phases 1–5, 7 and 8 are complete; Phase 6 waits on one check. Post-launch work is in §9 "After launch".

### What's left
**Needs you**
- [ ] **Send the Space-Track data-sharing email** (draft in Gmail, to SPOC.SPACE.DataSharing@spaceforce.mil; fill in your username). The site is already public, so this is the most important open item.
- [ ] **Check the new Cesium ion token's Allowed URLs** (`https://michaelkimy.github.io`, `http://localhost:5173`): a test request from another origin was still accepted.
- [ ] **Look at dot motion** at 1× and 1000× (each dot now moves 30×/s; see §9 "After launch", frame time).
- [ ] **Decide** the site name and accent color (§11).

**Waiting on a launch**
- [ ] **Phase 6 done check:** replay a Vandenberg Falcon 9 into its real orbit. Every Vandenberg launch in the last 30 days is classified; the next public one is Starlink Group 15-21 (NET Dec 2026). The hand-off itself works (Progress MS-36, 2026-11-30).

**Can be done now**
- [x] **Error screens:** "data failed" screen and Try again checked 2026-12-01 (offline/no-WebGL share it; not simulated).
- [x] **Browser checks** (2026-12-01): visible-pass list (ISS over San Francisco: Dec 1, max 81°, matching the Node check), Spacecraft catalog "All" legend (5 Starlink versions, colors and counts), dev model viewer (all 18 models at true scale). Fixed: the "Visible passes" heading had no gap above it. Small polish left: the Starlink thumbnail is a thin streak (a very flat model at the shared camera angle).
- [ ] **Data view borders/coastlines** (Phase 1 step 4 left them for later).
- [ ] **More models:** 32 specific + 7 generic built (plus replay-only rocket models), toward ~60–80 (see the Built column in §5). Weather & Earth observation started 2026-12-01 (7 NASA models, new catalog section). GLONASS, BeiDou and Globalstar done 2026-12-01 (every navigation satellite now has a specific model, except Galileo's 2 test satellites). Done 2026-12-01: OneWeb (654 in orbit), Amazon Kuiper (428), Iridium NEXT (80) and original Iridium (25), Galileo (33), Tiangong, Shenzhou, Shenzhou orbital module, Tianzhou, Dragon, Soyuz MS, Progress MS. Every crewed-category spacecraft in §5 now has a model. Next: GOES-R and Sentinel-1/2/3/5P (procedural), GPS IIR/IIF, Globalstar Gen 3, science (Chandra, Fermi, Swift, TESS).
- [ ] **Starlink V3 model** (52 satellites; little published detail).
- [ ] **Phase 9: replay events** (stage separation, booster landing, payload release): planned in §9, waiting for your review of its decisions and steps.
- [ ] **§10 "Later" list:** stats panel, events feed, guided tours, historical positions, mobile layout, far-out view.

---

## 1. Decisions made

| Topic | Decision |
|---|---|
| Globe | Photoreal by default, with a toggle to a minimal "Data view" |
| Objects shown | All tracked objects (payloads, rocket bodies, debris), filterable |
| Launches | Launch sites on the globe, animated (modeled) launch replays, upcoming launches |
| Realism | Real 3D spacecraft models, accurate positions and lighting, cinematic camera |
| Layout | Full-screen globe with floating overlay panels |
| Detail card | Basics, live telemetry, visible passes over the user's location |
| Extras | None for v1 (no stats panel, events feed, or guided tours) |
| Models | ~60–80 models covering nearly every clickable object (see §5) |
| Spacecraft catalog | Clickable list of all modeled spacecraft. Constellations show the whole group, by version or all versions |
| Tracking | Selected spacecraft is tracked by the camera (Orbit view by default, Chase view optional) |
| Repo | Public GitHub repo |
| Hosting | GitHub Pages: https://michaelkimy.github.io/space-map/ (decided 2026-11-30) |
| User location | Type a city, or use browser location. Never stored |
| Units | Metric by default, with a km/mi toggle |
| Time bar range | Limited to about ±7 days from now (orbit accuracy degrades beyond that) |

---

## 2. Layout

```
┌──────────────────────────────────────────────────────────────────────┐
│ [Logo]   Live | Launches | Upcoming     [ Search… ]   [Photoreal|Data]│
│ ┌──────────────┐                                     ┌──────────────┐ │
│ │ Filters      │                                     │ Detail card  │ │
│ │ Spacecraft   │            FULL-SCREEN GLOBE        │ (slides in   │ │
│ │ (tabs)       │                                     │  on click)   │ │
│ │ collapsible  │                                     │              │ │
│ └──────────────┘                                     └──────────────┘ │
│ [▶ ❚❚]  1× 10× 100× 1000×   ───────●───────   [Back to live]  UTC time│
└──────────────────────────────────────────────────────────────────────┘
```

- **Top bar:** logo, mode tabs (Live / Launches / Upcoming), search (by name, catalog number, or launch site), Photoreal/Data toggle, km/mi toggle.
- **Left panel (collapsible), two tabs:**
  - **Filters:** object type (payload / rocket body / debris), orbit (LEO / MEO / GEO / HEO), country/operator, constellation. Shows live counts, e.g. "Showing 9,812 of 31,400".
  - **Spacecraft:** the catalog of modeled spacecraft (§4).
- **Right detail card:** opens when something is selected (§4).
- **Bottom time bar:** play/pause, speed (1×, 10×, 100×, 1000×), scrubber (±7 days), "Back to live", current UTC time. Also drives launch replays.
- **Style:** dark, semi-transparent "glass" panels. One typeface, one color system, smooth transitions, real loading states. No default browser styling showing through.

---

## 3. Modes

### Live
- All tracked objects drawn as points, colored by type.
- Filters and search narrow what's shown.
- Click any object → focus mode (§4).

### Launches (history)
- Launch pads around the world, sized by launch count. Click one → list of launches from that pad.
- Selecting a launch shows rocket, pad, date, outcome, mission, and the objects it put in orbit.
- **Replay:** a modeled ascent path. Exact trajectories aren't public, so we approximate:
  1. Start at the pad's coordinates.
  2. Pick a launch direction (azimuth) from the target orbit's inclination.
  3. Curve up to orbital altitude over a typical ascent time (~8–10 min to orbit).
  4. Hand off to the real orbit of the resulting object, when one exists.
- Replays play on the time bar and use the rocket's model where we have one.

### Upcoming
- List of scheduled launches with countdowns, rocket, pad, destination orbit, and live-stream links.
- The pad is highlighted on the globe, with the planned launch direction drawn.

---

## 4. Selection, catalog, and tracking

### Spacecraft catalog (left panel, "Spacecraft" tab)
- Grid of cards, one per modeled spacecraft, grouped by category: crewed spacecraft & stations, constellations, navigation, weather & Earth observation, science, communications satellites in geostationary orbit, rocket bodies, historic.
- Each card shows a rendered thumbnail, name, operator/country, and object count (e.g. "Starlink v2 Mini · 4,000+ in orbit").
- Search box at the top of the tab.

### Constellations (two levels)
- **Constellation → version**, e.g. Starlink → v1.0 / v1.5 / v2 Mini; GPS → IIR / IIF / III.
- A constellation card shows version chips: **All · v1.0 · v1.5 · v2 Mini**.
  - Click a **version** → highlight only that version's satellites. *(Orbits aren't drawn for whole versions, up to ~7,400 satellites; selecting any member shows its orbit. A "show orbits" option for small groups could come later.)*
  - Click **All** → highlight the whole constellation, each version in its own color, with a legend showing counts per version.
- From a highlighted group, clicking any single member → focus mode on that satellite.
- One-of-a-kind spacecraft (e.g. Hubble) skip the chips and go straight to focus mode.

### Focus mode (selecting one object)
1. Everything else fades to faint dots (toggle to hide entirely).
2. Camera flies smoothly to the object.
3. Orbit path drawn: solid ahead, fading behind.
4. Detail card opens.
5. URL updates (e.g. `?sat=25544`) so views can be bookmarked and shared.
6. Esc or "Back to globe" exits.

### Zoom behavior
- **Far:** point.
- **Medium:** 3D model appears, scaled up so it stays visible (Cesium `minimumPixelSize`).
- **Close:** blends to true scale (the ISS is ~109 m across).
- Models are lit by the sun and go dark in Earth's shadow.

### Tracking camera
- While an object is selected and its model is in view, the camera tracks it in orbit (Cesium `trackedEntity`). Earth moves underneath.
- **Orbit view (default):** locked on the object; drag to circle it, scroll to zoom.
- **Chase view:** camera behind the object facing its direction of travel.
- Toggle between them on the detail card. Works with time-bar speed-up.

### Detail card contents
- **Satellites:** name, catalog number, operator/country, launch date, orbit type, constellation/version, orbit shape (perigee, apogee, period, inclination), orbit data age, source. *Purpose isn't in our sources; revisit with the Phase 5 catalog work.*
  - **Live telemetry**, updating about once per second: latitude, longitude, altitude, speed.
  - **Visible passes over the user's location:** next visible passes, with times, max elevation, and direction. A pass counts as visible when the satellite is sunlit and the observer's sky is dark. Location comes from a typed city or browser location; never stored.
  - Camera toggle (Orbit / Chase).
- **Launches:** rocket, pad, date, outcome, mission, replay button, resulting objects.

---

## 5. 3D models

### Sources, in priority order
1. **NASA 3D Resources:** free and without copyright, mirrored on GitHub; many ship as `.glb`. Covers ISS, Hubble, Chandra, Landsat, Terra/Aqua/Aura, Apollo/Shuttle-era hardware, generic CubeSat.
2. **Community models (Sketchfab, CGTrader):** for commercial spacecraft (Starlink, Crew Dragon, Falcon 9). Check every license; the repo is public, so a model must allow redistribution. Credit everything in `CREDITS.md`.
3. **Procedural models built with Blender Python scripts:** for everything else (Chinese and Russian spacecraft, most commercial satellites, rocket stages). Built from published dimensions and reference photos, then exported to `.glb`. The same script renders a catalog thumbnail.
4. **AI image-to-3D tools** (Hunyuan3D, Tripo, Meshy): optional, mainly for compact shapes like capsules. Expect cleanup; they struggle with thin panels and trusses.

### Model list (by design family)
Ease: E = easy, M = medium, H = hard (little public imagery).

Built = has a `.glb` in `web/public/models/` (2026-11-30).

| Category | Spacecraft | Source / ease | Built |
|---|---|---|---|
| Crewed & stations | ISS | NASA | ✓ `iss` |
| | Tiangong (Tianhe, Wentian, Mengtian) | Procedural, M | ✓ `tiangong` (whole station on all three module objects; drawn once near the camera) |
| | Shenzhou, Tianzhou | Procedural, E–M | ✓ `shenzhou`, `shenzhou_om` (orbital modules left in orbit), `tianzhou` |
| | Crew/Cargo Dragon | Community or procedural, E | ✓ `dragon` (procedural) |
| | Soyuz MS, Progress MS | Procedural, E | ✓ `soyuz`, `progress` |
| Constellations | Starlink v1.0, v1.5, v2 Mini | Community or procedural, E (highest priority) | ✓ `starlink_v1` (v1.0/v1.5), `starlink_v2_mini` (V3 still missing) |
| | OneWeb | Procedural, E | ✓ `oneweb` (Gen 1, approximate) |
| | Amazon Kuiper (Amazon Leo) | Procedural, M | ✓ `kuiper` (production satellite, approximate: few public details) |
| | Iridium NEXT, Globalstar | Procedural, E | ✓ `iridium_next`, plus `iridium_block1` (the 25 retired originals still in orbit); Globalstar ✓ `globalstar_gen1` (60), `globalstar_gen2` (25); Gen 3 (8, new bus) generic for now |
| | Planet Doves, Spire | NASA generic CubeSat, E | ✓ via `generic_cubesat` |
| | Guowang, Qianfan | Generic flat-panel satellite, H | ✓ via `generic_smallsat` |
| Navigation | GPS IIR / IIF / III | Procedural, E–M | GPS III ✓ `gps_iii`; IIR/IIF not yet |
| | Galileo, GLONASS-M/K, BeiDou-3 | Procedural, E–M | Galileo ✓ `galileo` (FOC + IOV; GIOVE test satellites generic); GLONASS ✓ `glonass_m` (original + M, 132), `glonass_k` (K1/K2, 9); BeiDou ✓ `beidou3_meo` (31), `beidou_dfh3` (GEO/IGSO, all generations, 33) |
| Weather & Earth observation | Landsat 8/9, Terra, Aqua, Aura | NASA | ✓ `landsat8` (8 and 9), `landsat7`, `terra`, `aqua`, `aura` (NASA 3D Resources) |
| | GOES-R, NOAA-20/21 | Procedural, E | NOAA-20/21 ✓ via `suomi_npp` (NASA model, same bus family, approximate); GOES-R not yet |
| | Sentinel series | Procedural, E | Sentinel-6 A/B ✓ `sentinel6` (NASA model); Sentinel-1/2/3/5P not yet |
| | Himawari, Meteosat, Fengyun | Procedural, M |  |
| | WorldView Legion, ICEYE | Procedural, M |  |
| Science (Earth orbit) | Hubble, Chandra, Fermi, Swift, TESS | NASA | Hubble ✓ `hubble`; others not yet |
| Communications (GEO) designs | Boeing 702, Airbus Eurostar, Maxar 1300, Lockheed A2100, Thales Spacebus, DFH-4 | Procedural, E–M (one per design) | Generic for now (`generic_comsat`) |
| Rocket bodies | Falcon 9 2nd stage, Centaur, Long March upper stages, Zenit/SL-16 stage, PSLV, Ariane | Procedural, E | Falcon 9 2nd stage ✓ `falcon9_s2` (+ full stack `falcon9` for replays); others via `generic_upper_stage` |
| Historic | Vanguard 1, LAGEOS, Envisat | Procedural, E |  |
| Generic fallbacks | CubeSat, comsat, Earth-imager, nav sat, upper stage, 2–3 debris fragments | Procedural, E | ✓ `generic_cubesat`, `_comsat`, `_navsat`, `_smallsat` (stands in for Earth-imager), `_upper_stage`, `_debris_a`, `_debris_b` |
| No reliable imagery | Classified military satellites (NRO, Yaogan, Kosmos) | Generic model | ✓ via generic models |

Not in Earth orbit (excluded for v1): JWST, Gaia, Euclid.

### Model standards
- Format: `.glb`, Y-up, real-world scale in meters, origin at the center of mass.
- Size target: under ~2 MB per model; textures 1024–2048 px.
- Every model has a thumbnail (`thumbs/<model_id>.png`, transparent background, same camera angle for all).
- Every model has an entry in `variants.csv` and, if not ours, `CREDITS.md`.

---

## 6. Data pipeline

Python, run by GitHub Actions on a schedule. It writes static JSON that the site loads, so the browser never calls the data sources directly.

| Step | Source | Refresh | Output |
|---|---|---|---|
| 1. Orbits | Space-Track GP (full catalog), OMM CSV | Every 2 hours | `orbits.json` |
| 1b. Operator orbits | CelesTrak Supplemental GP (Starlink, OneWeb, Kuiper, Planet), OMM CSV | Every 2 hours | merged into `orbits.json` (preferred when present) |
| 2. Satellite catalog | CelesTrak SATCAT (+ GCAT where useful) | Daily | type, owner, launch date, launch ID |
| 3. Launches | Launch Library 2 | Full history once; upcoming hourly; past daily | `launches.json`, `upcoming.json` |
| 4. Version lookup | `variants.csv` + steps 2–3 | Daily | `catalog.json` |

### Rules for the data sources
- **Format:** OMM CSV everywhere, never TLE. 5-digit catalog numbers ran out on 2026-07-11, and newer objects (6-digit numbers) aren't available as TLEs. CSV has the same OMM fields as JSON at about a third of the size.
- **Space-Track:** the full catalog (decided 2026-11-29, since CelesTrak only offers active satellites (~17k as of 2026-11-29) plus a few debris groups). Free account; login stored as GitHub Actions secrets. GP data at most once per hour at a random minute; API limit 30 requests/minute and 300/hour. Redistributing basic data (GP/OMM, SATCAT) has "express blanket approval… conditioned on appropriate citation", so the site must credit Space-Track. **Open:** confirm with SPOC.SPACE.DataSharing@spaceforce.mil, because the user agreement's wording on sharing data is stricter. The site went public 2026-11-30; the email is drafted, not yet sent.
- **CelesTrak:** one download per update (every 2 hours); repeat requests get HTTP 403. More than 50 HTTP errors in 2 hours or more than 100 MB/day can get the IP blocked. Used for Supplemental GP and SATCAT, and as the temporary orbit source (GROUP=active) until the Space-Track account is ready.
- **Launch Library 2:** 15 calls per hour per IP without an API key. Download the full history once and cache it; then fetch only upcoming launches and recent results.
- **Between scheduled runs** (decided 2026-11-29): the GitHub Actions cache keeps `pipeline/out/` (raw downloads + fetch times) and `web/public/data/` (last good output). Each run restores the newest copy and saves a new one, so the cache window (1h 50m, which absorbs GitHub's variable start delays) and back-off rules hold across runs. Space-Track login is stored as the `SPACETRACK_USER` / `SPACETRACK_PASS` repository secrets.

### Step 4: version lookup
Every object gets a constellation, version, and model. Rules apply in priority order:
1. **Exact catalog number:** one-of-a-kind spacecraft (ISS, Hubble).
2. **Launch:** e.g. Starlink Group 6 launches carry v2 Mini.
3. **Name pattern + launch date:** e.g. GPS satellites launched after 2018 are GPS III.
4. **Generic fallback by object type:** payload type, rocket body, or debris.

`variants.csv` columns:
`model_id, constellation, version, match_type, match_value, object_type, bus_regex, launch_date_from, launch_date_to, glb_path, thumb_path, color, display_name, category`

- `match_type`: `norad_id`, `launch` (COSPAR launch IDs, `|`-separated), `name_regex` (checked against every name we have: the orbit data's, SATCAT's, and GCAT's name and payload name, e.g. "Starlink V1.0-L1-02"), or `object_type`.
- `object_type` (optional): limits a row to `PAYLOAD`, `ROCKET BODY`, `DEBRIS`, or `UNKNOWN`, e.g. so "STARLINK DEB" isn't counted as Starlink.
- `bus_regex` (optional): limits a row by GCAT spacecraft bus, e.g. GPS + `^A2100$` = GPS III (A2100 alone would also match many comsats).
- Within a match type, the first matching row wins, so version rows go before each constellation's catch-all row.
- `generic` rows (second pass, added 2026-11-30): objects whose model is still a placeholder (no `.glb`) get the first matching generic model. `match_value` is `;`-separated conditions: `type=PAYLOAD`, `orbit=GEO`, `mass<25` (kg, GCAT), `idmod2=0` (catalog-number parity, varies debris shapes). Only `model_id` changes; constellation/version stay. Result: every object has a 3D model (CubeSat < 25 kg; comsat in GEO/HEO; navsat in MEO; small satellite otherwise; upper stage; two debris fragments). Generic models get no catalog cards; debris and unknown objects tumble (seeded by catalog number).
- Versions come from GCAT (Phase 5, `fetch_gcat.py`, CC BY 4.0) rather than launch dates: 100% of constellation members have a GCAT bus. Starlink: v1.0 (GCAT payload name "Starlink V1.0-…"), v1.5 (bus "Starlink"), v2 Mini (bus "Starlink V2M"/"V2MO", the O read as "Optimized"), v2 Mini DTC (bus "Starlink V2MD", read as Direct to Cell), V3. GCAT doesn't define its bus codes; those readings are ours.

The script prints a **coverage report** after each run (e.g. "Starlink: 98% tagged, 87 unmatched"), and writes unmatched objects to `unmatched.csv` for review.

### `catalog.json` record (draft)
```json
{
  "norad_id": 25544,
  "name": "ISS (ZARYA)",
  "object_type": "PAYLOAD",
  "owner": "ISS",
  "launch_date": "1998-11-20",
  "launch_id": "1998-067",
  "orbit_class": "LEO",
  "constellation": null,
  "version": null,
  "model_id": "iss"
}
```

---

## 7. Positions and freshness

- **Orbit data:** refreshed every 2 hours by the scheduled workflow (`.github/workflows/deploy.yml`, minute 17 of every 2nd hour UTC). If the page is left open, it checks the tiny `data/version.json` every 30 minutes and offers a **Reload** when newer data is published (simpler and more reliable than swapping 30k objects mid-session).
- **Tracked object:** position calculated every frame (~60/sec) for smooth camera tracking.
- **Telemetry readout:** about once per second.
- **All objects:** recalculated about once per second in a Web Worker, with motion smoothed in between.
- **Accuracy:** best within hours of the data's timestamp; low-orbit accuracy degrades after 3–7 days. With 2-hour refreshes, most objects should be within about a kilometer. Operator data (Supplemental GP) improves constellations that adjust orbits often.
- **Limit:** the time bar is capped at about ±7 days. Historical positions (e.g. "everything in 2010") need Space-Track history; deferred past v1.

---

## 8. Tech stack

| Part | Choice |
|---|---|
| Globe & 3D | CesiumJS (imagery, lighting, camera, time, glTF models) |
| Orbit math | satellite.js (SGP4), running in a Web Worker |
| Front end | Plain JavaScript + Vite (no framework for v1) |
| Pipeline | Python 3.12+ (`requests`, `pandas`) |
| Models | Blender (free), driven by Python scripts, run headless |
| Imagery | Cesium ion (free account) for photoreal imagery; NASA Black Marble for night lights; a dark base layer for Data view |
| Hosting | GitHub Pages, deployed by the scheduled workflow (see "Hosting options" below for the alternatives considered) |
| Scheduling | GitHub Actions cron: orbits every 2 h, upcoming launches hourly, catalog daily |

Notes:
- The Cesium ion token is visible in the browser by design. Restrict it to the site's URL in the Cesium ion dashboard (token replaced 2026-11-30; Allowed URLs still to verify). Check that the free tier's terms fit this project.
- GitHub disables scheduled workflows in public repos after 60 days without repository activity. Re-enable the workflow if refreshes stop.
- Don't commit generated data to git history every 2 hours. Each scheduled run fetches data, builds, and deploys straight to the host.

### Hosting options (decided: GitHub Pages)
The site is fully static (HTML, JS, models, JSON), so any static host works. Whatever the host:
- GitHub Actions runs the scheduled pipeline and deploys the build (or the host's own scheduled jobs could, if it has them).
- The Cesium ion token's Allowed URLs must include the host's domain.
- Rebuilding every 2 hours is ~360 deploys/month; check the free plan's build and bandwidth limits.

| Option | Notes |
|---|---|
| GitHub Pages | Free, no extra accounts; site at `<user>.github.io/<repo>/` (build with `--base=/<repo>/`; Cesium's file path follows automatically, tested) |
| Vercel / Netlify / Cloudflare Pages | Good free plans with monthly build/bandwidth limits; deploy from Actions via their CLI |
| A host already used for another project | One dashboard for everything; keep it a separate project |

---

## 9. Build phases

Each phase ends with something working and deployed.

### Phase 1: Globe shell
- Vite + Cesium project; deploy via GitHub Actions (GitHub Pages, set up 2026-11-30).
- Photoreal globe: imagery, day/night lighting, night lights, atmosphere, stars.
- Data view toggle (dark base layer).
- Empty overlay panels (top bar, left panel, detail card, time bar) in the final visual style.
- Time bar wired to Cesium's clock.
- **Done when:** the live site shows a photoreal globe with a working toggle and time bar, and panels open/close. Until a host is chosen, "done" means it works locally and the production build passes; the deploy follows.

Steps (each ends with a small commit and a "how to check it" note):
- [x] **1. App scaffold:** Vite app in `web/`, Cesium static files copied to `/cesiumStatic/`, token read from `web/.env`.
- [x] **2. Photoreal globe:** remove default Cesium widgets; ion World Imagery; NASA "Earth at Night" lights on the dark side; sun lighting; atmosphere, stars, sun, moon; clock starts at now.
- [x] **3. Design system + empty panels:** CSS variables, glass panels, top bar, collapsible left panel (Filters/Spacecraft tabs), sliding detail card, time bar layout.
- [x] **4. Photoreal/Data toggle:** in the top bar; Data view = plain dark globe, no imagery or atmosphere (borders/coastlines later).
- [x] **5. Time bar wired to the clock:** play/pause, 1×–1000×, ±7-day scrubber (clamped), "Back to live", UTC readout.
- [x] **6. Production build check:** `npm run build` + `npm run preview`, docs updated, commits pushed. Deploy waits for the hosting decision.

### Phase 2: Live orbits + pipeline
- Pipeline steps 1, 1b, 2 → `orbits.json`, `catalog.json` (version lookup can start as generic fallbacks only).
- All objects drawn as points, colored by type, propagated in a Web Worker.
- Filters and search working, with live counts.
- Scheduled refresh running.
- **Done when:** ~30k objects move smoothly at 60 fps, filters work, and data refreshes on its own.

Steps:
- [x] **1. Pipeline groundwork:** `common.py` (2-hour cache, no retry on 403/429, last-good fallback, output guard), tests.
- [x] **2. Orbits:** `fetch_orbits.py` → `orbits.json` (supplemental preferred unless >1 day staler).
- [x] **3. Catalog:** SATCAT, orbit classes, version lookup from `variants.csv`, coverage report, `unmatched.csv`, `build_all.py`.
- [x] **4. Objects on the globe:** Web Worker propagation, Hermite interpolation, points colored by type. Frame rate measured in Phase 8 step 6 and after launch (§9 "After launch").
- [x] **5. Filters and search:** type, orbit, constellation, owner; "Showing X of Y"; search by name/catalog number with fly-to.
- [x] **6. Space-Track:** full catalog (32,607 objects on 2026-11-29: 19,766 payloads, 10,097 debris, 2,220 rocket bodies, 524 unknown), CelesTrak fallback, on-screen data credit, `CREDITS.md`.
- [x] **7. Scheduled refresh:** `.github/workflows/deploy.yml` every 2 hours (minute 17 UTC), state in the Actions cache, Space-Track secrets; first run 2026-11-29 succeeded (32,602 objects). Site offers a Reload when newer data appears. Publishing waits for a host.

### Phase 3: Selection, detail card, tracking
- Click to select → focus mode, fly-to, orbit path, URL update.
- Detail card: basics, live telemetry, units toggle.
- Visible passes over a typed city or browser location.
- Tracking camera (Orbit view).
- **Done when:** you can click the ISS, follow it, and see its next visible pass over San Francisco.

Steps:
- [x] **1. Click to select:** focus mode (highlight + fade, "Hide other objects"), `?sat=` URL with Back/Forward, Esc / Back to globe.
- [x] **2. Detail card:** live telemetry every second (follows the clock), details, km/mi toggle.
- [x] **3. Tracking camera + orbit path:** per-frame position on the main thread, fly-in then `trackedEntity` (Orbit view), orbit ring (TEME rotated by GMST), solid ahead / fading behind.
- [x] **4. Your location:** offline GeoNames city search (`cities.json`, CC BY 4.0) or browser geolocation, in memory only; marker on the globe.
- [x] **5. Visible passes:** worker search over 5 days (sunlit + dark sky + ≥10°), local times, max elevation, directions, "Watch" button.
- [x] **6. Wrap-up:** logic checked in Node (ISS over San Francisco: 6 visible passes in 5 days, e.g. 82° max on Dec 1). Fly-in, tracking and orbit ring confirmed in the browser (2026-11-30); pass list confirmed 2026-12-01.

### Phase 4: Model pipeline (can start alongside Phase 2)
- Blender script setup: shared helpers (boxes, cylinders, panels, dishes, materials), export to `.glb`, thumbnail render.
- First 5 models: ISS (NASA), Hubble (NASA), Starlink v2 Mini, GPS III, Falcon 9 second stage.
- Then work through §5 toward ~60–80.
- **Done when:** first 5 models load in Cesium at correct scale with thumbnails.

Steps:
- [x] **1. Blender groundwork:** `models/lib/` (scene, PBR materials, shapes, Draco export + `manifest.json`, thumbnails), calibration model, dev viewer `web/dev/models.html`.
- [x] **2. Falcon 9 second stage** (procedural, bell nozzle): 0.02 MB.
- [x] **3. GPS III** (procedural): 0.02 MB, 18 m span.
- [x] **4. Starlink v2 Mini** (procedural): 0.02 MB, 31 m span.
- [x] **5. Hubble** (NASA 3D Resources, scaled to 13.2 m, JPEG textures): 0.30 MB.
- [x] **6. ISS** (NASA's detailed IGOAL model, 96 MB reduced to 1.65 MB): 109 m truss.
- [x] **7. Wrap-up:** `variants.csv` rows (ISS and Hubble by catalog number; Starlink v2 Mini by launch date ≥ 2023-02-27, approximate until Phase 5; GPS III ≥ 2018-12; Falcon 9 R/B), `CREDITS.md`, `models/build_all.sh`. ISS and Starlink v2 Mini seen at correct scale and orientation in the app (2026-11-30); dev viewer checked 2026-12-01.

### Phase 5: Realism + catalog
- Models appear on zoom; scale blending; shadow darkening.
- Chase view.
- Spacecraft catalog tab, constellation version chips, "All" with color legend.
- Full version lookup (step 4) with coverage report.
- **Done when:** clicking Starlink → All shows every version color-coded, and any member can be tracked as a 3D model.

Steps:
- [x] **1. Model for the selected object:** `MODEL_AXIS_FIX` (Cesium turns glTF models 90°; found by running Cesium's own axis-correction matrices), attitude from position + velocity (satellites −Z to Earth, +X along travel; stages nose forward), `minimumPixelSize` 64 → true scale up close, dot beyond 5,000 km.
- [x] **2. Shadow darkening:** model light and ambient fill scaled by the sunlit fraction (satellite.js `shadowFraction`), smooth through the penumbra; "In sunlight / In Earth's shadow" on the card.
- [x] **3. Models near the camera:** up to 12 closest visible modeled objects within 300 km; shared spacecraft-model helpers.
- [x] **4. Chase view:** Orbit | Chase toggle; camera behind the object along its direction of travel, scroll for distance, glide-in.
- [x] **5. Version rules from GCAT** (CC BY 4.0, `fetch_gcat.py`): bus and payload names → Starlink v1.0/v1.5/v2 Mini/v2 Mini DTC/V3, GPS I–III, Galileo, GLONASS, BeiDou, Iridium; new `bus_regex` column; new `starlink_v1` model.
- [x] **6. Spacecraft catalog tab:** cards by category, version chips (oldest first), "All" color legend, search; one-of-a-kind cards select.
- [x] **7. Wrap-up.** *Known gap: the 52 Starlink V3 satellites have no model yet (too little published detail), so "any member" holds for every other Starlink.* Tracking a Starlink v2 Mini as a model confirmed in the browser (2026-11-30). Catalog "All" legend confirmed 2026-12-01.

### Phase 6: Launches
- Pipeline step 3 (full history cached).
- Pad markers sized by launch count; pad → launch list → launch details.
- Modeled launch replays on the time bar, handing off to real orbits.
- **Done when:** you can replay a Falcon 9 launch from Vandenberg into its real orbit.

Decisions (2026-11-29):
- History downloads slowly within the 15/hour limit: the scheduled workflow adds up to 8 pages per run (resumable), so CI's copy completes in ~20 h; locally `fetch_launches.py --backfill` fills it in ~5–6 h. The free `/api-throttle/` endpoint is checked before every call. Upcoming launches refresh every scheduled run (every 2 h, not hourly as first planned).
- Replays run in their own time window (T−1 min to T+15 min at 10×); "Back to live" ends them.
- Real-orbit hand-off only for launches within ~30 days (today's orbit data is only valid near now); older launches get a modeled ascent and orbit, labeled as such, and today's satellites are hidden during them.

Steps:
- [x] **1. Launch data:** `fetch_launches.py` (LL2 2.3.0, quota guard, 429 back-off, resumable history, slim cache ~0.7 kB/launch) → `launches.json`, `upcoming.json`.
- [x] **2. Linking:** in the browser (`data/launches.js`): pads with launches, and COSPAR designator → objects still in orbit.
- [x] **3. Launches mode:** pads sized by launch count, pad → launch list with outcome badges, launch card with resulting objects.
- [x] **4. Replays:** modeled ascent (S-curve climb, great-circle path, azimuth from inclination), hand-off to the real orbit for recent launches, Falcon 9 full stack → second stage at separation, live T+ readout. New `falcon9` model (used for every rocket for now).
- [ ] **5. Wrap-up:** docs done; hand-off confirmed in the browser with Progress MS-36 (Baikonur, 2026-11-24). *Done check pending:* every Vandenberg launch from 2026-10-31 to 2026-11-30 is classified or just outside the 30-day window (Starlink 15-18 missed by ~2 h); the next public Vandenberg launch (Starlink Group 15-21) should replay with a real hand-off.

### Phase 7: Upcoming
- Upcoming launch list, countdowns, live-stream links, pad highlight and planned launch direction.
- **Done when:** the next scheduled launches show with accurate countdowns.

Steps:
- [x] **1. Upcoming mode:** list with per-second countdowns and Go/TBC/TBD/Hold badges; date-precision labels (NET day / month, quarter, half, year) instead of fake-precise countdowns.
- [x] **2. Globe:** pads with upcoming launches; dashed planned-direction arc (~2,000 km). Direction from the same pad's last launch in the same mission series (real satellite inclinations), then ISS / orbit type, the pad's recent launches, Vandenberg's typical SSO; Vandenberg and polar orbits head south. Labeled approximate.
- [x] **3. Upcoming card:** big countdown, window, weather chance, direction and its basis, webcast links; "Launch time reached: waiting for the outcome" after T-0.
- [x] **4. Freshness:** `upcoming.json` refreshes every scheduled run (2 h); the existing "newer data" notice covers it (every run regenerates both files).
- [x] **5. Wrap-up:** countdowns computed from Launch Library's NET (checked against a manual calculation); accurate to within the data's age (≤ 2 h for time changes). Confirmed in the browser 2026-11-30 (Kinetica 1 countdown matched a manual calculation; NROL-132 arc 155°).

### Phase 8: Polish
- Loading screen, transitions, keyboard shortcuts (Esc, space to play/pause, `/` to search).
- Performance pass, error states (data failed to load, location denied).
- `CREDITS.md` complete; About panel with data sources.
- **Done when:** a first-time visitor can use every feature without explanation, and nothing looks unfinished.

Steps:
- [x] **1–2. Loading screen and error states:** real download progress, fades out when data and first imagery are ready; fatal errors (no WebGL, offline, data failed) with "Try again"; non-fatal notice for imagery/token problems (seen working 2026-11-30 when the token failed). "Data failed" screen and its Try again checked in the browser 2026-12-01 (orbit data moved aside, then restored: Try again reloads and recovers). Offline and no-WebGL use the same screen with different text; not simulated.
- [x] **3–4. Shortcuts, tooltips, first-visit hint:** Space, L, 1/2/3, /, Esc (layered), ? panel; tooltips name the shortcut; hint fades on first interaction (nothing saved).
- [x] **5. About panel:** what it is, accuracy, privacy, credits; data-updated time.
- [x] **6. Performance:** user-measured 58–60 fps idle, 53–54 at 1000× (brief dip while tiles load); hidden dots skip per-frame updates. Fixed a crash found while measuring (model `lightColor` must be a `Color`), selected models readable at tracking distance (140 px minimum), FPS meter moved into view. Lazy-loading the Launches/Upcoming code was skipped: it's ~1% of the bundle (Cesium dominates). Frame time improved further after launch (§9 "After launch").
- [x] **7. Ready to publish:** title, description, favicon, Open Graph/Twitter tags, Blender-rendered preview image (78 kB); contrast fixed (faint text 5.6:1), reduced-motion support, globe label; production build checked.
- [x] **8. Wrap-up:** `CREDITS.md` completed (all libraries with versions and licenses); docs updated.

### After launch (2026-11-30)
Work done after the first public deploy.
- [x] **Hosting:** GitHub Pages deploy, MIT license; scheduled refresh running (every 2 h, plus on every push).
- [x] **Generic fallback models:** every object has a 3D model (§6 `generic` rows).
- [x] **Launch history complete:** 7,689 launches, locally and on the live site.
- [x] **Cesium token:** the restricted token had become invalid (black globe, HTTP 401); replaced locally and in the `VITE_CESIUM_ION_TOKEN` secret. Note: `! gh secret set NAME` with no input stores an empty secret; pipe the value in instead.
- [x] **Launches/Upcoming click-through** in Chrome, and the fixes it found:
  - Search also finds launches (upcoming and past) and pads, ignoring punctuation ("Yaogan 50-04" finds YAOGAN-50 04); picking one opens it in its mode. Every pad is reachable, not only the 24 busiest.
  - `?launch=<id>` links (URL kept in sync with the open launch card; `replaceState`, so no Back-button spam).
  - Modeled replays say why (objects not tracked today / older than ~30 days / orbit doesn't fit an ascent).
  - Upcoming list: countdowns and "NET Dec 2026" on one line; placeholder missions show as "<rocket> launch".
  - Picking another pad closes the previous launch card; Esc steps back one layer at a time (card, then pad/arc, flying back out).
  - The page could be scrolled sideways toward off-screen cards; fixed with `overflow: clip` on `.ui`.
- [x] **Frame time:** tracked ISS 16.3 → 12.1 ms per frame (far view 8.5 ms at 1000×). Dots split into two point collections moved on alternate frames, plus a one-dot update for the resting one (Cesium rewrites a whole point buffer when >10% changes, and rebuilds it after a frame with no change). Measured as render time, since Chrome under automation caps at ~50 fps.
- [x] **"Model above the orbit line"** (fixed 2026-12-02): the orbit line was 180 straight segments (2° each), and a straight segment cuts inside the curve: up to ~1 km below a low-orbit satellite between corners, visible only when zoomed in close. Points are now packed every 1/6000 orbit (~1 s for the ISS, ~1 m gap) around the object, over a window covering the time to the next rebuild. Checked at 300 m and 1 km, including 25 s after a rebuild, and in Chase view.
- [x] **Replay camera: big rocket, centered, following** (2026-12-02): rockets, boosters and payloads use the zoom-growing size (rocket 200 px at the ~20 km follow distance, was 48; up to 450 px when you scroll in; payloads 40 px, was 16). Fixed a race: starting a replay while a camera flight was still running (e.g. right after picking a launch, which flies to the pad) left the camera parked ~2,500 km away for the whole ascent; the replay now cancels any running flight before placing the camera. Checked: the rocket stays centered (within a few px) through the whole flight at 20.6 km, then eases in at payload release.
- [x] **Models bigger, growing as you zoom in** (2026-12-02): a fixed minimum on-screen size kept models the same size while only the Earth and orbit grew. The minimum now grows with closeness: selected model 180 px at the 1,500 km tracking distance (was 140), up to 450 px (~45% of the view, capped so an enlarged model can't swallow the camera); nearby models 40 px (was 24) up to 220 px. Closer still, true size takes over.
- [x] **Polish check:** shortcuts (Space, 1/2/3, /, ?, Esc) and About work; their text updated for the new search and generic models.

### Phase 9: Replay events (planned 2026-11-30, not started)
Launch replays show the real sequence of a flight: the booster separating and (for reusable boosters) landing, the second stage reaching orbit, and the payload being released. Like the ascent, every event is **modeled**: right in order and roughly right in time and place, labeled as such on the card.

- **Done when:** replaying a recent Falcon 9 Starlink launch shows the booster separating and landing on its droneship, the second stage reaching orbit and releasing the stack, and the satellites then following their real orbits.

Today (for comparison): at T+2:40 the full Falcon 9 model is swapped for the second stage (the booster just disappears); nothing lands; nothing is released. Every rocket is drawn as a Falcon 9.

Decisions to make before building (proposed answers in brackets):
- **Camera during the landing**, which happens at about the same time as the second stage reaching orbit. [Stay on the second stage; a "Follow: second stage | booster" toggle on the card.]
- **Replay length** when the payload is released after T+15 min. [Extend the window to the release time plus 2 min, up to T+90 min; the existing speed buttons cover the wait.]
- **Event times:** Launch Library 2 may have mission timelines (event name + time after launch). [Use them where present, after checking coverage in step 4; otherwise per-rocket defaults.]

Steps (each ends with a small commit and a "how to check it" note):
- [x] **1. Visible stage separation (no new data).** Booster-only model `falcon9_s1` (0.03 MB; first-stage geometry now shared in `models/lib/falcon9.py`, the full stack rebuilt byte-identical). At separation (T+2:40) the booster becomes its own entity on a ballistic path from the stack's position and velocity, flips end over end (T+2:45 to T+3:10), and is removed 150 s after separation. Checked in the browser: gap 0.2 km after 5 s, 3.7 km after 20 s, 59 km after 80 s; booster apogee ~129 km (real Falcon 9 boosters: ~120–140 km). Every rocket uses the Falcon 9 booster for now, since every rocket is still drawn as a Falcon 9 (the plan said `generic_upper_stage`; that switch belongs with real models for other rockets).
- [x] **2. Payload release (no new data).** Released 60 s after reaching orbit (modeled; step 4 may give real times); the replay runs until 3 min after release (at least T+15 min). Payloads appear just ahead of the stage's nose and drift off at real-world speeds (0.3 m/s forward, ~0.1 m/s sideways, fanned out by the golden angle); the stage backs away at 0.3 m/s; the camera glides in to 600 m (placed explicitly with `lookAt`, so it works even if the camera lost its aim). Models: the delivered payloads' own models, up to 30 (Starlink 15-18: a stack of 27 Starlinks); none known: one `generic_smallsat`; a failed launch releases nothing. Card phase "Payload released". Checked in the browser (Starlink 15-18, Progress MS-36, a failed Vulcan). Known limits: satellites show with solar panels open (real Starlinks are released folded); a failed launch still flies a normal ascent (Launch Library doesn't say when it failed).
- [x] **3. Card timeline.** Under the live readout: Liftoff, Stage separation, Orbit reached, Payload released (no release row for a failed launch), each with its T+ time; the current one highlighted, earlier ones faint. Clicking a row jumps to 8 s before it. Built once per replay (the readout refreshes 4×/s, which would swallow clicks on rebuilt buttons). Camera fixes found while testing: the follow camera stayed at the pad fly-to height (2,500 km) instead of 20 km when a replay started, and after scrubbing it could point away from the rocket; it's now placed explicitly at replay start, after timeline jumps, and after time-bar scrubbing (new `onJump` in `timeBar.enterReplay`), and a newer camera move cancels a running ease-in. Checked in the browser: every jump lands aimed at the rocket (20.6 km before release, 600 m after). The landing row comes with step 5.
- [x] **4. Landing data in the pipeline.** *Done 2026-12-01: local download complete (2,134 launches since 2015: 536 with a timeline, back to March 2023; 777 landing attempts, 745 successful: 578 droneship, 174 return to site, 20 early ocean tests, 5 other). CI fills its own copy over a few scheduled runs.* Landing and timeline fields exist only in Launch Library's `mode=detailed` (checked: detailed pages are ~4× larger, same quota cost). New resumable details pass for launches since 2015 (2,134 launches, ~22 pages; ~2 h locally, a few scheduled runs on CI); recent results now fetched in detailed mode. Slim cache keeps landings (stage, attempt, success, type, downrange km, location) and in-flight timeline events; `launches.json` has a compact `flight` column. 7 new tests. First 800 launches: 152 landing attempts (droneship 91, return to launch site 48 + 6 Falcon Heavy side boosters, 7 early ocean tests "PCL"), downrange known for 120. Timelines: 536 launches (since March 2023; the first batch, older launches, had almost none). Replays use real separation/orbit/landing/release times when the timeline has them (card note "Event times from Launch Library"), modeled times otherwise; replays capped at 2 h. Checked with Cygnus NG-25 (separation 2:17, orbit 8:32, release 14:35). Correction to step 2's guess: modern Starlink missions release at ~T+62 min after a second burn, which a timeline now shows when present.
- [x] **5. Booster landing.** From the landing data: droneship (ASDS: lands at the reported downrange distance, default 600 km, on a new `droneship` model), return to launch site (RTLS: at the reported landing-zone distance from the pad, e.g. 0.4 km at Vandenberg's LZ-4, ~15 km at the Cape's LZ-1/2), sea touchdown, or expended (no landing attempt or no data: falls away as in step 1). Path: two cubic Hermite curves (separation to the start of the landing burn 4 km above the target, then a 30 s near-vertical landing burn to 0 m/s); flips engines-first; legs and grid fins deploy 12 s before touchdown (new `falcon9_s1_landing` model); stands on its feet afterwards. Failed landings end at the surface. Falcon Heavy: each side booster gets its own return. Landing times from the timeline when present (core), else ~T+8:30 droneship / ~T+7:45 site. Card: "Booster lands on droneship / at launch site / Side boosters land" rows, and a "Follow: Second stage | Booster" toggle. Checked in the browser: USSF-266 lands at T+8:23 exactly on the droneship 574 km south of Vandenberg; NROL-136 at LZ-4 (0.4 km); Falcon Heavy USSF-44 side boosters at LZ-1/2 (15.0 / 14.7 km), core expended; never below the surface. Fixed on the way: modeled replays of polar/Vandenberg launches flew north over land; they now head south (shared rule with Upcoming mode, `launchesSouth`).
- [ ] **6. Wrap-up.** Other reusable rockets (e.g. New Glenn) when they have models; `CREDITS.md` if any outside model is used; docs; the done check above.

---

## 10. Later (not v1)
- Stats/analytics panel (launches per year, objects by country, orbit crowding)
- Events feed (re-entries, close approaches, new launches)
- Guided tours
- Historical satellite positions (Space-Track history)
- Mobile layout
- Far-out view for JWST, Gaia, Euclid

## 11. Still to decide
- Site name ("Space Map" for now; one place to change: title, logo, loader, About)
- Color theme / accent color
