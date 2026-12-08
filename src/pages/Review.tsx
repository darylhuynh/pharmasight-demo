import { useMemo, useState, type ReactNode } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, CalendarClock, CircleCheck, CircleHelp, CircleMinus, CircleX, Flower2, History, Info, MapPin, Search, TriangleAlert } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { CitationScope, dayLabel, fmtValue, monthLabel, pick } from "../lib/claims";
import { term } from "../lib/vocab";
import { evaluate } from "../lib/eligibility";
import { allFields, fieldName, isMissing, searchFacets, usePatients, type PatientRecord } from "../lib/patients";
import { MATCH_LABEL, recordChecks, type RecordCheckRow } from "../lib/recordChecks";
import { DecisionSummary, draftFor, useTreatmentNotes } from "../components/DecisionSummary";
import { chipsFromFacets } from "../lib/interpret";
import type { Review, ReviewCell, ReviewOption } from "../lib/types";
import { Main, SideCard } from "../components/Shell";
import { Cite, References, TemplateText } from "../components/evidence";
import { Aid, Badge, cx, Disclaimer, Notice, Segmented, useToast } from "../components/ui";
import { outcomeName } from "./Drug";
import { NotFound } from "./NotFound";

const METRIC_TERM: Record<string, string> = { response: "response", brain: "brain", control: "control", survival: "survival", safety: "safety", qol: "qol" };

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

function Cell({ c, mode }: { c: ReviewCell; mode: "then" | "today" }) {
  const { claims } = useData();
  if (!c.claim) return <span className="text-xs text-slate-400">{c.missing ? "No result found" : "—"}</span>;
  if (mode === "then" && !c.available_then) return <span className="text-[11px] text-slate-400">Published {monthLabel(c.available_from)}</span>;
  const claim = claims[c.claim];
  const val = c.fmt === "text" ? "Reported" : (() => {
    const { value, ci } = pick(claim, c.selector ?? "");
    return fmtValue(value, ci, c.fmt ?? "raw");
  })();
  return (
    <span>
      <strong className="tabular-nums text-slate-900 dark:text-white">{val}</strong>
      <Cite id={c.claim} />
      {!c.available_then && <span className="ml-1 rounded bg-ai-50 px-1 text-[10px] font-semibold text-ai-700 dark:bg-ai-700/30 dark:text-ai-100">later</span>}
      {c.note && <span className="block text-[10.5px] leading-snug text-slate-500">{c.note}</span>}
    </span>
  );
}

