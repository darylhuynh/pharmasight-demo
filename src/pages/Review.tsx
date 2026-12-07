import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CalendarClock, CircleCheck, CircleHelp, CircleX, Flower2, HelpCircle, History, LifeBuoy, Lock, MapPin, Scale, Search, TriangleAlert } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { CitationScope, dayLabel, fmtValue, monthLabel, pick } from "../lib/claims";
import { term } from "../lib/vocab";
import type { ReviewCell, ReviewOption } from "../lib/types";
import { Page } from "../components/Layout";
import { Cite, SourcesList, TemplateText } from "../components/evidence";
import { Aid, Badge, cx, Disclaimer, Notice, Segmented, SectionTitle } from "../components/ui";
import { NotFound } from "./NotFound";

const METRIC_TERM: Record<string, string> = { response: "response", brain: "brain", control: "control", survival: "survival", safety: "safety", qol: "qol" };

function EligPill({ result }: { result: string }) {
  if (result === "meets")
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
        <CircleCheck className="h-3 w-3" /> Meets
      </span>
    );
  if (result === "does not meet")
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
        <CircleX className="h-3 w-3" /> Does not meet
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      <CircleHelp className="h-3 w-3" /> Unknown
    </span>
  );
}

function Cell({ c, mode }: { c: ReviewCell; mode: "then" | "today" }) {
  const { claims } = useData();
  if (!c.claim) return <span className="text-xs text-slate-400" title={c.missing}>{c.missing ? "No result found" : "—"}</span>;
  const claim = claims[c.claim];
  if (mode === "then" && !c.available_then) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-1 text-[11px] text-slate-500 dark:bg-slate-800">
        <CalendarClock className="h-3 w-3" /> Published later ({monthLabel(c.available_from)})
      </span>
    );
  }
  let val: string;
  if (c.fmt === "text") val = "Preserved (reported)";
  else {
    const { value, ci } = pick(claim, c.selector ?? "");
    val = fmtValue(value, ci, c.fmt === "hr" ? "hr" : c.fmt === "raw" ? "raw" : (c.fmt ?? "raw"));
  }
  return (
    <span>
      <strong className="tabular-nums text-slate-900 dark:text-white">{val}</strong>
      <Cite id={c.claim} />
      {!c.available_then && <span className="ml-1 rounded bg-ai-50 px-1 text-[10px] font-semibold text-ai-700 dark:bg-ai-700/30 dark:text-ai-100">later</span>}
      {c.note && <span className="block text-[10.5px] leading-snug text-slate-500">{c.note}</span>}
    </span>
  );
}

