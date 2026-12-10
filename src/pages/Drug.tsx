import { useMemo, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Bookmark, BookmarkCheck, ExternalLink, GitCompare, Pill, ShieldAlert } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs, type Vocabulary } from "../lib/prefs";
import { CitationScope, ciText, dayLabel, fmtValue, monthLabel, pick } from "../lib/claims";
import { term } from "../lib/vocab";
import { searchFacets, usePatients } from "../lib/patients";
import { useSaved } from "../lib/saved";
import { compareHref, comparePeer } from "../lib/compare";
import type { Claim, Drug, Trial } from "../lib/types";
import { Banner, Main, SideCard, TabBar } from "../components/Shell";
import { Cite, IconArray, References, TemplateText } from "../components/evidence";
import { KeyFacts } from "../components/KeyFacts";
import { SideEffectsPanel } from "../components/SideEffects";
import { drugSideEffects } from "../lib/sideEffects";
import { Aid, Badge, cx, Disclaimer, Notice, useToast } from "../components/ui";
import { NotFound } from "./NotFound";

type TabId = "overview" | "results" | "people" | "safety" | "taking" | "history" | "references";
type TrialResult = NonNullable<Drug["trial_results"]>[number];

const METRIC: Record<string, { key: string; aid?: string }> = {
  control: { key: "control", aid: "pfs" },
  survival: { key: "survival", aid: "os" },
  response: { key: "response", aid: "orr" },
  brain: { key: "brain", aid: "intracranial-response" },
  safety: { key: "safety", aid: "serious-adverse" },
  ild: { key: "Lung inflammation (ILD)", aid: "ild" },
};

export function outcomeName(c: Claim, v: Vocabulary): string {
  const e = c.endpoint;
  const stat = c.stat === "hazard_ratio" ? " (hazard ratio)" : /rate/.test(c.stat) ? ` (${c.stat.replace("-", " ")})` : c.stat === "median" ? " (median)" : "";
  if (e === "PFS") return term(v, "control") + stat;
  if (e === "OS") return term(v, "survival") + stat;
  if (e === "ORR") return term(v, "response");
  if (e === "IC-ORR") return term(v, "brain");
  if (e === "DOR") return "How long responses lasted (median)";
  if (e === "DFS") return "Alive and cancer-free after surgery" + stat;
  if (e === "CNS progression") return "Brain was the first place the cancer grew";
  if (e === "Quality of life") return "Time until quality of life worsened (median)";
  return e.replace(/^ORR\b/, term(v, "response"));
}

