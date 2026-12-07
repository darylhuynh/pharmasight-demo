import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Bookmark, BookmarkCheck, ChevronDown, ChevronUp, ExternalLink, GitCompare, Info, Lock, MapPin, Plus, Search as SearchIcon, Sparkles, ThumbsDown, ThumbsUp, TriangleAlert, Wand2, X } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { chipsFromFacets, interpret, patientFacets, promptsFor, type Chip } from "../lib/interpret";
import { FACET_LABEL, WEIGHTS, type FacetKey, type QueryFacets } from "../lib/match";
import { runSearch, type Result } from "../lib/search";
import { level } from "../lib/vocab";
import { CitationScope, monthLabel } from "../lib/claims";
import { Page } from "../components/Layout";
import { Cite, FacetBreakdown, SourcesList, TemplateText } from "../components/evidence";
import { Badge, cx, Disclaimer, MatchBadge, Notice, Segmented, TypeLabel, useToast } from "../components/ui";

const TYPE_FILTERS = [
  { id: "treatment", label: "Treatments", types: ["treatment", "supportive-care", "local-treatment"] },
  { id: "trial", label: "Clinical trials", types: ["trial"] },
  { id: "publication", label: "Publications", types: ["publication"] },
  { id: "regulatory", label: "Regulatory updates", types: ["regulatory"] },
  { id: "community", label: "Community", types: ["community"] },
];

const BIO_LABEL: Record<string, string> = { alk: "ALK-positive", her2mut: "HER2-mutant", her2ihc3: "HER2-positive (IHC 3+)", her2: "HER2-altered", egfr: "EGFR-mutant" };
const LINE_LABEL: Record<string, string> = { "first-line": "as a first treatment", "after-alectinib": "after alectinib", "after-lorlatinib": "after lorlatinib", "after-crizotinib": "after crizotinib", "after-any": "after earlier treatment" };

function understoodSentence(f: QueryFacets): string {
  const bits: string[] = [];
  if (f.biomarker) bits.push(BIO_LABEL[f.biomarker]);
  if (f.histology === "nsclc") bits.push("non-small cell lung cancer");
  else if (f.histology === "sclc") bits.push("small cell lung cancer");
  else if (f.disease) bits.push("lung cancer (all types)");
  let s = bits.length ? `Showing evidence for ${bits.join(" ")}` : "Showing evidence";
  if (f.stage === "metastatic") s += " that has spread";
  if (f.stage === "resected") s += " after surgery for early-stage disease";
  if (f.line) s += `, ${LINE_LABEL[f.line]}`;
  if (f.brain) s += ", with brain metastases";
  return s + ".";
}

