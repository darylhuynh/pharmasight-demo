import type { FacetKey, QueryFacets } from "./match";
import type { LineKey, SearchVocabulary, VocabularyEntry } from "./types";
import { correctTypos, type Correction } from "./spelling";

// Design 5.1 steps 1-5 and 5.6: normalize, recognize terms, classify intent, show editable chips. Cancer types, sub-types
// and treatments come from the vocabulary generated from NCI Thesaurus and RxNorm (vocabulary.json); the patterns here
// cover only phrasing no terminology carries: line of therapy wording, stage, age and sex, ancestry, location, intent, goal.
export type Intent = "learn" | "trials" | "safety" | "compare" | "plan" | "review";

export interface Chip {
  facet: FacetKey;
  // For facet "concepts": which concept facet the chip is for.
  concept?: string;
  label: string;
  detail?: string;
  from?: string;
}

export interface Prompt {
  facet: FacetKey;
  concept?: string;
  question: string;
  options: { label: string; value: QueryFacets[FacetKey] }[];
}

export interface Interpretation {
  facets: QueryFacets;
  // The search as read, after correcting words the vocabulary did not recognize ("caner" to "cancer"), and the corrections.
  text: string;
  corrections: Correction[];
  // Search notices that apply (ids from the vocabulary): "which is best" questions, compounded medicines, children.
  notices: string[];
  intent: Intent;
  chips: Chip[];
  prompts: Prompt[];
  notes: string[];
  // Conditions or areas the search also named that belong to another area ("cholesterol and weight loss"): only one area
  // is searched at a time, and these are offered as their own searches.
  also: { label: string; query: string }[];
  // A word read as a condition that can also be a symptom ("cramps"), offered as a symptom search.
  symptomAlso: { term: string; label: string; query: string }[];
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
  // Words that are both a symptom and something else ("cramps": pain relief, or a symptom of ALS), to the symptom entry.
  dual: Map<string, VocabularyEntry>;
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
  const related = (e: VocabularyEntry) => !!vocab.facets[e.facet]?.related_only;
  // On a tie, the other reading is read first; interpret() decides between it and the symptom (design 4, levels).
  const terms = vocab.entries
    .flatMap((entry) => entry.synonyms.map((s) => ({ re: bounded(termPattern(s)), entry, length: s.length })))
    .sort((a, b) => b.length - a.length || Number(related(a.entry)) - Number(related(b.entry)));
  const others = new Set(vocab.entries.filter((e) => !related(e)).flatMap((e) => e.synonyms));
  const dual = new Map(vocab.entries.filter(related).flatMap((e) => e.synonyms.filter((s) => others.has(s)).map((s) => [s, e] as const)));
  // "Progressed on alectinib" is a line of therapy, for each drug that has a line key (after-<drug>) in the evidence.
  const lineDrugs = vocab.entries
    .filter((e) => e.facet === "drug" && vocab.line_keys.includes(`after-${e.value}`))
    .map((entry) => {
      const alts = [...entry.synonyms].sort((a, b) => b.length - a.length).map(termPattern).join("|");
      return { entry, re: new RegExp(`(?<![a-z0-9])(?:${AFTER_WORDS})\\s+(?:on\\s+|to\\s+|with\\s+)?(?:${alts})(?![a-z0-9])`) };
    });
  const out = { terms, lineDrugs, dual };
  cache.set(vocab, out);
  return out;
}

const entryOf = (vocab: SearchVocabulary, facet: VocabularyEntry["facet"], value?: string) =>
  vocab.entries.find((e) => e.facet === facet && (value === undefined || e.value === value));
