import type { Vocabulary } from "./prefs";

// Design Section 4: same data, different labels per reader (TAX-02).
const LEVELS: Record<Vocabulary, [string, string, string, string]> = {
  consumer: ["Treatment area", "Disease", "Sub-type", "Treatment"],
  clinical: ["Specialty", "Condition", "Histology / biomarker", "Therapy"],
  research: ["Therapeutic area", "Indication", "Sub-indication", "Therapy (modality)"],
};

const TERMS: Record<string, Record<Vocabulary, string>> = {
  response: { consumer: "Tumor shrinkage", clinical: "ORR", research: "Objective response rate" },
  brain: { consumer: "Brain tumor shrinkage", clinical: "Intracranial ORR", research: "CNS objective response" },
  control: { consumer: "Disease control", clinical: "PFS", research: "Progression-free survival" },
  survival: { consumer: "Survival", clinical: "OS", research: "Overall survival" },
  safety: { consumer: "Serious side effects", clinical: "Serious ARs", research: "Serious adverse reactions" },
  qol: { consumer: "Quality of life", clinical: "PRO / QoL", research: "Health-related QoL" },
  brainMets: { consumer: "Brain metastases", clinical: "CNS metastases", research: "CNS metastases" },
  metastatic: { consumer: "Spread (metastatic)", clinical: "Stage IV / metastatic", research: "Metastatic" },
  line: { consumer: "Prior treatment", clinical: "Line of therapy", research: "Line of therapy" },
  sideEffects: { consumer: "Side effects", clinical: "Adverse reactions", research: "Safety profile" },
  works: { consumer: "How well it works", clinical: "Efficacy", research: "Efficacy endpoints" },
  whoStudied: { consumer: "Who was studied", clinical: "Trial population", research: "Study population" },
  options: { consumer: "Other options", clinical: "Alternatives", research: "Competitive landscape" },
};

export function level(v: Vocabulary, i: 0 | 1 | 2 | 3): string {
  return LEVELS[v][i];
}

export function term(v: Vocabulary, key: keyof typeof TERMS | string): string {
  return TERMS[key]?.[v] ?? key;
}

export const VOCAB_LABEL: Record<Vocabulary, string> = { consumer: "Consumer", clinical: "Clinical", research: "Research" };
