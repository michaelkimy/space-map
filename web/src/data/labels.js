// Human-readable labels for codes in the data.

export const OBJECT_TYPE_LABELS = {
  PAYLOAD: "Payload",
  "ROCKET BODY": "Rocket body",
  DEBRIS: "Debris",
  UNKNOWN: "Unknown",
};

export const ORBIT_CLASS_LABELS = {
  LEO: "Low Earth (LEO)",
  MEO: "Medium Earth (MEO)",
  GEO: "Geosynchronous (GEO)",
  HEO: "Highly elliptical (HEO)",
};

// SATCAT owner codes for the most common owners. Others show their code.
// (Full list: celestrak.org/satcat/sources.php)
const OWNER_LABELS = {
  US: "United States",
  PRC: "China",
  CIS: "Russia / CIS",
  UK: "United Kingdom",
  FR: "France",
  JPN: "Japan",
  IND: "India",
  ESA: "European Space Agency",
  GER: "Germany",
  IT: "Italy",
  CA: "Canada",
  SPN: "Spain",
  SKOR: "South Korea",
  ISRA: "Israel",
  AUS: "Australia",
  BRAZ: "Brazil",
  FIN: "Finland",
  LUXE: "Luxembourg",
  NZ: "New Zealand",
  TURK: "Türkiye",
  UAE: "United Arab Emirates",
  SAUD: "Saudi Arabia",
  ARGN: "Argentina",
  NETH: "Netherlands",
  ISS: "International Space Station",
  ITSO: "Intelsat",
  SES: "SES",
  EUTE: "Eutelsat",
  GLOB: "Globalstar",
  IRID: "Iridium",
  O3B: "O3b",
  ORB: "Orbcomm",
  EUME: "EUMETSAT",
  AB: "Arabsat",
};

export function ownerLabel(code) {
  return OWNER_LABELS[code] ?? code;
}

// 16930 -> "16,930"
export const formatCount = (n) => n.toLocaleString("en-US");

// Extra search terms for spacecraft whose catalog names aren't what people
// type (e.g. Hubble is "HST"). Keyed by catalog number.
export const SEARCH_ALIASES = {
  20580: "hubble space telescope",
  25544: "international space station",
  48274: "tiangong chinese space station",
  25867: "chandra x-ray observatory",
  33053: "fermi gamma-ray space telescope",
};
