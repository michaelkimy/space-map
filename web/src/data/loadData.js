// Loads the static JSON files built by the Python pipeline (web/public/data/).
// The browser never calls CelesTrak or Space-Track; it only reads these.

// onProgress(bytesSoFar): called as the file streams in (for the loader).
export async function loadJson(name, { onProgress } = {}) {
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
  if (!onProgress || !response.body) return response.json();

  // Read the download piece by piece (a "stream"), reporting progress,
  // then decode the text and parse the JSON at the end.
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress(received);
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

// Promise.all starts both downloads at once and waits for both to finish.
// onProgress(totalBytesSoFar) reports both files together.
export async function loadSpaceData({ onProgress } = {}) {
  const progress = { orbits: 0, catalog: 0 };
  const report = (key) => (bytes) => {
    progress[key] = bytes;
    onProgress?.(progress.orbits + progress.catalog);
  };
  const [orbits, catalog] = await Promise.all([
    loadJson("orbits.json", { onProgress: report("orbits") }),
    loadJson("catalog.json", { onProgress: report("catalog") }),
  ]);
  return { orbits, catalog };
}
