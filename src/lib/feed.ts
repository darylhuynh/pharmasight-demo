import type { FeedItem } from "./types";

// Everyday words and the words sources use for the same idea.
const SYNONYMS: [RegExp, string[]][] = [
  [/^alk[+-]?$|^alk-positive$/, ["alk"]],
  [/^nsclc$/, ["nsclc", "non-small cell", "lung"]],
  [/^lung$/, ["lung", "nsclc"]],
  [/^(enhertu|trastuzumab|deruxtecan|t-dxd)$/, ["enhertu", "trastuzumab deruxtecan", "her2"]],
  [/^her2$/, ["her2", "erbb2", "enhertu"]],
  [/^(lorbrena|lorlatinib)$/, ["lorlatinib", "lorbrena"]],
  [/^(alecensa|alectinib)$/, ["alectinib", "alecensa"]],
  [/^(alunbrig|brigatinib)$/, ["brigatinib", "alunbrig"]],
  [/^(brain|mets|metastases|cns)$/, ["brain", "cns", "intracranial"]],
  [/^(side|effects|toxicity|safety)$/, ["adverse", "safety", "side effect", "toxicit"]],
  [/^trials?$/, ["trial", "study", "phase"]],
  [/^(chinese|asian)$/, ["asian", "china", "chinese"]],
];
const STOP = new Set(["after", "before", "and", "or", "the", "with", "for", "of", "in", "on", "vs", "versus", "stage", "iv", "age", "woman", "man", "female", "male", "years", "old", "progressed", "cancer", "oncology", "effects", "side"]);

export function termGroups(q: string): string[][] {
  const words = q.toLowerCase().replace(/[,;()]/g, " ").split(/\s+/).filter(Boolean);
  const groups: string[][] = [];
  const seen = new Set<string>();
  if (/side effects?|adverse/.test(q.toLowerCase())) groups.push(SYNONYMS.find(([re]) => re.test("side"))![1]);
  for (const w of words) {
    if (STOP.has(w) || /\d/.test(w) || w.length < 3) continue;
    const alts = SYNONYMS.find(([re]) => re.test(w))?.[1] ?? [w];
    const key = alts.join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    groups.push(alts);
  }
  return groups;
}

function textOf(item: FeedItem): string {
  return `${item.title} ${item.summary ?? ""} ${item.meta} ${item.drug ?? ""}`.toLowerCase();
}

export interface Ranked {
  item: FeedItem;
  score: number;
  reason: string | null;
}

// Score each item against a list of searches; keep the best-matching search as the reason.
// A search that names a drug or biomarker matches every item about it; otherwise half its terms must match.
const SPECIFIC = new Set(["enhertu", "her2", "lorlatinib", "alectinib", "brigatinib"]);

export function rankFeed(items: FeedItem[], searches: { label: string; q: string }[], reasonPrefix: string): Ranked[] {
  const prepared = searches.map((s) => ({ label: s.label, groups: termGroups(s.q) }));
  return items.map((item) => {
    const hay = textOf(item);
    let best = { score: 0, label: "", broad: false };
    for (const s of prepared) {
      // A broad topic such as "cancer" has no narrowing terms, so everything new matches it, ranked last.
      if (!s.groups.length) {
        if (!best.score) best = { score: 0.05, label: s.label, broad: true };
        continue;
      }
      const matched = s.groups.filter((g) => g.some((alt) => hay.includes(alt)));
      const specific = s.groups.filter((g) => SPECIFIC.has(g[0]));
      if (specific.length && !specific.some((g) => matched.includes(g))) continue;
      if (!specific.length && matched.length < Math.max(1, Math.ceil(s.groups.length / 2))) continue;
      const score = matched.length / s.groups.length + matched.length * 0.1;
      if (score > best.score) best = { score, label: s.label, broad: false };
    }
    return { item, score: best.score, reason: best.score ? `${reasonPrefix} “${best.label}”${best.broad ? ", a broad topic" : ""}` : null };
  });
}

export type FeedSort = "newest" | "oldest" | "relevant" | "source";
const SOURCE_ORDER: Record<string, number> = { approval: 0, label_update: 1, trial_update: 2, publication: 3 };

export function sortFeed(rows: Ranked[], sort: FeedSort): Ranked[] {
  const byDate = (a: Ranked, b: Ranked) => (b.item.date ?? "").localeCompare(a.item.date ?? "");
  const out = [...rows];
  if (sort === "newest") out.sort(byDate);
  if (sort === "oldest") out.sort((a, b) => -byDate(a, b));
  if (sort === "relevant") out.sort((a, b) => b.score - a.score || byDate(a, b));
  if (sort === "source") out.sort((a, b) => SOURCE_ORDER[a.item.kind] - SOURCE_ORDER[b.item.kind] || byDate(a, b));
  return out;
}
