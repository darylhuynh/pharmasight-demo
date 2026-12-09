import { FACET_LABEL, match, RELAX_ORDER, type Confidence, type FacetKey, type MatchResult, type QueryFacets } from "./match";
import type { SearchDoc } from "./types";

export interface Result {
  doc: SearchDoc;
  m: MatchResult;
  keyword: number;
}

export interface SearchOutcome {
  results: Result[];
  relaxed: string[];
  facetCount: number;
}

export const TYPE_RANK: Record<string, number> = { treatment: 0, "fda-approved": 0.5, "supportive-care": 1, "local-treatment": 1, trial: 2, publication: 3, regulatory: 4, community: 5 };

function keywordScore(doc: SearchDoc, words: string[]): number {
  if (!words.length) return 0;
  const hay = (doc.title + " " + (doc.subtitle ?? "") + " " + doc.keywords.join(" ") + " " + (doc.statement ?? "")).toLowerCase();
  return words.filter((w) => hay.includes(w)).length / words.length;
}

function facetCount(q: QueryFacets): number {
  return Object.values(q).filter((v) => v !== undefined && v !== false).length;
}

export function runSearch(index: SearchDoc[], q: QueryFacets, rawText: string, confidence: Confidence = {}): SearchOutcome {
  const words = rawText.toLowerCase().split(/[^a-z0-9+-]+/).filter((w) => w.length > 2);
  const n = facetCount(q);
  const score = (skip: Set<FacetKey>) =>
    index.map((doc) => ({ doc, m: match(q, doc, skip, confidence), keyword: keywordScore(doc, words) }));

  let skip = new Set<FacetKey>();
  let scored = score(skip);
  const relaxed: string[] = [];
  if (n > 0) {
    const good = (rs: Result[]) => rs.filter((r) => ["treatment", "fda-approved", "trial", "supportive-care", "local-treatment"].includes(r.doc.type) && r.m.pct >= 60).length;
    for (const step of RELAX_ORDER) {
      if (good(scored) >= 3) break;
      const present = step.filter((k) => q[k] !== undefined);
      if (!present.length) continue;
      skip = new Set([...skip, ...present]);
      relaxed.push(present.map((k) => FACET_LABEL[k].toLowerCase()).join(", "));
      scored = score(skip);
    }
  }

  // Keep the best-matching evidence unit per drug for treatment cards.
  const bestUnit = new Map<string, Result>();
  const rest: Result[] = [];
  for (const r of scored) {
    if (r.doc.type === "treatment" && r.doc.drug) {
      const prev = bestUnit.get(r.doc.drug);
      if (!prev || r.m.pct > prev.m.pct) bestUnit.set(r.doc.drug, r);
    } else rest.push(r);
  }
  let results = [...bestUnit.values(), ...rest];

  if (n === 0) {
    results = results.filter((r) => r.keyword > 0).map((r) => ({ ...r, m: { ...r.m, pct: Math.round(r.keyword * 100) } }));
  } else {
    results = results.filter((r) => r.m.pct >= 30 || (r.keyword >= 0.5 && !r.m.ruledOut));
  }
  results.sort((a, b) => b.m.pct - a.m.pct || (TYPE_RANK[a.doc.type] ?? 9) - (TYPE_RANK[b.doc.type] ?? 9) || (b.doc.updated ?? "").localeCompare(a.doc.updated ?? ""));
  return { results, relaxed, facetCount: n };
}
