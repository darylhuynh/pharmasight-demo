import { bounded, readConcepts, termPattern } from "./interpret";
import type { FeedItem, SearchVocabulary } from "./types";

// Words for ideas no terminology carries, and the words sources use for them. Drugs, cancer types and sub-types come
// from the search vocabulary (vocabulary.json).
const PHRASES: [RegExp, string[]][] = [
  [/^(brain|mets|metastases|cns)$/, ["brain", "cns", "intracranial"]],
  [/^(side|effects|toxicity|safety)$/, ["adverse", "safety", "side effect", "toxicit"]],
  [/^trials?$/, ["trial", "study", "phase"]],
  [/^(chinese|asian)$/, ["asian", "china", "chinese"]],
];
const STOP = new Set(["after", "before", "and", "or", "the", "with", "for", "of", "in", "on", "vs", "versus", "stage", "iv", "age", "woman", "man", "female", "male", "years", "old", "progressed", "cancer", "oncology", "effects", "side"]);

export interface TermGroup {
  key: string;
  test: (hay: string) => boolean;
  // A search naming a drug or sub-type matches only items about it.
  specific: boolean;
}

const phraseGroup = (alts: string[]): TermGroup => ({ key: alts.join("|"), test: (hay) => alts.some((a) => hay.includes(a)), specific: false });

export function termGroups(q: string, vocab: SearchVocabulary): TermGroup[] {
  const lower = ` ${q.toLowerCase().replace(/[,;()]/g, " ")} `;
  const groups: TermGroup[] = [];
  const seen = new Set<string>();
  const add = (g: TermGroup) => {
    if (seen.has(g.key)) return;
    seen.add(g.key);
    groups.push(g);
  };
  if (/side effects?|adverse/.test(lower)) add(phraseGroup(PHRASES.find(([re]) => re.test("side"))![1]));
  const { found, rest } = readConcepts(lower, vocab);
  for (const { entry } of found) {
    if (entry.facet === "area") continue;
    // A broad sub-type (HER2) also matches its narrower ones; a drug also matches items tagged with its key.
    const alts = vocab.entries.filter((e) => e === entry || (e.facet === entry.facet && e.broader === entry.value)).flatMap((e) => e.synonyms).map(termPattern);
    if (entry.facet === "drug") alts.push(termPattern(entry.value));
    const re = bounded(alts.join("|"));
    add({ key: `${entry.facet}:${entry.value}`, test: (hay) => re.test(hay), specific: entry.facet === "drug" || entry.facet === "biomarker" });
  }
  for (const w of rest.split(/\s+/).filter(Boolean)) {
    if (STOP.has(w) || /\d/.test(w) || w.length < 3) continue;
    add(phraseGroup(PHRASES.find(([re]) => re.test(w))?.[1] ?? [w]));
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
export function rankFeed(items: FeedItem[], searches: { label: string; q: string }[], reasonPrefix: string, vocab: SearchVocabulary): Ranked[] {
  const prepared = searches.map((s) => ({ label: s.label, groups: termGroups(s.q, vocab) }));
  return items.map((item) => {
    const hay = textOf(item);
    let best = { score: 0, label: "", broad: false };
    for (const s of prepared) {
      // A broad topic such as "cancer" has no narrowing terms, so everything new matches it, ranked last.
      if (!s.groups.length) {
        if (!best.score) best = { score: 0.05, label: s.label, broad: true };
        continue;
      }
      const matched = s.groups.filter((g) => g.test(hay));
      const specific = s.groups.filter((g) => g.specific);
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
