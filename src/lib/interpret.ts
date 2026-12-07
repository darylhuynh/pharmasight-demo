import type { FacetKey, QueryFacets } from "./match";
import type { LineKey } from "./types";

// Design 5.1 steps 1-5: normalize, recognize terms, classify intent, show editable chips.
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

const DRUGS: [RegExp, string, string][] = [
  [/\b(alectinib|alecensa)\b/, "alectinib", "Alectinib (Alecensa)"],
  [/\b(lorlatinib|lorbrena)\b/, "lorlatinib", "Lorlatinib (Lorbrena)"],
  [/\b(trastuzumab deruxtecan|enhertu|t-?dxd|ds-?8201a?)\b/, "trastuzumab-deruxtecan", "Trastuzumab deruxtecan (Enhertu)"],
  [/\b(brigatinib|alunbrig)\b/, "brigatinib", "Brigatinib (Alunbrig)"],
  [/\b(crizotinib|xalkori)\b/, "crizotinib", "Crizotinib (Xalkori)"],
  [/\b(neladalkib|nvl-?655)\b/, "neladalkib", "Neladalkib (NVL-655)"],
  [/\b(chemo|chemotherapy|pemetrexed|carboplatin|cisplatin|platinum)\b/, "chemo", "Platinum-pemetrexed chemotherapy"],
  [/\b(palliative|hospice|comfort care|supportive care)\b/, "palliative", "Palliative care"],
  [/\b(radiosurgery|srs|gamma knife|whole[- ]brain|radiation)\b/, "brain-radiation", "Brain radiation"],
];

const LINE_DRUGS: Record<string, [LineKey, string]> = {
  alectinib: ["after-alectinib", "After alectinib"],
  alecensa: ["after-alectinib", "After alectinib"],
  lorlatinib: ["after-lorlatinib", "After lorlatinib"],
  lorbrena: ["after-lorlatinib", "After lorlatinib"],
  crizotinib: ["after-crizotinib", "After crizotinib"],
  xalkori: ["after-crizotinib", "After crizotinib"],
};

const AFTER = /\b(progress(?:ed|ion|ing)?|failed|failure|after|post|resistant to|resistance to|stopped working on|grew on|relapsed on|refractory to)\s+(?:on\s+|to\s+|with\s+)?(alectinib|alecensa|lorlatinib|lorbrena|crizotinib|xalkori)\b/;

