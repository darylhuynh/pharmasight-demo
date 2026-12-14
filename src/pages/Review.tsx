import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarClock, ChevronDown, ChevronRight, CircleCheck, CircleHelp, CircleMinus, CircleX, Flower2, GitCompare, History, Info, Landmark, MapPin, Search, Sparkles, TriangleAlert } from "lucide-react";
import { useData, useLoaded } from "../lib/data";
import { usePrefs, type ViewMode } from "../lib/prefs";
import { CitationScope, dayLabel, fmtValue, monthLabel, parseTemplate, pick, trimZeros } from "../lib/claims";
import { evaluate } from "../lib/eligibility";
import { allFields, field, fieldName, isArchived, isMissing, searchFacets, usePatients, type PatientRecord } from "../lib/patients";
import { MATCH_LABEL, recordChecks, type RecordCheckRow } from "../lib/recordChecks";
import { DecisionSummary, draftFor, useTreatmentNotes } from "../components/DecisionSummary";
import { chipsFromFacets } from "../lib/interpret";
import type { Claim, EvidencePanel, LabelCondition, ResultHistory, Review, ReviewOption, ReviewResult, StandsOut, TrialSummary } from "../lib/types";
import { Main, SideCard } from "../components/Shell";
import { Cite, References, TemplateText } from "../components/evidence";
import { Aid, Badge, cx, Disclaimer, Notice, Segmented, useToast } from "../components/ui";
import { ArchivedNotice, ReadOnly } from "../components/Archived";
import { outcomeName } from "./Drug";
import { NotFound } from "./NotFound";

function EligPill({ result }: { result: string }) {
  const [Icon, label, cls] =
    result === "meets"
      ? [CircleCheck, "Meets", "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"]
      : result === "does not meet"
        ? [CircleX, "Does not meet", "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"]
        : [CircleHelp, "Unknown", "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"];
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", cls)}>
      <Icon className="h-3 w-3" /> {label}
    </span>
  );
}

type Mode = "then" | "today";

// A template as plain text (values and dates, no citation marks), for hover titles.
function plainTemplate(t: string | null | undefined, claims: Record<string, Claim>): string {
  if (!t) return "";
  return parseTemplate(t, claims).map((p) => (p.kind === "cite" ? "" : p.kind === "quote" ? `“${p.text}”` : p.text)).join("").replace(/\s+/g, " ").trim();
}

function ChangedNote({ since, children }: { since: string; children: ReactNode }) {
  return (
    <span className="mt-1 block rounded-md border border-amber-200 bg-amber-50/70 px-2 py-1 text-[11px] leading-snug text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-100">
      <span className="font-semibold">Changed since {since}</span>
      <span className="block">{children}</span>
    </span>
  );
}

// A labeled-indication condition checked against the current record, with the same rules the pipeline used.
function checkCondition(rec: PatientRecord, c: LabelCondition): { result: string; why: string } {
  for (const key of c.keys) {
    const f = field(rec, key);
    const value = f && f.status !== "not recorded" ? String(f.result ?? f.value ?? "").trim() : "";
    if (!value) continue;
    const rule = c.rules.find((r) => new RegExp(r.pattern, "i").test(value));
    return { result: rule ? rule.result : "unknown", why: `${fieldName(f!)}: ${value} (${f!.status})` };
  }
  const f = field(rec, c.keys[0]);
  return { result: "unknown", why: `${f ? fieldName(f) : c.label}: not recorded` };
}

function labelResults(rec: PatientRecord, p: EvidencePanel): string[] {
  return (p.fit.label ?? []).flatMap((g) => g.conditions.map((c) => checkCondition(rec, c).result));
}

function Counts({ results }: { results: string[] }) {
  const n = (k: string) => results.filter((x) => x === k).length;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-flex items-center gap-0.5"><CircleCheck className="h-3.5 w-3.5 text-slate-400" />{n("meets")}</span>
      <span className="inline-flex items-center gap-0.5"><CircleX className="h-3.5 w-3.5 text-slate-400" />{n("does not meet")}</span>
      <span className="inline-flex items-center gap-0.5"><CircleHelp className="h-3.5 w-3.5 text-slate-400" />{n("unknown")}</span>
    </span>
  );
}

const countText = (what: string, r: string[]) =>
  `${what}: ${r.filter((x) => x === "meets").length} met, ${r.filter((x) => x === "does not meet").length} not met, ${r.filter((x) => x === "unknown").length} unknown`;

// A 10 by 10 grid of dots for "about X out of 100"; a reading aid, not a score (no colors for better or worse).
function MiniDots({ value }: { value: number }) {
  const n = Math.round(value);
  return (
    <span className="mr-2 inline-grid shrink-0 grid-cols-10 gap-px align-middle" aria-hidden>
      {Array.from({ length: 100 }, (_, i) => (
        <span key={i} className={cx("h-[3px] w-[3px] rounded-full", i < n ? "bg-slate-600 dark:bg-slate-300" : "bg-slate-200 dark:bg-slate-700")} />
      ))}
    </span>
  );
}

// The clinical value of a result: the arm or effect value with its confidence interval, formatted from the claim.
function clinicalValue(claim: Claim, x: ReviewResult): string {
  const { value, ci } = pick(claim, x.selector ?? "");
  if (x.kind === "hr") return fmtValue(value, ci, "hr");
  const v = fmtValue(value, null, x.kind === "rate" ? "pct" : x.kind === "median" ? "months" : x.fmt ?? "raw");
  return ci && ci[0] != null ? `${v} (95% CI ${trimZeros(ci[0])} to ${trimZeros(ci[1] ?? "")})` : v;
}

function ResultValue({ x, view }: { x: ReviewResult; view: ViewMode }) {
  const { claims } = useData();
  const claim = claims[x.claim!];
  if (view === "plain" || x.both_arms) {
    const v = parseFloat(pick(claim, x.selector ?? "").value);
    return (
      <span className="inline-flex items-start">
        {view === "plain" && x.kind === "rate" && Number.isFinite(v) && <MiniDots value={v} />}
        <span><TemplateText t={x.template!} /></span>
      </span>
    );
  }
  return (
    <span>
      <span className="text-slate-500">{x.measure_label}: </span>
      <strong className="tabular-nums text-slate-900 dark:text-white">{clinicalValue(claim, x)}</strong>
      <Cite id={claim.id} />
    </span>
  );
}

