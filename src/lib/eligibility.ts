import { field, fieldName, isPositive, type PatientRecord } from "./patients";

export type EligResult = "meets" | "does not meet" | "unknown";
type Rule = (p: PatientRecord, dp: string) => [EligResult, string];

const status = (p: PatientRecord, key: string) => field(p, key)?.status ?? "not recorded";
const text = (p: PatientRecord, key: string) => String(field(p, key)?.result ?? field(p, key)?.value ?? "");
const recorded = (p: PatientRecord, key: string) => !["not recorded", "inferred"].includes(status(p, key)) && !/not tested/i.test(text(p, key));
const isPos = isPositive;
const isNeg = (p: PatientRecord, key: string) => recorded(p, key) && /negative|not detected|^no\b|none/i.test(text(p, key));
const ecog = (p: PatientRecord) => (recorded(p, "ecog") ? parseInt(text(p, "ecog").replace(/\D/g, ""), 10) : NaN);
const before = (p: PatientRecord, dp: string) => p.oncology.treatments.slice(0, Math.max(0, parseInt(dp.replace("DP", ""), 10) - 1));
const hadDrug = (p: PatientRecord, dp: string, re: RegExp) => before(p, dp).some((t) => re.test(t.drug + " " + t.display));

const brainAt = (p: PatientRecord, dp: string): "yes" | "no" | "unknown" => {
  const n = parseInt(dp.replace("DP", ""), 10) || 1;
  const applies = (tp?: string) => {
    const m = /progression (\d)/i.exec(tp ?? "");
    return !m || parseInt(m[1], 10) <= n - 1;
  };
  const sites = p.oncology.metastatic_sites.filter((s) => /brain/i.test(fieldName(s)) && s.status !== "not recorded" && applies(s.timepoint));
  if (sites.some((s) => /^yes/i.test(String(s.value ?? "")))) return "yes";
  if (sites.some((s) => /^no/i.test(String(s.value ?? "")))) return "no";
  return "unknown";
};

const brainStable = (what: string): Rule => (p, dp) => {
  const b = brainAt(p, dp);
  if (b === "yes") return ["unknown", `Brain metastases present; whether they were ${what} is not recorded`];
  if (b === "no") return ["meets", "No brain metastases recorded"];
  return ["unknown", "Brain metastases not recorded at this point"];
};

const ecogRule: Rule = (p) => {
  const e = ecog(p);
  if (Number.isNaN(e)) return ["unknown", "Performance status (ECOG) not recorded"];
  return e <= 1 ? ["meets", `ECOG ${e}`] : ["does not meet", `ECOG ${e}`];
};

