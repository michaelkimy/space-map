// Sun lighting, atmosphere, and the space backdrop.
//
// Cesium computes the Sun's real position from the clock's current time, so
// once lighting is on, the day/night line is accurate for whatever time the
// clock shows (including when we speed time up later).

export function setupLighting(viewer) {
  const { scene } = viewer;
  const globe = scene.globe;

  // Shade the globe by the Sun: day side lit, night side dark.
  globe.enableLighting = true;

  // Blue haze at the edge of the Earth seen from space.
  scene.skyAtmosphere.show = true;
  // Haze over the surface itself, strongest near the horizon.
  globe.showGroundAtmosphere = true;

  // Make the atmosphere follow the real Sun, so it glows on the day side and
  // fades on the night side. (Otherwise Cesium lights it from the camera.)
  globe.dynamicAtmosphereLighting = true;
  globe.dynamicAtmosphereLightingFromSun = true;

  // Space backdrop: star field, Sun, and Moon (all on by default; set here so
  // the Data view toggle in step 4 can switch them explicitly).
  scene.skyBox.show = true;
  scene.sun.show = true;
  scene.moon.show = true;
}
