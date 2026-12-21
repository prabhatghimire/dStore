export const MAX_SEARCH_HISTORY = 8;

/** Parses the persisted search history, dropping empty entries and duplicates. */
export function parseHistory(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const items: string[] = [];
    for (const entry of parsed) {
      if (typeof entry !== 'string') continue;
      const clean = entry.trim();
      if (!clean) continue;
      if (items.some((q) => q.toLowerCase() === clean.toLowerCase())) continue;
      items.push(clean);
      if (items.length >= MAX_SEARCH_HISTORY) break;
    }
    return items;
  } catch {
    return [];
  }
}

/** Adds a query to the front, removes older case-insensitive copies and caps the list. */
export function pushHistory(history: string[], query: string, max = MAX_SEARCH_HISTORY): string[] {
  const clean = query.trim();
  if (!clean) return history;
  const cap = Math.max(1, Math.floor(max));
  return [clean, ...history.filter((q) => q.toLowerCase() !== clean.toLowerCase())].slice(0, cap);
}

export function removeHistory(history: string[], query: string): string[] {
  return history.filter((q) => q.toLowerCase() !== query.trim().toLowerCase());
}