const RULES: Record<string, Rule> = {
  "elig-dl02-elig-alk-excluded": (p) =>
    isPos(p, "alk") ? ["does not meet", `ALK-positive${status(p, "alk") === "inferred" ? " (inferred from ALK inhibitor treatment)" : ""}`] : isNeg(p, "alk") ? ["meets", "ALK-negative"] : ["unknown", "ALK result not recorded"],
  "elig-dl02-elig-her2mut": (p) => (isPos(p, "her2_mutation") ? ["meets", "HER2 mutation recorded"] : isNeg(p, "her2_mutation") ? ["does not meet", "No HER2 mutation"] : ["unknown", "HER2 mutation test not recorded"]),
  "elig-dl02-elig-platinum": (p, dp) => (hadDrug(p, dp, /platin|chemo/i) ? ["meets", "Platinum chemotherapy in treatment history"] : ["does not meet", "No platinum chemotherapy in treatment history"]),
  "elig-dl02-elig-ecog": ecogRule,
  "elig-dl01-elig-ecog": ecogRule,
  "elig-alkpp-elig-ecog": ecogRule,
  "elig-dl02-elig-lvef": (p) => {
    if (!recorded(p, "lvef")) return ["unknown", "Heart function (LVEF) not recorded"];
    const v = parseInt(text(p, "lvef").replace(/\D/g, ""), 10);
    return v >= 50 ? ["meets", `LVEF ${v}%`] : ["does not meet", `LVEF ${v}%`];
  },
  "elig-dpt02-elig-ihc3": (p) => (/3\+/.test(text(p, "her2_ihc")) && recorded(p, "her2_ihc") ? ["meets", "HER2 IHC 3+"] : recorded(p, "her2_ihc") ? ["does not meet", `HER2 IHC ${text(p, "her2_ihc")}`] : ["unknown", "HER2 IHC result not recorded"]),
  "elig-dpt02-elig-ild": (p) => (!recorded(p, "ild_history") ? ["unknown", "Lung disease history not recorded"] : /yes/i.test(text(p, "ild_history")) ? ["does not meet", "History of ILD/pneumonitis"] : ["meets", "No ILD history"]),
  "elig-alkove1-elig-alk": (p) => (isPos(p, "alk") ? ["meets", "ALK-positive"] : ["unknown", "ALK result not recorded"]),
  "elig-alkove1-elig-other-driver": (p) => (isPos(p, "her2_mutation") ? ["does not meet", "HER2 mutation recorded"] : recorded(p, "her2_mutation") && recorded(p, "other_drivers") ? ["meets", "No other driver recorded"] : ["unknown", "Other driver tests (including HER2) not recorded"]),
  "elig-alkpp-elig-lorla": (p, dp) => (hadDrug(p, dp, /lorlatinib/i) ? ["meets", "Cancer progressed on lorlatinib"] : ["does not meet", "Lorlatinib not yet given"]),
  "elig-alkpp-elig-no-cns-prog": (p, dp) => {
    const b = brainAt(p, dp);
    if (b === "yes") return ["does not meet", hadDrug(p, dp, /lorlatinib/i) ? "Cancer spread to the brain while on lorlatinib" : "Brain metastases recorded"];
    return b === "no" ? ["meets", "No brain metastases recorded"] : ["unknown", "Brain status not recorded"];
  },
  "elig-alkaline-elig-2g": (p, dp) => {
    const last = before(p, dp).slice(-1)[0];
    if (!last) return ["does not meet", "No earlier ALK pill"];
    return /alectinib|brigatinib|ceritinib/i.test(last.drug) ? ["meets", `${last.display} was the latest treatment`] : ["does not meet", `${last.display} was the latest treatment`];
  },
  "elig-lorla-combo-elig": (p, dp) => (hadDrug(p, dp, /alectinib|lorlatinib|brigatinib|crizotinib|ceritinib/i) ? ["meets", "Cancer progressed on an ALK inhibitor"] : ["does not meet", "No earlier ALK inhibitor"]),
  "elig-lorla-ram-elig": (p, dp) => (hadDrug(p, dp, /alectinib|brigatinib|ceritinib/i) ? ["meets", "Cancer progressed on a 2nd-generation ALK pill"] : ["does not meet", "No 2nd-generation ALK pill"]),
  "elig-lorla-ram-elig-brain": brainStable("stable"),
  "elig-lorla-ram-elig-kps": (p) => (Number.isNaN(ecog(p)) ? ["unknown", "Performance status not recorded"] : ecog(p) <= 1 ? ["meets", `ECOG ${ecog(p)}`] : ["does not meet", `ECOG ${ecog(p)}`]),
  "elig-beyond-elig-line": (p) => (p.oncology.treatments[0]?.drug === "alectinib" ? ["meets", "First-line alectinib stopped working"] : ["does not meet", "First treatment was not alectinib"]),
  "elig-beyond-elig": brainStable("treated or active"),
};

export function evaluate(claimId: string, p: PatientRecord, dp: string, fallback: { result: string; why: string }): { result: EligResult; why: string } {
  const rule = RULES[claimId];
  if (!rule) return fallback as { result: EligResult; why: string };
  const [result, why] = rule(p, dp);
  return { result, why };
}
