import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Bookmark, BookmarkCheck, ChevronDown, ChevronUp, Lock, Plus, Search as SearchIcon, Sparkles, ThumbsDown, ThumbsUp, TriangleAlert, X } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { decisionPoints, searchFacets, usePatients } from "../lib/patients";
import { chipsFromFacets, interpret, promptsFor, type Chip } from "../lib/interpret";
import { FACET_LABEL, type FacetKey, type QueryFacets } from "../lib/match";
import { runSearch, type Result } from "../lib/search";
import { CitationScope, monthLabel, dayLabel } from "../lib/claims";
import { Main, SideCard } from "../components/Shell";
import { Avatar, Dot, PostCard } from "../components/Post";
import { Cite, MatchReasons, References, TemplateText } from "../components/evidence";
import { Badge, cx, Disclaimer, MatchPill, TYPE_INFO, useToast } from "../components/ui";

const TABS = [
  { id: "all", label: "All", types: [] as string[] },
  { id: "treatment", label: "Treatments", types: ["treatment", "supportive-care", "local-treatment"] },
  { id: "trial", label: "Trials", types: ["trial"] },
  { id: "publication", label: "Publications", types: ["publication"] },
  { id: "regulatory", label: "FDA updates", types: ["regulatory"] },
  { id: "community", label: "Community", types: ["community"] },
];
const AVATAR: Record<string, [string, "brand" | "sky" | "violet" | "amber" | "rose" | "emerald"]> = {
  treatment: ["Rx", "brand"],
  "supportive-care": ["Rx", "emerald"],
  "local-treatment": ["Rx", "brand"],
  trial: ["CT", "sky"],
  publication: ["PM", "violet"],
  regulatory: ["FDA", "amber"],
  community: ["C", "rose"],
};
const BIO: Record<string, string> = { alk: "ALK-positive", her2mut: "HER2-mutant", her2ihc3: "HER2-positive (IHC 3+)", her2: "HER2-altered", egfr: "EGFR-mutant" };
const LINE: Record<string, string> = { "first-line": "as a first treatment", "after-alectinib": "after alectinib", "after-lorlatinib": "after lorlatinib", "after-crizotinib": "after crizotinib", "after-any": "after earlier treatment" };

function understood(f: QueryFacets): string {
  const bits = [f.biomarker ? BIO[f.biomarker] : "", f.histology === "nsclc" ? "non-small cell lung cancer" : f.histology === "sclc" ? "small cell lung cancer" : f.disease ? "lung cancer" : ""].filter(Boolean);
  let s = bits.length ? `Evidence for ${bits.join(" ")}` : "Evidence";
  if (f.stage === "metastatic") s += " that has spread";
  if (f.line) s += `, ${LINE[f.line]}`;
  if (f.brain) s += ", with brain metastases";
  return s + ".";
}

