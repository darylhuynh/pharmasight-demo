import type { AgeFacet, Facets, LineKey, SearchDoc, SearchVocabulary, SexFacet, Tier } from "./types";

// Design Section 5.4. Deterministic and explainable; in production this runs server-side (SEC-04).
export interface QueryFacets {
  area?: string;
  // A search naming only a drug that spans areas (clonidine) stays within that drug's areas.
  areas?: string[];
  disease?: string;
  // Values of the scope's concept facets, by facet (comorbidity: "osa", drug_class: "glp1").
  concepts?: Record<string, string>;
  // Numbers the searcher stated, by measure facet (bmi: 32, a1c: 8.1).
  measures?: Record<string, number>;
  histology?: string;
  biomarker?: string;
  drug?: string;
  stage?: "metastatic" | "resected";
  line?: LineKey | "after-any";
  sex?: "female" | "male";
  age?: number;
  ancestry?: "east-asian";
  brain?: boolean;
  country?: "US";
}

export type FacetKey = Exclude<keyof QueryFacets, "areas">;

export const WEIGHTS: Record<FacetKey, number> = {
  area: 0.5,
  disease: 3,
  histology: 3,
  biomarker: 3,
  drug: 3,
  stage: 2,
  line: 2,
  sex: 1,
  age: 1,
  ancestry: 1,
  brain: 1,
  country: 1,
  concepts: 0,
  measures: 0,
};

export const TIER_SCORE: Record<Tier, number> = { specific: 1, included: 0.85, "not-stated": 0.6, excluded: 0 };

export interface FacetScore {
  facet: FacetKey;
  // For facet "concepts": which concept facet this score is for.
  concept?: string;
  score: number;
  tier: string;
  reason?: string;
  claim?: string;
  excluded?: boolean;
  // How much this detail counts toward the overall score (its weight; the weights of all rows add up to the whole).
  weight?: number;
}

export interface MatchResult {
  pct: number;
  capped: boolean;
  breakdown: FacetScore[];
  excludedReasons: string[];
  // A different area or disease: ruled out, not just a weak match.
  ruledOut?: boolean;
}

// Drug class without the generation ("ALK inhibitor"), and the scopes' concept facets, from the published vocabulary;
// set once the data has loaded.
let CLASS_FAMILY: Record<string, string> = {};
let CONCEPT_FACETS: Record<string, { label: string; weight: number; unit?: string; related_only?: boolean }> = {};
let VOCABULARY: SearchVocabulary | null = null;
// The search vocabulary, set once when the core data loads; patient records read their diagnosis through it.
export const loadedVocabulary = () => VOCABULARY;
export function setSearchVocabulary(vocab: SearchVocabulary) {
  VOCABULARY = vocab;
  CLASS_FAMILY = Object.fromEntries(Object.entries(vocab.drug_classes).map(([k, v]) => [k, v.replace(/\s*\(.*\)$/, "")]));
  CONCEPT_FACETS = vocab.facets;
}
export const conceptLabel = (key: string) => CONCEPT_FACETS[key]?.label ?? key;
// Symptoms relate a search to an area and count below every level of the hierarchy (design 4, 11.13).
export const isRelatedOnly = (key: string) => !!CONCEPT_FACETS[key]?.related_only;

function tierOf(t: Tier | undefined): { score: number; tier: string; excluded: boolean } {
  if (!t) return { score: TIER_SCORE["not-stated"], tier: "not stated", excluded: false };
  return { score: TIER_SCORE[t], tier: t.replace("-", " "), excluded: t === "excluded" };
}

function hierarchy(score: number, tier: string, reason?: string): Omit<FacetScore, "facet"> {
  return { score, tier, reason };
}

const NOT_STATED: Omit<FacetScore, "facet"> = { score: TIER_SCORE["not-stated"], tier: "not stated", reason: "Partial credit: not mentioned in this content" };
// A symptom the content does not mention (design 5.3, v0.52): less partial credit than other details, so that content
// naming the symptom stands out.
const SYMPTOM_NOT_MENTIONED: Omit<FacetScore, "facet"> = { score: 0.5, tier: "not mentioned", reason: "Partial credit: this symptom isn't mentioned" };
const tiered = (t: Tier, reason: string, claim: string) => ({ score: TIER_SCORE[t], tier: t.replace("-", " "), reason, claim, excluded: t === "excluded" });

