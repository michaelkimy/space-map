// Extra imagery layers on top of the daytime base layer.
import { ImageryLayer, IonImageryProvider } from "cesium";
import { config } from "../config.js";

// Adds NASA's "Earth at Night" city lights, visible only on the night side.
//
// `async` marks a function that waits for slow things (here: asking Cesium
// ion for the imagery) without freezing the page. Inside it, `await` pauses
// just this function until the result arrives; the globe keeps rendering.
// You'll see async/await again whenever we load data files.
export async function addNightLights(viewer) {
  try {
    const provider = await IonImageryProvider.fromAssetId(config.ionAssets.earthAtNight);
    const layer = new ImageryLayer(provider);

    // Day/night blending (needs globe lighting on, see lighting.js):
    // fully transparent on the day side, fully visible on the night side.
    layer.dayAlpha = 0.0;
    layer.nightAlpha = 1.0;
    layer.brightness = config.nightLights.brightness;

    viewer.imageryLayers.add(layer);
    return layer;
  } catch (error) {
    // Most likely cause: the asset isn't in your ion account, or the token
    // is missing. The globe still works without night lights.
    console.warn(
      `Couldn't load "Earth at Night" (ion asset ${config.ionAssets.earthAtNight}). ` +
        "Add it to your account from the Cesium ion Asset Depot.",
      error,
    );
    return null;
  }
}