export function interpret(raw: string, persona: "caregiver" | "clinician" | "student" = "caregiver"): Interpretation {
  let text = ` ${raw.toLowerCase().replace(/[,;]/g, " ").replace(/\s+/g, " ")} `;
  const f: QueryFacets = {};
  const chips: Chip[] = [];
  const notes: string[] = [];
  let intent: Intent = "learn";
  let goal: Interpretation["goal"];

  const take = (re: RegExp) => {
    const m = text.match(re);
    if (m) text = text.replace(m[0], " ");
    return m;
  };

  // Line of therapy first, so "progressed on alectinib" is not read as "alectinib is the treatment of interest".
  const after = take(AFTER);
  if (after) {
    const [line, label] = LINE_DRUGS[after[2]];
    f.line = line;
    chips.push({ facet: "line", label, from: after[0].trim() });
  } else if (take(/\b(first[- ]line|newly diagnosed|untreated|treatment[- ]na[iï]ve|first treatment|just diagnosed)\b/)) {
    f.line = "first-line";
    chips.push({ facet: "line", label: "First treatment" });
  } else if (take(/\b(previously treated|second[- ]line|third[- ]line|progressed|progression|relapsed|stopped working|resistance)\b/)) {
    f.line = "after-any";
    chips.push({ facet: "line", label: "After earlier treatment" });
  }

  const brain = take(/\b(brain (?:mets|metastases|metastasis|tumou?rs?|spread)|cns (?:mets|metastases|disease)?|intracranial|leptomeningeal|brain)\b/);
  if (brain) {
    f.brain = true;
    chips.push({ facet: "brain", label: "Brain metastases", from: brain[0].trim() });
  }

  for (const [re, id, label] of DRUGS) {
    const m = take(re);
    if (m && !f.drug) {
      f.drug = id;
      chips.push({ facet: "drug", label, from: m[0].trim() });
    }
  }

  const alk = take(/\b(alk\+|alk[- ]?positive|alk[- ]rearranged|alk fusion|eml4-alk|alk)(?=\s|$)/);
  if (alk) {
    f.biomarker = "alk";
    chips.push({ facet: "biomarker", label: "ALK-positive", from: alk[0].trim() });
  } else if (take(/\b(her2|erbb2)[- ]?(mutant|mutation|mutated|mut)\b|\berbb2\b/)) {
    f.biomarker = "her2mut";
    chips.push({ facet: "biomarker", label: "HER2-mutant" });
  } else if (take(/\bher2[- ]?(positive|\+|ihc ?3\+?|3\+|overexpress\w*)/)) {
    f.biomarker = "her2ihc3";
    chips.push({ facet: "biomarker", label: "HER2-positive (IHC 3+)" });
  } else if (take(/\bher2\b/)) {
    f.biomarker = "her2";
    chips.push({ facet: "biomarker", label: "HER2 (any)" });
  } else if (take(/\begfr\b/)) {
    f.biomarker = "egfr";
    chips.push({ facet: "biomarker", label: "EGFR-mutant" });
  }

  if (take(/\b(nsclc|non[- ]small[- ]cell(?: lung)?(?: cancer)?|non[- ]small cell|adenocarcinoma)\b/)) {
    f.histology = "nsclc";
    f.disease = "lung";
    chips.push({ facet: "histology", label: "Non-small cell (NSCLC)" });
  } else if (take(/\b(sclc|small[- ]cell(?: lung)?(?: cancer)?)\b/)) {
    f.histology = "sclc";
    f.disease = "lung";
    chips.push({ facet: "histology", label: "Small cell (SCLC)" });
  }
  if (take(/\blung(?: cancer)?\b/) || f.histology) {
    f.disease = "lung";
    if (!chips.some((c) => c.facet === "disease")) {
      chips.push({ facet: "disease", label: f.histology ? "Lung cancer" : "Lung cancer, any type" });
    }
  }
  if (take(/\b(oncology|cancer|tumou?r|carcinoma)\b/) || f.disease) {
    f.area = true;
    chips.unshift({ facet: "area", label: "Oncology" });
  }

  const stage = take(/\b(stage (?:iv|4)|metastatic|advanced|spread|widespread|mets)\b/);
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

  // Refinement prompts (SRCH-12). Never infer a sub-type from demographics (SRCH-16).
  const prompts: Prompt[] = [];
  if (f.disease === "lung" && !f.histology && !f.biomarker) {
    prompts.push({ facet: "histology", question: "Do you know the type?", options: [{ label: "Non-small cell", value: "nsclc" }, { label: "Small cell", value: "sclc" }] });
  }
  if ((f.histology === "nsclc" || f.disease === "lung") && !f.biomarker) {
    prompts.push({ facet: "biomarker", question: "Has the tumor been tested for genetic changes?", options: [{ label: "ALK", value: "alk" }, { label: "EGFR", value: "egfr" }, { label: "HER2 mutation", value: "her2mut" }] });
    if (f.ancestry) notes.push("Some genetic sub-types are more common in some populations, but we did not assume one from ancestry. Add a test result to narrow the results.");
  }
  if (f.biomarker === "her2") {
    prompts.push({ facet: "biomarker", question: "Which HER2 result?", options: [{ label: "HER2 mutation", value: "her2mut" }, { label: "HER2 IHC 3+", value: "her2ihc3" }] });
  }
  if (f.disease && !f.stage) {
    prompts.push({ facet: "stage", question: "Stage?", options: [{ label: "Early (after surgery)", value: "resected" }, { label: "Metastatic", value: "metastatic" }] });
  }
  if (f.biomarker === "alk" && f.stage === "metastatic" && !f.line) {
    prompts.push({ facet: "line", question: "Prior treatment?", options: [{ label: "None yet", value: "first-line" }, { label: "After alectinib", value: "after-alectinib" }, { label: "After lorlatinib", value: "after-lorlatinib" }] });
  }

  return { facets: f, intent, chips, prompts, notes, unrecognized, goal };
}