// Trial, size, dose and flags, shown with every result (design 6.2).
function ResultMeta({ x, view }: { x: ReviewResult; view: ViewMode }) {
  const { claims } = useData();
  const parts = [
    x.trial,
    view === "clinical" ? x.phase : null,
    x.n ? (x.n_source === "trial" ? `${x.n} people in the trial (all groups)` : `${x.n} people`) : "number of people not stated in the source",
    x.dose,
    view === "clinical" ? (x.comparator ? `vs ${x.comparator}` : "no comparison group") : null,
    view === "clinical" ? x.cutoff_label : null,
  ].filter(Boolean);
  return (
    <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
      {parts.join(" · ")}
      {x.flags?.different && (
        <span className="mt-0.5 block font-medium text-amber-800 dark:text-amber-200">{x.flags.different}</span>
      )}
      {x.dose_note && <span className="block font-medium text-amber-800 dark:text-amber-200">Dose: {x.dose_note}</span>}
      {x.flags?.small != null && <span className="block font-medium text-amber-800 dark:text-amber-200">Small group: results are uncertain.</span>}
      {x.earlier_analyses?.map((e) => (
        <span key={e.claim} className="block">
          Earlier analysis: {clinicalValue(claims[e.claim], x)} ({e.cutoff_label})<Cite id={e.claim} />
        </span>
      ))}
    </span>
  );
}

function historyEntry(claims: Record<string, Claim>, x: ReviewResult, h: ResultHistory["history"][number], extra = "") {
  const hc = claims[h.claim];
  return (
    <span key={h.claim} className="block">
      {clinicalValue(hc, x)} ({(h.cutoff ?? "").replace(/ \(.*\)$/, "") || hc.source.source_name}, {hc.source.source_name}, {monthLabel(h.available_from)}
      {extra})<Cite id={h.claim} />
    </span>
  );
}

// One option's result for one goal. At the decision date only evidence public then is shown; later results appear only in
// the "What is known today" view, marked "Changed since".
function ResultView({ e, mode, view, since }: { e: ReviewResult; mode: Mode; view: ViewMode; since: string }) {
  const { claims } = useData();
  const label = e.label && <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">{e.label}</span>;
  if (mode === "today" && e.today_entry) {
    const now = e.today_entry;
    const after = (e.today?.history ?? []).filter((h) => !h.then);
    return (
      <span className="block">
        {label}
        <ResultValue x={now} view={view} />
        <ResultMeta x={{ ...now, earlier_analyses: [] }} view={view} />
        <ChangedNote since={since}>
          {e.claim ? (
            <>
              {after.length > 1 && after.map((h) => historyEntry(claims, now, h))}
              At the time: {e.available_then ? <>{clinicalValue(claims[e.claim], e)}<Cite id={e.claim} /></> : e.then_note?.text}
            </>
          ) : (
            <>At the time: {e.missing?.text}</>
          )}
        </ChangedNote>
      </span>
    );
  }
  if (!e.claim) {
    return (
      <span className="block">
        {label}
        <span className="text-slate-500">{e.missing?.text}</span>
        {!!e.other_lines?.length && (
          <details className="mt-0.5 text-[12px]">
            <summary className="cursor-pointer text-[11px] font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">Results from other lines</summary>
            <span className="mt-1 block border-l-2 border-amber-200 pl-2 dark:border-amber-800">
              {e.other_lines.map((x, i) => (
                <ResultView key={i} e={x} mode={mode} view={view} since={since} />
              ))}
            </span>
          </details>
        )}
      </span>
    );
  }
  if (mode === "then" && !e.available_then) {
    return (
      <span className="block">
        {label}
        <span className="text-slate-500">{e.then_note?.text}</span>
      </span>
    );
  }
  return (
    <span className="block">
      {label}
      <ResultValue x={e} view={view} />
      {mode === "today" && !e.available_then && (
        <span className="ml-1 rounded bg-amber-50 px-1 text-[10px] font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">Changed since {since}: published {monthLabel(e.available_from)}</span>
      )}
      <ResultMeta x={e} view={view} />
    </span>
  );
}

function TrialLine({ t }: { t: TrialSummary }) {
  return (
    <span className="text-slate-600 dark:text-slate-400">
      {t.results}. Tests {t.drugs.join(", ")} ({t.phase}); primary endpoint: {t.primary_endpoint}.{" "}
      <span title={t.recruiting_text}>Recruiting at the decision date: {t.recruiting}.</span>
    </span>
  );
}

function ResultsNote({ o }: { o: ReviewOption }) {
  if (!o.results_note && !o.data_gap) return null;
  if (!o.results_note)
    return <span className="mb-1 block rounded bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/20 dark:text-amber-100">{o.data_gap}</span>;
  return (
    <span className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
      <TemplateText t={o.results_note} />
      {!!o.results_missing?.length && (
        <span className="block">
          Missing from the record:{" "}
          {o.results_missing.map((m, i) => (
            <Fragment key={m}>
              {i > 0 && ", "}
              <a href={`#missing-${slug(m)}`} onClick={(e) => { e.preventDefault(); window.dispatchEvent(new CustomEvent(OPEN_MISSING, { detail: `missing-${slug(m)}` })); }} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">{m}</a>
            </Fragment>
          ))}
        </span>
      )}
    </span>
  );
}

