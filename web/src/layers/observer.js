// A small marker on the globe at the user's chosen location.
import { Cartesian3, Color } from "cesium";
import { onLocationChange } from "../data/location.js";

export function createObserverMarker(viewer) {
  const css = getComputedStyle(document.documentElement).getPropertyValue("--color-observer").trim();
  const color = Color.fromCssColorString(css) ?? Color.WHITE;

  const marker = viewer.entities.add({
    show: false,
    position: Cartesian3.ZERO,
    point: {
      pixelSize: 8,
      color,
      outlineColor: Color.BLACK.withAlpha(0.6),
      outlineWidth: 2,
    },
  });

  onLocationChange((location) => {
    marker.show = Boolean(location);
    if (location) marker.position = Cartesian3.fromDegrees(location.lonDeg, location.latDeg, 0);
  });
}
