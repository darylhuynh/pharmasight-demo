import type { CompareData, CompareDrug } from "./types";

export const DEFAULT_PAIR = ["alectinib", "lorlatinib"];
export function compareId(a: string, b: string) {
  return `compare:${[a, b].sort().join(",")}`;
}

// Treatments a search named first ("wegovy vs zepbound"), then in the order found.
export function namedFirst(compare: CompareData, keys: string[], query: string): string[] {
  const words = query.toLowerCase().split(/[^a-z0-9-]+/).filter((w) => w.length >= 4);
  const named = (k: string) => words.some((w) => compare.drugs[k]?.title.toLowerCase().includes(w));
  return [...keys.filter(named), ...keys.filter((k) => !named(k))];
}

export function compareHref(a: string, b?: string, condition?: string) {
  return `/compare?drugs=${[a, b].filter(Boolean).join(",")}${condition ? `&for=${condition}` : ""}`;
}

// The treatment a page offers to compare with: one a curator wrote notes for with it, then one sharing a condition and the
// setting of its trial results, then one in the same area.
export function comparePeer(compare: CompareData, key: string): string | undefined {
  const d = compare.drugs[key];
  if (!d) return undefined;
  const others = Object.values(compare.drugs).filter((o) => o.key !== key);
  const paired = (o: CompareDrug) => compare.pairs.some((p) => p.drugs.includes(key) && p.drugs.includes(o.key));
  const score = (o: CompareDrug) =>
    (paired(o) ? 4 : 0) + (o.conditions.some((c) => d.conditions.includes(c)) ? 2 : 0) + (o.areas.some((a) => d.areas.includes(a)) ? 1 : 0) + (o.setting && o.setting === d.setting ? 2 : 0) + (Object.keys(o.cells).length > 8 ? 1 : 0);
  return others.sort((x, y) => score(y) - score(x) || x.name.localeCompare(y.name))[0]?.key;
}
