# Space Map

A full-screen 3D Earth showing every tracked object in orbit, past launches with modeled replays, and upcoming launches. Built with [CesiumJS](https://cesium.com/platform/cesiumjs/).

**Live:** https://michaelkimy.github.io/space-map/ (data refreshed every 2 hours). Every tracked object (~32k) moves live on the globe, with filters, search, a detail card with live telemetry, a tracking camera, and visible-pass predictions. Selected and nearby spacecraft appear as 3D models that face the right way and darken in Earth's shadow, with Orbit and Chase camera views. A Spacecraft catalog highlights constellations by version (e.g. every Starlink, color-coded v1.0 through V3). A Launches mode shows every launch pad and its history, and replays launches from the pad into orbit (handing off to the real orbit for recent launches). An Upcoming mode counts down to the next launches, with launch windows, live-stream links, and each launch's approximate direction drawn from its pad. See [`PLAN.md`](PLAN.md) for the full plan.

## Run locally
Requires Node.js 20+ and a free [Cesium ion](https://ion.cesium.com) access token.

```sh
cd web
npm install
cp .env.example .env   # then paste your token into web/.env
npm run dev            # http://localhost:5173
```

Production build: `npm run build`, then `npm run preview`.

## Data and credits
The site loads static JSON built by a Python pipeline from CelesTrak and Launch Library 2 (coming in Phase 2). Third-party models, data, and imagery will be credited in `CREDITS.md` as they are added.

## License
MIT for this project's code, procedural 3D models, and artwork (see [`LICENSE`](LICENSE)). Third-party data, imagery, and models keep their own terms; see [`CREDITS.md`](CREDITS.md).
