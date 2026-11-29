# CLAUDE.md — Space Map

Instructions for Claude Code working in this repo. Read `PLAN.md` for the full product plan; this file covers how to work here.

## About the project
A full-screen 3D Earth (CesiumJS) showing every tracked object in orbit, past launches with modeled replays, and upcoming launches. Selected spacecraft show as 3D models and the camera tracks them in orbit. Personal project, but it should look and feel professional.

## About me (the developer)
- Comfortable in **Python**. Little HTML/JavaScript experience, and new to Claude Code.
- When writing JavaScript, **explain what you did and why** in plain terms, briefly. Point out patterns I'll see again (modules, async/await, event listeners, Web Workers).
- Prefer clear, readable code over clever code. Comment the non-obvious parts, especially orbit math and Cesium camera code.
- Work in small steps. After each step, tell me how to run and check it.

## Current phase
Phase 1 (globe shell) is built and verified locally; only the deploy remains, pending the hosting decision. Next: Phase 2 (live orbits + pipeline), starting with its checklist. See `PLAN.md` §9. Update this line as steps and phases complete.

## Stack
- **Front end:** plain JavaScript (ES modules) + Vite. No framework for v1.
- **3D globe:** CesiumJS (npm `cesium`). `vite-plugin-static-copy` copies Cesium's runtime files to `/cesiumStatic/` (see `web/vite.config.js`). Import Cesium classes from `"cesium"`, never from `@cesium/engine` (its math/time exports are deprecated since 1.146 and removed in 1.150).
- **Font:** Inter, bundled via `@fontsource/inter`.
- **Orbit math:** satellite.js (SGP4), run in a Web Worker.
- **Pipeline:** Python 3.12+, `requests`, `pandas`.
- **Models:** Blender, driven by Python scripts, run headless (`blender --background --python ...`).
- **Hosting:** **undecided.** It's a static site, so any static host works. Options: GitHub Pages (the original plan), Vercel, Netlify, Cloudflare Pages, or a host I already use for another project. The repo stays public on GitHub, and the scheduled pipeline runs in GitHub Actions whatever the host. See `PLAN.md` §8. Don't write host-specific config until I choose.

## Repo layout
```
space-map/
├── CLAUDE.md
├── PLAN.md
├── README.md
├── CREDITS.md               # every third-party model, dataset, and imagery source
├── web/                     # Vite app
│   ├── index.html
│   ├── src/
│   │   ├── main.js          # entry: creates the viewer, wires modules together
│   │   ├── config.js        # constants (refresh intervals, colors, thresholds)
│   │   ├── globe/           # viewer setup, imagery, lighting, Photoreal/Data toggle
│   │   ├── layers/          # objects (points), orbits, models, launch pads, replays
│   │   ├── camera/          # fly-to, tracking (Orbit/Chase)
│   │   ├── ui/              # top bar, left panel, detail card, time bar, catalog
│   │   ├── data/            # loading and caching JSON, refresh timer
│   │   ├── workers/         # propagate.worker.js (satellite.js)
│   │   └── styles/          # CSS variables + component styles
│   └── public/
│       ├── models/          # <model_id>.glb
│       └── thumbs/          # <model_id>.png
├── pipeline/
│   ├── fetch_orbits.py      # CelesTrak GP + Supplemental GP → orbits.json
│   ├── fetch_catalog.py     # SATCAT (+ GCAT) → raw catalog
│   ├── fetch_launches.py    # Launch Library 2 → launches.json, upcoming.json
│   ├── build_catalog.py     # version lookup → catalog.json + coverage report
│   ├── variants.csv         # constellation/version/model rules
│   ├── requirements.txt
│   └── tests/
├── models/
│   ├── lib/                 # shared Blender helpers (shapes, materials, export, thumbnail)
│   └── build_<model_id>.py  # one script per model
└── .github/workflows/
    └── deploy.yml           # scheduled: fetch data → build → deploy (host TBD)
```
Generated data (`web/public/data/`, `pipeline/out/`) is **not committed**. Add it to `.gitignore`.

