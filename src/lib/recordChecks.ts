import { evaluate, type EligContext } from "./eligibility";
import { field, fieldName, type PatientRecord } from "./patients";
import type { PopulationMatch, RecordCheck, Review } from "./types";

export interface RecordCheckRow {
  label: string;
  match: PopulationMatch;
  evidence: string;
  input: { kind: "record"; key: string; name: string; value: string | null; status: string } | { kind: "trial"; claim: string };
}

export const MATCH_LABEL: Record<PopulationMatch, string> = {
  matches: "Matches the trial population",
  outside: "Outside the trial population",
  "not-criterion": "Not a trial entry criterion",
  "not-recorded": "Not recorded",
};

function runCheck(c: RecordCheck, rec: PatientRecord, dp: string, ctx: EligContext): RecordCheckRow {
  if (c.kind === "eligibility") {
    const r = evaluate(c.claim!, rec, dp, { result: "unknown", why: "" }, ctx);
    return { label: c.label, match: c.results![r.result] ?? c.results!.unknown, evidence: c.evidence, input: { kind: "trial", claim: c.claim! } };
  }
  const key = c.keys!.find((k) => field(rec, k)) ?? c.keys![0];
  const f = field(rec, key);
  const value = f && f.status !== "not recorded" ? String(f.result ?? f.value ?? "").trim() || null : null;
  const input = { kind: "record" as const, key, name: f ? fieldName(f) : c.label, value, status: f?.status ?? "not recorded" };
  const rule = value ? c.rules!.find((r) => new RegExp(r.pattern, "i").test(value)) : undefined;
  const match: PopulationMatch = !value ? "not-recorded" : rule ? rule.match : "not-criterion";
  return { label: c.label, match, evidence: c.evidence, input };
}

// The record compared with the trial populations, row by row. No points and no overall label (VP-06).
export function recordChecks(rec: PatientRecord, review: Review, ctx: EligContext): RecordCheckRow[] {
  return review.record_checks.map((c) => runCheck(c, rec, review.id, ctx));
}

export function notRecordedCount(rows: RecordCheckRow[]): number {
  return rows.filter((r) => r.match === "not-recorded").length;
}