function Glance({ drug, momLine }: { drug: Drug; momLine?: number }) {
  const { claims } = useData();
  const prefs = usePrefs();
  const cards = drug.at_a_glance ?? [];
  const groups: { label: string; key: string; cards: typeof cards }[] = [];
  for (const g of cards) {
    const group = groups.find((x) => x.label === g.setting.label);
    if (group) group.cards.push(g);
    else groups.push({ label: g.setting.label, key: g.setting.key, cards: [g] });
  }
  // The group for the reference patient's line of treatment comes first.
  const momKey = momLine === undefined ? null : momLine === 1 ? "first-line" : "later-line";
  if (momKey) groups.sort((a, b) => Number(b.key === momKey) - Number(a.key === momKey));
  return (
    <div className="space-y-4">
      {groups.map((grp) => (
        <section key={grp.label}>
          <h3 className="mb-2 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-slate-900 dark:text-white">
            {grp.label}
            {momKey === grp.key && <span className="text-xs font-normal text-slate-500">Matches Mom's line of treatment</span>}
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {grp.cards.map((g) => {
              const c = claims[g.claim];
              const a = pick(c, g.arm);
              const b = g.vs ? pick(c, g.vs) : null;
              const m = METRIC[g.metric];
              return (
                <div key={g.claim + g.metric} className="rounded-xl border border-line p-3 dark:border-slate-800">
                  <div className="text-xs text-slate-500">{m.aid ? <Aid id={m.aid}>{term(prefs.vocabulary, m.key)}</Aid> : m.key}</div>
                  <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {fmtValue(a.value, a.ci, g.fmt)}
                    <Cite id={g.claim} />
                  </div>
                  {b && <div className="text-xs text-slate-500">vs {fmtValue(b.value, b.ci, g.fmt)} with {g.vs!.toLowerCase()}</div>}
                  <div className="mt-1 text-[11px] leading-snug text-slate-500">{g.note}</div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function TrialPicker({ list, value, onChange }: { list: TrialResult[]; value: string; onChange: (t: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map((t) => (
        <button key={t.trial} onClick={() => onChange(t.trial)} className={cx("rounded-full px-3 py-1 text-xs font-semibold", value === t.trial ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "bg-soft text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300")}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

function TrialHeader({ tr, trial }: { tr: TrialResult; trial: Trial }) {
  return (
    <div className="mt-3 rounded-xl bg-soft p-3 text-sm dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link to={`/trial/${trial.id}`} className="font-semibold text-slate-900 hover:underline dark:text-white">
            {tr.label}: {tr.setting}
          </Link>
          <div className="text-xs text-slate-500">
            {trial.phases.map((p) => p.replace("PHASE", "Phase ")).join("/")} · {trial.allocation === "RANDOMIZED" ? (tr.comparator ? `randomized vs. ${tr.comparator.toLowerCase()}` : "randomized between doses") : "single-arm"} · {trial.enrollment} people · {monthLabel(trial.dates.start)} to {monthLabel(trial.dates.primary_completion)} · {trial.locations.countries.length} countries
          </div>
        </div>
        <a href={trial.url} target="_blank" rel="noreferrer" className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">
          ClinicalTrials.gov <ExternalLink className="inline h-3 w-3" />
        </a>
      </div>
      {tr.note && <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{tr.note}</p>}
    </div>
  );
}

function Val({ v, ci, unit, clinical }: { v: string | number | null | undefined; ci?: (string | number | null)[] | null; unit?: string | null; clinical: boolean }) {
  if (v == null) return <span className="text-slate-400">—</span>;
  const s = String(v);
  const shown = ["NA", "NE", "NR"].includes(s.toUpperCase()) ? "Not reached" : unit === "%" ? `${s}%` : unit === "months" ? `${s} mo` : s;
  return (
    <span className="tabular-nums">
      <strong className="font-semibold text-slate-900 dark:text-white">{shown}</strong>
      {clinical && ci && ci[0] != null && <span className="block text-[11px] text-slate-500">95% CI {ciText(ci)}</span>}
    </span>
  );
}

function OutcomeTable({ tr, drugName }: { tr: TrialResult; drugName: string }) {
  const { claims } = useData();
  const prefs = usePrefs();
  const clinical = prefs.view === "clinical";
  const rows = tr.endpoints.map((id) => claims[id]).filter(Boolean);
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="border-b border-line text-xs text-slate-500 dark:border-slate-800">
          <tr>
            <th className="py-2 pr-3 font-medium">Outcome</th>
            <th className="py-2 pr-3 font-medium">{drugName}</th>
            {tr.comparator && <th className="py-2 pr-3 font-medium">{tr.comparator}</th>}
            <th className="py-2 pr-3 font-medium">
              <Aid id="hazard-ratio">Difference</Aid>
            </th>
            <th className="py-2 font-medium">Data as of</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => {
            const a = c.arms[0];
            const b = c.arms[1];
            const isHrOnly = !c.arms.length && c.effect && !c.items?.length;
            return (
              <tr key={c.id} className="border-b border-line align-top last:border-0 dark:border-slate-800">
                <td className="py-2 pr-3">
                  <div className="font-medium text-slate-800 dark:text-slate-200">
                    {outcomeName(c, prefs.vocabulary)}
                    <Cite id={c.id} />
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {c.population}
                    {clinical && c.assessor ? ` · ${c.assessor}` : ""}
                  </div>
                </td>
                <td className="py-2 pr-3">
                  {c.items?.length ? (
                    <ul className="space-y-0.5 text-xs">
                      {c.items.map((i) => (
                        <li key={i.label}>
                          <span className="text-slate-500">{i.label}:</span> <strong>{i.value_raw}{c.unit === "%" && !/\(n\)|months|median|hazard/i.test(i.label) ? "%" : ""}</strong>
                        </li>
                      ))}
                    </ul>
                  ) : isHrOnly ? (
                    <span className="text-slate-400">—</span>
                  ) : (
                    <Val v={a?.value_raw ?? a?.value} ci={a?.ci_raw ?? a?.ci} unit={c.unit} clinical={clinical} />
                  )}
                </td>
                {tr.comparator && <td className="py-2 pr-3">{b ? <Val v={b.value_raw ?? b.value} ci={b.ci_raw ?? b.ci} unit={c.unit} clinical={clinical} /> : <span className="text-slate-400">—</span>}</td>}
                <td className="py-2 pr-3">{c.effect ? <Val v={`HR ${c.effect.value_raw ?? c.effect.value}`} ci={c.effect.ci_raw ?? c.effect.ci} clinical={clinical} /> : <span className="text-slate-400">—</span>}</td>
                <td className="py-2 text-xs text-slate-500">{c.cutoff ?? monthLabel(c.available_from)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!clinical && <p className="mt-2 text-xs text-slate-500">Set your view to Clinical in Settings to see confidence intervals and who assessed each result.</p>}
    </div>
  );
}

const DIM_LABEL: Record<string, string> = { sex: "Sex", race: "Race", age: "Age", brain: "Brain metastases", line: "Prior treatment", biomarker: "Biology" };

function GroupRow({ label, value, ci, n, mom, max, unit }: { label: string; value: string; ci?: (string | null)[] | null; n?: number; mom?: boolean; max: number; unit?: string | null }) {
  const num = parseFloat(value);
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-40 shrink-0 text-slate-700 dark:text-slate-300">
        {label}
        {mom && <Badge tone="ai" className="ml-1 !py-0 !text-[10px]">Mom</Badge>}
      </span>
      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <span className={cx("block h-full rounded-full", mom ? "bg-ai-500" : "bg-brand-500")} style={{ width: `${Math.min(100, (100 * num) / max)}%` }} />
      </span>
      <span className="w-28 shrink-0 text-right tabular-nums">
        <strong>{value}{unit === "%" ? "%" : ""}</strong>
        {ci && ci[0] && <span className="text-[11px] text-slate-500"> ({ci[0]}–{ci[1]})</span>}
        {n != null && <span className="block text-[11px] text-slate-500">n={n}</span>}
      </span>
    </div>
  );
}

type Bar = { label: string; value: string; ci?: (string | null)[] | null; n?: number };

function barSets(c: Claim): Record<string, Bar[]> | null {
  const isHr = c.stat === "hazard_ratio";
  let bars: Bar[] = [];
  if (c.items?.length && (c.unit === "%" || isHr)) bars = c.items.map((i) => ({ label: i.label, value: String(i.value_raw ?? i.value), ci: i.ci_raw, n: (i as { n?: number }).n }));
  else if (c.arms.length > 1 && c.unit === "%" && c.arms.every((a) => /with|without|women|men|asian|white|65/i.test(a.label))) bars = c.arms.map((a) => ({ label: a.label, value: String(a.value_raw ?? a.value), ci: a.ci_raw }));
  if (!bars.length) return null;
  const sets: Record<string, Bar[]> = {};
  for (const b of bars) {
    const clean = b.label.replace(/ \((%|hazard ratio)\)$/, "");
    const [head, tail] = clean.includes(", ") ? [clean.split(", ")[0], clean.split(", ").slice(1).join(", ")] : [/\b(men|women)\b/i.test(clean) ? "By sex" : /white|asian/i.test(clean) ? "By race" : /65/.test(clean) ? "By age" : /brain/i.test(clean) ? "By brain metastases" : "", clean];
    (sets[head] ??= []).push({ ...b, label: tail });
  }
  return sets;
}

function GroupResults({ tr, momAge, momBrain }: { tr: TrialResult; momAge: number; momBrain: boolean }) {
  const { claims } = useData();
  const prefs = usePrefs();
  const groups = tr.groups.map((id) => claims[id]).filter(Boolean);
  const momMatch = (label: string) => /\bwomen\b/i.test(label) || /(^|, )asian/i.test(label) || (momAge >= 65 ? /65 or older/i.test(label) : /under 65/i.test(label)) || (momBrain && /^with brain/i.test(label));
  const covers = new Set(groups.flatMap((c) => c.dims ?? []));
  return (
    <div className="space-y-4">
      {!groups.length && <p className="text-sm text-slate-500">No results by sex, race, or age were published for this trial in the sources we collected.</p>}
      {groups.map((c) => {
        const sets = barSets(c);
        const isHr = c.stat === "hazard_ratio";
        if (sets) {
          return (
            <div key={c.id}>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {/^[A-Z-]+$/.test(c.endpoint) ? outcomeName(c, prefs.vocabulary) : c.endpoint}
                <Cite id={c.id} />
              </div>
              <div className="mb-2 text-[11px] text-slate-500">{[c.population, c.evidence].filter(Boolean).join(" · ")}</div>
              <div className="space-y-3">
                {Object.entries(sets).map(([dim, bars]) => (
                  <div key={dim}>
                    {dim && <div className="mb-1 text-xs font-medium text-slate-500">{dim}</div>}
                    <div className="space-y-1.5">
                      {bars.map((b) => (
                        <GroupRow key={b.label} label={b.label} value={b.value} ci={prefs.view === "clinical" ? b.ci : null} n={b.n} mom={momMatch(b.label)} max={isHr ? 1.5 : 100} unit={isHr ? null : "%"} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              {isHr && <p className="mt-1 text-[11px] text-slate-500">A hazard ratio below 1 favors the drug in that group.</p>}
            </div>
          );
        }
        return (
          <div key={c.id} className="rounded-xl bg-soft p-3 text-sm dark:bg-slate-900">
            <div className="mb-1 flex flex-wrap items-center gap-1">
              {c.dims?.map((d) => <Badge key={d}>{DIM_LABEL[d] ?? d}</Badge>)}
              <span className="text-[11px] text-slate-500">{c.evidence}</span>
            </div>
            {c.arms.length > 0 ? (
              <span>
                {outcomeName(c, prefs.vocabulary)}, {c.population?.toLowerCase()}: {c.arms.map((a) => `${a.label} ${a.value_raw}${c.unit === "months" ? " months" : c.unit === "%" ? "%" : ""}`).join(" vs. ")}
                {c.effect && ` (HR ${c.effect.value_raw})`}
              </span>
            ) : (
              <span className="italic">“{c.text}”</span>
            )}
            <Cite id={c.id} />
          </div>
        );
      })}
      {groups.length > 0 && (!covers.has("sex") || !covers.has("race")) && (
        <p className="text-xs text-slate-500">Results by {[!covers.has("sex") && "sex", !covers.has("race") && "race"].filter(Boolean).join(" and ")} were not reported for this trial in the sources we collected.</p>
      )}
    </div>
  );
}

function claimSummary(c: Claim): string {
  const pct = (label: string) => (c.unit === "%" && !/\(n\)|months|hours|days|median/i.test(label) ? "%" : "");
  if (c.items?.length) return c.items.map((i) => `${i.label} ${i.value_raw}${pct(i.label)}`).join("; ");
  if (c.arms.length) return `${c.arms.map((a) => `${a.label} ${a.value_raw}${pct(a.label)}`).join("; ")}${c.population ? ` (${c.population})` : ""}`;
  return c.text ?? "";
}

function SafetyTable({ table }: { table: NonNullable<TrialResult["safety_table"]> }) {
  const arms = table.columns.slice(1);
  const per = table.subcolumns.length / Math.max(1, arms.length);
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              <th rowSpan={2} className="border-b border-line py-1.5 pr-3 align-bottom font-medium dark:border-slate-800">
                Side effect
              </th>
              {arms.map((a) => (
                <th key={a} colSpan={per} className="py-1 pr-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                  {a}
                </th>
              ))}
            </tr>
            <tr className="border-b border-line dark:border-slate-800">
              {table.subcolumns.map((s, i) => (
                <th key={i} className="py-1 pr-3 text-center font-medium">
                  {s.replace(/\(%\)|%/g, "").trim()} %
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.groups.filter((g) => g.rows.length).map((g) => (
              <FragmentGroup key={g.name} name={g.name}>
                {g.rows.map((r) => (
                  <tr key={r.term} className="border-b border-line last:border-0 dark:border-slate-800">
                    <td className="py-1.5 pr-3">{r.term}</td>
                    {r.values.map((v, i) => (
                      <td key={i} className={cx("py-1.5 pr-3 text-center tabular-nums", i % per === 1 && "text-slate-500")}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </FragmentGroup>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {table.caption}. From the FDA label effective {dayLabel(table.source.label_effective)};{" "}
        <a href={table.source.url} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline dark:text-brand-300">
          view label
        </a>
        .
      </p>
    </div>
  );
}

function FragmentGroup({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      {name && (
        <tr>
          <td colSpan={9} className="pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            {name}
          </td>
        </tr>
      )}
      {children}
    </>
  );
}

function pctOf(v: string | null, total: string | number | null | undefined) {
  const a = parseFloat(String(v));
  const t = parseFloat(String(total));
  return t ? Math.round((100 * a) / t) : 0;
}

export function Demographics({ trial, momAge }: { trial: Trial; momAge: number }) {
  const b = trial.baseline;
  if (!b) return <p className="text-sm text-slate-500">This trial has not posted participant characteristics on ClinicalTrials.gov.</p>;
  const rows: { section: string; label: string; n: string | null; pct: number; mom: boolean }[] = [];
  let age: string | null = null;
  for (const m of b.measures) {
    if (/^age, continuous/i.test(m.title) || (/age/i.test(m.title) && m.rows.length === 1 && m.rows[0].total && !m.rows[0].label)) {
      age = `${m.param?.toLowerCase().includes("median") ? "Median" : "Average"} age ${m.rows[0].total}${m.rows[0].spread ? ` (± ${m.rows[0].spread})` : ""}`;
      continue;
    }
    const section = /sex/i.test(m.title) ? "Sex" : /race/i.test(m.title) && m.rows.some((r) => /race/i.test(r.label ?? "") || /asian|white/i.test(r.label ?? "")) ? "Race" : /ethnic/i.test(m.title) || m.rows.some((r) => /hispanic/i.test(r.label ?? "")) ? "Ethnicity" : /age/i.test(m.title) ? "Age group" : /region/i.test(m.title) ? "Region" : m.title;
    for (const r of m.rows) {
      if (!r.label || r.total == null) continue;
      const label = r.label.replace(/^(Race|Ethnicity|Ethinicity) - /, "");
      const mom = (section === "Sex" && /female/i.test(label)) || (section === "Race" && /asian/i.test(label)) || (section === "Age group" && (momAge >= 65 ? />=\s?65|≥\s?65|65 years and over/i.test(label) : /between 18 and 65|<\s?65/i.test(label)));
      rows.push({ section, label, n: r.total, pct: pctOf(r.total, b.total_n), mom });
    }
  }
  const sections = [...new Set(rows.map((r) => r.section))];
  return (
    <div>
      <div className="mb-2 text-sm text-slate-600 dark:text-slate-400">
        <strong className="text-slate-900 dark:text-white">{b.total_n}</strong> people enrolled{age ? ` · ${age}` : ""}. Highlighted rows match Mom.
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {sections.map((s) => (
          <div key={s}>
            <div className="mb-1 text-xs font-medium text-slate-500">{s}</div>
            <div className="space-y-1">
              {rows.filter((r) => r.section === s).map((r) => (
                <div key={r.label} className="flex items-center gap-2 text-sm">
                  <span className="w-40 shrink-0 truncate" title={r.label}>
                    {r.label}
                    {r.mom && <Badge tone="ai" className="ml-1 !py-0 !text-[10px]">Mom</Badge>}
                  </span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <span className={cx("block h-full rounded-full", r.mom ? "bg-ai-500" : "bg-slate-400")} style={{ width: `${r.pct}%` }} />
                  </span>
                  <span className="w-20 text-right text-xs tabular-nums">
                    {r.n} <span className="text-slate-500">({r.pct}%)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-slate-500">From the trial's posted baseline characteristics on ClinicalTrials.gov (retrieved {dayLabel(trial.retrieved_at.slice(0, 10))}).</p>
    </div>
  );
}

const PEOPLE_LABEL: Record<string, string> = { female_pct: "Women", male_pct: "Men", median_age: "Median age", age65_pct: "65 or older", white_pct: "White", asian_pct: "Asian", black_pct: "Black" };

function peopleTiles(c: Claim): [string, string][] {
  const items = c.items ?? [];
  const get = (l: string) => items.find((i) => i.label === l)?.value_raw;
  if (c.stat === "brain metastases at baseline") return [["People", `${get("n")} (${get("pct")}%)`]];
  const pairs = items.filter((i) => / \(n\)$/.test(i.label));
  if (pairs.length) return pairs.map((i) => { const k = i.label.replace(" (n)", ""); return [k, `${i.value_raw} (${get(`${k} (%)`)}%)`]; });
  return items.map((i) => [PEOPLE_LABEL[i.label] ?? i.label, `${i.value_raw}${i.label.endsWith("_pct") ? "%" : ""}`]);
}

function People({ tr, trial, momAge }: { tr: TrialResult; trial: Trial; momAge: number }) {
  const { claims } = useData();
  const people = tr.people.map((id) => claims[id]).filter(Boolean);
  return (
    <div className="space-y-4">
      <Demographics trial={trial} momAge={momAge} />
      {people.length > 0 && (
        <div className="space-y-2">
          {people.map((c) => (
            <div key={c.id}>
              <div className="mb-1 text-xs text-slate-500">
                {c.stat === "brain metastases at baseline" ? "Brain metastases when the trial started" : `As reported by ${c.source.source_name}`} · {c.population}
                <Cite id={c.id} />
              </div>
              <div className="flex flex-wrap gap-2">
                {peopleTiles(c).map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-soft px-3 py-1.5 dark:bg-slate-900">
                    <div className="text-[11px] text-slate-500">{k}</div>
                    <div className="text-sm font-semibold tabular-nums">{v}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {tr.cautions && tr.cautions.length > 0 && (
        <Notice tone="rose" title="Who could not join:">
          {tr.cautions.map((id) => (
            <span key={id} className="block">
              {claims[id].text}
              <Cite id={id} />
            </span>
          ))}
        </Notice>
      )}
    </div>
  );
}

function DrugReferences({ drug }: { drug: Drug }) {
  const { claimList } = useData();
  const docs = useMemo(() => {
    const ids = new Set([...(drug.trial_results ?? []).flatMap((t) => [...t.endpoints, ...t.groups, ...t.safety, ...t.people]), ...(drug.at_a_glance ?? []).map((g) => g.claim)]);
    const m = new Map<string, Claim>();
    for (const c of claimList) if ((c.drug === drug.id || ids.has(c.id)) && !m.has(c.source.doc)) m.set(c.source.doc, c);
    return [...m.values()].sort((a, b) => (b.available_from ?? "").localeCompare(a.available_from ?? ""));
  }, [claimList, drug]);
  return (
    <ol className="space-y-2 text-sm">
      {docs.map((c) => (
        <li key={c.source.doc} className="border-b border-line pb-2 last:border-0 dark:border-slate-800">
          <div className="font-medium text-slate-900 dark:text-white">{c.source.title ?? c.source.source_name}</div>
          <div className="text-xs text-slate-500">
            {c.source.source_name} · published {monthLabel(c.available_from)} · retrieved {dayLabel(c.source.retrieved_at.slice(0, 10))} ·{" "}
            <a href={c.source.url} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline dark:text-brand-300">
              link
            </a>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function DrugPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { drugs, claims, trials, compare } = useData();
  const prefs = usePrefs();
  const toast = useToast();
  const mom = usePatients().get("mom");
  const savedItems = useSaved();
  const drug = id ? drugs[id] : undefined;
  if (!drug || drug.option) return <NotFound />;
  const tab = (params.get("tab") as TabId) || "overview";
  const saved = savedItems.isSaved(drug.id);
  const results = drug.trial_results ?? [];
  const trialId = params.get("trial") ?? results[0]?.trial;
  const tr = results.find((t) => t.trial === trialId) ?? results[0];
  const trial = trials[tr.trial];
  const setTab = (t: TabId) => setParams((p) => { p.set("tab", t); return p; });
  const setTrial = (t: string) => setParams((p) => { p.set("trial", t); return p; });
  const inMom = mom?.oncology.treatments.find((t) => t.drug === drug.id);
  const momFacets = mom && inMom ? searchFacets(mom, inMom.decision_point) : null;
  const momAge = momFacets?.age ?? 67;
  const se = drug.side_effects!;
  const firstApproval = drug.approvals?.[0];
  const ic = drug.icon_chart!;
  const icv = parseFloat(String(claims[ic.claim].arms.find((a) => a.label === ic.arm)?.value ?? 0));
  const safetyTrials = results.filter((t) => t.safety_table);
  const v = prefs.vocabulary;

  return (
    <CitationScope>
      <Banner
        tone={drug.color === "rose" ? "rose" : drug.color === "indigo" ? "indigo" : "brand"}
        icon={<Pill className="h-9 w-9" />}
        title={
          <>
            {drug.name} <span className="font-medium text-slate-400">({drug.brand})</span>
          </>
        }
        subtitle={`${drug.drug_class} · ${drug.modality}`}
        actions={
          <>
            {compare.drugs[drug.id] && (
              <Link to={compareHref(drug.id, comparePeer(compare, drug.id))} className="btn-outline">
                <GitCompare className="h-4 w-4" /> Compare
              </Link>
            )}
            <button onClick={() => { savedItems.toggle(drug.id); toast(saved ? "Removed from Saved" : "Saved. Find it under Saved in the menu."); }} className={saved ? "btn-outline" : "btn-primary"}>
              {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />} {saved ? "Saved" : "Save"}
            </button>
          </>
        }
      >
        <TabBar<TabId>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "overview", label: "Overview" },
            { id: "results", label: "Trial results" },
            { id: "people", label: term(v, "whoStudied") },
            { id: "safety", label: term(v, "sideEffects") },
            { id: "taking", label: "How it's taken" },
            { id: "history", label: "Approvals" },
            { id: "references", label: "References" },
          ]}
        />
      </Banner>
      <Main
        right={
          <>
            <SideCard title={`About ${drug.name}`}>
              <p>
                <TemplateText t={drug.plain_what!} />
              </p>
              <dl className="mt-3 space-y-1 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">First FDA approval</dt>
                  <dd>{dayLabel(firstApproval?.date_iso)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Label updated</dt>
                  <dd>{dayLabel(drug.label!.effective_date)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Made by</dt>
                  <dd className="text-right">{drug.manufacturer}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Taken</dt>
                  <dd>{drug.route}</dd>
                </div>
              </dl>
            </SideCard>
            <SideEffectsPanel status={drugSideEffects(drug)} />
            {inMom && (
              <SideCard title="In Mom's history">
                <p>
                  Line {inMom.line}, about {monthLabel(inMom.start)} to {monthLabel(inMom.stop)}.
                </p>
                <Link to={`/patients/mom/review/${inMom.decision_point}`} className="mt-2 inline-block text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  Review this decision →
                </Link>
              </SideCard>
            )}
            <SideCard title="Questions for your care team">
              <ul className="list-disc space-y-1 pl-4">
                {drug.id === "alectinib" && <li>How often will liver tests and brain scans be done?</li>}
                {drug.id === "lorlatinib" && <li>Was the tumor re-tested for ALK resistance mutations?</li>}
                {drug.id === "lorlatinib" && <li>Who do we call about mood or memory changes?</li>}
                {drug.id === "trastuzumab-deruxtecan" && <li>Which HER2 test was done, and what did it show?</li>}
                {drug.id === "trastuzumab-deruxtecan" && <li>Which breathing symptoms should we report right away?</li>}
                <li>Is palliative care available alongside treatment?</li>
              </ul>
            </SideCard>
            <Disclaimer />
          </>
        }
      >
        {tab === "overview" && (
          <div className="space-y-5">
            <Glance drug={drug} momLine={inMom?.line} />
            {drug.key_facts && (
              <div>
                <h2 className="mb-1 text-base font-semibold">Key facts</h2>
                <KeyFacts drug={drug} line={inMom ? (inMom.line === 1 ? "first-line" : "later-line") : null} />
              </div>
            )}
            <div className="rounded-xl bg-soft p-4 dark:bg-slate-900">
              <IconArray value={icv} label={ic.label} />
              <div className="mt-1 text-right">
                <Cite id={ic.claim} />
              </div>
            </div>
            <div>
              <h2 className="mb-2 text-base font-semibold">Approved for</h2>
              <ul className="space-y-2">
                {drug.indications!.map((cid) => (
                  <li key={cid} className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    “{claims[cid].text}”<Cite id={cid} />
                  </li>
                ))}
              </ul>
            </div>
            <button onClick={() => setTab("results")} className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">
              See detailed trial results →
            </button>
          </div>
        )}

        {tab === "results" && (
          <div>
            <TrialPicker list={results} value={tr.trial} onChange={setTrial} />
            <TrialHeader tr={tr} trial={trial} />
            <OutcomeTable tr={tr} drugName={drug.name} />
            <h2 className="mt-6 mb-3 text-base font-semibold">Results by group</h2>
            <GroupResults tr={tr} momAge={momAge} momBrain={!!momFacets?.brain} />
            <p className="mt-4 text-xs text-slate-500">Results from different trials enrolled different people and are not directly comparable.</p>
          </div>
        )}

        {tab === "people" && (
          <div>
            <TrialPicker list={results} value={tr.trial} onChange={setTrial} />
            <TrialHeader tr={tr} trial={trial} />
            <div className="mt-4">
              <People tr={tr} trial={trial} momAge={momAge} />
            </div>
          </div>
        )}

        {tab === "safety" && (
          <div className="space-y-5">
            {se.boxed && (
              <div className="rounded-xl border-2 border-rose-300 p-3 dark:border-rose-800">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                  <ShieldAlert className="h-4 w-4" /> Boxed warning <Aid id="boxed-warning" />
                </div>
                <p className="mt-1 text-sm">
                  “{claims[se.boxed].text}”<Cite id={se.boxed} />
                </p>
              </div>
            )}
            <div className="grid grid-cols-3 gap-3">
              {[se.serious, se.discontinuation, se.fatal].map((cid) => {
                const it = claims[cid].items?.[0];
                return (
                  <div key={cid} className="rounded-xl border border-line p-3 dark:border-slate-800">
                    <div className="text-xs text-slate-500">{it?.label}</div>
                    <div className="text-xl font-bold">
                      {it?.value_raw}%<Cite id={cid} />
                    </div>
                    <div className="text-[11px] text-slate-500">{claims[cid].population}</div>
                  </div>
                );
              })}
            </div>
            {safetyTrials.length > 0 && (
              <div>
                <TrialPicker list={safetyTrials} value={safetyTrials.find((t) => t.trial === tr.trial)?.trial ?? safetyTrials[0].trial} onChange={setTrial} />
                <div className="mt-3">
                  <SafetyTable table={(safetyTrials.find((t) => t.trial === tr.trial) ?? safetyTrials[0]).safety_table!} />
                </div>
              </div>
            )}
            {se.special.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-base font-semibold">Also important</h2>
                {se.special.map((cid) => {
                  const c = claims[cid];
                  return (
                    <div key={cid} className="text-sm text-slate-700 dark:text-slate-300">
                      <strong className="font-medium">{c.endpoint}:</strong> {claimSummary(c)}
                      <Cite id={cid} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === "taking" && (
          <div className="space-y-3 text-sm">
            <p>
              <TemplateText t={drug.plain_how!} />
            </p>
            {[drug.dosing!, ...drug.pharmacology!].map((cid) => {
              const c = claims[cid];
              return (
                <div key={cid} className="flex gap-3 border-b border-line pb-2 dark:border-slate-800">
                  <span className="w-32 shrink-0 font-medium text-slate-500">{c.endpoint === "Half-life" ? <Aid id="half-life">Half-life</Aid> : c.endpoint}</span>
                  <span>
                    {c.items?.length && c.endpoint !== "Dosing" ? c.items.map((i) => `${i.label}: ${i.value_raw}`).join(" · ") : `“${c.text}”`}
                    <Cite id={cid} />
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {tab === "history" && (
          <ol className="relative ml-2 space-y-4 border-l-2 border-line pl-5 dark:border-slate-800">
            {drug.approvals!.map((a) => (
              <li key={a.id} className="relative">
                <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full bg-amber-500 ring-4 ring-white dark:ring-[#0b1416]" />
                <div className="text-xs text-slate-500">{dayLabel(a.date_iso)}</div>
                <div className="text-sm font-semibold">
                  FDA approval ({a.submission}){a.claim && <Cite id={a.claim} />}
                </div>
                {a.statement && <p className="line-clamp-3 text-sm text-slate-600 dark:text-slate-400">{a.statement}</p>}
              </li>
            ))}
          </ol>
        )}

        {tab === "references" && (
          <div>
            <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">Every result on this page comes from these documents. Dates show when each was published and when we last checked it.</p>
            <DrugReferences drug={drug} />
          </div>
        )}

        {tab !== "references" && <References />}
      </Main>
    </CitationScope>
  );
}
