/** Index the Plugin rows by their visible labels, including both TUI menu choices. */
export function pluginSearchItem(line) {
  return {
    tab: "system",
    section: "插件",
    title: line.title,
    description: line.note?.(),
    key: line.id,
    id: line.id,
    value: line.value(),
    keywords: line.id === "system.settingsMenu" ? ["New", "Classic", "Customize"] : [],
  };
}
function fold(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}
function wordStart(text, at) {
  return at === 0 || " .-_/".includes(text[at - 1]);
}
/** Score one folded token. Separate bands keep even long subsequences below substrings. */
function score(token, text) {
  if (token === text) return 500;
  if (text.startsWith(token)) return 400;
  const start = text.indexOf(token);
  if (start !== -1) {
    for (let at = start; at !== -1; at = text.indexOf(token, at + 1)) {
      if (wordStart(text, at)) return 300;
    }
    return 200;
  }
  let previous = -1;
  let bonus = 0;
  for (const letter of token) {
    const at = text.indexOf(letter, previous + 1);
    if (at === -1) return null;
    if (wordStart(text, at)) bonus += 2;
    if (previous >= 0 && at === previous + 1) bonus += 1;
    previous = at;
  }
  return 100 + (bonus * 25) / token.length;
}
export function fuzzyScore(query, candidate) {
  const token = fold(query.trim());
  return token ? score(token, fold(candidate)) : 0;
}
/** Each token may match a different field. Count its best hit once, even with repeated aliases. */
export function searchSettings(items, query) {
  const tokens = fold(query).trim().split(/\s+/u).filter(Boolean);
  if (tokens.length === 0) return [...items];
  const matches = [];
  for (const [index, item] of items.entries()) {
    const fields = [item.title, item.description, item.section, item.key, ...(item.keywords ?? [])]
      .filter((field) => !!field)
      .map(fold);
    let total = 0;
    for (const token of tokens) {
      let best = 0;
      for (const field of fields) best = Math.max(best, score(token, field) ?? 0);
      if (!best) {
        total = 0;
        break;
      }
      total += best;
    }
    if (total > 0) matches.push({ item, index, total });
  }
  return matches.sort((a, b) => b.total - a.total || a.index - b.index).map(({ item }) => item);
}
//# sourceMappingURL=search.js.map
