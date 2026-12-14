import { useData } from "../lib/data";
import { monthLabel, pick, trimZeros } from "../lib/claims";
import { valueOf, type PatientRecord } from "../lib/patients";
import type { CourseBaseline, Review, ReviewResult } from "../lib/types";
import { Cite, TemplateText } from "./evidence";
import { cx } from "./ui";

// Months since year 0 for a "YYYY-MM" record date.
const ym = (s: string) => {
  const [y, m] = s.split("-").map(Number);
  return y * 12 + ((m || 1) - 1);
};
const thisMonth = () => {
  const d = new Date();
  return d.getFullYear() * 12 + d.getMonth();
};

export function duration(months: number): string {
  if (months < 1) return "less than a month";
  const y = Math.floor(months / 12);
  const m = months % 12;
  const part = (n: number, w: string) => (n ? `${n} ${w}${n > 1 ? "s" : ""}` : "");
  return [part(y, "year"), part(m, "month")].filter(Boolean).join(" ");
}
// A trial median in words: years and months once it passes a year ("about 2 years 2 months"), as decimals below.
const medianWords = (m: Median) => (m.months >= 12 ? `about ${duration(Math.round(m.months))}` : `${m.value} months`);
const medianShort = (m: Median) => (m.months >= 12 ? short(Math.round(m.months)) : `${m.value} mo`);
const short = (months: number) => (months < 1 ? "<1 mo" : months < 12 ? `${months} mo` : `${Math.floor(months / 12)} yr${months % 12 ? ` ${months % 12} mo` : ""}`);

interface Median {
  months: number;
  value: string;
  claim: string;
  trial: string;
  different: string[] | null;
  later: string | null;
}

// The chosen option's median for a goal at a decision point, as the review selected it: the line rule and "matching
// patients first" already applied. A result published after the decision is kept and marked with its date.
function medianFor(r: Review | undefined, goal: "control" | "survival", claims: ReturnType<typeof useData>["claims"]): Median | null {
  const o = r?.options.find((x) => x.chosen);
  const rows = (o?.panel.results ?? []).filter((x: ReviewResult) => x.goal === goal && x.kind === "median" && x.claim && x.selector);
  const best = rows.find((x) => !x.flags?.different) ?? rows[0];
  if (!best?.claim || !claims[best.claim]) return null;
  const value = pick(claims[best.claim], best.selector!).value;
  const months = Number(value);
  if (!Number.isFinite(months)) return null;
  return {
    months,
    value: trimZeros(value),
    claim: best.claim,
    trial: best.trial ?? "its main trial",
    different: best.flags?.different ? (best.flags.reasons?.length ? best.flags.reasons : ["see the review"]) : null,
    later: best.available_then === false && best.available_from ? monthLabel(best.available_from) : null,
  };
}

// Stage at diagnosis as SEER's summary stages read it: distant, regional, or localized ("locally advanced" is regional).
function stageOf(stage: string): string {
  if (/\biv\b|metastatic|distant/i.test(stage)) return "metastatic";
  if (/regional|lymph node|locally advanced|stage ii|stage iii/i.test(stage)) return "regional";
  if (/localized|stage i\b|stage 1\b/i.test(stage)) return "localized";
  return /advanced/i.test(stage) ? "metastatic" : "";
}

// Record details a population baseline can require (design 9.3): site and histology from the diagnosis, stage at
// diagnosis, and the biomarkers recorded positive.
function traits(rec: PatientRecord) {
  const site = (valueOf(rec, "site") ?? "").toLowerCase();
  const hist = valueOf(rec, "histology") ?? "";
  return {
    site: /lung|bronch/.test(site) ? "lung" : /breast/.test(site) ? "breast" : site,
    histology: /non-small|nsclc/i.test(hist) || (/lung/.test(site) && /adenocarcinoma|squamous/i.test(hist)) ? "nsclc" : hist.toLowerCase(),
    stage: stageOf(valueOf(rec, "stage") ?? ""),
    biomarkers: rec.oncology.biomarkers.filter((b) => /^positive/i.test(b.result ?? "")).map((b) => b.key),
  };
}

interface Baseline extends CourseBaseline {
  months: number;
  shown: string;
}