// Asks the review page to open its collapsed missing-details section and scroll to one detail.
const OPEN_MISSING = "pharmasight:open-missing";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// "What it showed": one line per goal, the same measure for every option at this decision point (design 6.2).
function ResultsBlock({ o, r, mode, view }: { o: ReviewOption; r: Review; mode: Mode; view: ViewMode }) {
  const results = (mode === "today" ? o.panel_today : o.panel).results;
  if (o.trial_summary) return <TrialLine t={o.trial_summary} />;
  if (!results.length) return <span className="text-slate-500">No results collected.</span>;
  return (
    <div>
      <ResultsNote o={o} />
      <ul className="space-y-1.5">
        {r.goals.map((g) => {
          const rows = results.filter((x) => x.goal === g.id);
          if (!rows.length) return null;
          return (
            <li key={g.id} className="grid gap-x-3 sm:grid-cols-[9rem_1fr]">
              <span className="text-xs font-semibold text-slate-500">{g.label}</span>
              <span className="min-w-0 space-y-1">
                {rows.map((x, i) => (
                  <ResultView key={i} e={x} mode={mode} view={view} since={r.evidence_date_label} />
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function OptionCard({ o, mode }: { o: ReviewOption; mode: "then" | "today" }) {
  const { claims } = useData();
  const prefs = usePrefs();
  const ev = mode === "then" ? o.evidence_then : [...o.evidence_then, ...o.evidence_later];
  return (
    <div className={cx("rounded-xl border p-4", o.chosen ? "border-ai-200 bg-ai-50/30 dark:border-ai-700/50 dark:bg-ai-700/10" : "border-line dark:border-slate-800")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap gap-1.5">
            {o.chosen && <Badge tone="ai">Chosen</Badge>}
            {o.category !== "Chosen" && <Badge>{o.category}</Badge>}
          </div>
          <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">{o.page ? <Link to={o.page} className="hover:underline">{o.name}</Link> : o.name}</h3>
        </div>
        {o.window && !o.approvals && (
          <div className="text-right text-xs">
            <Badge tone={o.window.status === "possibly open" ? "emerald" : o.window.status === "not yet open" ? "slate" : "amber"}>{o.window.status}</Badge>
            <div className="mt-1 flex items-center justify-end gap-1 text-slate-500">
              <MapPin className="h-3 w-3" /> {o.window.us_sites ? "US sites" : `No US sites`}
            </div>
          </div>
        )}
      </div>
      {o.approvals && (
        <ul className="mt-2 space-y-1">
          {o.approvals.map((a) => (
            <li key={a.approval} className="flex items-start gap-1.5 text-sm">
              {a.in_force ? <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /> : <History className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />}
              <span>
                FDA {dayLabel(a.date)}: {a.in_force ? "approved by this date" : "not yet approved at this date"}
                {a.claim && <Cite id={a.claim} />}
              </span>
            </li>
          ))}
        </ul>
      )}
      {o.availability && <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">{o.availability}</p>}
      {o.window && !o.approvals && <p className="mt-2 text-xs text-slate-500">{o.window.text}</p>}
      {ev.length > 0 && (
        <div className="mt-2 text-xs text-slate-500">
          Evidence:{" "}
          {Object.entries(
            ev.reduce<Record<string, string[]>>((acc, cid) => {
              const k = /^[A-Z-]+$/.test(claims[cid].endpoint) ? outcomeName(claims[cid], prefs.vocabulary).replace(/ \(.*\)$/, "") : claims[cid].endpoint;
              (acc[k] ??= []).push(cid);
              return acc;
            }, {}),
          ).map(([k, ids], i) => (
            <span key={k}>
              {i > 0 && ", "}
              {k}
              {ids.map((cid) => (
                <Cite key={cid} id={cid} />
              ))}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function PanelField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-4 gap-y-0.5 py-2 sm:grid-cols-[11rem_1fr]">
      <dt className="text-xs font-semibold text-slate-500">{label}</dt>
      <dd className="min-w-0 text-sm text-slate-800 dark:text-slate-200">{children}</dd>
    </div>
  );
}

// Same six fields for every option, as of the decision date (design 6.2). Information only: no ranking words or scores.
// What differs between the panel at the decision date and today, compared on meaning (not on "as of" wording).
function panelChanges(then: EvidencePanel, now: EvidencePanel) {
  return {
    fda: then.fda.status !== now.fda.status,
    strength: then.strength.level !== now.strength.level || (then.strength.patients ?? null) !== (now.strength.patients ?? null),
    head_to_head: then.head_to_head.items.map((i) => i.with).join() !== now.head_to_head.items.map((i) => i.with).join(),
    latest: then.latest.date !== now.latest.date,
  };
}

function EvidencePanelCard({ o, r, rec, mode, view, open, onToggle }: { o: ReviewOption; r: Review; rec: PatientRecord; mode: Mode; view: ViewMode; open: boolean; onToggle?: () => void }) {
  const then = o.panel;
  const panel = mode === "today" ? o.panel_today : o.panel;
  const changed = mode === "today" ? panelChanges(then, o.panel_today) : null;
  const { fda, strength, head_to_head, guideline, latest, fit } = panel;
  const since = r.evidence_date_label;
  const { claims, app } = useData();
  const elig = fit.eligibility.map((e) => ({ ...e, ...evaluate(e.claim, rec, r.id, e, { claims, classes: app.drug_classes }) }));
  const anyChange = changed && Object.values(changed).some(Boolean);
  return (
    <li id={`card-${o.id}`} className={cx("scroll-mt-20 rounded-xl border px-4 py-2", o.chosen ? "border-ai-200 dark:border-ai-700/50" : "border-line dark:border-slate-800")}>
      <div className={cx("flex flex-wrap items-baseline justify-between gap-2 py-1.5", open && "border-b border-line dark:border-slate-800")}>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          {onToggle && (
            <button onClick={onToggle} aria-expanded={open} className="mr-1 inline-flex align-middle text-slate-400 hover:text-slate-700" aria-label={open ? `Collapse ${o.name}` : `Expand ${o.name}`}>
              {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
          )}
          {o.page ? <Link to={o.page} className="hover:underline">{o.name}</Link> : o.name}
          {o.chosen && <span className="font-normal text-slate-500"> (chosen)</span>}
        </h3>
        <span className="flex items-center gap-2 text-xs text-slate-500">
          {anyChange && <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">Changed since {since}</span>}
          {!o.chosen && o.category}
        </span>
      </div>
      {open && (
      <dl className="divide-y divide-line dark:divide-slate-800">
        {o.what_it_is && (
          <PanelField label="What it is">
            <TemplateText t={o.what_it_is.text} />
            {o.what_it_is.page && (
              <Link to={o.what_it_is.page} className="ml-1.5 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                About this option
              </Link>
            )}
          </PanelField>
        )}
        <PanelField label="FDA status">
          <span className="font-medium">{fda.status}</span>
          {fda.text && (
            <span className="block text-slate-600 dark:text-slate-400">
              <TemplateText t={fda.text} />
            </span>
          )}
          {fda.detail && <span className="block text-xs text-slate-500">{fda.detail}</span>}
          {o.window && !o.approvals && (
            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <Badge tone={o.window.status === "possibly open" ? "emerald" : o.window.status === "not yet open" ? "slate" : "amber"}>{o.window.status}</Badge>
              <MapPin className="h-3 w-3" /> {o.window.us_sites ? "US sites" : "No US sites"}
            </span>
          )}
          {o.availability && <span className="block text-xs text-emerald-700 dark:text-emerald-300">{o.availability}</span>}
          {changed?.fda && <ChangedNote since={since}>At the time: {then.fda.status}</ChangedNote>}
        </PanelField>
        <PanelField label="Strength of evidence">
          {strength.level ? (
            <>
              <span className="font-medium">{strength.level}</span>
              {strength.patients ? `, ${strength.patients} patients` : ", number of patients not stated in the cited data"}
              {strength.patients_source?.claim ? <Cite id={strength.patients_source.claim} /> : strength.claim && <Cite id={strength.claim} />}
              {strength.patients_source?.trial && <span className="block text-xs text-slate-500">Patient count from the {strength.patients_source.trial} registry record.</span>}
            </>
          ) : (
            <span className="text-slate-500">{strength.text}</span>
          )}
          {changed?.strength && (
            <ChangedNote since={since}>
              At the time: {then.strength.level ? `${then.strength.level}${then.strength.patients ? `, ${then.strength.patients} patients` : ""}` : then.strength.text}
              {then.strength.claim && <Cite id={then.strength.patients_source?.claim ?? then.strength.claim} />}
            </ChangedNote>
          )}
        </PanelField>
        <PanelField label="Head-to-head comparison">
          {head_to_head.items.length ? (
            head_to_head.items.map((h) => (
              <span key={h.with} className="block">
                <TemplateText t={h.text} />
              </span>
            ))
          ) : (
            <span className="text-slate-500">{head_to_head.text}</span>
          )}
          {changed?.head_to_head && (
            <ChangedNote since={since}>
              At the time: {then.head_to_head.items.length ? then.head_to_head.items.map((h) => <TemplateText key={h.with} t={h.text} />) : then.head_to_head.text}
            </ChangedNote>
          )}
        </PanelField>
        <PanelField label="Guideline status">
          <span className="text-slate-500">{guideline}</span>
        </PanelField>
        <PanelField label="What it showed">
          <ResultsBlock o={o} r={r} mode={mode} view={view} />
        </PanelField>
        <PanelField label="Latest data">
          {latest.text ? <TemplateText t={latest.text} /> : <span className="text-slate-500">{latest.none}</span>}
          {changed?.latest && <ChangedNote since={since}>At the time: {then.latest.text ? <TemplateText t={then.latest.text} /> : then.latest.none}</ChangedNote>}
        </PanelField>
        <PanelField label={`Fit to ${rec.patient.nickname}'s profile`}>
          {!!fit.label?.length && (
            <div className="mb-2">
              <div className="text-xs font-semibold text-slate-500">FDA label conditions</div>
              {fit.label.map((g) => (
                <div key={g.claim} className="mt-1">
                  <span className="block text-xs text-slate-600 dark:text-slate-400">
                    <TemplateText t={g.quote} />
                  </span>
                  <ul className="mt-1 space-y-1">
                    {g.conditions.map((c) => {
                      const res = checkCondition(rec, c);
                      return (
                        <li key={c.label} className="flex items-start gap-2">
                          <EligPill result={res.result} />
                          <span className="min-w-0">
                            {c.label}
                            <span className="block text-xs text-slate-600 dark:text-slate-400">{rec.patient.nickname}: {res.why}</span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {fit.label_none && <span className="mb-2 block text-xs text-slate-500">FDA label conditions: {fit.label_none}</span>}
          {elig.length > 0 && fit.label?.length ? <div className="text-xs font-semibold text-slate-500">Trial entry rules</div> : null}
          {elig.length ? (
            <ul className="space-y-1.5">
              {elig.map((e) => (
                <li key={e.claim} className="flex items-start gap-2">
                  <EligPill result={e.result} />
                  <span className="min-w-0">
                    <span className="text-slate-500">{e.list === "exclusion" ? "Excluded: " : "Required: "}</span>“{e.criterion}”
                    <Cite id={e.claim} />
                    <span className="block text-xs text-slate-600 dark:text-slate-400">
                      {rec.patient.nickname}: {e.why}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : fit.label?.length || fit.label_none ? null : (
            <span className="text-slate-500">{fit.none}</span>
          )}
        </PanelField>
      </dl>
      )}
    </li>
  );
}

const FDA_SHORT: Record<string, string> = {
  "Approved by the FDA for this use": "Approved, this use",
  "Approved, but for a different use": "Approved, other use",
  "Only available in clinical trials": "Trials only",
  "Not yet approved at the time": "Not yet approved",
  "FDA status not in the sources collected": "Not in sources",
  "Not a drug treatment": "Not a drug",
};
const shortLevel = (level: string) => level.replace(/ trial$| study$/, "").replace("(dose-comparison) ", "");

// Approved options with no results for this line sit together after the others, behind one collapsed line.
// The full evidence panel for one option at a time, picked by name within its group; long lists read poorly on a phone.
function OptionDetails({ r, rec, mode, view, open, onOpen, picked, onPick }: { r: Review; rec: PatientRecord; mode: Mode; view: ViewMode; open: boolean; onOpen: () => void; picked: string; onPick: (id: string) => void }) {
  const also = new Set(r.also_approved?.options ?? []);
  const o = r.options.find((x) => x.id === picked) ?? r.options.find((x) => x.chosen)!;
  const chip = (x: ReviewOption) => (
    <button
      key={x.id}
      onClick={() => onPick(x.id)}
      aria-pressed={x.id === o.id}
      className={cx("rounded-full px-2.5 py-1 text-left text-xs font-semibold", x.id === o.id ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "bg-soft text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300")}
    >
      {x.name.split(" (")[0]}
      {x.chosen && " (chosen)"}
    </button>
  );
  return (
    <section id="option-details" className="mt-6 scroll-mt-20">
      <h2 className="text-base font-semibold">Each option's evidence panel</h2>
      <p className="mt-0.5 text-xs text-slate-500">FDA status, strength of evidence, what it showed for each goal, and how {rec.patient.nickname}'s record fits the trials, for one option at a time.</p>
      <button onClick={onOpen} aria-expanded={open} className="btn-outline mt-2 !py-1 text-xs">
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />} {open ? "Hide" : "Show"} the panel for {r.options.length} options
      </button>
      {open && (
        <div className="mt-3">
          <p className="text-xs text-slate-600 dark:text-slate-400">{r.groups_note}</p>
          {r.groups.map((g) => {
            const main = g.options.filter((id) => !also.has(id));
            const extra = g.options.filter((id) => also.has(id));
            const find = (id: string) => r.options.find((x) => x.id === id)!;
            return (
              <div key={g.id} id={`group-${g.id}`} className="mt-3 scroll-mt-20" role="group" aria-label={g.label}>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{g.label}</h3>
                <p className="mt-0.5 text-xs text-slate-500">{g.sort}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">{main.map((id) => chip(find(id)))}</div>
                {extra.length > 0 && (
                  <>
                    <p className="mt-2 text-xs text-slate-500">{r.also_approved!.text}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">{extra.map((id) => chip(find(id)))}</div>
                  </>
                )}
              </div>
            );
          })}
          <ol className="mt-3">
            <EvidencePanelCard o={o} r={r} rec={rec} mode={mode} view={view} open />
          </ol>
          {r.excluded.length > 0 && (
            <div className="mt-3 rounded-lg border border-line p-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <div className="font-semibold text-slate-700 dark:text-slate-300">FDA-approved drugs not listed above</div>
              <ul className="mt-1 space-y-0.5">
                {r.excluded.map((x) => (
                  <li key={x.drug}>
                    {x.name}: {x.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

const ALSO = "__also__";
function groupRows(r: Review, ids: string[], open: boolean): (ReviewOption | typeof ALSO)[] {
  const also = new Set(r.also_approved?.options ?? []);
  const find = (id: string) => r.options.find((x) => x.id === id)!;
  const hidden = ids.filter((id) => also.has(id));
  return [...ids.filter((id) => !also.has(id)).map(find), ...(hidden.length ? [ALSO as typeof ALSO] : []), ...(open ? hidden.map(find) : [])];
}

function AlsoRow({ r, colSpan, open, onToggle }: { r: Review; colSpan: number; open: boolean; onToggle: () => void }) {
  return (
    <tr className="border-t border-line dark:border-slate-800">
      <td colSpan={colSpan} className="px-3 py-2">
        <button onClick={onToggle} aria-expanded={open} className="flex items-start gap-1 text-left text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
          {open ? <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
          {r.also_approved!.text}
        </button>
      </td>
    </tr>
  );
}

// One row per option with the panel fields in short form; full wording on hover. Information only: no ranking.
function GlanceGrid({ r, rec, mode, view, goal, onPick, alsoOpen, onAlso }: { r: Review; rec: PatientRecord; mode: Mode; view: ViewMode; goal: string; onPick: (id: string) => void; alsoOpen: boolean; onAlso: () => void }) {
  const { claims, app } = useData();
  if (goal !== "panel") return <GoalGrid r={r} mode={mode} view={view} goal={goal} onPick={onPick} alsoOpen={alsoOpen} onAlso={onAlso} />;
  return (
    <div className="overflow-x-auto rounded-xl border border-line dark:border-slate-800">
      <table className="w-full min-w-[640px] text-left text-xs">
        <thead className="bg-soft text-[11px] text-slate-500 dark:bg-slate-900">
          <tr>
            <th className="px-3 py-2 font-medium">Option</th>
            <th className="px-2 py-2 font-medium">FDA status</th>
            <th className="px-2 py-2 font-medium">Strength of evidence</th>
            <th className="px-2 py-2 font-medium">Head-to-head</th>
            <th className="px-2 py-2 font-medium">Latest data</th>
            <th className="px-2 py-2 font-medium">Fit to {rec.patient.nickname}</th>
          </tr>
        </thead>
        <tbody>
          {r.groups.map((g) => (
            <Fragment key={g.id}>
              <tr className="border-t border-line bg-soft/60 dark:border-slate-800 dark:bg-slate-900/60">
                <td colSpan={6} className="px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">{g.label}</td>
              </tr>
              {groupRows(r, g.options, alsoOpen).map((o) => {
            if (o === ALSO) return <AlsoRow key={ALSO} r={r} colSpan={6} open={alsoOpen} onToggle={onAlso} />;
            const p = mode === "today" ? o.panel_today : o.panel;
            const ch = mode === "today" ? panelChanges(o.panel, o.panel_today) : null;
            const fit = p.fit.eligibility.map((e) => evaluate(e.claim, rec, r.id, e, { claims, classes: app.drug_classes }).result);
            const label = labelResults(rec, p);
            const mark = (on?: boolean) => on && <span title={`Changed since ${r.evidence_date_label}`} className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-500 align-middle" />;
            const strengthFull = p.strength.level ? `${p.strength.level}${p.strength.patients ? `, ${p.strength.patients} patients` : ""}` : p.strength.text ?? "";
            const h2hFull = p.head_to_head.items.length ? p.head_to_head.items.map((h) => plainTemplate(h.text, claims)).join(" ") : p.head_to_head.text ?? "";
            return (
              <tr key={o.id} onClick={() => onPick(o.id)} className={cx("cursor-pointer border-t border-line align-top hover:bg-soft dark:border-slate-800 dark:hover:bg-slate-900", o.chosen && "bg-ai-50/40 dark:bg-ai-700/10")}>
                <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">
                  {o.name}
                  {o.chosen && <span className="font-normal text-slate-500"> (chosen)</span>}
                </td>
                <td className="px-2 py-2" title={[p.fda.status, plainTemplate(p.fda.text, claims), p.fda.detail].filter(Boolean).join(" ")}>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap"><Landmark className="h-3.5 w-3.5 text-slate-400" />{FDA_SHORT[p.fda.status] ?? p.fda.status}</span>
                  {mark(ch?.fda)}
                </td>
                <td className="px-2 py-2" title={strengthFull}>
                  {p.strength.level ? shortLevel(p.strength.level) : <span className="text-slate-400">No results</span>}
                  {p.strength.patients ? <span className="text-slate-500"> · {p.strength.patients}</span> : null}
                  {mark(ch?.strength)}
                </td>
                <td className="px-2 py-2" title={h2hFull}>
                  <span className="inline-flex items-center gap-1"><GitCompare className="h-3.5 w-3.5 text-slate-400" />{p.head_to_head.items.length ? "Yes" : "No"}</span>
                  {mark(ch?.head_to_head)}
                </td>
                <td className="whitespace-nowrap px-2 py-2" title={p.latest.text ? plainTemplate(p.latest.text, claims) : p.latest.none ?? ""}>
                  {p.latest.date ? monthLabel(p.latest.date) : <span className="text-slate-400">None</span>}
                  {mark(ch?.latest)}
                </td>
                <td
                  className="whitespace-nowrap px-2 py-2"
                  title={[label.length ? countText("FDA label conditions", label) : p.fit.label_none, fit.length ? countText("Trial entry rules", fit) : null, !label.length && !fit.length && !p.fit.label_none ? p.fit.none : null].filter(Boolean).join(". ")}
                >
                  {label.length > 0 && (
                    <span className="flex items-center gap-1.5">
                      {fit.length > 0 && <span className="w-9 text-[10px] text-slate-500">Label</span>}
                      <Counts results={label} />
                    </span>
                  )}
                  {fit.length > 0 && (
                    <span className="flex items-center gap-1.5">
                      {label.length > 0 && <span className="w-9 text-[10px] text-slate-500">Trial</span>}
                      <Counts results={fit} />
                    </span>
                  )}
                  {!label.length && !fit.length && (
                    <span className="text-slate-400">{o.group === "nondrug" ? "No trial entry rules" : p.fit.label_none ? "Label not collected" : "No entry rules"}</span>
                  )}
                </td>
              </tr>
            );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Every option's result for one goal, in the panel's order (FDA status, then strength, then latest data; never by result).
function GoalGrid({ r, mode, view, goal, onPick, alsoOpen, onAlso }: { r: Review; mode: Mode; view: ViewMode; goal: string; onPick: (id: string) => void; alsoOpen: boolean; onAlso: () => void }) {
  const g = r.goals.find((x) => x.id === goal)!;
  return (
    <div className="overflow-x-auto rounded-xl border border-line dark:border-slate-800">
      <table className="w-full min-w-[560px] text-left text-xs">
        <thead className="bg-soft text-[11px] text-slate-500 dark:bg-slate-900">
          <tr>
            <th className="w-48 px-3 py-2 font-medium">Option</th>
            <th className="px-2 py-2 font-medium">{g.label}</th>
          </tr>
        </thead>
        <tbody>
          {r.groups.map((grp) => (
            <Fragment key={grp.id}>
              <tr className="border-t border-line bg-soft/60 dark:border-slate-800 dark:bg-slate-900/60">
                <td colSpan={2} className="px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">{grp.label}</td>
              </tr>
              {groupRows(r, grp.options, alsoOpen).map((o) => {
                if (o === ALSO) return <AlsoRow key={ALSO} r={r} colSpan={2} open={alsoOpen} onToggle={onAlso} />;
                const rows = (mode === "today" ? o.panel_today : o.panel).results.filter((x) => x.goal === goal);
                return (
                  <tr key={o.id} className={cx("border-t border-line align-top dark:border-slate-800", o.chosen && "bg-ai-50/40 dark:bg-ai-700/10")}>
                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">
                      <button onClick={() => onPick(o.id)} className="text-left hover:underline">{o.name}</button>
                      {o.chosen && <span className="font-normal text-slate-500"> (chosen)</span>}
                    </td>
                    <td className="px-2 py-2 text-[13px]">
                      {o.trial_summary ? (
                        <TrialLine t={o.trial_summary} />
                      ) : (
                        <>
                          <ResultsNote o={o} />
                          <span className="block space-y-1.5">
                            {rows.map((x, i) => (
                              <ResultView key={i} e={x} mode={mode} view={view} since={r.evidence_date_label} />
                            ))}
                          </span>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StandsOutList({ items, onToday }: { items: StandsOut[]; onToday: () => void }) {
  if (!items.length) return null;
  return (
    <div className="rounded-xl border border-line p-3 dark:border-slate-800">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
        <Sparkles className="h-4 w-4 text-slate-400" /> What stands out
      </h3>
      <ul className="mt-1.5 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
        {items.map((f) => (
          <li key={f.rule} className="flex gap-2">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
            <span className="min-w-0">
              {f.label && <span className="font-semibold text-slate-900 dark:text-white">{f.label}: </span>}
              {f.rule === "published-later" && <span className="font-semibold">{f.n} </span>}
              <TemplateText t={f.text} />
              {f.entries && (
                <span className="mt-0.5 block">
                  {f.entries.map((e) => (
                    <span key={e.option} className="block">
                      {e.option}: {e.level.charAt(0).toLowerCase() + e.level.slice(1)} on {e.endpoints.join(" and ")}
                      <TemplateText t={e.cites} />
                    </span>
                  ))}
                </span>
              )}
              {f.link === "today" && (
                <button onClick={onToday} className="ml-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  Show what is known today
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const FIT_ORDER: RecordCheckRow["match"][] = ["outside", "matches", "not-recorded", "not-criterion"];
const FIT_SUMMARY: Record<RecordCheckRow["match"], string> = {
  outside: "outside the trial population",
  matches: "match",
  "not-recorded": "not recorded",
  "not-criterion": "not an entry rule",
};

function MatchChip({ row }: { row: RecordCheckRow }) {
  const Icon = row.match === "matches" ? CircleCheck : row.match === "outside" ? CircleX : row.match === "not-recorded" ? CircleHelp : CircleMinus;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
      <Icon className="h-3 w-3" /> {MATCH_LABEL[row.match]}
    </span>
  );
}

function FamilyNotes({ rec, index }: { rec: PatientRecord; index: number }) {
  const { notes, update } = useTreatmentNotes(rec, index);
  const toast = useToast();
  const [text, setText] = useState(notes.lookback ?? "");
  const [editing, setEditing] = useState(!notes.lookback);
  if (isArchived(rec))
    return (
      <section className="mt-4 rounded-xl border border-line p-4 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Your notes</h2>
          <ReadOnly />
        </div>
        {notes.lookback ? <p className="mt-2 whitespace-pre-line rounded-lg bg-soft p-3 text-sm dark:bg-slate-900">{notes.lookback}</p> : <p className="mt-2 text-sm text-slate-500">No notes were written before {rec.patient.nickname} was archived.</p>}
      </section>
    );
  return (
    <section className="mt-4 rounded-xl border border-line p-4 dark:border-slate-800">
      <h2 className="text-base font-semibold">Your notes</h2>
      <p className="text-xs text-slate-500">What the doctors said, {rec.patient.nickname}'s wishes, or your own thoughts. Only you can see this.</p>
      {editing ? (
        <>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="For example: Mom wanted to try one more treatment so she could see her granddaughter's graduation." className="mt-2 w-full rounded-lg border border-line bg-white p-2.5 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900" />
          <div className="mt-2 flex gap-2">
            <button
              onClick={() => {
                update({ lookback: text }, "Look-back notes updated");
                setEditing(false);
                toast("Saved");
              }}
              disabled={!text.trim()}
              className="btn-primary disabled:opacity-50"
            >
              Save
            </button>
            {notes.lookback && (
              <button onClick={() => setEditing(false)} className="btn-ghost">
                Cancel
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 whitespace-pre-line rounded-lg bg-soft p-3 text-sm dark:bg-slate-900">{notes.lookback}</p>
          <button onClick={() => setEditing(true)} className="mt-2 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
            Edit
          </button>
        </>
      )}
    </section>
  );
}

export function ReviewPage() {
  const { id = "mom", dp } = useParams();
  const { claims, app, vocabulary } = useData();
  const allReviews = useLoaded("reviews");
  const seeds = useLoaded("vault");
  const { get } = usePatients();
  const prefs = usePrefs();
  const [params] = useSearchParams();
  // ?view=today opens the "What is known today" view (used by the guided demo).
  const [mode, setMode] = useState<Mode>(params.get("view") === "today" ? "today" : "then");
  const view = params.get("view");
  useEffect(() => {
    if (view === "today" || view === "then") setMode(view);
  }, [view]);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [picked, setPicked] = useState("");
  const [showFit, setShowFit] = useState(false);
  const [showMissing, setShowMissing] = useState(false);
  useEffect(() => {
    const open = (e: Event) => {
      setShowMissing(true);
      const target = (e as CustomEvent<string>).detail;
      setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    };
    window.addEventListener(OPEN_MISSING, open);
    return () => window.removeEventListener(OPEN_MISSING, open);
  }, []);
  const [goal, setGoal] = useState("panel");
  const [alsoOpen, setAlsoOpen] = useState(false);
  useEffect(() => {
    setAlsoOpen(false);
    setDetailsOpen(false);
    setShowMissing(false);
    setShowFit(false);
    setPicked("");
  }, [id, dp]);
  const rec = get(id);
  const reviews = rec ? allReviews[rec.id] : undefined;
  const seed = rec ? seeds.find((s) => s.id === rec.id) : undefined;
  const r = reviews?.decision_points.find((x) => x.id === dp);
  const facets = useMemo(() => (rec && dp ? chipsFromFacets(searchFacets(rec, dp), vocabulary) : []), [rec, dp, vocabulary]);
  if (!rec) return <NotFound />;
  if (!rec.hasReviews || !reviews || !seed || !r) return <Navigate to={`/search?patient=${rec.id}&dp=${dp ?? ""}`} replace />;
  const chosen = r.options.find((o) => o.chosen)!;
  const fields = allFields(rec);
  const seedFields = allFields(seed);
  const missing = r.missing_data.filter((m) => {
    const f = fields.find((x) => fieldName(x) === m.field);
    const seed = seedFields.find((x) => fieldName(x) === m.field);
    return !f || isMissing(f) || JSON.stringify(f) === JSON.stringify(seed);
  });
  const added = r.missing_data.length - missing.length;
  const checks = recordChecks(rec, r, { claims, classes: app.drug_classes });
  const txIndex = rec.oncology.treatments.findIndex((t) => t.decision_point === r.id);
  const draft = txIndex >= 0 ? draftFor(rec, txIndex, seed.oncology.treatments, r.story_source === "record" ? r.story : undefined) : { story: r.story, cited: true };
  const name = rec.patient.nickname;
  const chosenShort = chosen.name.charAt(0).toLowerCase() + chosen.name.split(" (")[0].slice(1);
  const openCard = (oid: string) => {
    setDetailsOpen(true);
    setPicked(oid);
    setTimeout(() => document.getElementById("option-details")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const showToday = () => {
    setMode("today");
    setTimeout(() => document.getElementById("known-today")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  return (
    <CitationScope>
      <Main
        right={
          <>
            <SideCard title={`Details used for ${name}`}>
              <div className="flex flex-wrap gap-1">
                {facets.map((c) => (
                  <span key={c.facet} className="chip">
                    {c.label}
                  </span>
                ))}
              </div>
              <Link to={`/search?patient=${rec.id}&dp=${r.id}`} className="btn-outline mt-3 w-full">
                <Search className="h-4 w-4" /> Search with these details
              </Link>
            </SideCard>
            <SideCard title="Support">
              <ul className="space-y-2">
                {app.support.slice(0, 3).map((s) => (
                  <li key={s.url}>
                    <a href={s.url} target="_blank" rel="noreferrer" className="link">
                      {s.name}
                    </a>
                    <span className="block text-[11px] text-slate-500">{s.publisher}</span>
                  </li>
                ))}
              </ul>
            </SideCard>
            <Disclaimer />
          </>
        }
      >
        <Link to={`/patients/${rec.id}`} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:underline">
          <ArrowLeft className="h-3 w-3" /> {name}
        </Link>
        {isArchived(rec) && (
          <div className="mt-2">
            <ArchivedNotice rec={rec} restore={false} />
          </div>
        )}
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs text-slate-500">
              ≈ {r.evidence_date_label} · {name} was {r.age_at_decision}
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {r.title}: {r.summary.charAt(0).toLowerCase() + r.summary.slice(1)}
            </h1>
          </div>
          <div className="flex gap-1">
            {reviews.decision_points.map((x) => (
              <Link key={x.id} to={`/patients/${rec.id}/review/${x.id}`} className={cx("rounded-full px-2.5 py-1 text-xs font-semibold", x.id === r.id ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "bg-soft text-slate-600 hover:bg-slate-200 dark:bg-slate-800")}>
                {x.title}
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft p-2.5 dark:bg-slate-900">
          <span className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
            <CalendarClock className="h-4 w-4 text-ai-600" />
            {mode === "then" ? `Only evidence public by ${r.evidence_date_label} is used.` : `Showing what is known in ${r.today_label}.`}
          </span>
          <Segmented value={mode} onChange={setMode} options={[{ id: "then", label: "Evidence at the time" }, { id: "today", label: "What is known today" }]} />
        </div>
        {mode === "today" && (
          <div className="mt-2">
            <Notice tone="amber" title={`What is known today (${r.today_label}): a separate view`}>
              The review of this decision stays anchored to {r.evidence_date_label} and uses only evidence public then. This view adds later results; values that differ are marked “Changed since {r.evidence_date_label}”. Switch back with “Evidence at the time”.
            </Notice>
          </div>
        )}

        <section className="mt-4 rounded-xl border border-line p-4 dark:border-slate-800">
          <h2 className="mb-2 text-base font-semibold">What happened</h2>
          {txIndex >= 0 ? <DecisionSummary rec={rec} index={txIndex} draft={draft.story} cited={draft.cited} /> : <p className="text-sm text-slate-500">This treatment is no longer in {name}'s record.</p>}
        </section>

        <h2 id="evidence-at-the-time" className="mt-6 scroll-mt-20 text-base font-semibold">{mode === "then" ? "The evidence at the time" : "The evidence, with what is known today"}</h2>
        <p className="mt-0.5 text-xs text-slate-500">{mode === "then" ? `Only evidence public by ${r.evidence_date_label} is counted.` : `Later results are marked “later”, and values that changed are marked “Changed since ${r.evidence_date_label}”.`}</p>

        <section className="mt-4">
          <p className="text-base font-semibold leading-snug text-slate-900 dark:text-white">{r.question}</p>
          <ul className="mt-2 space-y-2 text-sm leading-relaxed">
            {r.bullets.map((b, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ai-500" />
                <span>
                  <TemplateText t={b} />
                </span>
              </li>
            ))}
          </ul>
        </section>

        {rec.patient.status === "deceased" && (
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-violet-50 p-3 text-sm text-violet-900 dark:bg-violet-900/20 dark:text-violet-100">
            <Flower2 className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{r.framing}</p>
          </div>
        )}

        <h2 className="mt-6 mb-2 text-base font-semibold">What was chosen</h2>
        <OptionCard o={chosen} mode={mode} />

        <section className="mt-4 rounded-xl border border-line p-4 dark:border-slate-800">
          <h2 className="text-base font-semibold">{name}'s record and who {chosenShort} was studied in</h2>
          <p className="mt-0.5 text-xs text-slate-500">Each row compares one detail from {name}'s record with the FDA-approved use and the main trial's entry rules for {chosenShort}, the option chosen. Change a detail in the record and the row updates.</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {FIT_ORDER.filter((k) => checks.some((c) => c.match === k)).map((k) => (
              <span key={k} className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {checks.filter((c) => c.match === k).length} {FIT_SUMMARY[k]}
              </span>
            ))}
          </div>
          <button onClick={() => setShowFit(!showFit)} aria-expanded={showFit} className="btn-outline mt-2 !py-1 text-xs">
            {showFit ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />} {showFit ? "Hide" : "Show"} the {checks.length} details
          </button>
          {showFit && (
          <ul className="mt-3 divide-y divide-line dark:divide-slate-800">
            {checks.map((row) => (
              <li key={row.label} className="py-2.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{row.label}</span>
                  <MatchChip row={row} />
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {row.input.kind === "record" ? (
                    <>
                      {name}'s record: {row.input.name} ={" "}
                      <span className="font-medium text-slate-700 dark:text-slate-300">{row.input.value ?? "Not recorded"}</span>
                      {row.input.value && ` (${row.input.status})`}
                      {!isArchived(rec) && (
                        <>
                          {" · "}
                          <Link to={`/patients/${rec.id}/edit`} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
                            {row.input.value ? "Change" : "Add"}
                          </Link>
                        </>
                      )}
                    </>
                  ) : (
                    <>Checked against the trial's entry rules using {name}'s record.</>
                  )}
                </p>
                <p className="mt-1 text-slate-700 dark:text-slate-300">
                  <span className="text-slate-500">What the evidence says: </span>
                  <TemplateText t={row.evidence} citeOnce />
                </p>
              </li>
            ))}
          </ul>
          )}
        </section>


        <section className="mt-6">
          <h2 className="text-base font-semibold">{mode === "then" ? `Where each option stood in ${r.evidence_date_label}` : `What is known about each option in ${r.today_label}`}</h2>
          <div className="mt-2">
            <StandsOutList items={r.stands_out} onToday={showToday} />
          </div>
          <p className="mt-3 text-xs text-slate-500">Sorted by FDA status, then strength of evidence, then latest data, not by which is best or by result size. Options are in two groups, drug treatments and care that isn't a drug treatment. Select an option to open its full evidence panel below.</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Show">
              <span className="mr-1 text-xs text-slate-500">Show:</span>
              {[{ id: "panel", label: "Where each option stood" }, ...r.goals].map((g) => (
                <button
                  key={g.id}
                  onClick={() => setGoal(g.id)}
                  aria-pressed={goal === g.id}
                  className={cx("rounded-full px-2.5 py-1 text-xs font-semibold", goal === g.id ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "bg-soft text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300")}
                >
                  {g.label}
                </button>
              ))}
            </div>
            {goal !== "panel" && (
              <Segmented value={prefs.view} onChange={(v) => prefs.set("view", v)} options={[{ id: "plain", label: "Plain" }, { id: "clinical", label: "Clinical" }]} />
            )}
          </div>
          <div className="mt-1.5">
            <GlanceGrid r={r} rec={rec} mode={mode} view={prefs.view} goal={goal} onPick={(id) => { if (r.also_approved?.options.includes(id)) setAlsoOpen(true); openCard(id); }} alsoOpen={alsoOpen} onAlso={() => setAlsoOpen(!alsoOpen)} />
          </div>
          <div className="mt-3">
            <Notice tone="amber" title="Results come from different trials and are not directly comparable.">
              Each option's results come from its own studies, with different patients and methods. <Aid id="not-comparable" />
            </Notice>
          </div>
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-soft p-3 text-sm text-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            {r.limitation}
          </p>
        </section>

        {mode === "today" && (
          <>
            <h2 id="known-today" className="mt-6 mb-2 scroll-mt-20 text-base font-semibold">What is known today</h2>
            <ul className="space-y-2 text-sm">
              {r.known_today.map((k) => (
                <li key={k.claim} className="flex gap-2">
                  <Badge tone="ai" className="!py-0">{monthLabel(k.available_from)}</Badge>
                  <span>
                    {k.why} <span className="text-slate-500">({claims[k.claim].endpoint})</span>
                    <Cite id={k.claim} />
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        <OptionDetails r={r} rec={rec} mode={mode} view={prefs.view} open={detailsOpen} onOpen={() => setDetailsOpen(!detailsOpen)} picked={picked} onPick={setPicked} />

        <h2 className="mt-6 mb-2 flex items-center gap-2 text-base font-semibold">
          <TriangleAlert className="h-4 w-4 text-amber-500" /> Missing details that would change this review
        </h2>
        {added > 0 && (
          <div className="mb-2">
            <Notice tone="emerald" title={`${added} detail${added > 1 ? "s" : ""} added since this review was made.`}>
              Eligibility checks above already use them.
            </Notice>
          </div>
        )}
        {missing.length ? (
          <>
            <button onClick={() => setShowMissing(!showMissing)} aria-expanded={showMissing} className="btn-outline !py-1 text-xs">
              {showMissing ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />} {showMissing ? "Hide" : "Show"} {missing.length} missing detail{missing.length > 1 ? "s" : ""}
            </button>
            {showMissing && (
              <>
                <ul className="mt-3 grid gap-2 md:grid-cols-2">
                  {missing.map((m) => (
                    <li key={m.field} id={`missing-${slug(m.field)}`} className="scroll-mt-20 rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-sm dark:border-amber-800 dark:bg-amber-900/10">
                      <div className="font-medium">{m.field}</div>
                      <div className="text-xs text-slate-600 dark:text-slate-400">
                        {m.why ?? "Not recorded"}
                        {m.claim && <Cite id={m.claim} />}
                      </div>
                    </li>
                  ))}
                </ul>
                {isArchived(rec) ? (
                  <p className="mt-3">
                    <ReadOnly what="Can't add details" />
                  </p>
                ) : (
                  <Link to={`/patients/${rec.id}/edit`} className="btn-outline mt-3">
                    Add these details
                  </Link>
                )}
              </>
            )}
          </>
        ) : (
          <p className="text-sm text-slate-500">Nothing missing for this decision.</p>
        )}

        {txIndex >= 0 && <FamilyNotes rec={rec} index={txIndex} />}

        <h2 className="mt-6 mb-2 text-base font-semibold">Questions for your care team</h2>
        {r.questions.length ? (
          <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
            {r.questions.map((q, i) => (
              <li key={i}>
                <TemplateText t={q} />
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-slate-500">
            No questions were generated: the record has no missing detail with cited evidence, and the chosen option's entry rules and label conditions are met or not collected.
          </p>
        )}
        <References />
      </Main>
    </CitationScope>
  );
}