function OptionCard({ o, mode, rec, dp }: { o: ReviewOption; mode: "then" | "today"; rec: PatientRecord; dp: string }) {
  const { claims } = useData();
  const prefs = usePrefs();
  const ev = mode === "then" ? o.evidence_then : [...o.evidence_then, ...o.evidence_later];
  const elig = (o.eligibility ?? []).map((e) => ({ ...e, ...evaluate(e.claim, rec, dp, e) }));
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
      {elig.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {elig.map((e) => (
            <li key={e.claim} className="flex items-start gap-2 text-sm">
              <EligPill result={e.result} />
              <span className="min-w-0">
                <span className="text-slate-500">{e.list === "exclusion" ? "Excluded: " : "Required: "}</span>
                {e.criterion.length > 140 ? e.criterion.slice(0, 140) + "…" : e.criterion}
                <Cite id={e.claim} />
                <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  {rec.patient.nickname}: {e.why}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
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
function EvidencePanelCard({ o, r, rec }: { o: ReviewOption; r: Review; rec: PatientRecord }) {
  const { fda, strength, head_to_head, guideline, latest, fit } = o.panel;
  const elig = fit.eligibility.map((e) => ({ ...e, ...evaluate(e.claim, rec, r.id, e) }));
  return (
    <li className={cx("rounded-xl border px-4 py-2", o.chosen ? "border-ai-200 dark:border-ai-700/50" : "border-line dark:border-slate-800")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line py-1.5 dark:border-slate-800">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          {o.page ? <Link to={o.page} className="hover:underline">{o.name}</Link> : o.name}
          {o.chosen && <span className="font-normal text-slate-500"> (chosen)</span>}
        </h3>
        {!o.chosen && <span className="text-xs text-slate-500">{o.category}</span>}
      </div>
      <dl className="divide-y divide-line dark:divide-slate-800">
        <PanelField label="FDA status">
          <span className="font-medium">{fda.status}</span>
          {fda.text && (
            <span className="block text-slate-600 dark:text-slate-400">
              <TemplateText t={fda.text} />
            </span>
          )}
          {fda.detail && <span className="block text-xs text-slate-500">{fda.detail}</span>}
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
        </PanelField>
        <PanelField label="Guideline status">
          <span className="text-slate-500">{guideline}</span>
        </PanelField>
        <PanelField label="Latest data">{latest.text ? <TemplateText t={latest.text} /> : <span className="text-slate-500">{latest.none}</span>}</PanelField>
        <PanelField label={`Fit to ${rec.patient.nickname}'s profile`}>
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
          ) : (
            <span className="text-slate-500">{fit.none}</span>
          )}
        </PanelField>
      </dl>
    </li>
  );
}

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
  const { reviews, claims, app, vault } = useData();
  const { get } = usePatients();
  const prefs = usePrefs();
  const [mode, setMode] = useState<"then" | "today">("then");
  const rec = get(id);
  const r = reviews.decision_points.find((x) => x.id === dp);
  const facets = useMemo(() => (rec && dp ? chipsFromFacets(searchFacets(rec, dp)) : []), [rec, dp]);
  if (!rec) return <NotFound />;
  if (!rec.hasReviews || !r) return <Navigate to={`/search?patient=${rec.id}&dp=${dp ?? ""}`} replace />;
  const chosen = r.options.find((o) => o.chosen)!;
  const others = r.options.filter((o) => !o.chosen);
  const compareRows = r.options.filter((o) => Object.values(o.cells).some((c) => c.claim));
  const fields = allFields(rec);
  const seedFields = allFields({ ...vault, id: rec.id, hasReviews: true });
  const missing = r.missing_data.filter((m) => {
    const f = fields.find((x) => fieldName(x) === m.field);
    const seed = seedFields.find((x) => fieldName(x) === m.field);
    return !f || isMissing(f) || JSON.stringify(f) === JSON.stringify(seed);
  });
  const added = r.missing_data.length - missing.length;
  const checks = recordChecks(rec, r);
  const txIndex = rec.oncology.treatments.findIndex((t) => t.decision_point === r.id);
  const draft = txIndex >= 0 ? draftFor(rec, txIndex, vault.oncology.treatments, r.story) : { story: r.story, cited: true };
  const name = rec.patient.nickname;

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

        <section className="mt-4 rounded-xl border border-line p-4 dark:border-slate-800">
          <h2 className="mb-2 text-base font-semibold">What happened</h2>
          {txIndex >= 0 ? <DecisionSummary rec={rec} index={txIndex} draft={draft.story} cited={draft.cited} /> : <p className="text-sm text-slate-500">This treatment is no longer in {name}'s record.</p>}
        </section>

        <section className="mt-4">
          <h2 className="text-base font-semibold">Where each option stood in {r.evidence_date_label}</h2>
          <p className="mt-0.5 text-xs text-slate-500">Sorted by strength of evidence, not by which is best. FDA status comes first, then strength of evidence, then how recent the data are. Only evidence public by {r.evidence_date_label} is used.</p>
          <div className="mt-2">
            <Notice tone="amber" title="Results come from different trials and are not directly comparable.">
              Each option's results come from its own studies, with different patients and methods. <Aid id="not-comparable" />
            </Notice>
          </div>
          <ol className="mt-3 space-y-3">
            {r.options.map((o) => (
              <EvidencePanelCard key={o.id} o={o} r={r} rec={rec} />
            ))}
          </ol>
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-soft p-3 text-sm text-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            {r.limitation}
          </p>
        </section>

        <section className="mt-4 rounded-xl border border-line p-4 dark:border-slate-800">
          <h2 className="text-base font-semibold">{name}'s record and the trial populations</h2>
          <p className="mt-0.5 text-xs text-slate-500">Each row compares one detail from {name}'s record with who the cited trials enrolled. Change a detail in the record and the row updates.</p>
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
                      {row.input.value && ` (${row.input.status})`} ·{" "}
                      <Link to={`/patients/${rec.id}/edit`} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
                        {row.input.value ? "Change" : "Add"}
                      </Link>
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
        </section>

        {txIndex >= 0 && <FamilyNotes rec={rec} index={txIndex} />}

        <h2 className="mt-6 text-base font-semibold">The evidence at the time</h2>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft p-2.5 dark:bg-slate-900">
          <span className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
            <CalendarClock className="h-4 w-4 text-ai-600" />
            {mode === "then" ? `Only evidence public by ${r.evidence_date_label} is counted.` : "Later results are marked “later”."}
          </span>
          <Segmented value={mode} onChange={setMode} options={[{ id: "then", label: `As of ${r.evidence_date_label}` }, { id: "today", label: "Known today" }]} />
        </div>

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
        <OptionCard o={chosen} mode={mode} rec={rec} dp={r.id} />

        <h2 className="mt-6 mb-2 text-base font-semibold">How the options compared</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line text-xs text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3 font-medium">Option</th>
                {r.metrics.map((m) => (
                  <th key={m.id} className="py-2 pr-3 font-medium">
                    {m.aid ? <Aid id={m.aid}>{term(prefs.vocabulary, METRIC_TERM[m.id])}</Aid> : term(prefs.vocabulary, METRIC_TERM[m.id])}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {compareRows.map((o) => (
                <tr key={o.id} className={cx("border-b border-line align-top last:border-0 dark:border-slate-800", o.chosen && "bg-ai-50/40 dark:bg-ai-700/10")}>
                  <td className="py-2.5 pr-3 font-medium">{o.name}</td>
                  {r.metrics.map((m) => (
                    <td key={m.id} className="py-2.5 pr-3">
                      <Cell c={o.cells[m.id]} mode={mode} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Each row comes from a different study, so results are not directly comparable. <Aid id="not-comparable" />
        </p>

        <h2 className="mt-6 mb-2 text-base font-semibold">Other options at the time</h2>
        <div className="space-y-3">
          {others.map((o) => (
            <OptionCard key={o.id} o={o} mode={mode} rec={rec} dp={r.id} />
          ))}
        </div>

        {mode === "today" && (
          <>
            <h2 className="mt-6 mb-2 text-base font-semibold">What is known today</h2>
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
          <ul className="grid gap-2 md:grid-cols-2">
            {missing.map((m) => (
              <li key={m.field} className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-sm dark:border-amber-800 dark:bg-amber-900/10">
                <div className="font-medium">{m.field}</div>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  {m.why ?? "Not recorded"}
                  {m.claim && <Cite id={m.claim} />}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">Nothing missing for this decision.</p>
        )}
        <Link to={`/patients/${rec.id}/edit`} className="btn-outline mt-3">
          Add these details
        </Link>

        <h2 className="mt-6 mb-2 text-base font-semibold">Questions for your care team</h2>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
          {r.questions.map((q, i) => (
            <li key={i}>
              <TemplateText t={q} />
            </li>
          ))}
        </ol>
        <References />
      </Main>
    </CitationScope>
  );
}
