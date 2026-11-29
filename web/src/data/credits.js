// On-screen credit for the orbit data, shown in Cesium's credits line.
//
// Required: Space-Track allows redistributing its data "conditioned on
// appropriate citation" (PLAN.md section 6). CelesTrak supplies the
// supplemental orbits and the satellite catalog.
import { Credit } from "cesium";

const SOURCES = [
  { host: "space-track.org", name: "Space-Track.org", url: "https://www.space-track.org" },
  { host: "celestrak.org", name: "CelesTrak", url: "https://celestrak.org" },
];

// orbits.sources lists the URLs the pipeline actually used, so the credit
// only names sources that are really in the data.
export function addDataCredits(viewer, orbits) {
  const used = SOURCES.filter((source) => orbits.sources?.some((url) => url.includes(source.host)));
  if (used.length === 0) return;

  const links = used.map((s) => `<a href="${s.url}" target="_blank" rel="noopener">${s.name}</a>`);
  // `true` = show on screen (not just in Cesium's "Data attribution" popup).
  viewer.creditDisplay.addStaticCredit(new Credit(`Orbital data: ${links.join(" · ")}`, true));
}