function ResultPost({ r, q }: { r: Result; q: string }) {
  const { drugs } = useData();
  const prefs = usePrefs();
  const toast = useToast();
  const [why, setWhy] = useState(false);
  const d = r.doc;
  const capped = r.m.excludedReasons.length > 0;
  const saved = prefs.saved.includes(d.id);
  const [av, tone] = AVATAR[d.type] ?? ["?", "brand"];
  const drug = d.drug ? drugs[d.drug] : null;
  return (
    <PostCard
      dim={capped}
      avatar={<Avatar label={av} tone={tone} />}
      meta={
        <>
          <span className="font-semibold text-slate-700 dark:text-slate-300">{TYPE_INFO[d.type]?.label ?? d.type}</span>
          {d.subtitle && (
            <>
              <Dot />
              <span className="truncate">{d.subtitle}</span>
            </>
          )}
          {d.updated && d.type !== "publication" && (
            <>
              <Dot />
              <span>{monthLabel(d.updated)}</span>
            </>
          )}
        </>
      }
      aside={<MatchPill pct={r.m.pct} capped={capped} />}
      title={d.title}
      href={d.href}
      external={d.external}
      flairs={
        <>
          {d.type === "treatment" && !d.id.startsWith("option-") && <Badge tone="emerald">FDA-approved</Badge>}
          {d.type === "trial" && d.status === "RECRUITING" && <Badge tone="emerald">Recruiting</Badge>}
          {d.type === "trial" && d.us_sites && <Badge>US sites</Badge>}
          {d.type === "trial" && d.has_results && <Badge tone="brand">Results posted</Badge>}
          {d.requires && (
            <Badge tone="amber">
              <TriangleAlert className="h-3 w-3" /> Requires {d.requires}
            </Badge>
          )}
        </>
      }
      actions={
        <>
          <button onClick={() => setWhy(!why)} className="action">
            {why ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />} Why {r.m.pct}%
          </button>
          {!d.external && d.type !== "community" && (
            <button onClick={() => { prefs.toggleSaved(d.id); toast(saved ? "Removed" : "Saved"); }} className="action">
              {saved ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />} {saved ? "Saved" : "Save"}
            </button>
          )}
          {drug && (
            <Link to={`/search?q=${encodeURIComponent(`${q} ${drug.name}`)}`} className="action">
              <SearchIcon className="h-3.5 w-3.5" /> Search within
            </Link>
          )}
          <span className="ml-auto flex items-center gap-0.5 text-xs text-slate-400">
            Good match?
            {(["up", "down"] as const).map((v) => (
              <button key={v} aria-label={v === "up" ? "Good match" : "Poor match"} onClick={() => { prefs.set("feedback", { ...prefs.feedback, [d.id]: v }); toast("Thanks for the feedback"); }} className={cx("rounded-full p-1 hover:bg-slate-200 dark:hover:bg-slate-700", prefs.feedback[d.id] === v && "text-brand-600")}>
                {v === "up" ? <ThumbsUp className="h-3.5 w-3.5" /> : <ThumbsDown className="h-3.5 w-3.5" />}
              </button>
            ))}
          </span>
        </>
      }
    >
      {d.headline && <TemplateText t={d.headline} />}
      {d.statement && <span className="line-clamp-2 italic text-slate-600 dark:text-slate-400">“{d.statement}”</span>}
      {capped && (
        <div className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
          Not a match: {r.m.excludedReasons.join("; ")}
          {r.m.breakdown.filter((b) => b.excluded && b.claim).map((b) => <Cite key={b.claim} id={b.claim!} />)}
        </div>
      )}
      {why && (
        <div className="mt-2 rounded-xl bg-white p-3 dark:bg-slate-800">
          <MatchReasons m={r.m} />
        </div>
      )}
    </PostCard>
  );
}

function Bar({ label, n, total, tone = "bg-brand-500" }: { label: string; n: number; total: number; tone?: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-28 shrink-0 text-slate-600 dark:text-slate-400">{label}</span>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-white dark:bg-slate-800">
        <span className={cx("block h-full rounded-full", tone)} style={{ width: `${total ? (100 * n) / total : 0}%` }} />
      </span>
      <span className="w-6 text-right font-semibold tabular-nums">{n}</span>
    </div>
  );
}

