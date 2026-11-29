// Launch pads on the globe (Launches mode): one point per pad, sized by
// how many launches it has hosted, plus a label on the selected pad.
import {
  Cartesian2,
  Cartesian3,
  Color,
  LabelCollection,
  LabelStyle,
  PointPrimitiveCollection,
  VerticalOrigin,
} from "cesium";
import { config } from "../config.js";

function readColor(token) {
  const css = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return Color.fromCssColorString(css) ?? Color.WHITE;
}

export function createPadsLayer(viewer) {
  const { scene } = viewer;
  const color = readColor("--color-pad");
  const selectedColor = readColor("--color-pad-selected");
  const points = scene.primitives.add(new PointPrimitiveCollection());
  const labels = scene.primitives.add(new LabelCollection());
  points.show = labels.show = false;
  let byId = new Map(); // pad id -> point
  let selected = null;
  let label = null;

  // Bigger pads for busier sites, by square root (so a pad with 600
  // launches isn't 100x a pad with 6), within min/max pixel sizes.
  const sizeFor = (count) => {
    const { minPx, maxPx, pxPerSqrtLaunch } = config.pads;
    return Math.min(maxPx, minPx + pxPerSqrtLaunch * Math.sqrt(count));
  };

  return {
    // index: from data/launches.js
    setPads(index) {
      points.removeAll();
      byId = new Map();
      for (const pad of index.pads.values()) {
        if (pad.launches.length === 0) continue;
        byId.set(
          pad.id,
          points.add({
            id: pad.id,
            position: Cartesian3.fromDegrees(pad.lon, pad.lat, 0),
            pixelSize: sizeFor(pad.launches.length),
            color,
            outlineColor: Color.BLACK.withAlpha(0.5),
            outlineWidth: 1,
          }),
        );
      }
    },
    show(visible) {
      points.show = labels.show = visible;
    },
    // Pad id under a screen position, or null.
    pick(windowPosition) {
      if (!points.show) return null;
      const picked = scene.pick(windowPosition, config.objects.pickSizePx, config.objects.pickSizePx);
      return picked && picked.collection === points ? picked.id : null;
    },
    // Highlight one pad (or none) and label it.
    setSelected(pad) {
      if (selected) byId.get(selected.id).color = color;
      labels.removeAll();
      label = null;
      selected = pad;
      if (!pad) return;
      byId.get(pad.id).color = selectedColor;
      label = labels.add({
        position: Cartesian3.fromDegrees(pad.lon, pad.lat, 0),
        text: `${pad.name}\n${pad.location}`,
        font: "13px Inter, system-ui, sans-serif",
        fillColor: Color.WHITE,
        outlineColor: Color.BLACK,
        outlineWidth: 3,
        style: LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: VerticalOrigin.BOTTOM,
        pixelOffset: new Cartesian2(0, -16),
      });
    },
  };
}
