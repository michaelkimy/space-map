// Search text normalising, shared by every search (objects, launches, pads).
//
// Names in the data use punctuation inconsistently: the satellite is
// "YAOGAN-50 04" while its launch is "Yaogan 50-04". Turning every run of
// punctuation into one space makes both "yaogan 50 04", so either spelling
// finds both.
export function normalizeSearch(text) {
  return String(text ?? "")
    .normalize("NFD") // split "é" into "e" + an accent mark...
    .replace(/\p{Diacritic}/gu, "") // ...and drop the accent
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ") // anything not a letter or digit -> space
    .trim();
}

// Rank one name against a normalised query: 0 = starts with it,
// 1 = a word starts with it, 2 = contains it, null = no match.
export function matchRank(searchName, query) {
  if (searchName.startsWith(query)) return 0;
  const at = searchName.indexOf(query);
  if (at < 0) return null;
  return searchName[at - 1] === " " ? 1 : 2;
}

// Best matches among `items` (each with a normalised `.searchName`):
// better ranks first; `tiebreak(a, b)` orders items of equal rank.
export function searchItems(items, query, limit, tiebreak = () => 0) {
  if (!query) return [];
  const ranked = [];
  for (const item of items) {
    const rank = matchRank(item.searchName, query);
    if (rank !== null) ranked.push({ rank, item });
  }
  ranked.sort((a, b) => a.rank - b.rank || tiebreak(a.item, b.item));
  return ranked.slice(0, limit).map((r) => r.item);
}