function Findings({ results }: { results: Result[] }) {
  const { trials, publications, feed } = useData();
  const total = results.length;
  const capped = results.filter((r) => r.m.excludedReasons.length > 0).length;
  const strong = results.filter((r) => !r.m.excludedReasons.length && r.m.pct >= 85).length;
  const good = results.filter((r) => !r.m.excludedReasons.length && r.m.pct >= 60 && r.m.pct < 85).length;
  const weak = total - capped - strong - good;
  const byType = TABS.slice(1).map((t) => ({ label: t.label, n: results.filter((r) => t.types.includes(r.doc.type)).length }));
  const trialRes = results.filter((r) => r.doc.type === "trial");
  const phase3 = trialRes.filter((r) => trials[r.doc.id]?.phases.includes("PHASE3")).length;
  const recruiting = trialRes.filter((r) => r.doc.status === "RECRUITING").length;
  const us = trialRes.filter((r) => r.doc.us_sites).length;
  const dates = results.map((r) => (r.doc.pmid ? publications[r.doc.pmid]?.available_from : r.doc.updated)).filter(Boolean).sort() as string[];
  return (
    <SideCard title="What we found">
      <div className="text-2xl font-bold text-slate-900 dark:text-white">{total}</div>
      <div className="text-xs text-slate-500">results from FDA, ClinicalTrials.gov, and PubMed</div>
      <div className="label mt-4 mb-1.5">How well they match</div>
      <div className="space-y-1.5">
        <Bar label="Strong (85%+)" n={strong} total={total} tone="bg-emerald-500" />
        <Bar label="Good (60–84%)" n={good} total={total} />
        <Bar label="Weak" n={weak} total={total} tone="bg-slate-400" />
        <Bar label="Not a match" n={capped} total={total} tone="bg-rose-400" />
      </div>
      <div className="label mt-4 mb-1.5">By type</div>
      <div className="space-y-1.5">{byType.map((t) => <Bar key={t.label} label={t.label} n={t.n} total={total} tone="bg-slate-500" />)}</div>
      <div className="label mt-4 mb-1.5">Clinical trials</div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          ["Phase 3", phase3],
          ["Recruiting", recruiting],
          ["US sites", us],
        ].map(([l, v]) => (
          <div key={l as string} className="rounded-lg bg-white py-2 dark:bg-slate-800">
            <dt className="text-lg font-bold">{v as number}</dt>
            <dd className="text-[11px] text-slate-500">{l as string}</dd>
          </div>
        ))}
      </dl>
      {dates.length > 0 && (
        <>
          <div className="label mt-4 mb-1">Evidence dates</div>
          <p className="text-xs">
            {monthLabel(dates[0])} to {monthLabel(dates[dates.length - 1])}
          </p>
        </>
      )}
      <p className="mt-3 text-[11px] text-slate-500">Sources checked {dayLabel(feed.generated_at.slice(0, 10))}.</p>
    </SideCard>
  );
}