// The collected baselines whose details all match the record, each with its time point in months read from its claim.
function baselinesFor(rec: PatientRecord, all: CourseBaseline[], claims: ReturnType<typeof useData>["claims"]): Baseline[] {
  const t = traits(rec);
  return all.flatMap((b) => {
    const w = b.when;
    if ((w.site && w.site !== t.site) || (w.histology && w.histology !== t.histology) || (w.stage && w.stage !== t.stage) || (w.biomarker && !t.biomarkers.includes(w.biomarker))) return [];
    const c = claims[b.claim];
    if (!c) return [];
    const value = Number(pick(c, b.value).value);
    const at = b.kind === "rate" ? Number(pick(c, b.at!).value) * (b.at_unit === "years" ? 12 : 1) : value;
    if (!Number.isFinite(value) || !Number.isFinite(at)) return [];
    const when = b.at_unit === "years" ? `${pick(c, b.at!).value} yr` : `${trimZeros(pick(c, b.at ?? b.value).value)} mo`;
    return [{ ...b, months: at, shown: b.kind === "rate" ? `${trimZeros(pick(c, b.value).value)}% at ${when}` : `median ${trimZeros(pick(c, b.value).value)} mo` }];
  });
}

const LINE_TONES = ["bg-brand-600", "bg-sky-600", "bg-violet-600", "bg-amber-600", "bg-rose-600"];

