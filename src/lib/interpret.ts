import type { FacetKey, QueryFacets } from "./match";
import type { LineKey, SearchVocabulary, VocabularyEntry } from "./types";

// Design 5.1 steps 1-5 and 5.6: normalize, recognize terms, classify intent, show editable chips. Cancer types, sub-types
// and treatments come from the vocabulary generated from NCI Thesaurus and RxNorm (vocabulary.json); the patterns here
// cover only phrasing no terminology carries: line of therapy wording, stage, age and sex, ancestry, location, intent, goal.
export type Intent = "learn" | "trials" | "safety" | "compare" | "plan" | "review";

export interface Chip {
  facet: FacetKey;
  label: string;
  detail?: string;
  from?: string;
}

export interface Prompt {
  facet: FacetKey;
  question: string;
  options: { label: string; value: QueryFacets[FacetKey] }[];
}

export interface Interpretation {
  facets: QueryFacets;
  intent: Intent;
  chips: Chip[];
  prompts: Prompt[];
  notes: string[];
  unrecognized: string[];
  goal?: "feel_better" | "live_longer" | "shrink" | "control" | "cure";
}

interface Term {
  re: RegExp;
  entry: VocabularyEntry;
  length: number;
}

interface Compiled {
  terms: Term[];
  lineDrugs: { entry: VocabularyEntry; re: RegExp }[];
}

const AFTER_WORDS = "progress(?:ed|ion|ing)?|failed|failure|after|post|resistant to|resistance to|stopped working on|grew on|relapsed on|refractory to";

// A synonym as a pattern: spaces match spaces or hyphens, hyphens are optional ("t-dxd", "tdxd"), whole words only.
export function termPattern(term: string): string {
  return term
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/-/g, "[\\s-]*")
    .replace(/ /g, "[\\s-]+");
}

// A trailing "s" is allowed so plurals match ("HER2 mutations"), as in the pipeline's term_regex.
export const bounded = (alts: string) => new RegExp(`(?<![a-z0-9])(?:${alts})s?(?![a-z0-9])`);

const cache = new WeakMap<SearchVocabulary, Compiled>();

function compile(vocab: SearchVocabulary): Compiled {
  const hit = cache.get(vocab);
  if (hit) return hit;
  const terms = vocab.entries
    .flatMap((entry) => entry.synonyms.map((s) => ({ re: bounded(termPattern(s)), entry, length: s.length })))
    .sort((a, b) => b.length - a.length);
  // "Progressed on alectinib" is a line of therapy, for each drug that has a line key (after-<drug>) in the evidence.
  const lineDrugs = vocab.entries
    .filter((e) => e.facet === "drug" && vocab.line_keys.includes(`after-${e.value}`))
    .map((entry) => {
      const alts = [...entry.synonyms].sort((a, b) => b.length - a.length).map(termPattern).join("|");
      return { entry, re: new RegExp(`(?<![a-z0-9])(?:${AFTER_WORDS})\\s+(?:on\\s+|to\\s+|with\\s+)?(?:${alts})(?![a-z0-9])`) };
    });
  const out = { terms, lineDrugs };
  cache.set(vocab, out);
  return out;
}

const entryOf = (vocab: SearchVocabulary, facet: VocabularyEntry["facet"], value?: string) =>
  vocab.entries.find((e) => e.facet === facet && (value === undefined || e.value === value));
const plainName = (e: VocabularyEntry) => e.label.replace(/\s*\(.*\)$/, "");
const lineLabel = (e: VocabularyEntry) => `After ${plainName(e).toLowerCase()}`;
const diseaseLabel = (vocab: SearchVocabulary, f: QueryFacets) => {
  const d = entryOf(vocab, "disease", f.disease);
  return d ? (f.histology ? d.label : `${d.label}, any type`) : f.disease ?? "";
};

export interface Found {
  entry: VocabularyEntry;
  from: string;
  at: number;
}

