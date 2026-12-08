import type { Drug, Trial } from "./types";

export type SideEffectLevel = "known" | "reported" | "pending" | "unknown" | "na";

export interface SideEffectStatus {
  level: SideEffectLevel;
  label: string;
  // Template text (may cite claims) or plain text.
  detail: string;
  link?: { to: string; text: string };
}

export const LEVEL_LABEL: Record<SideEffectLevel, string> = {
  known: "Known",
  reported: "Reported in studies",
  pending: "Pending",
  unknown: "Unknown",
  na: "Not applicable",
};

export function drugSideEffects(d: Drug): SideEffectStatus {
  const page = d.option ? `/option/${d.id}` : `/drug/${d.id}?tab=safety`;
  if (d.key_facts?.side_effects)
    return { level: "known", label: "Known from the FDA label", detail: d.key_facts.side_effects, link: d.option ? undefined : { to: page, text: "Full side-effect table" } };
  const s = d.side_effects_status;
  if (s) return { level: s.level as SideEffectLevel, label: LEVEL_LABEL[s.level as SideEffectLevel], detail: s.text };
  return { level: "unknown", label: "Unknown", detail: "Not reported in the sources collected." };
}

const month = (ym?: string | null) => {
  if (!ym) return "a date not yet set";
  const [y, m] = ym.split("-");
  return m ? `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][parseInt(m, 10) - 1]} ${y}` : y;
};

export function trialSideEffects(t: Trial): SideEffectStatus {
  const link = { to: `/trial/${t.id}?tab=safety`, text: "Side effects tab" };
  const ae = t.adverse_events;
  if (ae) {
    const g = ae.groups.find((x) => x.serious[1]) ?? ae.groups[0];
    const pct = g.serious[1] ? Math.round((100 * (g.serious[0] ?? 0)) / g.serious[1]) : 0;
    return { level: "reported", label: "Posted by the trial", detail: `Serious side effects in ${g.serious[0]} of ${g.serious[1]} people (${pct}%) in ${g.title}.`, link };
  }
  if (t.status === "RECRUITING" || t.status === "ACTIVE_NOT_RECRUITING" || t.status === "NOT_YET_RECRUITING")
    return { level: "pending", label: "Pending", detail: `Recorded during the trial but not released yet. Main data collection is expected to finish around ${month(t.dates.primary_completion)}.`, link };
  return { level: "unknown", label: "Unknown", detail: "The trial has not posted results, and none of the publications collected report its side effects.", link };
}
