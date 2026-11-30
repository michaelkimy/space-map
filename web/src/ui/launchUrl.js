// The open launch card lives in the URL (?launch=<Launch Library id>), so a
// link opens the same launch, like ?sat= does for objects.
//
// replaceState (not pushState like ?sat=) updates the address bar without
// adding a history entry: clicking through a pad's launch list shouldn't
// fill the Back button with dozens of steps.
const LAUNCH_ID = /^[0-9a-f-]{36}$/i; // Launch Library ids are UUIDs

export function readLaunchParam() {
  const value = new URLSearchParams(location.search).get("launch");
  return value && LAUNCH_ID.test(value) ? value : null;
}

export function writeLaunchParam(id) {
  const url = new URL(location.href);
  if (id) url.searchParams.set("launch", id);
  else url.searchParams.delete("launch");
  if (url.href !== location.href) history.replaceState(history.state, "", url);
}