export function chipsFromFacets(f: QueryFacets): Chip[] {
  const out: Chip[] = [];
  if (f.area) out.push({ facet: "area", label: "Oncology" });
  if (f.disease) out.push({ facet: "disease", label: f.histology ? "Lung cancer" : "Lung cancer, any type" });
  if (f.histology) out.push({ facet: "histology", label: f.histology === "nsclc" ? "Non-small cell (NSCLC)" : "Small cell (SCLC)" });
  const bio: Record<string, string> = { alk: "ALK-positive", her2mut: "HER2-mutant", her2ihc3: "HER2-positive (IHC 3+)", her2: "HER2 (any)", egfr: "EGFR-mutant" };
  if (f.biomarker) out.push({ facet: "biomarker", label: bio[f.biomarker] });
  if (f.drug) out.push({ facet: "drug", label: DRUGS.find((d) => d[1] === f.drug)?.[2] ?? f.drug });
  if (f.stage) out.push({ facet: "stage", label: f.stage === "metastatic" ? "Metastatic (stage IV)" : "Early stage (after surgery)" });
  const line: Record<string, string> = { "first-line": "First treatment", "after-alectinib": "After alectinib", "after-lorlatinib": "After lorlatinib", "after-crizotinib": "After crizotinib", "after-any": "After earlier treatment" };
  if (f.line) out.push({ facet: "line", label: line[f.line] });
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

export function promptsFor(f: QueryFacets): Prompt[] {
  const prompts: Prompt[] = [];
  if (f.disease === "lung" && !f.histology && !f.biomarker) prompts.push({ facet: "histology", question: "Do you know the type?", options: [{ label: "Non-small cell", value: "nsclc" }, { label: "Small cell", value: "sclc" }] });
  if (f.disease === "lung" && !f.biomarker) prompts.push({ facet: "biomarker", question: "Has the tumor been tested for genetic changes?", options: [{ label: "ALK", value: "alk" }, { label: "EGFR", value: "egfr" }, { label: "HER2 mutation", value: "her2mut" }] });
  if (f.disease && !f.stage) prompts.push({ facet: "stage", question: "Stage?", options: [{ label: "Early (after surgery)", value: "resected" }, { label: "Metastatic", value: "metastatic" }] });
  if (f.biomarker === "alk" && f.stage === "metastatic" && !f.line) prompts.push({ facet: "line", question: "Prior treatment?", options: [{ label: "None yet", value: "first-line" }, { label: "After alectinib", value: "after-alectinib" }, { label: "After lorlatinib", value: "after-lorlatinib" }] });
  return prompts;
}

// Facets for searching "for Mom" (VLT-12): only minimal, de-identified facets leave the vault.
export function patientFacets(dp: string, birthYear: number): QueryFacets {
  const year = dp === "DP1" ? 2018 : dp === "DP2" ? 2024 : 2025;
  const base: QueryFacets = { area: true, disease: "lung", histology: "nsclc", biomarker: "alk", stage: "metastatic", sex: "female", age: year - birthYear, ancestry: "east-asian", country: "US" };
  if (dp === "DP1") return { ...base, line: "first-line" };
  if (dp === "DP2") return { ...base, line: "after-alectinib" };
  return { ...base, line: "after-lorlatinib", brain: true };
}