## Commands
Fill these in as they're created:
- First-time setup: `cd web && npm install && cp .env.example .env`, then paste the Cesium ion token into `web/.env`
- Dev server: `cd web && npm run dev` (http://localhost:5173)
- Build: `cd web && npm run build` (output in `web/dist/`)
- Preview the build: `cd web && npm run preview` (http://localhost:4173)
- Pipeline (all steps): `cd pipeline && python -m pip install -r requirements.txt && python build_all.py`
- Pipeline tests: `cd pipeline && python -m pytest`
- Build one model: `blender --background --python models/build_<model_id>.py`

## Data source rules (important)
- **CelesTrak:** always request **JSON/OMM** (`FORMAT=json`), never TLE. 5-digit catalog numbers ran out on 2026-07-11, so newer objects are missing from TLE data. Never download the same data more than once per 2 hours. Use `https://celestrak.org` (not other domains or legacy URLs).
- **CelesTrak Supplemental GP:** prefer it over standard GP for Starlink, OneWeb, Kuiper, and Planet when both exist.
- **Launch Library 2:** 15 calls per hour per IP without a key. Cache the full launch history; only fetch upcoming launches and recent results on schedule. Handle HTTP 429 by backing off, never by retrying in a loop.
- The browser **never** calls CelesTrak or Launch Library directly; it only loads our static JSON.
- During local development, cache raw downloads in `pipeline/out/cache/` and reuse them, so testing doesn't hit the sources repeatedly.

## Front-end conventions
- **Performance budget:** 60 fps with ~30k objects on a normal laptop.
  - Draw objects with `PointPrimitiveCollection`, not one Entity per object.
  - Propagate all objects in the Web Worker about once per second; interpolate between updates.
  - Propagate the tracked object on the main thread every frame.
  - Load `.glb` models only for objects near the camera or selected.
- **Units:** compute in metric (km, km/s). Convert only for display, based on the km/mi toggle.
- **Time:** use UTC internally and Cesium's clock as the single source of truth. Time bar range is ±7 days from now.
- **URL state:** selection is reflected in the URL (`?sat=<norad_id>`, `?launch=<id>`) so views can be shared.
- **Styling:** all colors, spacing, radii, and fonts are CSS variables in `styles/`. Dark, semi-transparent "glass" panels. No inline styles. No default browser styling visible.
- **User location:** typed city or browser geolocation; keep it in memory only. Never store it or send it anywhere.
- **Secrets:** the Cesium ion token is public by design (unrestricted is OK during local development; restrict it to `http://localhost:5173` and the live site URL before the first deploy). Put it in `web/.env` as `VITE_CESIUM_ION_TOKEN` and in a GitHub Actions secret, not in source. No other secrets belong in this repo.

## Pipeline conventions
- Each script runs on its own and as part of `build_all.py`.
- Log what was fetched, from where, and how many records.
- `build_catalog.py` must print a coverage report per constellation and write `unmatched.csv`.
- If a source fails, keep the last good output and exit with a warning. Don't publish empty data.
- Add tests for the version-lookup rules (`pipeline/tests/`).

## 3D model conventions
- `.glb`, real-world scale in meters, origin at the center of mass.
- Target under ~2 MB per model; textures 1024–2048 px.
- Each `build_<model_id>.py` exports `web/public/models/<model_id>.glb` and renders `web/public/thumbs/<model_id>.png` (transparent background, shared camera angle via `models/lib`).
- Every model has a row in `pipeline/variants.csv`.
- **Licensing:** the repo is public. Only add third-party models whose license allows redistribution. Record source, author, and license in `CREDITS.md` before committing.

## Working style
- Before starting a phase, restate the plan for it in a short checklist and confirm with me.
- Keep commits small, with clear messages.
- Don't add libraries beyond the stack above without asking.
- If something in `PLAN.md` turns out to be wrong or impractical, say so and suggest an alternative instead of quietly working around it.
