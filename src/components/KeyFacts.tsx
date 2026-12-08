import { Activity, CircleDollarSign, Clock, OctagonX, Pill, Shuffle, Stethoscope, TriangleAlert, Users } from "lucide-react";
import type { Drug, KeyFact } from "../lib/types";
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

export function keyFactsOf(drug: Drug): Partial<Record<KeyFact, string>> {
  const facts = { ...(drug.key_facts ?? (drug.plain ? { efficacy: drug.plain } : {})) };
  if (!facts.side_effects) {
    const s = drugSideEffects(drug);
    facts.side_effects = `${s.label}. ${s.detail}`;
  }
  return facts;
}

export function KeyFacts({ drug, first }: { drug: Drug; first?: KeyFact }) {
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
              <TemplateText t={facts[k]!} citeOnce />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