function scoreSex(sex: "female" | "male", f: SexFacet | undefined): Omit<FacetScore, "facet"> {
  const trials = f?.trials ?? [];
  const open = trials.filter((t) => t.eligible === "ALL" || t.eligible === sex.toUpperCase());
  if (trials.length && !open.length) return tiered("excluded", trials[0].reason, trials[0].claim);
  if (f?.results) return tiered("specific", f.results.reason, f.results.claim);
  // A single-sex trial of the queried sex reports results only for that group.
  const only = open.find((t) => t.eligible !== "ALL");
  if (only) return tiered("specific", only.reason, only.claim);
  if (open.length) return tiered("included", open[0].reason, open[0].claim);
  return NOT_STATED;
}

function scoreAge(age: number, f: AgeFacet | undefined): Omit<FacetScore, "facet"> {
  const trials = f?.trials ?? [];
  const open = trials.filter((t) => (t.min === null || age >= t.min) && (t.max === null || age <= t.max));
  if (trials.length && !open.length) return tiered("excluded", trials[0].reason, trials[0].claim);
  const groups = f?.subgroups ?? [];
  const covers = groups.find((g) => g.bands.some((b) => (b.lo === null || age >= b.lo) && (b.hi === null || age < b.hi)));
  const group = covers ?? groups.find((g) => !g.bands.length) ?? groups[0];
  if (group) return tiered("specific", group.reason, group.claim);
  if (open.length) return tiered("included", open[0].reason, open[0].claim);
  return NOT_STATED;
}