function Summary({ results, facets }: { results: Result[]; facets: QueryFacets }) {
  const [qs, setQs] = useState(false);
  const treat = results.filter((r) => ["treatment", "supportive-care", "local-treatment"].includes(r.doc.type));
  const top = treat.filter((r) => r.m.pct >= 60 && !r.m.excludedReasons.length).slice(0, 2);
  const capped = treat.find((r) => r.m.breakdown.some((b) => b.excluded && b.claim));
  return (
    <section className="mb-3 rounded-2xl border border-line p-4 dark:border-slate-800">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
        <Sparkles className="h-3.5 w-3.5 text-ai-500" /> Summary
      </div>
      <ul className="space-y-1.5 text-sm leading-relaxed">
        <li>{understood(facets)}</li>
        {top.map((r) => (
          <li key={r.doc.id}>
            <strong className="font-semibold">{r.doc.title}:</strong> <TemplateText t={(r.doc.headline ?? "").replace(/\.\s*$/, "")} />.
          </li>
        ))}
        {capped && (
          <li>
            <strong className="font-semibold">{capped.doc.title}</strong> is lower: {capped.m.breakdown.find((b) => b.excluded && b.claim)!.reason?.toLowerCase()}
            <Cite id={capped.m.breakdown.find((b) => b.excluded && b.claim)!.claim!} />.
          </li>
        )}
        {facets.line === "after-lorlatinib" && <li>No approved ALK pill has published results specifically after lorlatinib; trials are listed below.</li>}
      </ul>
      <button onClick={() => setQs(!qs)} className="mt-2 flex items-center gap-1 text-xs font-semibold text-brand-700 dark:text-brand-300">
        Questions for your care team {qs ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>
      {qs && (
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
          {facets.biomarker === "alk" && facets.line && facets.line !== "first-line" && (
            <li>
              Has the tumor been re-tested for ALK resistance mutations? <Cite id="lorla-resistance-mutations" />
            </li>
          )}
          {facets.brain && <li>How will the brain metastases be monitored or treated?</li>}
          <li>What is the goal of the next treatment, and how will we know it is working?</li>
          <li>
            Should palliative care be part of the plan now? <Cite id="palliative-qol" />
          </li>
        </ul>
      )}
    </section>
  );
}

export function SearchPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const data = useData();
  const prefs = usePrefs();
  const { get, patients } = usePatients();
  const q = params.get("q") ?? "";
  const pid = params.get("patient");
  const rec = pid ? get(pid) : undefined;
  const dps = useMemo(() => (rec ? decisionPoints(rec) : []), [rec]);
  const dp = params.get("dp") ?? dps[dps.length - 1]?.id ?? "DP1";

  const base = useMemo(() => (rec ? null : interpret(q)), [q, rec]);
  const initial = useMemo<QueryFacets>(() => {
    if (rec) return searchFacets(rec, dp);
    return base!.facets;
  }, [rec, dp, base]);
  const [facets, setFacets] = useState<QueryFacets>(initial);
  const [edited, setEdited] = useState(false);
  const [tab, setTab] = useState("all");
  const [sort, setSort] = useState<"best" | "newest">("best");
  const [showCapped, setShowCapped] = useState(false);

  useEffect(() => {
    setFacets(initial);
    setEdited(false);
    setTab(base?.intent === "trials" ? "trial" : "all");
  }, [initial, base]);
  useEffect(() => {
    if (rec) prefs.logVaultRead(`Search using ${rec.patient.nickname}'s details`);
    else if (q) prefs.addHistory(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, pid, dp]);

  const chips: Chip[] = useMemo(() => (!edited && base ? base.chips : chipsFromFacets(facets)), [edited, base, facets]);
  const prompts = useMemo(() => (edited || !base ? promptsFor(facets) : base.prompts), [edited, base, facets]);
  const outcome = useMemo(() => runSearch(data.index, facets, rec ? "" : q), [data.index, facets, q, rec]);
  const list = useMemo(() => {
    const types = TABS.find((t) => t.id === tab)!.types;
    let rs = types.length ? outcome.results.filter((r) => types.includes(r.doc.type)) : outcome.results;
    if (sort === "newest") rs = [...rs].sort((a, b) => (b.doc.updated ?? "").localeCompare(a.doc.updated ?? ""));
    return { ok: rs.filter((r) => !r.m.excludedReasons.length), capped: rs.filter((r) => r.m.excludedReasons.length > 0) };
  }, [outcome, tab, sort]);

  const remove = (f: FacetKey) => {
    const next = { ...facets };
    delete next[f];
    if (f === "disease") delete next.histology;
    setFacets(next);
    setEdited(true);
  };
  const add = (f: FacetKey, v: QueryFacets[FacetKey]) => {
    setFacets({ ...facets, [f]: v, ...(f === "histology" ? { disease: "lung" as const, area: true } : {}) });
    setEdited(true);
  };

  if (!q && !rec) {
    return (
      <Main narrow>
        <div className="py-16 text-center">
          <h1 className="text-xl font-semibold">Search the evidence</h1>
          <p className="mt-1 text-sm text-slate-500">Try “ALK+ lung cancer after alectinib” or “Enhertu side effects”.</p>
        </div>
      </Main>
    );
  }

  return (
    <CitationScope>
      <Main
        right={
          <>
            {rec && (
              <SideCard title={<span className="flex items-center gap-1.5"><Lock className="h-4 w-4" /> Searching for {rec.patient.nickname}</span>}>
                <p className="text-xs">Only these details leave {rec.patient.nickname}'s private record. The search is logged in that record, not in your history.</p>
                {dps.length > 1 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {dps.map((r) => (
                      <button key={r.id} onClick={() => nav(`/search?patient=${rec.id}&dp=${r.id}`)} title={r.title} className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", dp === r.id ? "bg-brand-600 text-white" : "bg-white text-slate-600 dark:bg-slate-800")}>
                        {r.date ? `${r.title} · ${monthLabel(r.date)}` : r.title}
                      </button>
                    ))}
                  </div>
                )}
              </SideCard>
            )}
            <Findings results={outcome.results} />
            <Disclaimer />
          </>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-3">
          <h1 className="text-sm text-slate-500">
            {rec ? (
              <>Evidence for <span className="font-semibold text-slate-900 dark:text-white">{rec.patient.nickname}</span></>
            ) : (
              <>Results for <span className="font-semibold text-slate-900 dark:text-white">“{q}”</span></>
            )}
          </h1>
          <div className="flex items-center gap-2">
            {patients.length > 0 && (
              <select value={rec?.id ?? ""} onChange={(e) => nav(e.target.value ? `/search?patient=${e.target.value}` : `/search?q=${encodeURIComponent(q || "ALK-positive NSCLC")}`)} className="rounded-full border border-line bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900" aria-label="Search for">
                <option value="">General search</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    For {p.patient.nickname}
                  </option>
                ))}
              </select>
            )}
            <select value={sort} onChange={(e) => setSort(e.target.value as "best" | "newest")} className="rounded-full border border-line bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900" aria-label="Sort">
              <option value="best">Best match</option>
              <option value="newest">Newest</option>
            </select>
          </div>
        </div>
        <div className="mt-2 flex gap-1 overflow-x-auto px-2 scrollbar-thin">
          {TABS.map((t) => {
            const n = t.types.length ? outcome.results.filter((r) => t.types.includes(r.doc.type)).length : outcome.results.length;
            return (
              <button key={t.id} onClick={() => setTab(t.id)} className={tab === t.id ? "action !bg-slate-200 dark:!bg-slate-700" : "btn-ghost !px-3 !py-1.5 !text-xs"}>
                {t.label} <span className="text-slate-400">{n}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 px-3">
          <span className="text-xs text-slate-500">We understood:</span>
          {chips.filter((c) => facets[c.facet] !== undefined).map((c) => (
            <span key={c.facet + c.label} title={c.detail ?? FACET_LABEL[c.facet]} className="chip border-brand-200 bg-brand-50 text-brand-800 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-200">
              {c.label}
              <button onClick={() => remove(c.facet)} aria-label={`Remove ${c.label}`} className="rounded-full hover:bg-brand-100">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
        {prompts.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 px-3">
            {prompts.slice(0, 2).map((p) => (
              <div key={p.facet + p.question} className="flex flex-wrap items-center gap-1 text-xs">
                <span className="text-slate-500">{p.question}</span>
                {p.options.map((o) => (
                  <button key={String(o.value)} onClick={() => add(p.facet, o.value)} className="chip border-line bg-white text-slate-700 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    <Plus className="h-3 w-3" /> {o.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
        {outcome.relaxed.length > 0 && <p className="mt-2 px-3 text-xs text-sky-700 dark:text-sky-300">Few results matched every detail, so we widened: {outcome.relaxed.join("; ")}.</p>}
        {base?.intent === "compare" && (
          <Link to="/compare/alk-inhibitors" className="mx-3 mt-2 block text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">
            Compare ALK inhibitors side by side →
          </Link>
        )}
        <div className="mt-3">
          {tab === "all" && <Summary results={outcome.results} facets={facets} />}
          {list.ok.map((r) => (
            <ResultPost key={r.doc.id} r={r} q={q} />
          ))}
          {list.ok.length === 0 && <p className="px-3 py-8 text-center text-sm text-slate-500">No matching results.</p>}
          {list.capped.length > 0 && (
            <div className="mt-2">
              <button onClick={() => setShowCapped(!showCapped)} className="flex w-full items-center gap-1 px-3 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400">
                {showCapped ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />} Not a match for your search ({list.capped.length})
              </button>
              {showCapped && list.capped.map((r) => <ResultPost key={r.doc.id} r={r} q={q} />)}
            </div>
          )}
        </div>
        <References />
      </Main>
    </CitationScope>
  );
}