function OptionCard({ o, mode }: { o: ReviewOption; mode: "then" | "today" }) {
  const { claims } = useData();
  const ev = mode === "then" ? o.evidence_then : [...o.evidence_then, ...o.evidence_later];
  return (
    <div className={cx("card p-5", o.chosen && "ring-2 ring-ai-500/40")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            {o.chosen && <Badge tone="ai">Chosen at this decision</Badge>}
            <Badge>{o.category}</Badge>
          </div>
          <h3 className="mt-1.5 text-[15px] font-semibold text-slate-900 dark:text-white">{o.page ? <Link to={o.page} className="hover:underline">{o.name}</Link> : o.name}</h3>
        </div>
        {o.window && !o.approvals && (
          <div className="text-right text-xs">
            <Badge tone={o.window.status === "possibly open" ? "emerald" : o.window.status === "not yet open" ? "slate" : "amber"}>{o.window.status}</Badge>
            <div className="mt-1 flex items-center justify-end gap-1 text-slate-500">
              <MapPin className="h-3 w-3" /> {o.window.us_sites ? "US sites" : `No US sites (${o.window.countries.slice(0, 3).join(", ")})`}
            </div>
          </div>
        )}
      </div>

      {o.approvals && (
        <ul className="mt-3 space-y-2">
          {o.approvals.map((a) => (
            <li key={a.approval} className={cx("rounded-xl p-3 text-[12.5px]", a.in_force ? "bg-emerald-50/70 dark:bg-emerald-900/15" : "bg-slate-50 dark:bg-slate-800/40")}>
              <div className="flex items-center gap-1.5 font-semibold">
                {a.in_force ? <CircleCheck className="h-3.5 w-3.5 text-emerald-600" /> : <History className="h-3.5 w-3.5 text-slate-400" />}
                FDA {dayLabel(a.date)}: {a.in_force ? "approved by this date" : "not yet approved at this date"}
                {a.claim && <Cite id={a.claim} />}
              </div>
              {a.statement && <p className="mt-1 line-clamp-3 text-slate-600 dark:text-slate-400">“{a.statement}”</p>}
            </li>
          ))}
        </ul>
      )}
      {o.availability && <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">{o.availability}</p>}
      {o.window && !o.approvals && <p className="mt-2 text-xs text-slate-500">{o.window.text} Registry status today: {o.window.registry_status_today.replace(/_/g, " ").toLowerCase()}.</p>}

      {o.eligibility && o.eligibility.length > 0 && (
        <div className="mt-3">
          <div className="label mb-1.5">{o.approvals ? "Who was studied, compared with Mom" : "Eligibility, criterion by criterion"}</div>
          <ul className="space-y-1.5">
            {o.eligibility.map((e) => (
              <li key={e.claim} className="flex flex-col gap-1 rounded-lg border border-slate-100 p-2 text-[12.5px] sm:flex-row sm:items-start dark:border-slate-800">
                <EligPill result={e.result} />
                <span className="flex-1">
                  <span className="text-slate-500">{e.list === "exclusion" ? "Excluded: " : "Required: "}</span>
                  {e.criterion.length > 180 ? e.criterion.slice(0, 180) + "…" : e.criterion}
                  <Cite id={e.claim} />
                  <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">Mom: {e.why}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {ev.length > 0 && (
        <div className="mt-3 text-xs text-slate-500">
          Evidence {mode === "then" ? "available at the time" : "including later publications"}:{" "}
          {ev.map((cid) => (
            <span key={cid} className="mr-1 inline-flex items-center">
              {claims[cid].endpoint}
              <Cite id={cid} />
            </span>
          ))}
        </div>
      )}
      {mode === "then" && o.evidence_later.length > 0 && <p className="mt-1 text-[11px] text-ai-700 dark:text-ai-100">{o.evidence_later.length} more results were published after this date. Switch to “What is known today”.</p>}
    </div>
  );
}

export function ReviewPage() {
  const { dp } = useParams();
  const { reviews, claims, app } = useData();
  const prefs = usePrefs();
  const [mode, setMode] = useState<"then" | "today">("then");
  const r = reviews.decision_points.find((x) => x.id === dp);
  if (!r) return <NotFound />;
  const chosen = r.options.find((o) => o.chosen)!;
  const others = r.options.filter((o) => !o.chosen);
  const compareRows = r.options.filter((o) => Object.values(o.cells).some((c) => c.claim));

  return (
    <CitationScope>
      <div className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <Page className="!py-6">
          <Link to="/patients/mom" className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800">
            <Lock className="h-3 w-3" /> Mom · protected vault
          </Link>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="ai">{r.id}</Badge>
                <span className="text-sm text-slate-500">≈ {r.evidence_date_label} · Mom was {r.age_at_decision}</span>
              </div>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {r.title}: {r.summary.toLowerCase()}
              </h1>
            </div>
            <div className="flex flex-col items-end gap-2">
              <div className="flex gap-1">
                {reviews.decision_points.map((x) => (
                  <Link key={x.id} to={`/patients/mom/review/${x.id}`} className={cx("rounded-md px-2 py-1 text-[11px] font-semibold", x.id === r.id ? "bg-ai-500 text-white" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800")}>
                    {x.id} · {x.evidence_date_label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </Page>
      </div>

      <Page className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          <div className="z-20 flex flex-wrap items-center justify-between gap-3 lg:sticky lg:top-[118px] rounded-2xl border border-ai-100 bg-white/95 p-3 shadow-card backdrop-blur dark:border-ai-700/40 dark:bg-slate-900/95">
            <div className="flex items-center gap-2 text-[13px]">
              <CalendarClock className="h-4 w-4 text-ai-600" />
              {mode === "then" ? (
                <span>
                  <strong>Evidence frozen at {r.evidence_date_label}.</strong> Only results public by then are counted.
                </span>
              ) : (
                <span>
                  <strong>What is known today.</strong> Later results are marked “later”. Shown separately so past decisions are not judged by evidence that did not exist yet.
                </span>
              )}
            </div>
            <Segmented value={mode} onChange={setMode} options={[{ id: "then", label: `Evidence in ${r.evidence_date_label}` }, { id: "today", label: "What is known today" }]} />
          </div>

          <section className="card p-5">
            <div className="label !text-ai-600">The family's question</div>
            <p className="mt-1 text-lg font-semibold leading-snug text-slate-900 dark:text-white">{r.question}</p>
            <ul className="mt-4 space-y-2.5 text-[14.5px] leading-relaxed">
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

          <div className="flex items-start gap-3 rounded-2xl border border-violet-200 bg-violet-50/60 p-4 text-[13.5px] leading-relaxed text-violet-900 dark:border-violet-900 dark:bg-violet-900/15 dark:text-violet-100">
            <Flower2 className="mt-0.5 h-5 w-5 shrink-0" />
            <p>{r.framing}</p>
          </div>

          <section>
            <SectionTitle sub="The option chosen at this decision, with the approvals in force and how the studied population compared with Mom.">Chosen option</SectionTitle>
            <OptionCard o={chosen} mode={mode} />
          </section>

          <section className="card overflow-hidden">
            <div className="p-5 pb-3">
              <SectionTitle sub="Published outcomes per option. Different trials enrolled different people, so these results are not directly comparable.">
                <span className="flex items-center gap-2">
                  <Scale className="h-5 w-5 text-brand-600" /> How the options compared
                </span>
              </SectionTitle>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-[12.5px]">
                <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Option</th>
                    {r.metrics.map((m) => (
                      <th key={m.id} className="px-3 py-2.5 font-medium">
                        {m.aid ? <Aid id={m.aid}>{term(prefs.vocabulary, METRIC_TERM[m.id])}</Aid> : term(prefs.vocabulary, METRIC_TERM[m.id])}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {compareRows.map((o) => (
                    <tr key={o.id} className={cx("border-t border-slate-100 align-top dark:border-slate-800", o.chosen && "bg-ai-50/40 dark:bg-ai-700/10")}>
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100">
                        {o.name}
                        <span className="block text-[10.5px] font-normal text-slate-500">{o.category}</span>
                      </td>
                      {r.metrics.map((m) => (
                        <td key={m.id} className="px-3 py-3">
                          <Cell c={o.cells[m.id]} mode={mode} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-slate-100 p-4 dark:border-slate-800">
              <Notice tone="amber" title="Not directly comparable">
                Each row comes from a different study population. Supportive care and palliative care are always included because they answer the quality-of-life goal at every stage. <Aid id="not-comparable" />
              </Notice>
            </div>
          </section>

          <section>
            <SectionTitle sub="Approved alternatives, clinical trials, local treatment, and supportive care that existed at this date.">Alternatives at the time</SectionTitle>
            <div className="grid gap-4 xl:grid-cols-2">
              {others.map((o) => (
                <OptionCard key={o.id} o={o} mode={mode} />
              ))}
            </div>
          </section>

          {mode === "today" && (
            <section className="card p-5">
              <SectionTitle sub="Published after this decision. Shown for understanding, never to second-guess the choice made at the time.">What is known today</SectionTitle>
              <ul className="space-y-2 text-[13.5px]">
                {r.known_today.map((k) => (
                  <li key={k.claim} className="flex gap-2 rounded-xl bg-ai-50/60 p-3 dark:bg-ai-700/10">
                    <Badge tone="ai" className="!py-0 !text-[10px]">{monthLabel(k.available_from)}</Badge>
                    <span>
                      {k.why} <span className="text-slate-500">({claims[k.claim].endpoint})</span>
                      <Cite id={k.claim} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card p-5">
            <SectionTitle sub="Recording these would make this review more specific.">
              <span className="flex items-center gap-2">
                <TriangleAlert className="h-5 w-5 text-amber-500" /> Missing data that would change this review
              </span>
            </SectionTitle>
            <ul className="grid gap-2 md:grid-cols-2">
              {r.missing_data.map((m) => (
                <li key={m.field} className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-[13px] dark:border-amber-800 dark:bg-amber-900/10">
                  <div className="font-semibold">{m.field}</div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    {m.why ?? "Not recorded"}
                    {m.claim && <Cite id={m.claim} />}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5">
            <SectionTitle sub="Questions that can help the family understand the decision, for example with Mom's oncologist or a counselor.">
              <span className="flex items-center gap-2">
                <HelpCircle className="h-5 w-5 text-brand-600" /> Questions to understand this decision
              </span>
            </SectionTitle>
            <ol className="list-decimal space-y-2 pl-5 text-[14px] leading-relaxed">
              {r.questions.map((q, i) => (
                <li key={i}>
                  <TemplateText t={q} />
                </li>
              ))}
            </ol>
          </section>
          <SourcesList />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-32 lg:self-start">
          <div className="card p-4">
            <div className="label">Facets used (from the vault)</div>
            <div className="mt-2 flex flex-wrap gap-1">
              {r.facets.map((f) => (
                <span key={f} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] dark:bg-slate-800">
                  {f}
                </span>
              ))}
            </div>
            <Link to={`/search?patient=mom&dp=${r.id}`} className="btn-outline mt-3 w-full !py-1.5 text-xs">
              <Search className="h-3.5 w-3.5" /> Search with these facets
            </Link>
          </div>
          <div className="card p-4">
            <div className="label flex items-center gap-1">
              <LifeBuoy className="h-3.5 w-3.5" /> Support
            </div>
            <ul className="mt-2 space-y-2 text-[13px]">
              {app.support.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noreferrer" className="link">
                    {s.name}
                  </a>
                  <span className="block text-[11px] text-slate-500">{s.publisher}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-slate-400">Linked as resources, not used as evidence.</p>
          </div>
          <Disclaimer />
          <div className="card p-4 text-[11px] text-slate-500">
            Review generated {dayLabel(reviews.generated_at.slice(0, 10))} and stored in Mom's tenant. {reviews.generator}.
          </div>
        </aside>
      </Page>
    </CitationScope>
  );
}
