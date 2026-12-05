const STOP = new Set(['new', 'some', 'a', 'an', 'the', 'of', 'for', 'and', 'replacement', 'spare']);

function singular(w: string): string {
  if (w.length <= 3) return w;
  if (w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.endsWith('ches') || w.endsWith('shes') || w.endsWith('xes') || w.endsWith('sses')) return w.slice(0, -2);
  if (w.endsWith('ss')) return w;
  if (w.endsWith('s')) return w.slice(0, -1);
  return w;
}

/** Stable key for a material name: "New Supply Lines" -> "supply line". */
export function normalizeKey(name: string): string {
  const tokens = name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t));
  if (tokens.length === 0) return '';
  tokens[tokens.length - 1] = singular(tokens[tokens.length - 1]);
  return tokens.join(' ');
}

export const memoryKey = (name: string, region: string): string => `${normalizeKey(name)}|${region}`;

export function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2 && !STOP.has(t))
      .map(singular),
  );
}
