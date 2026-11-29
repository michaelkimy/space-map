// Cesium reads the global CESIUM_BASE_URL to find its Workers/Assets/Widgets.
// import.meta.env.BASE_URL is Vite's site base path ("/" by default). Using it
// means this keeps working if the site is later hosted under a sub-path
// (e.g. GitHub Pages serves at /space-map/).
window.CESIUM_BASE_URL = `${import.meta.env.BASE_URL}cesiumStatic/`;
