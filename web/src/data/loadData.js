// Loads the static JSON files built by the Python pipeline (web/public/data/).
// The browser never calls CelesTrak or Space-Track; it only reads these.

export async function loadJson(name) {
  const url = `${import.meta.env.BASE_URL}data/${name}`;
  const response = await fetch(url);

  // The dev server answers missing files with the app's index.html (status
  // 200), so also check that we actually got JSON back.
  const isJson = response.headers.get("content-type")?.includes("json");
  if (!response.ok || !isJson) {
    throw new Error(
      `Couldn't load ${url}. Run the pipeline first: cd pipeline && .venv/bin/python build_all.py`,
    );
  }
  return response.json();
}

// Promise.all starts both downloads at once and waits for both to finish.
export async function loadSpaceData() {
  const [orbits, catalog] = await Promise.all([loadJson("orbits.json"), loadJson("catalog.json")]);
  return { orbits, catalog };
}