const plainName = (e: VocabularyEntry) => e.label.replace(/\s*\(.*\)$/, "");
const lineLabel = (e: VocabularyEntry) => `After ${plainName(e).toLowerCase()}`;
const BUILT_IN = new Set(["area", "disease", "histology", "biomarker", "drug"]);
const scopeOf = (vocab: SearchVocabulary, e?: VocabularyEntry) => vocab.scopes.find((sc) => sc.id === e?.scopes[0]);
const areaEntry = (vocab: SearchVocabulary, area?: string) => vocab.entries.find((e) => e.facet === "area" && e.value === area);
// A disease with types (lung cancer: non-small cell, small cell) reads "any type" until one is chosen.
const diseaseLabel = (vocab: SearchVocabulary, f: QueryFacets) => {
  const d = entryOf(vocab, "disease", f.disease);
  if (!d) return f.disease ?? "";
  return f.histology || !scopeOf(vocab, d)?.facets.includes("histology") ? d.label : `${d.label}, any type`;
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

export function interpret(typed: string, vocab: SearchVocabulary, persona: "caregiver" | "clinician" | "student" = "caregiver", fuzzy = true): Interpretation {
  const { lineDrugs } = compile(vocab);
  const fixed = fuzzy ? correctTypos(typed, vocab, (t) => readConcepts(t, vocab).rest) : { text: typed, corrections: [] };
  const raw = fixed.text;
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

  // Measurements the searcher states ("BMI 32", "A1c 8.1"), named by each measure facet's terms in the vocabulary.
  for (const [key, def] of Object.entries(vocab.facets)) {
    if (def.kind !== "measure" || !def.terms?.length) continue;
    const names = def.terms.map((t) => t.toLowerCase()).sort((a, b) => b.length - a.length).map(termPattern).join("|");
    const m = take(new RegExp(`(?<![a-z0-9])(?:${names})(?![a-z0-9])\\s*(?:of|is|=|:|at|around|about|~)?\\s*(\\d{1,2}(?:\\.\\d+)?)\\s*(?:%|kg/m2|kg/m²)?`));
    const v = m ? parseFloat(m[1]) : NaN;
    if (m && (!def.plausible || (v >= def.plausible[0] && v <= def.plausible[1]))) {
      f.measures = { ...f.measures, [key]: v };
      chips.push({ facet: "measures", concept: key, label: `${def.label} ${m[1]}${def.unit ?? ""}`, from: m[0].trim() });
    }
  }

  const read = readConcepts(text, vocab);
  const found = read.found;
  text = read.rest;
  const relatedOnly = (x: Found) => !!vocab.facets[x.entry.facet]?.related_only;
  // A word that is both a symptom and a condition ("cramps") follows the levels (design 4): with anything else from the
  // hierarchy named ("cramps and cancer"), that decides the search and the word is the symptom, its other reading offered
  // on its own; alone, it is the condition, with the symptom reading offered.
  const dualAlso: Interpretation["also"] = [];
  const symptomAlso: Interpretation["symptomAlso"] = [];
  for (const x of found) {
    const symptom = relatedOnly(x) ? undefined : compile(vocab).dual.get(x.from.toLowerCase());
    if (!symptom) continue;
    if (found.some((y) => y !== x && !relatedOnly(y))) {
      dualAlso.push({ label: x.entry.label, query: x.from });
      x.entry = symptom;
    } else symptomAlso.push({ term: x.from, label: symptom.label, query: symptom.label.toLowerCase() });
  }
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
  const diseaseEntry = disease?.entry ?? (hist ? vocab.entries.find((e) => e.facet === "disease" && e.scopes.includes(hist.entry.scopes[0])) : undefined);
  if (diseaseEntry) {
    f.disease = diseaseEntry.value;
    chips.push({ facet: "disease", label: diseaseLabel(vocab, f), from: disease?.from });
  }
  // A scope's own facets (related condition, medicine type): the first value named for each.
  for (const x of [...found].sort((a, b) => a.at - b.at)) {
    if (BUILT_IN.has(x.entry.facet) || f.concepts?.[x.entry.facet]) continue;
    f.concepts = { ...f.concepts, [x.entry.facet]: x.entry.value };
    chips.push({ facet: "concepts", concept: x.entry.facet, label: x.entry.label, from: x.from });
  }
  // A scope's own facets imply its area ("weight-loss shots for sleep apnea"); drugs do not, since a drug can span areas. A
  // symptom sits below every level: it implies its area only when nothing from the hierarchy is named ("muscle weakness
  // on a statin" stays with statins, "twitching and cancer" with cancer).
  const conceptEntry = (found.find((x) => !BUILT_IN.has(x.entry.facet) && !relatedOnly(x)) ?? (drug || first("area") ? undefined : found.find((x) => relatedOnly(x))))?.entry;
  const measureScope = vocab.scopes.find((sc) => Object.keys(f.measures ?? {}).some((k) => sc.facets.includes(k)));
  const named = scopeOf(vocab, diseaseEntry ?? conceptEntry)?.area;
  // A condition is more specific than an area word: "cancer pain" searches pain relief and offers cancer on its own, and a
  // second condition from another area ("cholesterol and weight loss") is offered on its own too.
  const also: Interpretation["also"] = [...dualAlso];
  let areaHit: Found | undefined = first("area");
  if (areaHit && named && areaHit.entry.value !== named) {
    also.push({ label: areaHit.entry.label, query: areaHit.from });
    areaHit = undefined;
  }
  for (const x of found.filter((x) => x.entry.facet === "disease" && x.entry !== diseaseEntry)) {
    const other = scopeOf(vocab, x.entry)?.area;
    if (other && named && other !== named && !also.some((a) => a.label === x.entry.label)) also.push({ label: x.entry.label, query: x.from });
  }
  const area = areaHit?.entry ?? areaEntry(vocab, named ?? measureScope?.area);
  if (area) {
    f.area = area.value;
    chips.unshift({ facet: "area", label: area.label });
  } else if (drug && drug.entry.scopes.length === 1) {
    // A drug in one scope keeps the search in that scope's area, without adding a chip the user did not type.
    f.area = scopeOf(vocab, drug.entry)?.area;
  } else if (drug) {
    f.areas = [...new Set(drug.entry.scopes.map((sid) => vocab.scopes.find((sc) => sc.id === sid)?.area).filter((a): a is string => !!a))];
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
  const age = take(/\b(?:age|aged)\s*(\d{1,2})\b|\b(\d{1,2})\s*(?:yo|y\/o|years?[- ]old|year old|yr old)\b/);
  if (age) f.age = parseInt(age[1] ?? age[2], 10);
  if (take(/\b(woman|women|female|lady|mother|mom|wife|grandmother)\b/)) f.sex = "female";
  else if (take(/\b(man|men|male|father|dad|husband)\b/)) f.sex = "male";
  if (f.sex) chips.push({ facet: "sex", label: f.sex === "female" ? "Woman" : "Man" });
  if (f.age) {
    const lo = Math.floor(f.age / 10) * 10;
    // A child's exact age decides which labels cover them, so it is shown; adults see a ten-year band.
    chips.push({ facet: "age", label: f.age < 18 ? `Age ${f.age}` : `Age ${lo}-${lo + 9}`, detail: `Exact age ${f.age} kept for eligibility checks` });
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
  return { facets: f, text: raw, corrections: fixed.corrections, intent, chips, prompts: promptsFor(f, vocab), notes, also, symptomAlso, unrecognized, goal, notices: noticesFor(raw, f, vocab) };
}

// A search that names symptoms and nothing from the hierarchy, so the symptoms set its area (design 5.4, SRCH-33): results
// are about the conditions where they can occur, never matched to them.
export function symptomOnly(f: QueryFacets, vocab: SearchVocabulary): boolean {
  const keys = Object.keys(f.concepts ?? {});
  if (f.disease || f.drug || !keys.length || !keys.every((k) => vocab.facets[k]?.related_only)) return false;
  const areas = vocab.entries.filter((e) => f.concepts?.[e.facet] === e.value).flatMap((e) => e.scopes.map((s) => vocab.scopes.find((sc) => sc.id === s)?.area));
  return !!f.area && areas.includes(f.area);
}

// A notice applies when the search is in its scope's area (or names no area) and uses one of its terms, or states an
// age under its limit.
export function noticesFor(raw: string, f: QueryFacets, vocab: SearchVocabulary): string[] {
  const text = ` ${raw.toLowerCase().replace(/[,;()?!.]/g, " ").replace(/\s+/g, " ")} `;
  return (vocab.notices ?? [])
    .filter((n) => n.area == null || !f.area || f.area === n.area)
    .filter((n) => n.terms.some((t) => new RegExp(`(?<![a-z0-9])${termPattern(t.toLowerCase())}(?![a-z0-9])`).test(text)) || (n.under_age !== undefined && f.age !== undefined && f.age < n.under_age && (!!f.area || !!f.disease)))
    .map((n) => n.id);
}

export function chipsFromFacets(f: QueryFacets, vocab: SearchVocabulary): Chip[] {
  const out: Chip[] = [];
  const label = (facet: VocabularyEntry["facet"], value?: string) => (value ? entryOf(vocab, facet, value)?.label ?? value : "");
  if (f.area) out.push({ facet: "area", label: areaEntry(vocab, f.area)?.label ?? f.area });
  if (f.disease) out.push({ facet: "disease", label: diseaseLabel(vocab, f) });
  for (const [key, value] of Object.entries(f.concepts ?? {})) out.push({ facet: "concepts", concept: key, label: label(key, value) });
  for (const [key, value] of Object.entries(f.measures ?? {})) out.push({ facet: "measures", concept: key, label: `${vocab.facets[key]?.label ?? key} ${value}${vocab.facets[key]?.unit ?? ""}` });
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
    out.push({ facet: "age", label: f.age < 18 ? `Age ${f.age}` : `Age ${lo}-${lo + 9}` });
  }
  if (f.ancestry) out.push({ facet: "ancestry", label: "East Asian" });
  if (f.country) out.push({ facet: "country", label: "Sites in the US" });
  return out;
}

// Refinement prompts (SRCH-12), from the vocabulary and the facets of the scope the disease belongs to: its types, its
// top-level sub-types, the narrower sub-types of a broad one (HER2 -> mutation or IHC 3+), the drugs that have a line of
// therapy in the evidence, and the scope's own facets that ask a question (related condition).
export function promptsFor(f: QueryFacets, vocab: SearchVocabulary): Prompt[] {
  const prompts: Prompt[] = [];
  const option = (e: VocabularyEntry) => ({ label: e.short ?? e.label, value: e.value });
  const scope = scopeOf(vocab, f.disease ? entryOf(vocab, "disease", f.disease) : undefined);
  const has = (facet: string) => !!scope?.facets.includes(facet);
  const of = (facet: VocabularyEntry["facet"]) => vocab.entries.filter((e) => e.facet === facet && (!scope || e.scopes.includes(scope.id)));
  if (has("histology") && !f.histology && !f.biomarker) prompts.push({ facet: "histology", question: "Do you know the type?", options: of("histology").map(option) });
  if (has("biomarker") && !f.biomarker) {
    prompts.push({ facet: "biomarker", question: scope?.biomarker_question ?? "Has the tumor been tested for genetic changes?", options: of("biomarker").filter((e) => !e.broader).map(option) });
  }
  for (const key of scope?.facets ?? []) {
    const ask = vocab.facets[key]?.prompt;
    if (ask && !f.concepts?.[key]) prompts.push({ facet: "concepts", concept: key, question: ask, options: of(key).map(option) });
  }
  const narrower = of("biomarker").filter((e) => f.biomarker && e.broader === f.biomarker);
  if (narrower.length) {
    const broad = entryOf(vocab, "biomarker", f.biomarker)!;
    prompts.push({ facet: "biomarker", question: `Which ${broad.short ?? broad.label} result?`, options: narrower.map(option) });
  }
  if (has("stage") && !f.stage) prompts.push({ facet: "stage", question: "Stage?", options: [{ label: "Early (after surgery)", value: "resected" }, { label: "Metastatic", value: "metastatic" }] });
  const short = f.biomarker ? entryOf(vocab, "biomarker", f.biomarker)?.short : undefined;
  const lineDrugs = of("drug").filter((e) => vocab.line_keys.includes(`after-${e.value}`) && short && vocab.drug_classes[e.value]?.startsWith(`${short} `));
  if (lineDrugs.length && f.stage === "metastatic" && !f.line) {
    prompts.push({ facet: "line", question: "Prior treatment?", options: [{ label: "None yet", value: "first-line" }, ...lineDrugs.map((e) => ({ label: lineLabel(e), value: `after-${e.value}` as LineKey }))] });
  }
  return prompts;
}

export interface Coverage {
  // Concepts in the search that the collected scopes do not cover.
  outside: VocabularyEntry[];
  // The search names a disease the collected scopes cover only part of, with nothing narrower: what is covered.
  partial: string | null;
  // What the scope of the searched concepts covers, in a sentence ("non-small cell lung cancer with ALK or HER2 alterations").
  covers: string;
}

// Coverage gating (SRCH-22): which searched concepts fall outside the collected scopes, and which only partly inside.
export function coverageOf(f: QueryFacets, vocab: SearchVocabulary): Coverage {
  const named = [
    ...([["disease", f.disease], ["histology", f.histology], ["biomarker", f.biomarker], ["drug", f.drug]] as const).map(([facet, value]) => (value ? entryOf(vocab, facet, value) : undefined)),
    ...Object.entries(f.concepts ?? {}).map(([facet, value]) => entryOf(vocab, facet, value)),
  ].filter((e): e is VocabularyEntry => !!e);
  const outside = named.filter((e) => e.coverage === "outside");
  const disease = f.disease ? entryOf(vocab, "disease", f.disease) : undefined;
  const scope = scopeOf(vocab, outside[0] ?? disease);
  const covers = scope ? scope.name.charAt(0).toLowerCase() + scope.name.slice(1) : "";
  const narrowed = named.some((e) => e !== disease && e.facet !== "drug" && e.coverage === "covered");
  const partial = !outside.length && disease?.coverage === "partial" && !narrowed ? disease.coverage_note ?? `The evidence collected so far covers ${covers}. Other types are not collected yet.` : null;
  return { outside, partial, covers };
}
