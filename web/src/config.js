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
    // The dots are split into this many collections; each frame moves one
    // of them (see layers/objects.js). 2 = every dot moves 30 times a second.
    collections: 2,
  },

  // 3D models (selected object and, later, objects near the camera).
  models: {
    showWithinM: 5_000_000, // model within 5,000 km of the camera, dot beyond
    minimumPixelSize: 64, // never smaller than this on screen (enlarged when far)
    // The selected object gets a bigger minimum so its shape is readable at
    // the tracking distance (1,500 km), growing as you zoom in (up to
    // zoomedMaxPixelSize, ~45% of the view); up close it reaches true size.
    selectedMinimumPixelSize: 180,
    zoomedMaxPixelSize: 450,
    maximumScale: 20_000, // cap on that enlargement
    sunIntensity: 2.0, // matches Cesium's default sunlight strength
    eclipseFloor: 0.06, // brightness left in Earth's shadow (earthshine)
  },

  // Models for objects near the camera (besides the selected one).
  nearbyModels: {
    rangeM: 300_000, // within 300 km of the camera
    maxModels: 12,
    refreshMs: 500, // re-check which objects are nearby twice a second
    dockedM: 1_000, // closer than this to a station object = docked to it (see nearbyModels.js)
    minimumPixelSize: 40, // at the edge of the range; grows as the camera gets closer...
    maxPixelSize: 220, // ...up to this
  },

  // Launch pads (Launches mode): point size grows with the square root of
  // the launch count.
  pads: {
    minPx: 5,
    maxPx: 30,
    pxPerSqrtLaunch: 1.1,
    flyToHeightM: 2_500_000, // camera height when flying to a pad
  },

  // Launch replays.
  replay: {
    minimumPixelSize: 200, // rocket size on screen at the follow distance...
    maxPixelSize: 450, // ...growing up to this as you scroll in
    pathOrbitSec: 600, // path line continues this long after orbit insertion
    cameraOffsetM: [-8_000, -18_000, 6_000], // east, north, up from the rocket
    // Booster after stage separation: flips end over end (starting this
    // long after separation, taking flipSec), and is drawn for visibleSec
    // (by then the second stage has pulled far ahead).
    booster: {
      flipStartSec: 5,
      flipSec: 25,
      visibleSec: 150, // expended boosters: drawn this long after separation
      // Landing: the last landingBurnSec are a near-vertical landing burn
      // from landingBurnHeightM, arriving at landingBurnSpeedMs; legs and
      // grid fins deploy legsSec before touchdown.
      landingBurnHeightM: 4_000,
      landingBurnSec: 30,
      landingBurnSpeedMs: 280,
      legsSec: 12,
      landingZoneKm: 2, // return-to-site landings with no distance in the data: this far behind the pad
      sideSpreadM: 30, // Falcon Heavy side boosters start this far to each side of the core
      sideLandingSpreadKm: 1.5, // ... and land this far apart
      cameraRangeM: 5_000, // camera distance when following the booster
    },
    // Payload release: payloads start stacked just above the second stage's
    // nose and drift off at real-world speeds (tenths of a m/s); the stage
    // backs away. The camera eases in to cameraRangeM so the drift shows.
    release: {
      maxPayloads: 30,
      noseOffsetM: 8, // stack starts this far ahead of the stage's center
      spacingM: 0.5, // between stacked satellites
      driftMs: 0.3, // forward drift speed of the first payload, m/s
      spreadMs: 0.12, // sideways spread speed, m/s
      stageBackMs: 0.3, // stage backs away at this speed, m/s
      cameraRangeM: 600,
      minimumPixelSize: 40, // payloads stay findable before the camera eases in
      cameraEaseSec: 2.5, // wall-clock seconds for the camera to ease in
    },
  },

  // Upcoming launches: planned direction arc from the pad.
  upcoming: {
    arcLengthKm: 2_000,
    arcHeightM: 200_000, // rises to 200 km so it reads as "up and away"
  },

  // Camera when an object is selected ("Orbit view" tracking).
  camera: {
    track: {
      rangeM: 1_500_000, // 1,500 km from the object
      pitchDeg: -35, // looking down at it from the south
    },
    flyDurationSec: 1.8,
    // Chase view: behind the object, facing its direction of travel.
    chase: {
      distanceFactor: 4, // camera distance = 4 x the model's size...
      minDistanceM: 60, // ...but at least 60 m (and 60 m for objects without a model)
      maxDistanceM: 50_000, // scroll limit
      heightFactor: 0.25, // camera height above the object, as a share of the distance
      blendSec: 1.5, // glide-in time when switching to chase
    },
  },

  // Selected object's orbit path: one revolution, solid ahead, fading behind.
  orbitPath: {
    samples: 180, // points along one orbit (away from the object)
    fineStepsPerOrbit: 6000, // point spacing near the object: 1/6000 orbit (~1 s for the ISS)
    widthPx: 1.5,
    aheadAlpha: 0.85,
    rebuildsPerOrbit: 120, // recompute as the object moves (~every 45 s for the ISS)
  },

  // Visible pass predictions (detail card).
  passes: {
    days: 5, // look this far ahead (low-orbit accuracy fades after a few days)
    stepSec: 20, // time step of the search
    minElevationDeg: 10, // ignore the part of a pass lower than this
    maxSunElevationDeg: -6, // sky counts as dark once the Sun is 6° below the horizon
    maxShown: 5,
    watchLeadSec: 60, // "Watch" starts the clock this long before the pass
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
