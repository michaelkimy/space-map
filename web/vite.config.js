// Vite configuration.
//
// Cesium is unusual: besides its JavaScript, it needs a folder of static
// files at runtime (Web Workers, images, CSS, third-party code). It loads
// them by URL, so they must be copied into the site as plain files.
// vite-plugin-static-copy does that copy for both `npm run dev` and
// `npm run build`.
import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

// Where Cesium's prebuilt files live inside node_modules.
const cesiumSource = "node_modules/cesium/Build/Cesium";

// The folder name they're served from on our site, e.g. /cesiumStatic/Workers/...
// main.js uses the same name to tell Cesium where to look.
const cesiumStaticDir = "cesiumStatic";

export default defineConfig({
  // Bundle Web Workers as ES modules (like the rest of the app). The default
  // format can't hold satellite.js's optional WebAssembly loader, which uses
  // top-level `await`.
  worker: {
    format: "es",
  },
  plugins: [
    viteStaticCopy({
      targets: ["ThirdParty", "Workers", "Assets", "Widgets"].map((folder) => ({
        src: `${cesiumSource}/${folder}`,
        dest: cesiumStaticDir,
        // The plugin keeps the source path by default, which would give
        // cesiumStatic/node_modules/cesium/Build/Cesium/Workers/...
        // Stripping the first 4 segments leaves cesiumStatic/Workers/...
        rename: { stripBase: 4 },
      })),
    }),
  ],
});