function scoreFacet(key: FacetKey, q: QueryFacets, f: Facets | null, doc: SearchDoc): Omit<FacetScore, "facet"> | null {
  const reasons = f?.reasons ?? {};
  const claims = f?.claims ?? {};
  switch (key) {
    case "area":
      if (!f?.area) return hierarchy(0.6, "not stated");
      return f.area === q.area || f.areas?.includes(q.area!) ? hierarchy(1, "exact") : hierarchy(0, "unrelated", "A different area of medicine");
    case "disease": {
      if (!f?.disease) return hierarchy(0.6, "not stated");
      const diseases = Array.isArray(f.disease) ? f.disease : [f.disease];
      if (diseases.includes(q.disease!)) {
        const narrower = q.disease === "lung" && !q.histology && !q.biomarker && f.histology?.includes("nsclc");
        return narrower ? hierarchy(0.9, "narrower", "Content is about non-small cell lung cancer") : hierarchy(1, "exact");
      }
      if (diseases.includes("solid") && q.area === "oncology") return hierarchy(0.7, "broader", reasons.disease ?? "Covers several cancer types");
      return hierarchy(0, "unrelated");
    }
    case "concepts":
    case "measures":
      return null;
    case "histology": {
      if (!f?.histology) return hierarchy(0.6, "not stated");
      if (f.histology.includes(q.histology!)) return hierarchy(1, "exact");
      if (f.histology.includes("multiple")) return hierarchy(0.7, "broader");
      return hierarchy(0.3, "sibling", "Different lung cancer type");
    }
    case "biomarker": {
      if (!f?.biomarkers) return hierarchy(0.6, "not stated");
      const b = f.biomarkers;
      const want = q.biomarker!;
      const keys = want === "her2" ? ["her2mut", "her2ihc3", "her2"] : [want];
      if (keys.some((k) => b[k] === "excluded")) {
        return { score: 0, tier: "excluded", reason: reasons.biomarker ?? "Excludes this biomarker", claim: claims.biomarker, excluded: true };
      }
      if (keys.some((k) => b[k] === "required")) return { score: 1, tier: "exact", claim: claims.biomarker };
      if (want.startsWith("her2") && b.her2 === "required") return hierarchy(0.7, "broader", "Names HER2 without saying mutation or overexpression");
      const requiresOther = Object.values(b).includes("required");
      if (requiresOther) {
        if (want.startsWith("her2") && (b.her2mut === "required" || b.her2ihc3 === "required")) return hierarchy(0.3, "sibling", "Different HER2 result");
        return hierarchy(0.3, "sibling", reasons.biomarker ?? "Studied a different genetic sub-type");
      }
      return hierarchy(0.7, "broader", reasons.biomarker ?? "Not specific to a genetic sub-type");
    }
    case "drug": {
      const drugs = new Set([doc.drug, ...(doc.drugs ?? [])].filter(Boolean) as string[]);
      if (drugs.size === 0) return hierarchy(0.6, "not stated");
      if (drugs.has(q.drug!)) return hierarchy(1, "exact");
      const family = CLASS_FAMILY[q.drug!];
      if (family && [...drugs].some((d) => CLASS_FAMILY[d] === family)) return hierarchy(0.3, "same class", `Another ${family}`);
      return hierarchy(0, "unrelated");
    }
    case "stage": {
      if (!f?.stage) return hierarchy(0.6, "not stated");
      if (f.stage.includes(q.stage!)) return { score: 1, tier: "specific" };
      return { score: 0, tier: "excluded", excluded: true, reason: reasons.stage ?? (q.stage === "metastatic" ? "Studied early-stage disease only" : "Studied metastatic disease only") };
    }
    case "line": {
      if (!f?.lines) return hierarchy(0.6, "not stated");
      let t: Tier | undefined;
      if (q.line === "after-any") {
        const order: Tier[] = ["specific", "included", "not-stated", "excluded"];
        const vals = (["after-crizotinib", "after-alectinib", "after-lorlatinib"] as LineKey[]).map((k) => f.lines?.[k]).filter(Boolean) as Tier[];
        t = vals.sort((a, b) => order.indexOf(a) - order.indexOf(b))[0];
      } else {
        t = f.lines[q.line as LineKey];
      }
      const r = tierOf(t);
      let reason = reasons[q.line as string] ?? reasons.line;
      if (f.lines["requires-platinum"] && q.line && q.line !== "first-line") {
        return { score: 0, tier: "excluded", excluded: true, reason: reasons.line ?? "Required previous platinum chemotherapy", claim: claims.line };
      }
      if (r.excluded && !reason) reason = "Not studied at this point in treatment";
      return { ...r, reason, claim: claims.line };
    }
    case "sex":
      return scoreSex(q.sex!, f?.sex);
    case "age":
      return scoreAge(q.age!, f?.age);
    case "ancestry": {
      if (!f) return hierarchy(0.6, "not stated");
      if (f.ancestry === "specific") return { score: 1, tier: "specific", reason: reasons.ancestry ?? "Results reported for Asian patients" };
      if (doc.type === "trial" && !doc.has_results) return { score: TIER_SCORE["not-stated"], tier: "not stated", reason: "No enrollment data posted yet" };
      return { score: TIER_SCORE.included, tier: "included", reason: "Asian patients were enrolled; results not reported separately" };
    }
    case "brain": {
      if (!f) return hierarchy(0.6, "not stated");
      const r = tierOf(f.brain);
      return { ...r, reason: reasons.brain ?? (r.excluded ? "Excludes people with active brain metastases" : undefined), claim: claims.brain };
    }
    case "country": {
      if (doc.type !== "trial") return null;
      return doc.us_sites ? { score: 1, tier: "specific", reason: "Has sites in the United States" } : { score: 0.3, tier: "elsewhere", reason: "No sites in the United States" };
    }
  }
}

// confidence scales a facet's weight, for example 0.5 for a profile detail that was inferred rather than recorded.
export type Confidence = Partial<Record<FacetKey, number>>;

