// App-wide constants in one place, so tuning doesn't mean hunting through code.
// (Colors and spacing live in CSS variables instead; see styles/.)

export const config = {
  // Cesium ion asset IDs. "Earth at Night" is NASA's Black Marble city-lights
  // imagery; it must be added to your ion account from the Asset Depot.
  ionAssets: {
    earthAtNight: 3812,
  },

  // Night-lights look. brightness > 1 makes city lights pop against the dark side.
  nightLights: {
    brightness: 1.6,
  },

  // Photoreal <-> Data view fade length, in milliseconds.
  // (The Data view globe color is a CSS token: --color-globe-data.)
  viewMode: {
    fadeMs: 600,
  },

  // Time bar.
  time: {
    rangeDays: 7, // scrubber covers now ± this many days (orbit accuracy limit)
    liveToleranceSeconds: 2, // within this of real time at 1x counts as "live"
  },

  // Tracked objects (points). Colors are CSS tokens: --color-object-*.
  objects: {
    pixelSize: 3,
    selectedPixelSize: 9,
    dimAlpha: 0.22, // opacity of other objects while one is selected
    pickSizePx: 12, // click tolerance around a dot, in screen pixels
    // The worker recomputes all positions about this often (wall-clock time).
    updateIntervalMs: 1000,
    // Longest simulated time between two recomputed positions. At high
    // speeds (e.g. 1000x) windows are capped here so the curve-following
    // interpolation stays accurate (600 s = about 1/9 of a low orbit).
    maxWindowMs: 600_000,
  },

  // Data refresh: the pipeline republishes every 2 hours; check for it this often.
  data: {
    checkIntervalMs: 30 * 60 * 1000, // 30 minutes
  },

  // Where the camera starts: looking at the whole Earth from far away.
  // Longitude/latitude in degrees, height in meters above the surface.
  initialView: {
    longitude: -40,
    latitude: 20,
    height: 22_000_000, // 22,000 km (underscores are just digit separators)
  },
};
