import { Activity, CircleDollarSign, Clock, OctagonX, Pill, Shuffle, Stethoscope, TriangleAlert, Users } from "lucide-react";
import type { Drug, KeyFact, LineKey3, SettingSentence } from "../lib/types";
import { drugSideEffects } from "../lib/sideEffects";
import { TemplateText } from "./evidence";

export const KEY_FACT_LABEL: Record<KeyFact, string> = {
  efficacy: "How well it works",
  subgroups: "By race and sex",
  side_effects: "Side effects",
  dosage: "Dose",
  interactions: "Interactions",
  duration: "How long",
  stop: "When it's stopped",
  follow_up: "Follow-up tests",
  cost: "Cost",
};

const ICON: Record<KeyFact, typeof Activity> = {
  efficacy: Activity,
  subgroups: Users,
  side_effects: TriangleAlert,
  dosage: Pill,
  interactions: Shuffle,
  duration: Clock,
  stop: OctagonX,
  follow_up: Stethoscope,
  cost: CircleDollarSign,
};

export function keyFactsOf(drug: Drug): Partial<Record<KeyFact, string | SettingSentence[]>> {
  const facts: Partial<Record<KeyFact, string | SettingSentence[]>> = { ...(drug.key_facts ?? (drug.plain ? { efficacy: drug.plain } : {})) };
  if (!facts.side_effects) {
    const s = drugSideEffects(drug);
    facts.side_effects = `${s.label}. ${s.detail}`;
  }
  return facts;
}

// Sentences grouped by setting; the group for the given line of treatment comes first.
function BySetting({ rows, line }: { rows: SettingSentence[]; line?: LineKey3 | null }) {
  const groups: { label: string | null; key: string | null; rows: SettingSentence[] }[] = [];
  for (const r of rows) {
    const label = r.setting?.label ?? null;
    const g = groups.find((x) => x.label === label);
    if (g) g.rows.push(r);
    else groups.push({ label, key: r.setting?.key ?? null, rows: [r] });
  }
  if (line) groups.sort((a, b) => Number(b.key === line) - Number(a.key === line));
  return (
    <span className="block space-y-1.5">
      {groups.map((g) => (
        <span key={g.label ?? "other"} className="block">
          {g.label && <span className="mr-1 text-xs font-semibold text-slate-900 dark:text-white">{g.label}:</span>}
          {g.rows.map((r, i) => (
            <span key={i}>
              {i > 0 && " "}
              <TemplateText t={r.text} citeOnce />
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

export function KeyFacts({ drug, first, line }: { drug: Drug; first?: KeyFact; line?: LineKey3 | null }) {
  const facts = keyFactsOf(drug);
  const order = Object.keys(KEY_FACT_LABEL) as KeyFact[];
  const keys = (first ? [first, ...order.filter((k) => k !== first)] : order).filter((k) => facts[k]);
  return (
    <dl className="divide-y divide-line dark:divide-slate-800">
      {keys.map((k) => {
        const Icon = ICON[k];
        return (
          <div key={k} className="grid gap-1 py-2 sm:grid-cols-[150px_1fr] sm:gap-3">
            <dt className="flex items-start gap-1.5 pt-0.5 text-xs font-semibold text-slate-500">
              <Icon className="mt-px h-3.5 w-3.5 shrink-0" /> {KEY_FACT_LABEL[k]}
            </dt>
            <dd className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {typeof facts[k] === "string" ? <TemplateText t={facts[k] as string} citeOnce /> : <BySetting rows={facts[k] as SettingSentence[]} line={line} />}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