export function match(q: QueryFacets, doc: SearchDoc, skip: Set<FacetKey> = new Set(), confidence: Confidence = {}): MatchResult {
  const breakdown: FacetScore[] = [];
  let num = 0;
  let den = 0;
  // An FDA label's age limit is part of the approval, not a population detail, so it is never relaxed (GAP-65).
  const labelAge = doc.type === "fda-approved" && !!doc.facets?.age;
  if (!q.area && q.areas?.length) {
    const inside = doc.facets?.area && (q.areas.includes(doc.facets.area) || doc.facets.areas?.some((a) => q.areas!.includes(a)));
    const s = !doc.facets?.area ? hierarchy(0.6, "not stated") : inside ? hierarchy(1, "exact") : hierarchy(0, "unrelated", "A different area of medicine");
    breakdown.push({ facet: "area", ...s, weight: WEIGHTS.area });
    num += WEIGHTS.area * s.score;
    den += WEIGHTS.area;
  }
  for (const key of Object.keys(WEIGHTS) as FacetKey[]) {
    if (q[key] === undefined || q[key] === false || (skip.has(key) && !(key === "age" && labelAge))) continue;
    const s = scoreFacet(key, q, doc.facets, doc);
    if (!s) continue;
    const w = WEIGHTS[key] * (confidence[key] ?? 1);
    breakdown.push({ facet: key, ...s, weight: w });
    num += w * s.score;
    den += w;
  }
  // A scope's concept facets: the content names the value, names another value of the facet, or does not say.
  if (!skip.has("concepts")) {
    for (const [key, value] of Object.entries(q.concepts ?? {})) {
      const named = doc.facets?.concepts?.[key];
      // A symptom (design 4, 5.4): content that names it fits better; content that does not, or names another symptom,
      // gets reduced partial credit rather than "different", since many results bear on several symptoms. Its weight is
      // below every level.
      const s = isRelatedOnly(key)
        ? named?.includes(value)
          ? { score: 1, tier: "names it", reason: "Names this symptom" }
          : SYMPTOM_NOT_MENTIONED
        : !named
          ? NOT_STATED
          : named.includes(value)
            ? hierarchy(1, "exact")
            : hierarchy(0.3, "different", `About a different ${conceptLabel(key).toLowerCase()}`);
      const w = (CONCEPT_FACETS[key]?.weight ?? 1) * (confidence.concepts ?? 1);
      breakdown.push({ facet: "concepts", ...s, concept: key, weight: w });
      num += w * s.score;
      den += w;
    }
  }
  // A stated measurement against the content's limits: inside, inside only with a weight-related condition, or outside.
  if (!skip.has("measures")) {
    for (const [key, v] of Object.entries(q.measures ?? {})) {
      const r = doc.facets?.measures?.[key];
      const label = conceptLabel(key);
      const shown = `${label} ${v}${CONCEPT_FACETS[key]?.unit ?? ""}`;
      let s: Omit<FacetScore, "facet">;
      if (!r) s = NOT_STATED;
      else {
        const aboveMin = r.min === undefined || (r.min_inclusive ? v >= r.min : v > r.min);
        const belowMax = r.max === undefined || (r.max_inclusive ? v <= r.max : v < r.max);
        if (aboveMin && belowMax) s = tiered("included", r.reason, r.claims[0]);
        else if (r.comorbid_min !== undefined && v >= r.comorbid_min && belowMax)
          s = q.concepts?.comorbidity
            ? tiered("included", `${r.reason}; you named a related condition`, r.claims[0])
            : { score: 0.7, tier: "with a related condition", reason: `${r.reason}. At ${shown}, only with a weight-related condition`, claim: r.claims[0] };
        else s = tiered("excluded", `${r.reason}. ${shown} is outside it`, r.claims[0]);
      }
      const w = (CONCEPT_FACETS[key]?.weight ?? 1) * (confidence.measures ?? 1);
      breakdown.push({ facet: "measures", ...s, concept: key, weight: w });
      num += w * s.score;
      den += w;
    }
  }
  if (den === 0) return { pct: 0, capped: false, breakdown, excludedReasons: [] };
  // A different area (L1) or disease (L2) is not a "closest match"; L1 and L2 are never relaxed.
  if (breakdown.some((b) => (b.facet === "disease" || b.facet === "area") && b.score === 0)) return { pct: 0, capped: false, breakdown, excludedReasons: [], ruledOut: true };
  let pct = Math.round((100 * num) / den);
  const excluded = breakdown.filter((b) => b.excluded);
  const capped = excluded.length > 0 && pct > 40;
  if (excluded.length) pct = Math.min(pct, 40);
  return { pct, capped, breakdown, excludedReasons: excluded.map((e) => e.reason ?? "Not eligible") };
}

// Relaxation order (SRCH-04): population detail, stage, line, biomarker, histology. L1/L2 never relaxed.
export const RELAX_ORDER: FacetKey[][] = [["sex", "age", "ancestry", "brain", "country", "measures"], ["stage"], ["concepts"], ["line"], ["biomarker"], ["histology"]];

export const FACET_LABEL: Record<FacetKey, string> = {
  area: "Area",
  disease: "Disease",
  histology: "Type",
  biomarker: "Sub-type",
  drug: "Treatment",
  stage: "Stage",
  line: "Prior treatment",
  sex: "Sex",
  age: "Age",
  ancestry: "Ancestry",
  brain: "Brain mets",
  country: "Location",
  concepts: "Related details",
  measures: "Measurements",
};