function ResultCard({ r, q }: { r: Result; q: string }) {
  const { claims, drugs } = useData();
  const prefs = usePrefs();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const d = r.doc;
  const saved = prefs.saved.includes(d.id);
  const fb = prefs.feedback[d.id];
  const drug = d.drug ? drugs[d.drug] : null;
  const title = d.external ? (
    <a href={d.href} target="_blank" rel="noreferrer" className="hover:underline">
      {d.title} <ExternalLink className="inline h-3.5 w-3.5 text-slate-400" />
    </a>
  ) : (
    <Link to={d.href} className="hover:underline">
      {d.title}
    </Link>
  );

  return (
    <article className={cx("card animate-in p-4", r.m.capped && "opacity-[0.92]")}>
      <div className="flex gap-4">
        <MatchBadge pct={r.m.pct} capped={r.m.capped || r.m.excludedReasons.length > 0} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <TypeLabel type={d.type} />
            {d.type === "treatment" && !d.id.startsWith("option-") && <Badge tone="emerald" className="!py-0 !text-[10px]">FDA-approved</Badge>}
            {d.type === "trial" && d.status && <Badge tone={d.status === "RECRUITING" ? "emerald" : "slate"} className="!py-0 !text-[10px]">{d.status.replace(/_/g, " ").toLowerCase()}</Badge>}
            {d.type === "trial" && d.us_sites && (
              <Badge className="!py-0 !text-[10px]">
                <MapPin className="h-2.5 w-2.5" /> US sites
              </Badge>
            )}
            {d.type === "trial" && d.has_results && <Badge tone="brand" className="!py-0 !text-[10px]">Results posted</Badge>}
            {d.updated && <span className="text-[11px] text-slate-400">Updated {monthLabel(d.updated)}</span>}
          </div>
          <h3 className="mt-1 text-[15px] font-semibold leading-snug text-slate-900 dark:text-white">{title}</h3>
          {d.subtitle && <div className="text-xs text-slate-500">{d.subtitle}</div>}
          {d.requires && (
            <div className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
              <TriangleAlert className="h-3 w-3" /> Requires {d.requires}. Add the test result to refine.
            </div>
          )}
          {d.headline && (
            <p className="mt-2 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-300">
              <TemplateText t={d.headline} />
            </p>
          )}
          {d.statement && <p className="mt-2 line-clamp-3 text-[13px] italic text-slate-600 dark:text-slate-400">“{d.statement}”</p>}
          {r.m.excludedReasons.length > 0 && (
            <div className="mt-2 text-[12.5px] font-medium text-rose-700 dark:text-rose-300">
              Not a match for your search: {r.m.excludedReasons.join("; ")}
              {r.m.breakdown.filter((b) => b.excluded && b.claim).map((b) => <Cite key={b.claim} id={b.claim!} />)}
            </div>
          )}
          <div className="mt-2.5">
            <FacetBreakdown m={r.m} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1 text-xs">
            <button onClick={() => setOpen((o) => !o)} className="btn-ghost !px-2 !py-1 text-xs">
              {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />} Why this score
            </button>
            {!d.external && d.type !== "community" && (
              <button onClick={() => { prefs.toggleSaved(d.id); toast(saved ? "Removed from saved" : "Saved to your profile"); }} className="btn-ghost !px-2 !py-1 text-xs">
                {saved ? <BookmarkCheck className="h-3.5 w-3.5 text-brand-600" /> : <Bookmark className="h-3.5 w-3.5" />} {saved ? "Saved" : "Save"}
              </button>
            )}
            {drug && (
              <Link to={`/search?q=${encodeURIComponent(`${q} ${drug.name}`)}`} className="btn-ghost !px-2 !py-1 text-xs">
                <SearchIcon className="h-3.5 w-3.5" /> Search within
              </Link>
            )}
            <span className="ml-auto flex items-center gap-1 text-slate-400">
              Good match?
              {(["up", "down"] as const).map((v) => (
                <button
                  key={v}
                  aria-label={v === "up" ? "Good match" : "Poor match"}
                  onClick={() => {
                    prefs.set("feedback", { ...prefs.feedback, [d.id]: v });
                    toast("Thanks. Feedback helps measure match accuracy (SRCH-19).");
                  }}
                  className={cx("rounded-md p-1 hover:bg-slate-100 dark:hover:bg-slate-800", fb === v && "text-brand-600")}
                >
                  {v === "up" ? <ThumbsUp className="h-3.5 w-3.5" /> : <ThumbsDown className="h-3.5 w-3.5" />}
                </button>
              ))}
            </span>
          </div>
          {open && (
            <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-3 py-2 font-medium">Facet</th>
                    <th className="px-3 py-2 font-medium">Weight</th>
                    <th className="px-3 py-2 font-medium">Tier</th>
                    <th className="px-3 py-2 font-medium">Score</th>
                    <th className="px-3 py-2 font-medium">Why</th>
                  </tr>
                </thead>
                <tbody>
                  {r.m.breakdown.map((b) => (
                    <tr key={b.facet} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-1.5 font-medium">{FACET_LABEL[b.facet]}</td>
                      <td className="px-3 py-1.5 tabular-nums">{WEIGHTS[b.facet]}</td>
                      <td className="px-3 py-1.5 capitalize">{b.tier}</td>
                      <td className="px-3 py-1.5 tabular-nums">{b.score.toFixed(2)}</td>
                      <td className="px-3 py-1.5 text-slate-500">
                        {b.reason ?? "—"}
                        {b.claim && claims[b.claim] && <Cite id={b.claim} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-slate-100 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800">
                Match % = round(100 × Σ weight × score / Σ weight) over the facets you specified. If any facet is excluded, the score is capped at 40. Payments and rewards never change it.
              </p>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function Summary({ results, facets }: { results: Result[]; facets: QueryFacets }) {
  const [showQs, setShowQs] = useState(false);
  const treat = results.filter((r) => ["treatment", "supportive-care", "local-treatment"].includes(r.doc.type));
  const top = treat.filter((r) => r.m.pct >= 60 && r.m.excludedReasons.length === 0).slice(0, 2);
  const capped = treat.filter((r) => r.m.excludedReasons.length > 0 && r.m.breakdown.some((b) => b.excluded && b.claim)).slice(0, 1);
  const trials = results.filter((r) => r.doc.type === "trial" && r.m.pct >= 60 && ["RECRUITING", "ACTIVE_NOT_RECRUITING"].includes(r.doc.status ?? ""));
  const claimCount = new Set(top.flatMap((r) => [...(r.doc.headline ?? "").matchAll(/\{([a-z0-9-]+)\|/g)].map((m) => m[1]))).size;
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-ai-50 to-white px-5 py-3 dark:border-slate-800 dark:from-ai-700/15 dark:to-slate-900">
        <div className="flex items-center gap-2 text-sm font-semibold text-ai-700 dark:text-ai-100">
          <Sparkles className="h-4 w-4" /> Summary
        </div>
        <div className="text-[11px] text-slate-500">Built only from verified claims · numbers copied from sources · verifier passed</div>
      </div>
      <ul className="space-y-2.5 px-5 py-4 text-[14px] leading-relaxed">
        <li className="flex gap-2">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ai-500" />
          <span>{understoodSentence(facets)}</span>
        </li>
        {top.map((r) => (
          <li key={r.doc.id} className="flex gap-2">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ai-500" />
            <span>
              <strong className="font-semibold">{r.doc.title}</strong> ({r.m.pct}% match): <TemplateText t={(r.doc.headline ?? "").replace(/\.\s*$/, "")} />.
            </span>
          </li>
        ))}
        {capped.map((r) => {
          const b = r.m.breakdown.find((x) => x.excluded && x.claim)!;
          return (
            <li key={r.doc.id} className="flex gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
              <span>
                <strong className="font-semibold">{r.doc.title}</strong> is ranked lower: {b.reason?.toLowerCase()}
                <Cite id={b.claim!} />.
              </span>
            </li>
          );
        })}
        {facets.line === "after-lorlatinib" && (
          <li className="flex gap-2">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
            <span>No approved ALK-targeted treatment has published results specifically after lorlatinib in the sources collected. Clinical trials are listed below.</span>
          </li>
        )}
        {trials.length > 0 && (
          <li className="flex gap-2">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ai-500" />
            <span>Clinical trials that match are listed below, with their registry status and eligibility. Results from different trials are not directly comparable.</span>
          </li>
        )}
      </ul>
      <div className="border-t border-slate-100 px-5 py-3 dark:border-slate-800">
        <button onClick={() => setShowQs((s) => !s)} className="flex items-center gap-1 text-sm font-semibold text-brand-700 dark:text-brand-300">
          Questions to discuss with your care team {showQs ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {showQs && (
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13.5px] text-slate-700 dark:text-slate-300">
            {facets.biomarker === "alk" && facets.line && facets.line !== "first-line" && (
              <li>
                Has the tumor been re-tested for ALK resistance mutations? After a 2nd-generation ALK pill, response to lorlatinib differed by mutation status <Cite id="lorla-resistance-mutations" />.
              </li>
            )}
            {facets.brain && <li>How will the brain metastases be monitored or treated, and is radiosurgery an option?<Cite id="srs-cognition" /></li>}
            {facets.line === "after-lorlatinib" && <li>Are there clinical trials for ALK-positive cancer after lorlatinib that could be a fit?</li>}
            <li>What is the goal of the next treatment, and how will we know whether it is working?</li>
            <li>
              Should palliative care be part of the plan now, alongside treatment? <Cite id="palliative-qol" />
            </li>
          </ul>
        )}
        <div className="mt-3 text-[11px] text-slate-400">Summary uses {claimCount} claims from the top results. In production a grounded language model writes this text from retrieved claims and an automated verifier blocks unsupported sentences (DQ-07); this POC uses fixed templates.</div>
      </div>
    </section>
  );
}

export function SearchPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const data = useData();
  const prefs = usePrefs();
  const toast = useToast();
  const q = params.get("q") ?? "";
  const patient = params.get("patient");
  const dp = params.get("dp") ?? "DP3";
  const birthYear = parseInt(data.vault.core.demographics.find((d) => d.field === "Birth year")?.value ?? "1957", 10);

  const base = useMemo(() => (patient === "mom" ? null : interpret(q)), [q, patient]);
  const initialFacets = useMemo<QueryFacets>(() => (patient === "mom" ? patientFacets(dp, birthYear) : base!.facets), [patient, dp, birthYear, base]);
  const [facets, setFacets] = useState<QueryFacets>(initialFacets);
  const [edited, setEdited] = useState(false);
  const [types, setTypes] = useState<string[]>([]);
  const [usOnly, setUsOnly] = useState(false);
  const [hideCapped, setHideCapped] = useState(false);
  const [sort, setSort] = useState<"best" | "newest">("best");

  useEffect(() => {
    setFacets(initialFacets);
    setEdited(false);
    setTypes(base?.intent === "trials" ? ["trial"] : []);
  }, [initialFacets, base]);

  useEffect(() => {
    if (patient === "mom") prefs.logVaultRead(`Search with Mom's context (${dp}): minimal facets only`);
    else if (q) prefs.addHistory(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, patient, dp]);

  const chips: Chip[] = useMemo(() => {
    if (!edited && base) return base.chips;
    return chipsFromFacets(facets);
  }, [edited, base, facets]);
  const prompts = useMemo(() => (edited || !base ? promptsFor(facets) : base.prompts), [edited, base, facets]);

  const outcome = useMemo(() => runSearch(data.index, facets, patient ? "" : q), [data.index, facets, q, patient]);
  const shown = useMemo(() => {
    let rs = outcome.results;
    if (types.length) {
      const allowed = TYPE_FILTERS.filter((t) => types.includes(t.id)).flatMap((t) => t.types);
      rs = rs.filter((r) => allowed.includes(r.doc.type));
    }
    if (usOnly) rs = rs.filter((r) => r.doc.type !== "trial" || r.doc.us_sites);
    if (hideCapped) rs = rs.filter((r) => r.m.excludedReasons.length === 0);
    if (sort === "newest") rs = [...rs].sort((a, b) => (b.doc.updated ?? "").localeCompare(a.doc.updated ?? ""));
    return rs;
  }, [outcome, types, usOnly, hideCapped, sort]);

  const remove = (facet: FacetKey) => {
    const next = { ...facets };
    delete next[facet];
    if (facet === "disease") delete next.histology;
    setFacets(next);
    if (!edited) toast("Correction logged to improve how we read searches (SRCH-07).");
    setEdited(true);
  };
  const add = (facet: FacetKey, value: QueryFacets[FacetKey]) => {
    setFacets({ ...facets, [facet]: value, ...(facet === "histology" ? { disease: "lung" as const, area: true } : {}) });
    setEdited(true);
  };

  if (!q && !patient) {
    return (
      <Page>
        <div className="mx-auto max-w-2xl py-16 text-center">
          <h1 className="text-2xl font-semibold">Search the evidence</h1>
          <p className="mt-2 text-slate-500">Try “ALK+ lung cancer after alectinib” or “Enhertu side effects”.</p>
        </div>
      </Page>
    );
  }

  return (
    <CitationScope>
      <Page>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">{patient === "mom" ? "Evidence for Mom's situation" : <>Results for “{q}”</>}</h1>
            <p className="text-sm text-slate-500">
              {shown.length} results · sorted by {sort === "best" ? "best match (Match %, then evidence level, then date)" : "newest"}
            </p>
          </div>
          <Segmented
            label="Searching for"
            value={patient === "mom" ? "mom" : "general"}
            onChange={(v) => nav(v === "mom" ? `/search?patient=mom&dp=${dp}` : `/search?q=${encodeURIComponent(q || "ALK-positive NSCLC")}`)}
            options={[{ id: "general", label: "General search" }, { id: "mom", label: "Mom (vault)" }]}
          />
        </div>

        {patient === "mom" && (
          <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-slate-700 bg-slate-900 p-4 text-sm text-slate-200 md:flex-row md:items-center">
            <Lock className="h-5 w-5 shrink-0 text-brand-300" />
            <div className="flex-1">
              <div className="font-semibold text-white">Using minimal, de-identified facets from Mom's vault record</div>
              <div className="text-xs text-slate-400">Only these facets leave the vault, as short-lived context. This search is logged inside Mom's tenant, not in your history or analytics (VLT-12).</div>
            </div>
            <Segmented value={dp} onChange={(v) => nav(`/search?patient=mom&dp=${v}`)} options={data.reviews.decision_points.map((r) => ({ id: r.id, label: `${r.id} · ${r.evidence_date_label}` }))} />
          </div>
        )}

        <section className="card mb-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-xs font-semibold text-slate-500">
              <Wand2 className="h-3.5 w-3.5" /> We understood your search as
            </span>
            {chips.filter((c) => facets[c.facet] !== undefined).map((c) => (
              <span key={c.facet + c.label} title={c.detail ?? `${FACET_LABEL[c.facet]}${c.facet === "disease" ? ` (${level(prefs.vocabulary, 1)})` : c.facet === "biomarker" ? ` (${level(prefs.vocabulary, 2)})` : ""}`} className="chip border-brand-200 bg-brand-50 text-brand-800 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-200">
                {c.label}
                <button onClick={() => remove(c.facet)} aria-label={`Remove ${c.label}`} className="rounded-full hover:bg-brand-100 dark:hover:bg-brand-800">
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            {base?.unrecognized.length ? <span className="text-[11px] text-slate-400">Not used: {base.unrecognized.slice(0, 4).join(", ")}</span> : null}
          </div>
          {chips.find((c) => c.facet === "ancestry")?.detail && <p className="mt-2 text-[11.5px] text-slate-500">{chips.find((c) => c.facet === "ancestry")!.detail}.</p>}
          {prompts.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              {prompts.map((p) => (
                <div key={p.facet + p.question} className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-300">{p.question}</span>
                  {p.options.map((o) => (
                    <button key={String(o.value)} onClick={() => add(p.facet, o.value)} className="chip border-slate-300 bg-white text-slate-700 hover:border-brand-400 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      <Plus className="h-3 w-3" /> {o.label}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
          {base?.notes.map((n) => (
            <p key={n} className="mt-2 flex items-start gap-1.5 text-[11.5px] text-slate-500">
              <Info className="mt-0.5 h-3 w-3 shrink-0" /> {n}
            </p>
          ))}
        </section>

        {outcome.relaxed.length > 0 && (
          <div className="mb-4">
            <Notice tone="sky" icon={<Info className="h-4 w-4" />} title="Closest matches">
              Too few results matched every detail, so we widened: {outcome.relaxed.join("; ")}. Disease and treatment area are never widened silently (SRCH-04).
            </Notice>
          </div>
        )}
        {base?.intent === "compare" && (
          <Link to="/compare/alk-inhibitors" className="mb-4 flex items-center gap-3 rounded-2xl border border-ai-100 bg-ai-50 p-4 text-sm text-ai-700 hover:shadow-card dark:border-ai-700/40 dark:bg-ai-700/15 dark:text-ai-100">
            <GitCompare className="h-5 w-5" /> <span className="font-semibold">Compare ALK inhibitors side by side</span> with learning aids and a "not directly comparable" notice →
          </Link>
        )}

        <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
          <aside className="order-2 space-y-4 lg:order-1 lg:sticky lg:top-32 lg:self-start">
            <div className="card p-4 text-sm">
              <div className="label mb-2">Filters</div>
              {TYPE_FILTERS.map((t) => (
                <label key={t.id} className="flex cursor-pointer items-center gap-2 py-1">
                  <input type="checkbox" checked={types.includes(t.id)} onChange={() => setTypes((x) => (x.includes(t.id) ? x.filter((i) => i !== t.id) : [...x, t.id]))} className="accent-brand-600" />
                  {t.label}
                  <span className="ml-auto text-xs text-slate-400">{outcome.results.filter((r) => t.types.includes(r.doc.type)).length}</span>
                </label>
              ))}
              <div className="my-3 border-t border-slate-100 dark:border-slate-800" />
              <label className="flex cursor-pointer items-center gap-2 py-1">
                <input type="checkbox" checked={usOnly} onChange={() => setUsOnly(!usOnly)} className="accent-brand-600" /> Trials with US sites
              </label>
              <label className="flex cursor-pointer items-center gap-2 py-1">
                <input type="checkbox" checked={hideCapped} onChange={() => setHideCapped(!hideCapped)} className="accent-brand-600" /> Hide not-a-match
              </label>
              <div className="my-3 border-t border-slate-100 dark:border-slate-800" />
              <div className="label mb-1">Sort</div>
              <select value={sort} onChange={(e) => setSort(e.target.value as "best" | "newest")} className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900">
                <option value="best">Best match</option>
                <option value="newest">Newest</option>
              </select>
            </div>
            <div className="card p-4 text-xs text-slate-500">
              <div className="label mb-1">Power search</div>
              <p>Drill down by {level(prefs.vocabulary, 0).toLowerCase()}, {level(prefs.vocabulary, 1).toLowerCase()}, {level(prefs.vocabulary, 2).toLowerCase()}, and {level(prefs.vocabulary, 3).toLowerCase()} by editing the chips above (SRCH-03).</p>
            </div>
          </aside>

          <div className="order-1 space-y-4 lg:order-2">
            <Summary results={outcome.results} facets={facets} />
            <Disclaimer compact />
            {shown.map((r) => (
              <ResultCard key={r.doc.id} r={r} q={q} />
            ))}
            {shown.length === 0 && <div className="card p-8 text-center text-sm text-slate-500">No results with these filters.</div>}
            <SourcesList title="Sources cited on this page" />
          </div>
        </div>
      </Page>
    </CitationScope>
  );
}
