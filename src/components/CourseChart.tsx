import { useData } from "../lib/data";
import { monthLabel, pick, trimZeros } from "../lib/claims";
import { valueOf, type PatientRecord } from "../lib/patients";
import type { Review, ReviewResult } from "../lib/types";
import { Cite } from "./evidence";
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

// Placeholder until GAP-73 collects and verifies a source: figures the product owner entered from search results
// (Dec 2026) for untreated advanced NSCLC, not ALK-specific. Always shown with a "Not verified" label.
const UNTREATED_NSCLC = { medianLow: 5, medianHigh: 7, fiveYear: "under 2 to 3%" };
const advancedNsclc = (rec: PatientRecord) =>
  /iv|metastatic|advanced/i.test(valueOf(rec, "stage") ?? "") && /non-small|nsclc|adenocarcinoma|squamous/i.test(valueOf(rec, "histology") ?? "");

const LINE_TONES = ["bg-brand-600", "bg-sky-600", "bg-violet-600", "bg-amber-600", "bg-rose-600"];

// Compact course of illness: time from diagnosis and time on each treatment, from the record, against the median its
// trial reported (half of people reached it). Built only from the record and the review's cited results.
export function CourseChart({ rec, reviews }: { rec: PatientRecord; reviews?: { decision_points: Review[] } }) {
  const { claims } = useData();
  const dx = valueOf(rec, "diagnosis_date");
  const lines = rec.oncology.treatments.filter((t) => t.start);
  if (!dx || !lines.length) return null;
  const name = rec.patient.nickname;
  const deceased = rec.patient.status === "deceased";
  const died = deceased ? rec.patient.date_of_death ?? null : null;
  const start = ym(dx);
  const end = died ? ym(died) : deceased ? Math.max(...lines.map((t) => ym(t.stop ?? t.start!))) : thisMonth();
  const total = end - start;
  const rows = lines.map((t, i) => {
    const s = ym(t.start!) - start;
    const stop = t.stop ? ym(t.stop) - start : deceased ? total : thisMonth() - start;
    const review = reviews?.decision_points.find((d) => d.id === t.decision_point);
    return { t, i, s, len: Math.max(0, stop - s), ongoing: !t.stop && !deceased, pfs: medianFor(review, "control", claims) };
  });
  const os = medianFor(reviews?.decision_points.find((d) => d.id === lines[0].decision_point), "survival", claims);
  const baseline = advancedNsclc(rec) ? UNTREATED_NSCLC : null;
  const domain = Math.max(total, os ? rows[0].s + os.months : 0, ...rows.map((r) => (r.pfs ? r.s + r.pfs.months : 0)), 12) * 1.04;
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
          : `${name} has lived ${duration(total)} since diagnosis in ${monthLabel(dx)}${approx ? " (approximate dates)" : ""}.`}{" "}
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
        {baseline && (
          <div>
            <ChartRow
              label="Without treatment"
              sub={`median ${baseline.medianLow}–${baseline.medianHigh} mo`}
              bar={
                <>
                  <div className="absolute inset-y-0 left-0 rounded-l-full bg-slate-300 dark:bg-slate-600" style={{ width: pct(baseline.medianLow) }} />
                  <div className="absolute inset-y-0 rounded-r-full bg-[repeating-linear-gradient(135deg,var(--color-slate-300)_0_3px,transparent_3px_6px)] dark:bg-[repeating-linear-gradient(135deg,var(--color-slate-600)_0_3px,transparent_3px_6px)]" style={{ left: pct(baseline.medianLow), width: pct(baseline.medianHigh - baseline.medianLow) }} />
                </>
              }
            />
            <MedianNote
              main={
                <span>
                  <NotVerified /> Untreated advanced NSCLC, not ALK-specific: half of people lived {baseline.medianLow} to {baseline.medianHigh} months; {baseline.fiveYear} alive at five years.
                </span>
              }
            />
          </div>
        )}
        <div>
          <ChartRow
          label="Diagnosis with treatment"
            sub={died || !deceased ? short(total) + (deceased ? "" : ", ongoing") : `at least ${short(total)}`}
            title={`${monthLabel(dx)} to ${died ? monthLabel(died) : deceased ? "the last date in the record" : "today"}`}
            bar={<div className={cx("absolute inset-y-0 left-0 rounded-full bg-slate-700 dark:bg-slate-300", !deceased && "bg-gradient-to-r from-slate-700 to-slate-400")} style={{ width: pct(total) }} />}
            median={os && <MedianLine from="0%" to={pct(rows[0].s + os.months)} left={pct(rows[0].s)} />}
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
              <MedianNote main={<span className="text-slate-400">No trial median for this use in the review.</span>} />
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
        {baseline && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-5 rounded-full bg-slate-300 dark:bg-slate-600" /> Without treatment (range, not verified)
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-5 border-t-2 border-dashed border-slate-400" />
          <span className="h-2.5 w-0.5 rounded bg-slate-500" /> Trial median: half of people reached it
        </span>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
        Trial medians describe groups of people, not what any one person could expect, and come from different trials.{baseline ? "" : " Survival without treatment is not shown: no source for it has been collected."}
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

function Different({ reasons }: { reasons: string[] }) {
  return <span className="rounded bg-amber-50 px-1 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">Different patients: {reasons.join(", ")}</span>;
}

function NotVerified() {
  return (
    <span className="mr-0.5 rounded bg-amber-50 px-1 font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200" title="Placeholder figures entered by hand, not yet from a collected and verified source.">
      Not verified
    </span>
  );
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