// Vocabulary terms in text, longest first; each matched span is blanked so "non-small cell" is never also "small cell".
export function readConcepts(text: string, vocab: SearchVocabulary): { found: Found[]; rest: string } {
  const found: Found[] = [];
  let rest = text;
  for (const t of compile(vocab).terms) {
    for (let m = t.re.exec(rest); m; m = t.re.exec(rest)) {
      found.push({ entry: t.entry, from: m[0].trim(), at: m.index });
      rest = `${rest.slice(0, m.index)}${" ".repeat(m[0].length)}${rest.slice(m.index + m[0].length)}`;
    }
  }
  return { found, rest };
}

export function interpret(raw: string, vocab: SearchVocabulary, persona: "caregiver" | "clinician" | "student" = "caregiver"): Interpretation {
  const { lineDrugs } = compile(vocab);
  let text = ` ${raw.toLowerCase().replace(/[,;()]/g, " ").replace(/\s+/g, " ")} `;
  const f: QueryFacets = {};
  const chips: Chip[] = [];
  const notes: string[] = [];
  let intent: Intent = "learn";
  let goal: Interpretation["goal"];

  const take = (re: RegExp) => {
    const m = re.exec(text);
    if (m) text = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`;
    return m;
  };

  // Line of therapy first, so "progressed on alectinib" is not read as "alectinib is the treatment of interest".
  for (const { entry, re } of lineDrugs) {
    const m = take(re);
    if (m) {
      f.line = `after-${entry.value}` as LineKey;
      chips.push({ facet: "line", label: lineLabel(entry), from: m[0].trim() });
      break;
    }
  }
  if (!f.line) {
    if (take(/\b(first[- ]line|newly diagnosed|untreated|treatment[- ]na[iï]ve|first treatment|just diagnosed)\b/)) {
      f.line = "first-line";
      chips.push({ facet: "line", label: "First treatment" });
    } else if (take(/\b(previously treated|second[- ]line|third[- ]line|progressed|progression|relapsed|stopped working|resistance)\b/)) {
      f.line = "after-any";
      chips.push({ facet: "line", label: "After earlier treatment" });
    }
  }

  const read = readConcepts(text, vocab);
  const found = read.found;
  text = read.rest;
  const first = (facet: VocabularyEntry["facet"]) => found.filter((x) => x.entry.facet === facet).sort((a, b) => a.at - b.at)[0];

  const brain = take(/\b(brain (?:mets|metastases|metastasis|tumou?rs?|spread)|cns (?:mets|metastases|disease)?|intracranial|leptomeningeal|brain)\b/);
  if (brain) {
    f.brain = true;
    chips.push({ facet: "brain", label: "Brain metastases", from: brain[0].trim() });
  }

  const drug = first("drug");
  if (drug) {
    f.drug = drug.entry.value;
    chips.push({ facet: "drug", label: drug.entry.label, from: drug.from });
  }
  // One sub-type per search; the vocabulary lists the specific ones before the broader ones.
  const bio = vocab.entries.filter((e) => e.facet === "biomarker").map((e) => found.find((x) => x.entry === e)).find(Boolean);
  if (bio) {
    f.biomarker = bio.entry.value;
    chips.push({ facet: "biomarker", label: bio.entry.label, from: bio.from });
  }
  const hist = first("histology");
  if (hist) {
    f.histology = hist.entry.value;
    chips.push({ facet: "histology", label: hist.entry.label, from: hist.from });
  }
  const disease = first("disease");
  if (disease || hist) {
    f.disease = (disease?.entry ?? entryOf(vocab, "disease"))!.value as QueryFacets["disease"];
    chips.push({ facet: "disease", label: diseaseLabel(vocab, f), from: disease?.from });
  }
  if (first("area") || f.disease) {
    f.area = true;
    chips.unshift({ facet: "area", label: entryOf(vocab, "area")?.label ?? "Oncology" });
  }

  const stage = take(/\b(stage (?:iv|4)|metastatic|advanced|spread|widespread|mets)\b/);
  if (stage) take(/\bstage (?:iv|4)\b/);
  if (stage || f.brain) {
    f.stage = "metastatic";
    chips.push({ facet: "stage", label: "Metastatic (stage IV)", from: stage?.[0].trim() });
  } else if (take(/\b(early[- ]stage|stage (?:i{1,3}|[123])[ab]?|resect\w*|after surgery|adjuvant|curative)\b/)) {
    f.stage = "resected";
    chips.push({ facet: "stage", label: "Early stage (after surgery)" });
  }

  const ageSex = take(/\b(\d{2})\s?(f|m)\b/);
  if (ageSex) {
    f.age = parseInt(ageSex[1], 10);
    f.sex = ageSex[2] === "f" ? "female" : "male";
  }
  const age = take(/\b(?:age|aged)\s*(\d{2})\b|\b(\d{2})\s*(?:yo|y\/o|years?[- ]old|year old)\b/);
  if (age) f.age = parseInt(age[1] ?? age[2], 10);
  if (take(/\b(woman|women|female|lady|mother|mom|wife|grandmother)\b/)) f.sex = "female";
  else if (take(/\b(man|men|male|father|dad|husband)\b/)) f.sex = "male";
  if (f.sex) chips.push({ facet: "sex", label: f.sex === "female" ? "Woman" : "Man" });
  if (f.age) {
    const lo = Math.floor(f.age / 10) * 10;
    chips.push({ facet: "age", label: `Age ${lo}-${lo + 9}`, detail: `Exact age ${f.age} kept for eligibility checks` });
  }

  const anc = take(/\b(chinese|asian|east asian|japanese|korean|taiwanese|vietnamese|filipino|thai)\b/);
  if (anc) {
    f.ancestry = "east-asian";
    chips.push({ facet: "ancestry", label: "East Asian", from: anc[0], detail: `"${anc[0]}" mapped to East Asian ancestry: trials report race and region, not nationality` });
  }
  if (take(/\b(us|usa|united states|america|american)\b/)) {
    f.country = "US";
    chips.push({ facet: "country", label: "Sites in the US" });
  }

  if (take(/\b(trials?|studies|study|recruiting|enroll\w*|clinical trial)\b/)) intent = "trials";
  else if (take(/\b(side effects?|safety|toxicit\w*|adverse)\b/)) intent = "safety";
  else if (take(/\b(compare|comparison|vs\.?|versus|better than)\b/)) intent = "compare";
  else if (persona === "clinician" && (f.line || f.biomarker)) intent = "plan";
  if (take(/\b(quality of life|qol|feel better|comfort)\b/)) goal = "feel_better";
  if (take(/\b(survival|live longer|life expectancy)\b/)) goal = "live_longer";
  text = text.replace(/\b(drugs?|treatments?|therapy|therapies|options?|medications?|for|with|and|the|a|an|of|in|on|my|what|are|is|how|well|does|work|works|to|patient|after|who|has|had|years?|old)\b/g, " ");

  const unrecognized = text.split(" ").filter((w) => w.length > 2 && /[a-z]/.test(w));

  // Never infer a sub-type from demographics (SRCH-16).
  if (f.disease && !f.biomarker && f.ancestry) notes.push("Some genetic sub-types are more common in some populations, but we did not assume one from ancestry. Add a test result to narrow the results.");
  return { facets: f, intent, chips, prompts: promptsFor(f, vocab), notes, unrecognized, goal };
}

export function chipsFromFacets(f: QueryFacets, vocab: SearchVocabulary): Chip[] {
  const out: Chip[] = [];
  const label = (facet: VocabularyEntry["facet"], value?: string) => (value ? entryOf(vocab, facet, value)?.label ?? value : "");
  if (f.area) out.push({ facet: "area", label: entryOf(vocab, "area")?.label ?? "Oncology" });
  if (f.disease) out.push({ facet: "disease", label: diseaseLabel(vocab, f) });
  if (f.histology) out.push({ facet: "histology", label: label("histology", f.histology) });
  if (f.biomarker) out.push({ facet: "biomarker", label: label("biomarker", f.biomarker) });
  if (f.drug) out.push({ facet: "drug", label: label("drug", f.drug) });
  if (f.stage) out.push({ facet: "stage", label: f.stage === "metastatic" ? "Metastatic (stage IV)" : "Early stage (after surgery)" });
  if (f.line) {
    const after = f.line.startsWith("after-") ? entryOf(vocab, "drug", f.line.slice("after-".length)) : undefined;
    out.push({ facet: "line", label: f.line === "first-line" ? "First treatment" : after ? lineLabel(after) : "After earlier treatment" });
  }
  if (f.brain) out.push({ facet: "brain", label: "Brain metastases" });
  if (f.sex) out.push({ facet: "sex", label: f.sex === "female" ? "Woman" : "Man" });
  if (f.age) {
    const lo = Math.floor(f.age / 10) * 10;
    out.push({ facet: "age", label: `Age ${lo}-${lo + 9}` });
  }
  if (f.ancestry) out.push({ facet: "ancestry", label: "East Asian" });
  if (f.country) out.push({ facet: "country", label: "Sites in the US" });
  return out;
}

// Refinement prompts (SRCH-12), from the vocabulary: its cancer types, its top-level sub-types, the narrower sub-types
// of a broad one (HER2 -> mutation or IHC 3+), and the drugs that have a line of therapy in the evidence.
export function promptsFor(f: QueryFacets, vocab: SearchVocabulary): Prompt[] {
  const prompts: Prompt[] = [];
  const option = (e: VocabularyEntry) => ({ label: e.short ?? e.label, value: e.value });
  const of = (facet: VocabularyEntry["facet"]) => vocab.entries.filter((e) => e.facet === facet);
  if (f.disease && !f.histology && !f.biomarker) prompts.push({ facet: "histology", question: "Do you know the type?", options: of("histology").map(option) });
  if (f.disease && !f.biomarker) {
    prompts.push({ facet: "biomarker", question: "Has the tumor been tested for genetic changes?", options: of("biomarker").filter((e) => !e.broader).map(option) });
  }
  const narrower = of("biomarker").filter((e) => f.biomarker && e.broader === f.biomarker);
  if (narrower.length) {
    const broad = entryOf(vocab, "biomarker", f.biomarker)!;
    prompts.push({ facet: "biomarker", question: `Which ${broad.short ?? broad.label} result?`, options: narrower.map(option) });
  }
  if (f.disease && !f.stage) prompts.push({ facet: "stage", question: "Stage?", options: [{ label: "Early (after surgery)", value: "resected" }, { label: "Metastatic", value: "metastatic" }] });
  const short = f.biomarker ? entryOf(vocab, "biomarker", f.biomarker)?.short : undefined;
  const lineDrugs = of("drug").filter((e) => vocab.line_keys.includes(`after-${e.value}`) && short && vocab.drug_classes[e.value]?.startsWith(`${short} `));
  if (lineDrugs.length && f.stage === "metastatic" && !f.line) {
    prompts.push({ facet: "line", question: "Prior treatment?", options: [{ label: "None yet", value: "first-line" }, ...lineDrugs.map((e) => ({ label: lineLabel(e), value: `after-${e.value}` as LineKey }))] });
  }
  return prompts;
}

export interface Coverage {
  // Concepts in the search that the collected scope does not cover.
  outside: VocabularyEntry[];
  // The search names a broad disease of which the scope is one part, with no narrower concept.
  partial: boolean;
  scope: string;
}

// Coverage gating (SRCH-22): which searched concepts fall outside the collected scope.
export function coverageOf(f: QueryFacets, vocab: SearchVocabulary): Coverage {
  const named = ([["disease", f.disease], ["histology", f.histology], ["biomarker", f.biomarker], ["drug", f.drug]] as const)
    .map(([facet, value]) => (value ? entryOf(vocab, facet, value) : undefined))
    .filter((e): e is VocabularyEntry => !!e);
  const outside = named.filter((e) => e.coverage === "outside");
  const narrowed = named.some((e) => (e.facet === "histology" || e.facet === "biomarker") && e.coverage === "covered");
  return { outside, partial: !outside.length && !!f.disease && !narrowed, scope: vocab.scope_name };
}
