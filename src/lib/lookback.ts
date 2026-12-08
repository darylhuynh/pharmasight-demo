import { evaluate } from "./eligibility";
import { field, fieldName, type PatientRecord } from "./patients";
import type { LookbackCheck, Review } from "./types";

export type Effect = "+" | "-" | "?" | "0";

export interface CheckResult {
  label: string;
  effect: Effect;
  weight: number;
  text: string;
  input: { kind: "record"; key: string; name: string; value: string | null; status: string } | { kind: "trial"; claim: string } | { kind: "evidence" };
}

export interface Lookback {
  rows: CheckResult[];
  supports: number;
  weakens: number;
  unknown: number;
  score: number;
  verdict: { label: string; tone: "good" | "neutral" | "warn" };
}

// Points on balance needed for the best and worst verdicts.
export const THRESHOLD = 3;

function runCheck(c: LookbackCheck, rec: PatientRecord, dp: string): CheckResult {
  if (c.kind === "evidence") return { label: c.label, effect: c.effect as Effect, weight: c.weight, text: c.text!, input: { kind: "evidence" } };
  if (c.kind === "eligibility") {
    const r = evaluate(c.claim!, rec, dp, { result: "unknown", why: "" });
    const out = c.results![r.result] ?? c.results!.unknown;
    return { label: c.label, effect: out.effect as Effect, weight: c.weight, text: out.text, input: { kind: "trial", claim: c.claim! } };
  }
  const key = c.keys!.find((k) => field(rec, k)) ?? c.keys![0];
  const f = field(rec, key);
  const value = f && f.status !== "not recorded" ? String(f.result ?? f.value ?? "").trim() || null : null;
  const input = { kind: "record" as const, key, name: f ? fieldName(f) : c.label, value, status: f?.status ?? "not recorded" };
  if (!value) return { label: c.label, effect: "?", weight: c.weight, text: c.missing!, input };
  const rule = c.rules!.find((r) => new RegExp(r.pattern, "i").test(value));
  if (!rule) return { label: c.label, effect: "0", weight: c.weight, text: "Recorded, but it does not change this assessment.", input };
  // An inferred detail counts half, the same rule the search uses.
  const weight = f?.status === "inferred" ? c.weight / 2 : c.weight;
  return { label: c.label, effect: rule.effect as Effect, weight, text: rule.text, input };
}

export function lookbackFor(rec: PatientRecord, review: Review): Lookback {
  const rows = review.assessment.checks.map((c) => runCheck(c, rec, review.id));
  const sum = (e: Effect) => rows.filter((r) => r.effect === e).reduce((s, r) => s + r.weight, 0);
  const supports = sum("+");
  const weakens = sum("-");
  const score = supports - weakens;
  const tone = score >= THRESHOLD ? "good" : score <= -THRESHOLD ? "warn" : "neutral";
  return { rows, supports, weakens, unknown: rows.filter((r) => r.effect === "?").length, score, verdict: { label: review.assessment.labels[tone], tone } };
}
