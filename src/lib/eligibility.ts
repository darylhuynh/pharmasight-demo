import { field, fieldName, isPositive, type PatientRecord } from "./patients";
import type { Claim, EligibilityTest } from "./types";

export type EligResult = "meets" | "does not meet" | "unknown";

// Trial entry criteria are checked with the structured test on each criterion claim (design 12.8), the same way the
// pipeline does (poc/pipeline/reviews.py): an attribute from the record, an operator, and a value. A criterion without a
// test is not evaluated. Drug classes come from the curated data, never from drug names.
export interface EligContext {
  claims: Record<string, Claim>;
  classes: Record<string, string>;
}

const status = (p: PatientRecord, key: string) => field(p, key)?.status ?? "not recorded";
const text = (p: PatientRecord, key: string) => String(field(p, key)?.result ?? field(p, key)?.value ?? "");
const recorded = (p: PatientRecord, key: string) => !["not recorded", "inferred"].includes(status(p, key)) && !/not tested/i.test(text(p, key));
const isNeg = (p: PatientRecord, key: string) => recorded(p, key) && /negative|not detected|^no\b|none/i.test(text(p, key));
const before = (p: PatientRecord, dp: string) => p.oncology.treatments.slice(0, Math.max(0, parseInt(dp.replace("DP", ""), 10) - 1));

function brainAt(p: PatientRecord, dp: string): "yes" | "no" | "unknown" {
  const n = parseInt(dp.replace("DP", ""), 10) || 1;
  const applies = (tp?: string) => {
    const m = /progression (\d)/i.exec(tp ?? "");
    return !m || parseInt(m[1], 10) <= n - 1;
  };
  const sites = p.oncology.metastatic_sites.filter((s) => /brain/i.test(fieldName(s)) && s.status !== "not recorded" && applies(s.timepoint));
  if (sites.some((s) => /^yes/i.test(String(s.value ?? "")))) return "yes";
  if (sites.some((s) => /^no/i.test(String(s.value ?? "")))) return "no";
  return "unknown";
}

type Fact = [string | string[] | boolean | null, string];

function fact(attr: string, p: PatientRecord, dp: string, classes: Record<string, string>): Fact {
  const tx = before(p, dp);
  const cls = (d: string) => classes[d] ?? "";
  const words = (t: { drug: string; display: string }) => `${t.display || t.drug}${cls(t.drug) ? `, ${cls(t.drug)}` : ""}`;
  const prior = tx.length ? `Earlier treatment: ${tx.map(words).join("; ")}` : "No earlier treatment recorded";
  switch (attr) {
    case "prior_treatments":
    case "prior_drug":
      return [tx.map((t) => t.drug), prior];
    case "prior_drug_class":
      return [tx.map((t) => cls(t.drug)), prior];
    case "last_drug_class":
    case "first_drug": {
      const t = attr === "last_drug_class" ? tx[tx.length - 1] : tx[0];
      if (!t) return [[], "No earlier treatment recorded"];
      return [attr === "last_drug_class" ? [cls(t.drug)] : t.drug, `${attr === "last_drug_class" ? "Latest" : "First"} treatment: ${words(t)}`];
    }
    case "brain_metastases": {
      const b = brainAt(p, dp);
      return [b === "yes" ? true : b === "no" ? false : null, b === "yes" ? "Brain metastases recorded" : b === "no" ? "No brain metastases recorded" : "Brain metastases not recorded at this point"];
    }
    case "other_driver": {
      const keys = ["her2_mutation", "other_drivers"];
      if (keys.some((k) => isPositive(p, k))) return [true, "Another driver alteration recorded"];
      if (keys.every((k) => isNeg(p, k))) return [false, "No other driver alteration recorded"];
      return [null, "Other driver tests not all recorded"];
    }
  }
  const f = field(p, attr);
  const name = f ? fieldName(f) : attr.replace(/_/g, " ");
  const t = text(p, attr);
  if (!f || (!recorded(p, attr) && !(f.status === "inferred" && t))) return [null, `${name} not recorded`];
  return [t, `${name}: ${t}${f.status !== "recorded" ? ` (${f.status})` : ""}`];
}

function truth(test: EligibilityTest, p: PatientRecord, dp: string, classes: Record<string, string>): ["true" | "false" | "unknown", string] {
  const [value, why] = fact(test.attribute, p, dp, classes);
  const want = test.value;
  if (value === null) return ["unknown", why];
  const list = Array.isArray(value) ? value : [String(value)];
  switch (test.op) {
    case "present":
    case "absent": {
      const has = Array.isArray(value) ? value.length > 0 : typeof value === "boolean" ? value : value.trim().length > 0;
      return [has === (test.op === "present") ? "true" : "false", why];
    }
    case "equals": {
      if (want === "positive") {
        const v = String(value);
        if (/positive|detected|yes|3\+/i.test(v) && !/not detected|negative|^no\b/i.test(v)) return ["true", why];
        return [/negative|not detected|^no\b|none/i.test(v) ? "false" : "unknown", why];
      }
      return [String(value).toLowerCase().includes(String(want).toLowerCase()) ? "true" : "false", why];
    }
    case "includes":
    case "excludes": {
      const found = list.some((v) => v.toLowerCase().includes(String(want).toLowerCase()));
      return [found === (test.op === "includes") ? "true" : "false", why];
    }
    case "at most":
    case "at least": {
      const m = /\d+(\.\d+)?/.exec(String(value));
      if (!m) return ["unknown", why];
      const n = parseFloat(m[0]);
      return [(test.op === "at most" ? n <= Number(want) : n >= Number(want)) ? "true" : "false", why];
    }
  }
  return ["unknown", why];
}

export function evaluate(claimId: string, p: PatientRecord, dp: string, fallback: { result: string; why: string }, ctx: EligContext): { result: EligResult; why: string } {
  const claim = ctx.claims[claimId];
  if (!claim?.test) return { result: "unknown", why: fallback.why || "Not evaluated against the record" };
  const [t, why] = truth(claim.test, p, dp, ctx.classes);
  if (t === "unknown") return { result: "unknown", why };
  const exclusion = claim.list === "exclusion";
  return { result: (t === "true") !== exclusion ? "meets" : "does not meet", why };
}
