# Space Map

A full-screen 3D Earth showing every tracked object in orbit, past launches with modeled replays, and upcoming launches. Built with [CesiumJS](https://cesium.com/platform/cesiumjs/).

**Status:** early development. Every tracked object (~32k) moves live on the globe, with filters, search, a detail card with live telemetry, a tracking camera, and visible-pass predictions. The first 3D spacecraft models (ISS, Hubble, Starlink v2 Mini, GPS III, Falcon 9 second stage) are built; showing them on the globe as you zoom in is next. See [`PLAN.md`](PLAN.md) for the full plan.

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