// Compact course of illness: time from diagnosis and time on each treatment, from the record, against the median its
// trial reported (half of people reached it). Built only from the record and the review's cited results.
export function CourseChart({ rec, reviews }: { rec: PatientRecord; reviews?: { decision_points: Review[] } }) {
  const { claims, app } = useData();
  const dx = valueOf(rec, "diagnosis_date");
  const lines = rec.oncology.treatments.filter((t) => t.start);
  if (!dx || !lines.length) return null;
  const name = rec.patient.nickname;
  const deceased = rec.patient.status === "deceased";
  const died = deceased ? rec.patient.date_of_death ?? null : null;
  const start = ym(dx);
  const end = died ? ym(died) : deceased ? Math.max(...lines.map((t) => ym(t.stop ?? t.start!))) : thisMonth();
  const total = end - start;
  // Remission recorded on the record (a living patient), as months from diagnosis.
  const remission = !deceased && rec.patient.remission_date ? ym(rec.patient.remission_date) - start : null;
  const rows = lines.map((t, i) => {
    const s = ym(t.start!) - start;
    const stop = t.stop ? ym(t.stop) - start : deceased ? total : thisMonth() - start;
    const review = reviews?.decision_points.find((d) => d.id === t.decision_point);
    return { t, i, s, len: Math.max(0, stop - s), ongoing: !t.stop && !deceased, pfs: medianFor(review, "control", claims) };
  });
  const os = medianFor(reviews?.decision_points.find((d) => d.id === lines[0].decision_point), "survival", claims);
  const baselines = baselinesFor(rec, app.course_baselines ?? [], claims);
  const domain = Math.max(total, os ? rows[0].s + os.months : 0, ...rows.map((r) => (r.pfs ? r.s + r.pfs.months : 0)), ...baselines.map((b) => b.months), 12) * 1.04;
  const pct = (m: number) => `${Math.min(100, (m / domain) * 100)}%`;
  const firstYear = Math.floor(start / 12) + 1;
  const years = Array.from({ length: Math.floor((start + domain) / 12) - firstYear + 1 }, (_, k) => firstYear + k).filter((y) => y * 12 - start <= domain);
  const approx = rec.patient.dates_confidence !== "exact" || (died && rec.patient.date_of_death_status !== "exact");
  const first = rows[0];

  return (
    <section className="rounded-xl border border-line p-4 dark:border-slate-800">
      <h2 className="text-base font-semibold">Course of illness</h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {deceased
          ? died
            ? `${name} lived about ${duration(total)} after diagnosis in ${monthLabel(dx)}${approx ? " (approximate dates)" : ""}.`
            : `${name} lived at least ${duration(total)} after diagnosis in ${monthLabel(dx)}; the record has no date of death.`
          : `${name} has lived ${duration(total)} since diagnosis in ${monthLabel(dx)}${approx ? " (approximate dates)" : ""}${remission !== null ? `, and has been in remission since ${monthLabel(rec.patient.remission_date!)}` : ""}.`}{" "}
        {first.t.display.split(" (")[0]} was taken for {first.ongoing ? "" : "about "}
        {duration(first.len)}
        {first.ongoing ? " so far" : first.t.stop_reason ? ` until ${first.t.stop_reason.charAt(0).toLowerCase()}${first.t.stop_reason.slice(1).split(";")[0].replace(/\.$/, "")}` : ""}
        {first.pfs && (
          <>
            ; in {first.pfs.trial}, half of people went {medianWords(first.pfs)} or longer without the cancer growing
            <Cite id={first.pfs.claim} />
          </>
        )}
        .
      </p>

      <div className="mt-4 space-y-3">
        {baselines.map((b) => (
          <div key={b.id} data-baseline={b.id}>
            <ChartRow
              label={b.label}
              sub={b.shown}
              bar={<div className="absolute inset-y-0 left-0 rounded-full bg-slate-200 dark:bg-slate-700" style={{ width: pct(b.months) }} />}
              median={b.kind === "rate" ? <RateMarker to={pct(b.months)} /> : <MedianLine left="0%" to={pct(b.months)} />}
            />
            <MedianNote
              at={pct(b.months)}
              main={
                <span>
                  <TemplateText t={b.note} citeOnce />
                </span>
              }
            />
          </div>
        ))}
        <div>
          <ChartRow
          label="Diagnosis with treatment"
            sub={died || !deceased ? short(total) + (deceased ? "" : ", ongoing") : `at least ${short(total)}`}
            title={`${monthLabel(dx)} to ${died ? monthLabel(died) : deceased ? "the last date in the record" : "today"}`}
            bar={<div className={cx("absolute inset-y-0 left-0 rounded-full bg-slate-700 dark:bg-slate-300", !deceased && "bg-gradient-to-r from-slate-700 to-slate-400")} style={{ width: pct(total) }} />}
            median={
              <>
                {os && <MedianLine from="0%" to={pct(rows[0].s + os.months)} left={pct(rows[0].s)} />}
                {remission !== null && <div data-remission className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded bg-emerald-600" style={{ left: pct(remission) }} title="Remission recorded" />}
              </>
            }
          />
          {os && (
            <MedianNote
              at={pct(rows[0].s + os.months)}
              main={<MedianValue label={`Median survival in ${os.trial}`} m={os} />}
              extra={
                (os.later || os.different) && (
                  <>
                    {os.later && <span className="text-slate-400">Published {os.later}, after {lines[0].display.split(" (")[0].toLowerCase()} was started</span>}
                    {os.different && <Different reasons={os.different} />}
                  </>
                )
              }
            />
          )}
          {remission !== null && (
            <MedianNote
              at={pct(remission)}
              main={
                <span className="text-emerald-700 dark:text-emerald-300">
                  {rec.patient.remission_status ?? "In remission"} since {monthLabel(rec.patient.remission_date!)}
                  {rec.patient.remission_date_status === "approximate" ? " (approximate)" : ""}, as recorded
                </span>
              }
            />
          )}
        </div>
        {rows.map((r) => (
          <div key={r.i}>
            <ChartRow
              label={r.t.display.split(" (")[0]}
              sub={`${short(r.len)}${r.ongoing ? ", ongoing" : ""}`}
              title={`${monthLabel(r.t.start!)} to ${r.t.stop ? monthLabel(r.t.stop) : r.ongoing ? "today" : "the end of the record"}`}
              bar={<div className={cx("absolute inset-y-0 rounded-full", LINE_TONES[r.i % LINE_TONES.length], r.ongoing && "opacity-80")} style={{ left: pct(r.s), width: `max(${pct(r.len)}, 4px)` }} />}
              median={r.pfs && <MedianLine left={pct(r.s)} to={pct(r.s + r.pfs.months)} />}
            />
            {r.pfs ? (
              <MedianNote at={pct(r.s + r.pfs.months)} main={<MedianValue label={`Median before the cancer grew in ${r.pfs.trial}`} m={r.pfs} />} extra={r.pfs.different && <Different reasons={r.pfs.different} />} />
            ) : (
              <MedianNote main={<span className="text-slate-400">{reviews ? "No trial median for this use in the review." : "No review for this record, so no trial median is shown."}</span>} />
            )}
          </div>
        ))}
        <div data-axis className="relative ml-[7.5rem] h-4 border-t border-line sm:ml-[9rem] dark:border-slate-700">
          <span className="absolute left-0 top-0.5 text-[10px] font-medium text-slate-500">{monthLabel(dx)}</span>
          {years.map((y, k) =>
            y * 12 - start < domain * 0.12 ? null : (
              <span key={y} className={cx("absolute top-0.5 -translate-x-1/2 text-[10px] tabular-nums text-slate-400", ((k % 2 === 1 && years.length > 5) || y * 12 - start < domain * 0.18) && "hidden sm:inline")} style={{ left: pct(y * 12 - start) }}>
                {y}
              </span>
            ),
          )}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-5 rounded-full bg-slate-700 dark:bg-slate-300" /> Time in {name}'s record
        </span>
        {baselines.some((b) => b.kind === "rate") && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 border-t-2 border-dotted border-slate-400" />
            <span className="h-2 w-2 rounded-full border-2 border-slate-500 bg-white dark:bg-slate-900" /> Population figure: the share alive at that time
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-5 border-t-2 border-dashed border-slate-400" />
          <span className="h-2.5 w-0.5 rounded bg-slate-500" /> Trial median: half of people reached it
        </span>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
        Trial medians and population figures describe groups of people, not what any one person could expect, and come from different sources.
        {baselines.length ? "" : " No population figures are shown: none has been collected for this disease and stage."}
      </p>
    </section>
  );
}

function ChartRow({ label, sub, title, bar, median }: { label: string; sub: string; title?: string; bar: React.ReactNode; median?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <div className="w-28 shrink-0 sm:w-[8.5rem]">
        <div className="line-clamp-2 text-xs font-medium leading-tight text-slate-800 dark:text-slate-200">{label}</div>
        <div className="text-[11px] tabular-nums text-slate-500">{sub}</div>
      </div>
      <div className="mt-0.5 flex-1">
        <div data-track className="relative h-3 rounded-full bg-slate-100 dark:bg-slate-800" title={title}>
          {bar}
        </div>
        <div className="relative mt-1 h-2">{median}</div>
      </div>
    </div>
  );
}

// The trial median on its own lane under the bar: a dashed line from where the treatment started to the median.
function MedianLine({ left, to }: { left: string; to: string; from?: string }) {
  return (
    <>
      <div className="absolute top-1/2 -translate-y-1/2 border-t-2 border-dashed border-slate-400 dark:border-slate-500" style={{ left, width: `calc(${to} - ${left})` }} />
      <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded bg-slate-500 dark:bg-slate-300" style={{ left: to }} />
    </>
  );
}

// A population figure on its own lane: a dotted line from diagnosis to the time point, ending in an open circle.
function RateMarker({ to }: { to: string }) {
  return (
    <>
      <div className="absolute left-0 top-1/2 -translate-y-1/2 border-t-2 border-dotted border-slate-400 dark:border-slate-500" style={{ width: to }} />
      <div className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-500 bg-white dark:border-slate-300 dark:bg-slate-900" style={{ left: to }} />
    </>
  );
}

function Different({ reasons }: { reasons: string[] }) {
  return <span className="rounded bg-amber-50 px-1 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">Different patients: {reasons.join(", ")}</span>;
}

// "Name: value [n]", kept together so the value never wraps away from its name.
function MedianValue({ label, m }: { label: string; m: Median }) {
  return (
    <span>
      {label}:{" "}
      <span className="whitespace-nowrap" title={`${m.value} months`}>
        {medianShort(m)}
        <Cite id={m.claim} />
      </span>
    </span>
  );
}

// The note under a row, across the full width of the bar column. A caret under the marker ties it to the marker; the
// flag or "published" note stays on the same line when it fits and moves to its own line when it doesn't.
function MedianNote({ at, main, extra }: { at?: string; main: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div data-note className="relative ml-[7.5rem] sm:ml-[9rem]">
      {at && <span aria-hidden className="absolute -top-1 h-0 w-0 -translate-x-1/2 border-x-4 border-b-4 border-x-transparent border-b-slate-400 dark:border-b-slate-500" style={{ left: `clamp(4px, ${at}, calc(100% - 4px))` }} />}
      <p className="flex flex-wrap items-baseline gap-x-1.5 pt-1.5 text-[11px] leading-snug text-slate-500">
        {main}
        {extra && <span className="inline-flex flex-wrap items-baseline gap-x-1.5">{extra}</span>}
      </p>
    </div>
  );
}
