import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { BookOpen, Bookmark, BookmarkCheck, ChevronDown, ChevronRight, ChevronUp, FlaskConical, HeartHandshake, Landmark, ListFilter, Lock, MessageSquare, Pill, Plus, Search as SearchIcon, Pin, SlidersHorizontal, ThumbsDown, ThumbsUp, TriangleAlert, X } from "lucide-react";
import { useData } from "../lib/data";
import { compareHref, namedFirst } from "../lib/compare";
import { usePrefs } from "../lib/prefs";
import { decisionPoints, isArchived, profileSearch, usePatients, type FacetSource } from "../lib/patients";
import { evaluate } from "../lib/eligibility";
import { chipsFromFacets, coverageOf, interpret, promptsFor, symptomOnly as isSymptomOnly, type Chip } from "../lib/interpret";
import { conceptLabel, FACET_LABEL, type Confidence, type FacetKey, type QueryFacets } from "../lib/match";
import { runSearch, sameRelevance, type Result } from "../lib/search";
import { useSaved } from "../lib/saved";
import type { SearchDoc, SearchVocabulary, Trial } from "../lib/types";
import { CitationScope, monthLabel, dayLabel } from "../lib/claims";
import { Main, SideCard } from "../components/Shell";
import { Avatar, Dot, PostCard } from "../components/Post";
import { Cite, MatchReasons, References, TemplateText } from "../components/evidence";
import { Badge, cx, Disclaimer, MatchPill, Notice, RELEVANCE_HELP, TYPE_INFO, useClickOutside, useToast } from "../components/ui";
import { KeyFacts } from "../components/KeyFacts";
import { SearchWithin } from "../components/SearchWithin";
import { SideEffectsBadge } from "../components/SideEffects";
import { drugSideEffects, trialSideEffects } from "../lib/sideEffects";

// Picking this in "Search for" opens the archived patients' group, which stays collapsed until asked for.
const SHOW_ARCHIVED = "__show-archived";

// Trials by registry status. Open means a person could still join; every other status counts as closed.
type TrialStatus = "open" | "closed" | "all";
const OPEN_STATUSES = ["RECRUITING", "NOT_YET_RECRUITING", "ENROLLING_BY_INVITATION"];
const isOpenTrial = (d: SearchDoc) => OPEN_STATUSES.includes(d.status ?? "");
const byTrialStatus = (results: Result[], s: TrialStatus) => (s === "all" ? results : results.filter((r) => r.doc.type !== "trial" || isOpenTrial(r.doc) === (s === "open")));
const STATUS_WORDS: Record<string, string> = {
  RECRUITING: "Recruiting",
  NOT_YET_RECRUITING: "Not yet recruiting",
  ENROLLING_BY_INVITATION: "Enrolling by invitation",
  ACTIVE_NOT_RECRUITING: "Active, not recruiting",
  COMPLETED: "Completed",
  TERMINATED: "Terminated",
  WITHDRAWN: "Withdrawn",
  SUSPENDED: "Suspended",
  UNKNOWN: "Status unknown",
};

// Design 5.4 and ORG-09: one sponsored slot, only for a result at or above this relevance.
const SPONSOR_THRESHOLD = 70;
const TABS = [
  { id: "all", label: "All", types: [] as string[] },
  { id: "treatment", label: "Treatments", types: ["treatment", "fda-approved", "supportive-care", "local-treatment"] },
  { id: "trial", label: "Trials", types: ["trial"] },
  { id: "publication", label: "Publications", types: ["publication"] },
  { id: "regulatory", label: "FDA updates", types: ["regulatory"] },
  { id: "community", label: "Community", types: ["community"] },
];
const AVATAR: Record<string, [string, "brand" | "sky" | "violet" | "amber" | "rose" | "emerald"]> = {
  treatment: ["Rx", "brand"],
  "fda-approved": ["Rx", "brand"],
  "supportive-care": ["Rx", "emerald"],
  "local-treatment": ["Rx", "brand"],
  trial: ["CT", "sky"],
  publication: ["PM", "violet"],
  regulatory: ["FDA", "amber"],
  community: ["C", "rose"],
};
const BIO: Record<string, string> = { alk: "ALK-positive", her2mut: "HER2-mutant", her2ihc3: "HER2-positive", her2: "HER2-altered", egfr: "EGFR-mutant", hr: "hormone receptor-positive", her2neg: "HER2-negative", tnbc: "triple-negative" };
// Sub-types read after the cancer ("breast cancer with a BRCA1 or BRCA2 mutation").
const BIO_AFTER: Record<string, string> = { brca: "with a BRCA1 or BRCA2 mutation" };
const LINE: Record<string, string> = { "first-line": "as a first treatment", "after-alectinib": "after alectinib", "after-lorlatinib": "after lorlatinib", "after-crizotinib": "after crizotinib", "after-any": "after earlier treatment" };

// Lower-case a label's first letter unless its first word is a name or acronym ("GLP-1", "Bardet-Biedl", "ALS").
const inText = (l: string) => (/[A-Z0-9]/.test(l.split(" ")[0].slice(1)) ? l : l.charAt(0).toLowerCase() + l.slice(1));

// A search detail the reader turned off: the chip, where it was in the row, and the values that add it back.
type OffChip = { chip: Chip; at: number; saved: QueryFacets };

// What the search was read as, or null when it names nothing more specific than an area ("cancer").
function understood(f: QueryFacets, vocab: SearchVocabulary): string | null {
  const named = (facet: string, value?: string) => {
    const l = vocab.entries.find((e) => e.facet === facet && e.value === value)?.label;
    return l ? inText(l) : undefined;
  };
  if (f.area && f.area !== "oncology") {
    // Symptoms never read as a match: a search that names only symptoms is about conditions where they can occur.
    const symptoms = Object.entries(f.concepts ?? {}).filter(([k]) => vocab.facets[k]?.related_only).map(([k, v]) => named(k, v));
    if (isSymptomOnly(f, vocab)) return `Information about conditions where ${symptoms.join(" and ")} can occur. It is not a diagnosis.`;
    const own = Object.entries(f.concepts ?? {}).filter(([k]) => !vocab.facets[k]?.related_only);
    if (!f.disease && !own.length && !Object.keys(f.measures ?? {}).length) return null;
    const conds = own.filter(([k]) => k !== "drug_class").map(([k, v]) => named(k, v));
    const kind = f.concepts?.drug_class ? named("drug_class", f.concepts.drug_class) : undefined;
    const subject = named("disease", f.disease) ?? named("area", f.area);
    const stated = Object.entries(f.measures ?? {}).map(([k, v]) => `${vocab.facets[k]?.label ?? k} ${v}${vocab.facets[k]?.unit ?? ""}`);
    return `Evidence${kind ? ` on ${kind}` : ""} for ${subject}${conds.length ? ` with ${conds.join(" and ")}` : ""}${stated.length ? `, at ${stated.join(" and ")}` : ""}.`;
  }
  // Lung cancer reads its type; another cancer (breast) reads its own name.
  const cancer = f.histology === "nsclc" ? "non-small cell lung cancer" : f.histology === "sclc" ? "small cell lung cancer" : f.disease && f.disease !== "lung" ? (named("disease", f.disease) ?? "") : f.disease ? "lung cancer" : "";
  const bits = [f.biomarker ? BIO[f.biomarker] ?? "" : "", cancer, f.biomarker ? BIO_AFTER[f.biomarker] ?? "" : ""].filter(Boolean);
  if (!bits.length && !f.stage && !f.line && !f.brain) return null;
  let s = bits.length ? `Evidence for ${bits.join(" ")}` : "Evidence";
  if (f.stage === "metastatic") s += " that has spread";
  if (f.line) s += `, ${LINE[f.line]}`;
  if (f.brain) s += ", with brain metastases";
  return s + ".";
}

const SAFETY_WORDS = /safety|adverse|toxicit|tolerab|patient-reported|side effect/i;

// What a trial posted about serious side effects, per treatment group.
function trialSafety(t: Trial | undefined): string {
  const groups = t?.adverse_events?.groups.filter((g) => g.serious[1]) ?? [];
  if (!groups.length) return "No side-effect results posted on ClinicalTrials.gov yet.";
  return (
    "Serious side effects: " +
    groups
      .slice(0, 2)
      .map((g) => `${g.serious[0]} of ${g.serious[1]} people (${Math.round((100 * (g.serious[0] ?? 0)) / (g.serious[1] ?? 1))}%) in ${g.title}`)
      .join("; ") +
    "."
  );
}

function safetyRank(r: Result, trials: Record<string, Trial>): number {
  const d = r.doc;
  if (TREAT_TYPES.includes(d.type)) return 0;
  if (d.type === "trial") return trials[d.id]?.adverse_events ? 1 : 3;
  if (d.type === "publication") return SAFETY_WORDS.test(d.title) ? 2 : 3;
  return 4;
}

function IconBtn({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} aria-pressed={active} className={cx("rounded-full p-1.5 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white", active && "text-brand-700 dark:text-brand-300")}>
      {children}
    </button>
  );
}

// The label sentence for the condition searched, when a drug names several (clonidine: blood pressure, ADHD, pain).
export // Details about the person, not the disease: they apply to a search in any area.
const PERSON: FacetKey[] = ["sex", "age", "ancestry", "country"];

function statementFor(d: SearchDoc, disease?: string): string | undefined {
  return (disease && d.statements?.[disease]?.text) || d.statement;
}

// How the label for the condition searched is sold, when a drug is sold both ways.
function otcFor(d: SearchDoc, disease?: string): SearchDoc["otc"] {
  const s = disease ? d.statements?.[disease] : undefined;
  return s ? s.otc : d.otc;
}

function titleFor(d: SearchDoc, disease?: string): string {
  return (disease && d.statements?.[disease]?.title) || d.title;
}

function boxedFor(d: SearchDoc, disease?: string): SearchDoc["boxed"] {
  return disease && d.statements?.[disease]?.boxed === false ? undefined : d.boxed;
}

// Monograph products have no FDA approval of their own; other over-the-counter products are FDA-approved.
export function typeLabel(d: SearchDoc, disease?: string): string {
  const otc = otcFor(d, disease);
  if (otc === "monograph") return "Over-the-counter medicine";
  if (otc === "otc") return "FDA-approved, over the counter";
  return TYPE_INFO[d.type]?.label ?? d.type;
}

function ResultPost({ r, safety = false, disease, sponsoredFor, unmatched = false }: { r: Result; safety?: boolean; disease?: string; sponsoredFor?: string; unmatched?: boolean }) {
  const { drugs, trials } = useData();
  const prefs = usePrefs();
  const toast = useToast();
  const [why, setWhy] = useState(false);
  const [within, setWithin] = useState(false);
  const d = r.doc;
  const capped = r.m.excludedReasons.length > 0;
  const savedItems = useSaved();
  const saved = savedItems.isSaved(d.id);
  const [av, tone] = AVATAR[d.type] ?? ["?", "brand"];
  const drug = d.drug ? drugs[d.drug] : undefined;
  const sideEffects = safety && TREAT_TYPES.includes(d.type) ? drug?.key_facts?.side_effects : undefined;
  const card = (
    <PostCard
      dim={capped}
      avatar={<Avatar label={av} tone={tone} />}
      meta={
        <>
          <span className="font-semibold text-slate-700 dark:text-slate-300">{typeLabel(d, disease)}</span>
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
      aside={
        // A symptom-only search relates results to an area; it does not match them, so no relevance is shown.
        unmatched ? undefined : (
          <button onClick={() => setWhy(!why)} aria-expanded={why} aria-label={`Relevance ${r.m.pct}%: why this result is relevant`} className="inline-flex items-center gap-0.5 rounded-full hover:opacity-80">
            <MatchPill pct={r.m.pct} capped={capped} />
            {why ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        )
      }
      title={titleFor(d, disease)}
      href={d.href}
      external={d.external}
      flairs={
        <>
          {sponsoredFor && (
            <Badge tone="violet" title={SPONSOR_HELP}>
              Sponsored (demo example)
            </Badge>
          )}
          {otcFor(d, disease) === "monograph" ? (
            <Badge title="Sold under FDA's rules for its category of over-the-counter medicines (a monograph), without an FDA approval of its own">FDA monograph</Badge>
          ) : (
            (d.type === "fda-approved" || (d.type === "treatment" && !d.id.startsWith("option-"))) && <Badge tone="emerald">FDA-approved</Badge>
          )}
          {d.type === "fda-approved" && !d.curated_facts && <Badge>Not yet reviewed</Badge>}
          {boxedFor(d, disease) && (
            <Badge tone="rose" title={`The FDA's most serious warning, on the label: ${boxedFor(d, disease)!.text}`}>
              <TriangleAlert className="h-3 w-3" /> Boxed warning
            </Badge>
          )}
          {d.schedule && (
            <Badge tone="amber" title={`A controlled substance: Schedule ${d.schedule.value}, as its label states`}>
              Controlled substance (Schedule {d.schedule.value})
            </Badge>
          )}
          {TREAT_TYPES.includes(d.type) && drug && <SideEffectsBadge status={drugSideEffects(drug)} />}
          {d.type === "trial" && trials[d.id] && <SideEffectsBadge status={trialSideEffects(trials[d.id])} />}
          {(d.type === "trial" || d.type === "publication") && drug?.brand && (
            <Badge tone="brand" title={`${drug.brand} is the brand name of ${drug.name.toLowerCase()}`}>
              <Pill className="h-3 w-3" /> {drug.brand} ({drug.name.toLowerCase()})
            </Badge>
          )}
          {safety && d.type === "publication" && SAFETY_WORDS.test(d.title) && <Badge tone="amber">Reports side effects</Badge>}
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
      tools={
        <>
          <IconBtn label={saved ? "Saved" : "Save"} onClick={() => { savedItems.toggle(d.id); toast(saved ? "Removed" : "Saved"); }} active={saved}>
            {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          </IconBtn>
          <IconBtn label="Search within" onClick={() => setWithin(!within)} active={within}>
            <SearchIcon className="h-4 w-4" />
          </IconBtn>
          <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden />
          {(["up", "down"] as const).map((v) => (
            <IconBtn key={v} label={v === "up" ? "Relevant" : "Not relevant"} onClick={() => { prefs.set("feedback", { ...prefs.feedback, [d.id]: v }); toast("Thanks for the feedback"); }} active={prefs.feedback[d.id] === v}>
              {v === "up" ? <ThumbsUp className="h-4 w-4" /> : <ThumbsDown className="h-4 w-4" />}
            </IconBtn>
          ))}
        </>
      }
    >
      {sideEffects ? (
        <span>
          <span className="font-semibold">Side effects: </span>
          <TemplateText t={sideEffects} citeOnce />
        </span>
      ) : (
        // A sponsored item is never shown next to efficacy numbers (SRCH-05, ORG-09).
        d.headline && !sponsoredFor && <TemplateText t={d.headline} citeOnce={d.type === "fda-approved"} />
      )}
      {safety && d.type === "trial" && <span className="block text-slate-600 dark:text-slate-400">{trialSafety(trials[d.id])}</span>}
      {statementFor(d, disease) && <span className="line-clamp-2 italic text-slate-600 dark:text-slate-400">“{statementFor(d, disease)}”</span>}
      {capped && (
        <div className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
          Not eligible: {r.m.excludedReasons.join("; ")}
          {r.m.breakdown.filter((b) => b.excluded && b.claim).map((b) => <Cite key={b.claim} id={b.claim!} />)}
        </div>
      )}
      {why && (
        <div className="mt-2 rounded-xl bg-white p-3 dark:bg-slate-800">
          <MatchReasons m={r.m} />
          <p className="mt-2 text-[11px] text-slate-500">Relevance shows how well the drug, cancer, and patient details in this result fit your search. It is not a rating of the treatment{safety ? ", and it doesn't measure side effects; your question sets the order and what each result shows" : ""}.</p>
        </div>
      )}
      {within && <SearchWithin doc={d} onClose={() => setWithin(false)} />}
    </PostCard>
  );
  if (!sponsoredFor) return card;
  return (
    <div data-sponsored className="relative">
      <p className="mx-3 mt-1 rounded-t-lg bg-violet-50 px-3 py-1.5 text-xs text-violet-900 dark:bg-violet-900/20 dark:text-violet-100">
        <span className="font-semibold">Sponsored (demo example).</span> No sponsor paid for this. In the product, a trial's sponsor could pay to show its trial first to people whose details fit its entry rules. This trial was picked by rule: it is open, {sponsoredFor}'s record meets or doesn't contradict its entry rules checked here, and its relevance is at least {SPONSOR_THRESHOLD}%. The relevance shown is unchanged.
      </p>
      {card}
    </div>
  );
}

const SPONSOR_HELP = `An example of paid placement. No sponsor paid. In the product, a trial sponsor could pay to show its trial first to people whose details fit its entry rules; it keeps its true relevance score and the "Sponsored" label.`;

type Quality = "strong" | "good" | "weak" | "none";
interface Filters {
  since?: 2 | 5;
  quality?: Quality;
  phase3?: boolean;
  recruiting?: boolean;
  us?: boolean;
}
const QUALITY_LABEL: Record<Quality, string> = { strong: "Highly relevant (85%+)", good: "Relevant (60–84%)", weak: "Less relevant", none: "Not a match" };
const TREAT_TYPES = ["treatment", "fda-approved", "supportive-care", "local-treatment"];

function qualityOf(r: Result): Quality {
  if (r.m.excludedReasons.length) return "none";
  return r.m.pct >= 85 ? "strong" : r.m.pct >= 60 ? "good" : "weak";
}

// One filtering rule for both the list and the sidebar counts, so a number always equals what clicking it shows.
function applyFilters(results: Result[], f: Filters, tab: string, trials: Record<string, Trial>, generatedAt: string): Result[] {
  const types = TABS.find((t) => t.id === tab)!.types;
  let rs = types.length ? results.filter((r) => types.includes(r.doc.type)) : results;
  if (f.phase3) rs = rs.filter((r) => r.doc.type === "trial" && trials[r.doc.id]?.phases.includes("PHASE3"));
  if (f.recruiting) rs = rs.filter((r) => r.doc.type === "trial" && r.doc.status === "RECRUITING");
  if (f.us) rs = rs.filter((r) => r.doc.type === "trial" && r.doc.us_sites);
  if (f.since) {
    const cutoff = `${parseInt(generatedAt.slice(0, 4), 10) - f.since}${generatedAt.slice(4, 10)}`;
    rs = rs.filter((r) => (r.doc.updated ?? "") >= cutoff);
  }
  if (f.quality) rs = rs.filter((r) => qualityOf(r) === f.quality);
  return rs;
}

function Bar({ label, n, total, tone = "bg-brand-500", active, onClick }: { label: string; n: number; total: number; tone?: string; active?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} disabled={!n && !active} aria-pressed={active} className={cx("flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs transition hover:bg-white disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent dark:hover:bg-slate-800", active && "bg-white font-semibold ring-1 ring-brand-400 dark:bg-slate-800")}>
      <span className="w-28 shrink-0 text-slate-600 dark:text-slate-400">{label}</span>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-white dark:bg-slate-800">
        <span className={cx("block h-full rounded-full", tone)} style={{ width: `${total ? (100 * n) / total : 0}%` }} />
      </span>
      <span className="w-6 text-right font-semibold tabular-nums">{n}</span>
    </button>
  );
}

type TrialCounts = { open: number; closed: number; all: number };

// Open (default), Closed, or All trials, with counts, and a plain note of what is hidden.
function TrialStatusBar({ value, counts, onChange }: { value: TrialStatus; counts: TrialCounts; onChange: (s: TrialStatus) => void }) {
  const opts: [TrialStatus, string, number][] = [
    ["open", "Open", counts.open],
    ["closed", "Closed", counts.closed],
    ["all", "All", counts.all],
  ];
  const hidden = value === "open" ? counts.closed : value === "closed" ? counts.open : 0;
  return (
    <div data-trial-status className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 px-3 text-xs">
      <span className="text-slate-500">Trials:</span>
      <span role="group" aria-label="Trial status" className="inline-flex rounded-full bg-soft p-0.5 dark:bg-slate-800">
        {opts.map(([id, label, n]) => (
          <button key={id} onClick={() => onChange(id)} aria-pressed={value === id} className={cx("rounded-full px-2.5 py-1 font-semibold", value === id ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400")}>
            {label} <span className="font-normal text-slate-400">{n}</span>
          </button>
        ))}
      </span>
      {hidden > 0 && (
        <span className="text-slate-500">
          {value === "open" ? `${hidden} closed ${hidden === 1 ? "trial is" : "trials are"} hidden (completed, stopped, or no longer enrolling).` : `${hidden} open ${hidden === 1 ? "trial is" : "trials are"} hidden.`}{" "}
          <button onClick={() => onChange("all")} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
            Show all
          </button>
        </span>
      )}
    </div>
  );
}

function Findings({ results, tab, filters, setTab, setFilters, noRelevance = false }: { results: Result[]; tab: string; filters: Filters; setTab: (t: string) => void; setFilters: (f: Filters) => void; noRelevance?: boolean }) {
  const { trials, publications, feed } = useData();
  const total = results.length;
  // Each count is what the list would show after clicking it, with the other filters still applied.
  const count = (patch: Filters, t = tab) => applyFilters(results, { ...filters, ...patch }, t, trials, feed.generated_at).length;
  const q = (k: Quality) => count({ quality: k });
  const byType = TABS.slice(1).map((t) => ({ id: t.id, label: t.label, n: count({}, t.id) }));
  const stats: [keyof Filters, string, number][] = [
    ["phase3", "Phase 3", count({ quality: undefined, phase3: true }, "trial")],
    ["recruiting", "Recruiting", count({ quality: undefined, recruiting: true }, "trial")],
    ["us", "US sites", count({ quality: undefined, us: true }, "trial")],
  ];
  const dates = results.map((r) => (r.doc.pmid ? publications[r.doc.pmid]?.available_from : r.doc.updated)).filter(Boolean).sort() as string[];
  const setQuality = (k: Quality) => setFilters({ ...filters, quality: filters.quality === k ? undefined : k });
  return (
    <SideCard title="About these results">
      <div className="text-2xl font-bold text-slate-900 dark:text-white">{total}</div>
      <div className="text-xs text-slate-500">results from FDA, ClinicalTrials.gov, PubMed, and CMS. Tap a row to filter; each number shows what you'll get with your other filters applied.</div>
      {!noRelevance && (
        <>
          <div className="label mt-4 mb-1">How relevant they are</div>
          <div className="space-y-0.5">
            <Bar label="Highly relevant (85%+)" n={q("strong")} total={total} tone="bg-emerald-500" active={filters.quality === "strong"} onClick={() => setQuality("strong")} />
            <Bar label="Relevant (60–84%)" n={q("good")} total={total} active={filters.quality === "good"} onClick={() => setQuality("good")} />
            <Bar label="Less relevant" n={q("weak")} total={total} tone="bg-slate-400" active={filters.quality === "weak"} onClick={() => setQuality("weak")} />
            <Bar label="Not a match" n={q("none")} total={total} tone="bg-rose-400" active={filters.quality === "none"} onClick={() => setQuality("none")} />
          </div>
        </>
      )}
      <div className="label mt-4 mb-1">By type</div>
      <div className="space-y-0.5">
        {byType.map((t) => (
          <Bar key={t.id} label={t.label} n={t.n} total={total} tone="bg-slate-500" active={tab === t.id} onClick={() => setTab(tab === t.id ? "all" : t.id)} />
        ))}
      </div>
      <div className="label mt-4 mb-1.5">Clinical trials</div>
      <div className="grid grid-cols-3 gap-2 text-center">
        {stats.map(([k, l, v]) => (
          <button
            key={k}
            disabled={!v}
            aria-pressed={!!filters[k]}
            onClick={() => {
              setTab("trial");
              setFilters({ ...filters, quality: undefined, [k]: !filters[k] });
            }}
            className={cx("rounded-lg bg-white py-2 transition hover:ring-1 hover:ring-brand-300 disabled:opacity-50 dark:bg-slate-800", filters[k] && "ring-2 ring-brand-500")}
          >
            <span className="block text-lg font-bold">{v}</span>
            <span className="block text-[11px] text-slate-500">{l}</span>
          </button>
        ))}
      </div>
      {dates.length > 0 && (
        <>
          <div className="label mt-4 mb-1">Published or updated</div>
          <p className="text-xs">
            {monthLabel(dates[0])} to {monthLabel(dates[dates.length - 1])}
          </p>
          <div className="mt-1.5 grid grid-cols-2 gap-2 text-center">
            {([2, 5] as const).map((y) => {
              const n = count({ since: y });
              return (
                <button key={y} disabled={!n} aria-pressed={filters.since === y} onClick={() => setFilters({ ...filters, since: filters.since === y ? undefined : y })} className={cx("rounded-lg bg-white py-1.5 text-xs transition hover:ring-1 hover:ring-brand-300 disabled:opacity-50 dark:bg-slate-800", filters.since === y && "ring-2 ring-brand-500")}>
                  <span className="block text-base font-bold">{n}</span>
                  Last {y} years
                </button>
              );
            })}
          </div>
        </>
      )}
      <p className="mt-3 text-[11px] text-slate-500">Sources checked {dayLabel(feed.generated_at.slice(0, 10))}.</p>
    </SideCard>
  );
}

function SumBlock({ icon: Icon, title, n, onOpen, children }: { icon: typeof Pill; title: string; n: number; onOpen: () => void; children: ReactNode }) {
  return (
    <div>
      <button onClick={onOpen} className="group flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 hover:text-slate-900 dark:hover:text-white">
        <Icon className="h-3.5 w-3.5" /> {title} <span className="rounded-full bg-soft px-1.5 font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">{n}</span>
        <ChevronRight className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" />
      </button>
      <div className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{children}</div>
    </div>
  );
}

const phaseWords = (t: Trial | undefined) => (t?.phases ?? []).filter((p) => p !== "NA").map((p) => p.replace(/^EARLY_PHASE1$/, "Early phase 1").replace(/^PHASE(\d)$/, "Phase $1")).join("/");
// The search details a result fits fully, in words ("cancer type, test result, line of treatment").
const fitsWords = (r: Result) =>
  [...new Set(r.m.breakdown.filter((b) => b.facet !== "area" && !b.excluded && b.score >= 0.85).map((b) => FACET_LABEL[b.facet].toLowerCase()))].join(", ");

function Summary({ results, facets, query, onTab, safety, only, trialStatus, trialCounts, onTrialStatus }: { results: Result[]; facets: QueryFacets; query: string; onTab: (t: string) => void; safety: boolean; only?: string; trialStatus: TrialStatus; trialCounts: TrialCounts; onTrialStatus: (s: TrialStatus) => void }) {
  const { drugs, trials, publications, app, compare, vocabulary } = useData();
  const [qs, setQs] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [allTreat, setAllTreat] = useState(false);
  const ok = results.filter((r) => !r.m.excludedReasons.length);
  const count = (types: string[]) => results.filter((r) => types.includes(r.doc.type)).length;
  const seen = new Set<string>();
  const treat: Result[] = [];
  for (const r of ok) {
    const id = r.doc.drug;
    if (TREAT_TYPES.includes(r.doc.type) && id && (drugs[id] || r.doc.type === "fda-approved") && !seen.has(id)) {
      seen.add(id);
      treat.push(r);
    }
  }
  // When the search also found medicines, care that isn't a drug treatment has its own block after them: a separate kind
  // of care, not a ranking (design 6.2, 11.13).
  const isCare = (r: Result) => r.doc.type === "supportive-care" || r.doc.type === "local-treatment";
  const care = treat.some((r) => !isCare(r)) ? treat.filter(isCare) : [];
  const meds = care.length ? treat.filter((r) => !isCare(r)) : treat;
  // The treatment count covers every treatment result; the list names each medicine that matches once. What the count
  // adds is said under the list: medicines ruled out for this search, and medicines listed once for each use.
  const treatResults = results.filter((r) => TREAT_TYPES.includes(r.doc.type));
  const ruledOut = new Set(treatResults.filter((r) => r.doc.drug && !seen.has(r.doc.drug)).map((r) => r.doc.drug)).size;
  const perUse = ok.filter((r) => TREAT_TYPES.includes(r.doc.type) && r.doc.drug && seen.has(r.doc.drug)).length > treat.length;
  const TREAT_SHOWN = 8;
  const selected = meds.find((r) => r.doc.drug === pick) ?? meds[0];
  // Compare the medicine shown with the next one this search found.
  const selKey = selected?.doc.drug;
  const peer = selKey && compare.drugs[selKey] ? namedFirst(compare, meds.map((r) => r.doc.drug!), query).find((k) => k !== selKey && compare.drugs[k]) : undefined;
  const compareTo = selKey && peer ? compareHref(selKey, peer, typeof facets.disease === "string" ? facets.disease : undefined) : null;
  const pairNote = selKey ? compare.pairs.find((p) => p.fit_scenario && p.drugs.includes(selKey)) : undefined;
  const drug = selected ? drugs[selected.doc.drug!] : null;
  const approvedOnly = selected && !drug && selected.doc.type === "fda-approved" ? selected.doc : null;
  // Outside oncology, the care-team questions come from the curated drug results the search returned.
  const careQuestions = facets.area && facets.area !== "oncology" ? [...new Set(treat.flatMap((r) => r.doc.questions ?? []))] : [];
  const headlined = treat.filter((r) => r.doc.headline).length;
  const trialRes = ok.filter((r) => r.doc.type === "trial");
  const recruiting = trialRes.filter((r) => r.doc.status === "RECRUITING");
  const phase3 = trialRes.filter((r) => trials[r.doc.id]?.phases.includes("PHASE3"));
  const usSites = trialRes.filter((r) => r.doc.us_sites);
  const bestTrial = recruiting[0] ?? trialRes[0];
  const pubs = ok.filter((r) => r.doc.type === "publication").sort((a, b) => (publications[b.doc.pmid!]?.available_from ?? "").localeCompare(publications[a.doc.pmid!]?.available_from ?? ""));
  const fda = ok.filter((r) => r.doc.type === "regulatory").sort((a, b) => (b.doc.updated ?? "").localeCompare(a.doc.updated ?? ""));
  const posts = ok.map((r) => (r.doc.type === "community" ? app.community.find((p) => p.id === r.doc.id) : undefined)).filter((p): p is NonNullable<typeof p> => !!p).sort((a, b) => b.comments - a.comments);
  const capped = results.find((r) => TREAT_TYPES.includes(r.doc.type) && r.m.breakdown.some((b) => b.excluded && b.claim));
  // When no medicine matches (a rare disease with few or no approved drugs), the summary leads with care that isn't a
  // drug treatment and the trials, instead of an empty treatments section.
  const careOnly = treat.length > 0 && !treat.some((r) => r.doc.type === "fda-approved" || (r.doc.type === "treatment" && !r.doc.id.startsWith("option-")));
  const show = (id: string) => !only || only === id;
  const closedNote = trialStatus === "open" && trialCounts.closed > 0 && (
    <span className="mt-0.5 block text-xs text-slate-500">
      Open trials only; {trialCounts.closed} closed {trialCounts.closed === 1 ? "trial is" : "trials are"} not counted.{" "}
      <button onClick={() => onTrialStatus("all")} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
        Include them
      </button>
    </span>
  );
  const lead = understood(facets, vocabulary);
  // A symptom-only search relates results to an area without matching them, so relevance is not quoted.
  const related = isSymptomOnly(facets, vocabulary);
  const found = (
    [
      ["treatment", count(TREAT_TYPES), "treatment", "treatments"],
      ["trial", count(["trial"]), trialStatus === "open" ? "open trial" : trialStatus === "closed" ? "closed trial" : "trial", trialStatus === "open" ? "open trials" : trialStatus === "closed" ? "closed trials" : "trials"],
      ["publication", count(["publication"]), "publication", "publications"],
      ["regulatory", count(["regulatory"]), "FDA update", "FDA updates"],
      ["community", count(["community"]), "community post", "community posts"],
    ] as [string, number, string, string][]
  ).filter(([id, n]) => n > 0 && show(id));
  const tabLabel = only ? TABS.find((t) => t.id === only)?.label : undefined;
  return (
    <section data-summary={only ?? "all"} className="mb-3 rounded-2xl border border-line p-4 dark:border-slate-800">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
        <Pin className="h-3.5 w-3.5" /> {tabLabel ? `Summary: ${tabLabel}` : "Summary"}
      </div>
      <p className="text-sm leading-relaxed">
        {lead ? `${lead} Found` : query ? `For “${query}”, we found` : "We found"}{" "}
        {found.length === 0
          ? `no matching ${tabLabel ? tabLabel.toLowerCase() : "results"}`
          : found.map(([id, n, one, many], i) => (
              <span key={id}>
                {i > 0 && (i === found.length - 1 ? (found.length > 2 ? ", and " : " and ") : ", ")}
                <button onClick={() => onTab(id)} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  {n} {n === 1 ? one : many}
                </button>
              </span>
            ))}
        .
      </p>
      {found.length > 0 && !only && !facets.disease && !facets.biomarker && !facets.drug && (
        <p className="mt-1 text-xs text-slate-500">
          {facets.area === "oncology" ? "Add a cancer type, test result, or past treatment to narrow this down." : "Add a condition or medicine to narrow this down."}
        </p>
      )}

      {show("treatment") && (drug || approvedOnly) && (
        <div className="mt-4">
          <SumBlock icon={Pill} title={careOnly ? "Care that isn't a drug treatment" : "Treatments"} n={meds.length} onOpen={() => onTab("treatment")}>
            {careOnly && <p className="mb-1 text-xs text-slate-500">No medicine in the collected evidence matches this search. These are the care options found; trials are below.</p>}
            <div className="mt-1 flex flex-wrap gap-1.5">
              {(allTreat ? meds : meds.slice(0, TREAT_SHOWN)).map((r) => (
                <button key={r.doc.drug} onClick={() => setPick(r.doc.drug!)} title={`Relevance to your search: ${r.m.pct}%. ${RELEVANCE_HELP}`} className={cx("rounded-full px-2.5 py-1 text-xs font-semibold", r === selected ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "bg-soft text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300")}>
                  {drugs[r.doc.drug!]?.name ?? r.doc.title.replace(/\s*\(.*\)$/, "")}
                </button>
              ))}
              {meds.length > TREAT_SHOWN && (
                <button onClick={() => setAllTreat(!allTreat)} aria-expanded={allTreat} className="rounded-full border border-line px-2.5 py-1 text-xs font-semibold text-brand-700 hover:bg-soft dark:border-slate-700 dark:text-brand-300">
                  {allTreat ? "Show fewer" : `+${meds.length - TREAT_SHOWN} more`}
                </button>
              )}
            </div>
            {(ruledOut > 0 || perUse) && (
              <p className="mt-1.5 text-xs text-slate-500">
                {treatResults.length} treatment results:{" "}
                {[ruledOut > 0 && `${ruledOut} more ${ruledOut === 1 ? "medicine is" : "medicines are"} not a match for your search`, perUse && "some medicines are listed once for each use"]
                  .filter(Boolean)
                  .join("; ")}
                .{" "}
                <button onClick={() => onTab("treatment")} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  See all in Treatments
                </button>
              </p>
            )}
            {headlined > 1 && (
              <p className="mt-2 text-xs text-slate-500">These results come from different trials, with different people and lengths of follow-up, so they are not a head-to-head comparison.</p>
            )}
            {approvedOnly && (
              <div className="mt-2 rounded-xl bg-soft px-3 py-2 text-sm dark:bg-slate-900">
                <Link to={approvedOnly.href} className="font-semibold text-slate-900 hover:underline dark:text-white">
                  {titleFor(approvedOnly, facets.disease)}
                </Link>
                <span className="ml-2 text-xs text-slate-500">{otcFor(approvedOnly, facets.disease) === "monograph" ? "Over the counter" : otcFor(approvedOnly, facets.disease) ? "FDA-approved, over the counter" : "FDA-approved"} · {approvedOnly.summary ? "summary by a curator" : approvedOnly.curated_facts ? "facts checked by a curator" : "not yet reviewed by a curator"}</span>
                {approvedOnly.headline && (
                  <p className="mt-1 leading-relaxed">
                    <TemplateText t={approvedOnly.headline} citeOnce />
                  </p>
                )}
                <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-400">
                  {otcFor(approvedOnly, facets.disease) ? "Drug Facts" : "FDA label"}: “{statementFor(approvedOnly, facets.disease)}”
                  {approvedOnly.claims?.[0] && <Cite id={approvedOnly.claims[0]} />}
                </p>
                {compareTo && (
                  <Link to={compareTo} title={`Opens a comparison table with ${compare.drugs[peer!].name}; pick any treatment there`} className="mt-1 inline-block text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                    Compare →
                  </Link>
                )}
              </div>
            )}
            {drug && (
            <div className="mt-2 rounded-xl bg-soft px-3 py-2 dark:bg-slate-900">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
                <Link to={drug.option ? `/option/${drug.id}` : `/drug/${drug.id}`} className="font-semibold text-slate-900 hover:underline dark:text-white">
                  {drug.name}
                  {drug.brand ? ` (${drug.brand})` : ""}
                </Link>
                <span className="text-xs text-slate-500">{selected.doc.subtitle}</span>
              </div>
              <KeyFacts drug={drug} first={safety ? "side_effects" : undefined} line={facets.line ? (facets.line === "first-line" ? "first-line" : "later-line") : null} />
              <div className="flex flex-wrap gap-x-4 gap-y-1 pb-1 text-xs font-semibold">
                <Link to={drug.option ? `/option/${drug.id}` : `/drug/${drug.id}?tab=results`} className="text-brand-700 hover:underline dark:text-brand-300">
                  Full trial results →
                </Link>
                {compareTo && (
                  <Link to={compareTo} title={`Opens a comparison table with ${compare.drugs[peer!].name}; pick any treatment there`} className="text-brand-700 hover:underline dark:text-brand-300">
                    Compare →
                  </Link>
                )}
              </div>
            </div>
            )}
            {drug && pairNote?.fit_scenario && (
              <div className="mt-2 rounded-xl border border-ai-200 bg-ai-50/40 px-3 py-2 text-sm dark:border-ai-700/50 dark:bg-ai-700/10">
                <span className="font-semibold">{pairNote.fit_scenario.title}</span> <TemplateText t={pairNote.fit_scenario.subgroup} citeOnce />{" "}
                <Link to={compareHref(pairNote.drugs[0], pairNote.drugs[1])} className="whitespace-nowrap text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  See the comparison →
                </Link>
              </div>
            )}
            {capped && (
              <p className="mt-2 text-xs text-slate-500">
                {capped.doc.title} ranks lower: {capped.m.breakdown.find((b) => b.excluded && b.claim)!.reason?.toLowerCase()}
                <Cite id={capped.m.breakdown.find((b) => b.excluded && b.claim)!.claim!} />.
              </p>
            )}
          </SumBlock>
        </div>
      )}

      {show("treatment") && care.length > 0 && (
        <div className="mt-4" data-summary-care>
          <SumBlock icon={HeartHandshake} title="Care that isn't a drug treatment" n={care.length} onOpen={() => onTab("treatment")}>
            <p className="text-xs text-slate-500">A separate kind of care from the medicines above, not a ranking.</p>
            <ul className="mt-1 space-y-1.5">
              {care.map((r) => {
                const o = drugs[r.doc.drug!];
                return (
                  <li key={r.doc.id}>
                    <Link to={r.doc.href} className="font-semibold text-slate-900 hover:underline dark:text-white">
                      {o?.name ?? r.doc.title}
                    </Link>
                    {o?.plain && (
                      <span className="mt-0.5 line-clamp-3 block">
                        <TemplateText t={o.plain} citeOnce />
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </SumBlock>
        </div>
      )}

      {!only && (
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {trialRes.length > 0 && (
          <SumBlock icon={FlaskConical} title="Clinical trials" n={count(["trial"])} onOpen={() => onTab("trial")}>
            {recruiting.length} recruiting, {phase3.length} phase 3, {usSites.length} with US sites.
            {bestTrial && (
              <>
                {" "}
                Most relevant:{" "}
                <Link to={bestTrial.doc.href} className="font-medium text-slate-900 hover:underline dark:text-white">
                  {bestTrial.doc.title}
                </Link>
                {!related && ` (relevance ${bestTrial.m.pct}%)`}.
              </>
            )}
            {facets.line === "after-lorlatinib" && <span className="block text-xs text-slate-500">No approved ALK pill has published results specifically after lorlatinib.</span>}
            {closedNote}
          </SumBlock>
        )}
        {pubs.length > 0 && (
          <SumBlock icon={BookOpen} title="Publications" n={count(["publication"])} onOpen={() => onTab("publication")}>
            Newest:{" "}
            <a href={pubs[0].doc.href} target="_blank" rel="noreferrer" className="font-medium text-slate-900 hover:underline dark:text-white">
              {pubs[0].doc.title}
            </a>{" "}
            <span className="text-xs text-slate-500">
              ({publications[pubs[0].doc.pmid!]?.journal}, {monthLabel(publications[pubs[0].doc.pmid!]?.available_from)})
            </span>
          </SumBlock>
        )}
        {fda.length > 0 && (
          <SumBlock icon={Landmark} title="FDA updates" n={count(["regulatory"])} onOpen={() => onTab("regulatory")}>
            Latest:{" "}
            <Link to={fda[0].doc.href} className="font-medium text-slate-900 hover:underline dark:text-white">
              {fda[0].doc.title}
            </Link>{" "}
            <span className="text-xs text-slate-500">({monthLabel(fda[0].doc.updated)})</span>
            {fda[0].doc.statement && <span className="mt-0.5 line-clamp-2 block text-xs italic text-slate-500">“{fda[0].doc.statement}”</span>}
          </SumBlock>
        )}
        {posts.length > 0 && (
          <SumBlock icon={MessageSquare} title="Community" n={count(["community"])} onOpen={() => onTab("community")}>
            Most discussed:{" "}
            <Link to={`/community/${posts[0].id}`} className="font-medium text-slate-900 hover:underline dark:text-white">
              {posts[0].title}
            </Link>{" "}
            <span className="text-xs text-slate-500">({posts[0].comments} comments)</span>
          </SumBlock>
        )}
      </div>
      )}

      {only === "trial" && (
        <div className="mt-3 text-sm">
          {trialRes.length > 0 && (
            <p className="text-slate-700 dark:text-slate-300">
              {recruiting.length} recruiting, {phase3.length} phase 3, {usSites.length} with US sites.
            </p>
          )}
          <TopList
            items={[...trialRes].sort((a, b) => b.m.pct - a.m.pct).slice(0, 3)}
            render={(r) => (
              <>
                <Link to={r.doc.href} className="font-medium text-slate-900 hover:underline dark:text-white">
                  {r.doc.title}
                </Link>
                <span className="block text-xs text-slate-500">
                  {[phaseWords(trials[r.doc.id]), STATUS_WORDS[r.doc.status ?? ""] ?? r.doc.status, r.doc.us_sites ? "US sites" : null, !related && `relevance ${r.m.pct}%`].filter(Boolean).join(" · ")}
                </span>
                {fitsWords(r) && <span className="block text-xs text-slate-600 dark:text-slate-400">Fits your search on: {fitsWords(r)}.</span>}
              </>
            )}
          />
          {facets.line === "after-lorlatinib" && <p className="mt-2 text-xs text-slate-500">No approved ALK pill has published results specifically after lorlatinib.</p>}
        </div>
      )}
      {only === "publication" && pubs.length > 0 && (
        <div className="mt-3 text-sm">
          <p>
            Newest:{" "}
            <a href={pubs[0].doc.href} target="_blank" rel="noreferrer" className="font-medium text-slate-900 hover:underline dark:text-white">
              {pubs[0].doc.title}
            </a>{" "}
            <span className="text-xs text-slate-500">
              ({publications[pubs[0].doc.pmid!]?.journal}, {monthLabel(publications[pubs[0].doc.pmid!]?.available_from)})
            </span>
          </p>
          <p className="mt-2 text-xs font-semibold text-slate-500">Most relevant</p>
          <TopList
            items={[...pubs].sort((a, b) => b.m.pct - a.m.pct).slice(0, 3)}
            render={(r) => (
              <>
                <a href={r.doc.href} target="_blank" rel="noreferrer" className="font-medium text-slate-900 hover:underline dark:text-white">
                  {r.doc.title}
                </a>
                <span className="block text-xs text-slate-500">
                  {[publications[r.doc.pmid!]?.journal, monthLabel(publications[r.doc.pmid!]?.available_from), !related && `relevance ${r.m.pct}%`].filter(Boolean).join(" · ")}
                </span>
              </>
            )}
          />
        </div>
      )}
      {only === "regulatory" && fda.length > 0 && (
        <div className="mt-3 text-sm">
          <p className="text-xs font-semibold text-slate-500">Latest</p>
          <TopList
            items={fda.slice(0, 3)}
            render={(r) => (
              <>
                <Link to={r.doc.href} className="font-medium text-slate-900 hover:underline dark:text-white">
                  {r.doc.title}
                </Link>{" "}
                <span className="text-xs text-slate-500">({monthLabel(r.doc.updated)})</span>
                {r.doc.statement && <span className="mt-0.5 line-clamp-2 block text-xs italic text-slate-500">“{r.doc.statement}”</span>}
              </>
            )}
          />
        </div>
      )}
      {only === "community" && posts.length > 0 && (
        <div className="mt-3 text-sm">
          <p className="text-xs font-semibold text-slate-500">Most discussed</p>
          <TopList
            items={posts.slice(0, 3)}
            render={(p) => (
              <>
                <Link to={`/community/${p.id}`} className="font-medium text-slate-900 hover:underline dark:text-white">
                  {p.title}
                </Link>{" "}
                <span className="text-xs text-slate-500">({p.comments} comments)</span>
              </>
            )}
          />
          <p className="mt-2 text-xs text-slate-500">Community posts are members' experiences, not verified evidence; facts they cite link to checked sources.</p>
        </div>
      )}

      {show("treatment") && (
      <>
      <button onClick={() => setQs(!qs)} className="mt-4 flex items-center gap-1 text-xs font-semibold text-brand-700 dark:text-brand-300">
        Questions for your care team {qs ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>
      {qs && careQuestions.length > 0 && (
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
          {careQuestions.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
      )}
      {qs && !careQuestions.length && (
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
          {facets.biomarker === "alk" && facets.line && facets.line !== "first-line" && (
            <li>
              Has the tumor been re-tested for ALK resistance mutations? <Cite id="lorla-resistance-mutations" />
            </li>
          )}
          {facets.brain && <li>How will the brain metastases be monitored or treated?</li>}
          {drug && <li>What follow-up tests will be needed on {drug.name}, and how often?</li>}
          {drug?.key_facts?.cost && <li>What will {drug.name} cost us after insurance, and is there a patient assistance program?</li>}
          <li>What is the goal of the next treatment, and how will we know it is working?</li>
          <li>
            Should palliative care be part of the plan now? <Cite id="palliative-qol" />
          </li>
        </ul>
      )}
      </>
      )}
    </section>
  );
}

// Up to three items, one per row.
function TopList<T>({ items, render }: { items: T[]; render: (item: T) => ReactNode }) {
  return (
    <ul className="mt-1.5 space-y-2">
      {items.map((it, i) => (
        <li key={i} className="border-l-2 border-line pl-2.5 dark:border-slate-700">
          {render(it)}
        </li>
      ))}
    </ul>
  );
}

type SortKey = "best" | "newest" | "oldest";
const SORTS: { id: SortKey; label: string; hint: string }[] = [
  { id: "best", label: "Most relevant", hint: "Closest fit first; newer first when tied" },
  { id: "newest", label: "Newest", hint: "Most recently published or updated first" },
  { id: "oldest", label: "Oldest", hint: "Earliest first" },
];

function SortMenu({ value, onChange }: { value: SortKey; onChange: (v: SortKey) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative ml-auto">
      <button onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} aria-label="Sort results" className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
        Sort: {SORTS.find((x) => x.id === value)!.label} <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {open && (
        <ul role="listbox" className="absolute right-0 z-30 mt-1 w-64 rounded-xl border border-line bg-white py-1 shadow-pop dark:border-slate-700 dark:bg-slate-900">
          {SORTS.map((o) => (
            <li key={o.id}>
              <button
                role="option"
                aria-selected={value === o.id}
                onClick={() => {
                  onChange(o.id);
                  setOpen(false);
                }}
                className={cx("block w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800", value === o.id && "bg-slate-100 dark:bg-slate-800")}
              >
                <span className="block text-sm font-semibold text-slate-900 dark:text-white">{o.label}</span>
                <span className="block text-xs text-slate-500">{o.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const data = useData();
  const prefs = usePrefs();
  const { get, patients } = usePatients();
  const archived = patients.filter(isArchived);
  const [showArchived, setShowArchived] = useState(false);
  const toast = useToast();
  const q = params.get("q") ?? "";
  const pid = params.get("patient");
  const rec = pid ? get(pid) : undefined;
  const dps = useMemo(() => (rec ? decisionPoints(rec) : []), [rec]);
  const dp = params.get("dp") ?? dps[dps.length - 1]?.id ?? "DP1";

  const override = params.get("add") ?? "";
  const [overrideDraft, setOverrideDraft] = useState(override);
  useEffect(() => setOverrideDraft(override), [override]);

  // "exact" turns off typo correction when the searcher asks for the words as typed.
  const exact = params.get("exact") === "1";
  const base = useMemo(() => (rec ? null : interpret(q, data.vocabulary, "caregiver", !exact)), [q, rec, data.vocabulary, exact]);
  const profile = useMemo(() => (rec ? profileSearch(rec, dp, data.vocabulary) : null), [rec, dp, data.vocabulary]);
  // The user's own words win over the profile; only details they actually typed are applied.
  const overrideFacets = useMemo<QueryFacets>(() => {
    if (!override) return {};
    const f = { ...interpret(override, data.vocabulary).facets };
    return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) as QueryFacets;
  }, [override, data.vocabulary]);
  // Words about another area ("high blood pressure" for a patient whose record is about lung cancer) set the record's
  // disease details aside; who the person is (age, sex, ancestry, country) still counts.
  const otherArea = !!(profile && overrideFacets.area && overrideFacets.area !== profile.facets.area);
  const source = useMemo<Partial<Record<FacetKey, FacetSource>>>(() => {
    const out: Partial<Record<FacetKey, FacetSource>> = otherArea
      ? Object.fromEntries(Object.entries(profile?.source ?? {}).filter(([k]) => PERSON.includes(k as FacetKey)))
      : { ...(profile?.source ?? {}) };
    for (const k of Object.keys(overrideFacets) as FacetKey[]) if (k !== "area" || otherArea) out[k] = "you";
    return out;
  }, [profile, overrideFacets, otherArea]);
  const confidence = useMemo<Confidence>(() => Object.fromEntries(Object.entries(source).filter(([, v]) => v === "inferred").map(([k]) => [k, 0.5])), [source]);
  const initial = useMemo<QueryFacets>(() => {
    if (profile && otherArea) {
      const person = Object.fromEntries(Object.entries(profile.facets).filter(([k]) => PERSON.includes(k as FacetKey))) as QueryFacets;
      return { ...person, ...overrideFacets };
    }
    if (profile) {
      const { area: _typedArea, ...typed } = overrideFacets;
      void _typedArea;
      return { ...profile.facets, ...typed };
    }
    return base!.facets;
  }, [profile, overrideFacets, base, otherArea]);
  const [facets, setFacets] = useState<QueryFacets>(initial);
  const [edited, setEdited] = useState(false);
  // The tab lives in the URL (&tab=trial) so it survives applying a patient, changing the decision point, and reloads.
  // Without one, a trials question opens Trials and anything else opens All.
  const tabParam = params.get("tab");
  const tab = TABS.some((t) => t.id === tabParam) ? tabParam! : base?.intent === "trials" ? "trial" : "all";
  const setTab = (t: string) =>
    setParams((p) => {
      p.set("tab", t);
      return p;
    });
  // Open, closed, or all trials; open by default and kept in the URL (&trials=closed).
  const statusParam = params.get("trials");
  const trialStatus: TrialStatus = statusParam === "closed" || statusParam === "all" ? statusParam : "open";
  const setTrialStatus = (s: TrialStatus) =>
    setParams((p) => {
      p.set("trials", s);
      return p;
    });
  // Carried into searches this page starts, so the reader stays on the tab and trial status they were viewing.
  const keepView = `${tabParam || tab !== "all" ? `&tab=${tab}` : ""}${statusParam ? `&trials=${trialStatus}` : ""}`;
  const [sort, setSort] = useState<SortKey>("best");
  const [showCapped, setShowCapped] = useState(false);
  const [filters, setFilters] = useState<Filters>({});
  const [safetyOff, setSafetyOff] = useState(false);
  const [chipsOpen, setChipsOpen] = useState(false);
  // Chips the reader turned off, where they were, and the values to add back.
  const [off, setOff] = useState<OffChip[]>([]);

  useEffect(() => {
    setFacets(initial);
    setEdited(false);
    setFilters({});
    setSort("best");
    setSafetyOff(false);
    setOff([]);
  }, [initial, base]);
  useEffect(() => {
    if (rec) prefs.logVaultRead(`Search using ${rec.patient.nickname}'s details`);
    else if (q) prefs.addHistory(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, pid, dp]);

  const chips: Chip[] = useMemo(() => (!edited && base ? base.chips : chipsFromFacets(facets, data.vocabulary)), [edited, base, facets, data.vocabulary]);
  const prompts = useMemo(() => (edited || !base ? promptsFor(facets, data.vocabulary) : base.prompts), [edited, base, facets, data.vocabulary]);
  const safety = base?.intent === "safety" && !safetyOff;
  const coverage = useMemo(() => coverageOf(facets, data.vocabulary), [facets, data.vocabulary]);
  const [closestAnyway, setClosestAnyway] = useState(false);
  useEffect(() => setClosestAnyway(false), [facets]);
  const gated = coverage.outside.length > 0 && !closestAnyway;
  // A search that names symptoms and nothing from the hierarchy (design 5.4): results are about the conditions where the
  // symptoms can occur, never matched to them.
  const symptomOnly = isSymptomOnly(facets, data.vocabulary);
  // A patient search reaches an area from the record's symptoms (no typed words), so the symptom scope's notice is
  // shown from the facets: the scope's notices whose terms name the symptom searched.
  const symptomNotices = useMemo(() => {
    if (!symptomOnly) return [];
    const said = data.vocabulary.entries.filter((e) => facets.concepts?.[e.facet] === e.value && data.vocabulary.facets[e.facet]?.related_only);
    return data.vocabulary.notices.filter((n) => said.some((e) => e.scopes.includes(n.scope ?? "") && n.terms.some((t) => e.synonyms.includes(t.toLowerCase())))).map((n) => n.id);
  }, [symptomOnly, facets.concepts, data.vocabulary]);
  const relatedConditions = useMemo(() => {
    if (!symptomOnly) return [];
    const scopes = new Set(data.vocabulary.entries.filter((e) => facets.concepts?.[e.facet] === e.value && data.vocabulary.facets[e.facet]?.related_only).flatMap((e) => e.scopes));
    return data.vocabulary.entries.filter((e) => e.facet === "disease" && e.scopes.some((s) => scopes.has(s)));
  }, [symptomOnly, facets.concepts, data.vocabulary]);
  const outcome = useMemo(() => runSearch(data.index, facets, rec ? override : (base?.text ?? q), confidence), [data.index, facets, q, rec, override, confidence, base]);
  // Every count and list below reads trials through the status filter, so a number always equals what it opens.
  const shown = useMemo(() => byTrialStatus(outcome.results, trialStatus), [outcome.results, trialStatus]);
  const trialCounts = useMemo(() => {
    const all = outcome.results.filter((r) => r.doc.type === "trial");
    const open = all.filter((r) => isOpenTrial(r.doc)).length;
    return { open, closed: all.length - open, all: all.length };
  }, [outcome.results]);
  const dpTitle = dps.find((d) => d.id === dp)?.title ?? dp;
  const saveSpec = rec ? { q: override, patient: rec.id, dp, label: `${rec.patient.nickname} · ${dpTitle}${override ? ` + ${override}` : ""}` } : { q, label: q };
  const isSaved = prefs.savedSearches.some((x) => x.q === saveSpec.q && x.patient === (rec?.id ?? undefined) && x.dp === (rec ? dp : undefined));
  const applyOverride = (e: FormEvent) => {
    e.preventDefault();
    if (!rec) return;
    nav(`/search?patient=${rec.id}&dp=${dp}${overrideDraft.trim() ? `&add=${encodeURIComponent(overrideDraft.trim())}` : ""}${keepView}`);
  };
  const list = useMemo(() => {
    let rs = applyFilters(shown, filters, tab, data.trials, data.feed.generated_at);
    const byDate = (a: Result, b: Result) => (b.doc.updated ?? "").localeCompare(a.doc.updated ?? "");
    const bucket = (r: Result) => (r.m.excludedReasons.length ? 0 : r.m.pct >= 85 ? 3 : r.m.pct >= 60 ? 2 : 1);
    if (sort === "newest") rs = [...rs].sort(byDate);
    else if (sort === "oldest") rs = [...rs].sort((a, b) => (a.doc.updated ? 0 : 1) - (b.doc.updated ? 0 : 1) || -byDate(a, b));
    else rs = [...rs].sort((a, b) => bucket(b) - bucket(a) || (safety ? safetyRank(a, data.trials) - safetyRank(b, data.trials) : 0) || b.m.pct - a.m.pct || sameRelevance(a.doc, b.doc) || byDate(a, b));
    if (filters.quality) return { ok: rs, capped: [] };
    return { ok: rs.filter((r) => !r.m.excludedReasons.length), capped: rs.filter((r) => r.m.excludedReasons.length > 0) };
  }, [shown, tab, sort, filters, data.trials, data.feed.generated_at, safety]);
  // A comparison question ("lorbrena vs alecensa") offers the first two treatments it found that can be compared.
  const comparable = namedFirst(data.compare, [...new Set(list.ok.filter((r) => TREAT_TYPES.includes(r.doc.type) && r.doc.drug && data.compare.drugs[r.doc.drug]).map((r) => r.doc.drug!))], q);
  // Demo of paid trial matching (design 10): in a patient search, the most relevant open trial at or above the sponsor
  // threshold whose entry rules the record meets or doesn't contradict takes the one sponsored slot. Contradicting means
  // a registered age or sex limit or a facet the search rules out, or a tested entry criterion the record does not meet.
  // Only for someone who could still join: a living patient, not archived, at the current decision point. Never for a
  // search from symptoms alone, which relates results to an area without matching them (SRCH-33).
  const canSponsor = !!rec && rec.patient.status !== "deceased" && !isArchived(rec) && dp === dps[dps.length - 1]?.id && !symptomOnly;
  const testedCriteria = useMemo(() => {
    const by: Record<string, string[]> = {};
    for (const c of Object.values(data.claims)) if (c.trial && c.test) (by[c.trial] ??= []).push(c.id);
    return by;
  }, [data.claims]);
  const sponsored = useMemo(() => {
    if (!rec || !canSponsor || (tab !== "all" && tab !== "trial")) return null;
    const ctx = { claims: data.claims, classes: data.app.drug_classes };
    const fits = (r: Result) =>
      r.doc.type === "trial" &&
      isOpenTrial(r.doc) &&
      r.m.pct >= SPONSOR_THRESHOLD &&
      !r.m.excludedReasons.length &&
      !(testedCriteria[r.doc.id] ?? []).some((id) => evaluate(id, rec, dp, { result: "", why: "" }, ctx).result === "does not meet");
    return list.ok.filter(fits).sort((a, b) => b.m.pct - a.m.pct)[0] ?? null;
  }, [rec, canSponsor, tab, dp, list.ok, testedCriteria, data.claims, data.app.drug_classes]);
  const filtering = Object.values(filters).some(Boolean);
  useEffect(() => setShowCapped(filtering), [filtering]);
  const activeFilters: [keyof Filters, string][] = [
    ...(filters.quality ? [["quality", QUALITY_LABEL[filters.quality]] as [keyof Filters, string]] : []),
    ...(filters.since ? [["since", `Last ${filters.since} years`] as [keyof Filters, string]] : []),
    ...(filters.phase3 ? [["phase3", "Phase 3"] as [keyof Filters, string]] : []),
    ...(filters.recruiting ? [["recruiting", "Recruiting"] as [keyof Filters, string]] : []),
    ...(filters.us ? [["us", "US sites"] as [keyof Filters, string]] : []),
  ];
  const changeTab = (t: string) => {
    setTab(t);
    if (t !== "trial" && t !== "all") setFilters({ quality: filters.quality, since: filters.since });
  };

  const remove = (c: Chip, at: number) => {
    const f = c.facet;
    const concept = c.concept;
    // The chip stays, turned off, so it can be added back without reapplying the profile.
    const saved: QueryFacets =
      concept && f === "measures"
        ? { measures: { [concept]: facets.measures![concept] } }
        : concept
          ? { concepts: { [concept]: facets.concepts![concept] } }
          : { [f]: facets[f], ...(f === "disease" && facets.histology ? { histology: facets.histology } : {}) };
    setOff((o) => [...o.filter((x) => !(x.chip.facet === f && x.chip.concept === concept)), { chip: c, at, saved }]);
    const next = { ...facets };
    if (concept && f === "measures") {
      const rest = { ...next.measures };
      delete rest[concept];
      next.measures = Object.keys(rest).length ? rest : undefined;
    } else if (concept) {
      const rest = { ...next.concepts };
      delete rest[concept];
      next.concepts = Object.keys(rest).length ? rest : undefined;
    } else delete next[f];
    if (f === "disease") delete next.histology;
    setFacets(next);
    setEdited(true);
  };
  const addBack = (x: OffChip) => {
    setFacets({
      ...facets,
      ...x.saved,
      ...(x.saved.concepts ? { concepts: { ...facets.concepts, ...x.saved.concepts } } : {}),
      ...(x.saved.measures ? { measures: { ...facets.measures, ...x.saved.measures } } : {}),
    });
    setOff((o) => o.filter((y) => y !== x));
    setEdited(true);
  };
  const add = (f: FacetKey, v: QueryFacets[FacetKey], concept?: string) => {
    setOff((o) => o.filter((x) => !(x.chip.facet === f && x.chip.concept === concept)));
    if (concept) setFacets({ ...facets, concepts: { ...facets.concepts, [concept]: String(v) } });
    else setFacets({ ...facets, [f]: v, ...(f === "histology" ? { disease: "lung", area: "oncology" } : {}) });
    setEdited(true);
  };

  if (!q && !rec) {
    return (
      <Main narrow>
        <div className="py-16 text-center">
          <h1 className="text-xl font-semibold">Search the evidence</h1>
          <p className="mt-1 text-sm text-slate-500">Try “ALK+ lung cancer after alectinib”, “Enhertu side effects”, or “Wegovy vs Zepbound”.</p>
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
                      <button key={r.id} onClick={() => nav(`/search?patient=${rec.id}&dp=${r.id}${keepView}`)} title={r.title} className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", dp === r.id ? "bg-brand-600 text-white" : "bg-white text-slate-600 dark:bg-slate-800")}>
                        {r.date ? `${r.title} · ${monthLabel(r.date)}` : r.title}
                      </button>
                    ))}
                  </div>
                )}
              </SideCard>
            )}
            {!gated && <Findings results={shown} tab={tab} filters={filters} setTab={changeTab} setFilters={setFilters} noRelevance={symptomOnly} />}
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
            <button
              onClick={() => {
                prefs.toggleSavedSearch(saveSpec);
                toast(isSaved ? "Removed from saved searches" : "Search saved. It now shapes your For you feed.");
              }}
              className={cx("action", isSaved && "!bg-slate-200 dark:!bg-slate-700")}
            >
              {isSaved ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />} {isSaved ? "Saved" : "Save search"}
            </button>
            {patients.length > 0 && (
              <select
                value={rec?.id ?? ""}
                onChange={(e) => {
                  if (e.target.value === SHOW_ARCHIVED) return setShowArchived(true);
                  nav(e.target.value ? `/search?patient=${e.target.value}${q ? `&add=${encodeURIComponent(q)}` : ""}${keepView}` : `/search?q=${encodeURIComponent(override || q || "ALK-positive NSCLC")}${keepView}`);
                }}
                className="rounded-full border border-line bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                aria-label="Search for"
              >
                <option value="">General search</option>
                {patients.filter((p) => !isArchived(p)).map((p) => (
                  <option key={p.id} value={p.id}>
                    For {p.patient.nickname}
                  </option>
                ))}
                {archived.length > 0 &&
                  (showArchived || (rec && isArchived(rec)) ? (
                    <optgroup label="Archived">
                      {archived.map((p) => (
                        <option key={p.id} value={p.id}>
                          For {p.patient.nickname} (archived)
                        </option>
                      ))}
                    </optgroup>
                  ) : (
                    <option value={SHOW_ARCHIVED}>Show archived ({archived.length})…</option>
                  ))}
              </select>
            )}
          </div>
        </div>
        <div className="mt-2 flex gap-1 overflow-x-auto px-2 scrollbar-thin">
          {TABS.map((t) => {
            const n = t.types.length ? shown.filter((r) => t.types.includes(r.doc.type)).length : shown.length;
            return (
              <button key={t.id} onClick={() => changeTab(t.id)} className={tab === t.id ? "action !bg-slate-200 dark:!bg-slate-700" : "btn-ghost !px-3 !py-1.5 !text-xs"}>
                {t.label} {!gated && <span className="text-slate-400">{n}</span>}
              </button>
            );
          })}
        </div>
        {rec && (
          <form onSubmit={applyOverride} className="mx-3 mt-3 rounded-xl bg-soft p-3 dark:bg-slate-900">
            <label htmlFor="override" className="text-xs text-slate-600 dark:text-slate-400">
              Built from {rec.patient.nickname}'s profile. Recorded details count fully; inferred ones count for less. Add or change details below; your words take priority.
            </label>
            <div className="mt-1.5 flex gap-2">
              <input id="override" value={overrideDraft} onChange={(e) => setOverrideDraft(e.target.value)} placeholder="For example: HER2 mutation, no brain metastases, trials only" className="min-w-0 flex-1 rounded-full border border-line bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900" />
              <button className="btn-primary">Update</button>
              {override && (
                <button type="button" onClick={() => nav(`/search?patient=${rec.id}&dp=${dp}${keepView}`)} className="btn-ghost">
                  Reset
                </button>
              )}
            </div>
          </form>
        )}
        {(() => {
          const n = chips.filter((c) => facets[c.facet] !== undefined).length + (safety ? 1 : 0);
          return (
            <button onClick={() => setChipsOpen(!chipsOpen)} aria-expanded={chipsOpen} className="mx-3 mt-3 flex items-center gap-1 rounded-full border border-line px-3 py-1 text-xs font-semibold text-slate-700 sm:hidden dark:border-slate-700 dark:text-slate-300">
              <SlidersHorizontal className="h-3.5 w-3.5" /> {n} {n === 1 ? "filter" : "filters"}
              {chipsOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          );
        })()}
        <div className={cx("mt-3 flex-wrap items-center gap-1.5 px-3 sm:flex", chipsOpen ? "flex" : "hidden")}>
          <span className="text-xs text-slate-500">{rec ? "Searching with:" : "Filters:"}</span>
          {safety && (
            <span className="chip border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-100" title="Results are ordered and summarized for side effects">
              Question: side effects
              <button onClick={() => setSafetyOff(true)} aria-label="Remove side effects question" className="rounded-full hover:bg-amber-100">
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {(() => {
            const on = chips.filter((c) => facets[c.facet] !== undefined);
            // Turned-off chips stay where they were, unless the same detail is on again.
            const shown: { chip: Chip; x?: OffChip }[] = on.map((chip) => ({ chip }));
            for (const x of [...off].sort((a, b) => a.at - b.at))
              if (!on.some((c) => c.facet === x.chip.facet && c.concept === x.chip.concept)) shown.splice(Math.min(x.at, shown.length), 0, { chip: x.chip, x });
            return shown.map(({ chip: c, x }, i) =>
              x ? (
                <button
                  key={`off-${c.facet}-${c.label}`}
                  data-off-chip
                  onClick={() => addBack(x)}
                  aria-label={`Add back ${c.label}`}
                  title="Turned off for this search. Select to add it back."
                  className="chip border-dashed border-slate-300 bg-white text-slate-400 hover:border-brand-300 hover:text-brand-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-500"
                >
                  <span className="line-through decoration-slate-300">{c.label}</span>
                  <Plus className="h-3 w-3" />
                </button>
              ) : (
                <span key={c.facet + c.label} title={c.detail ?? (c.concept ? conceptLabel(c.concept) : FACET_LABEL[c.facet])} className={cx("chip", rec && source[c.facet] === "inferred" ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-100" : "border-brand-200 bg-brand-50 text-brand-800 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-200")}>
                  {c.label}
                  {rec && source[c.facet] && <span className="text-[10px] font-semibold uppercase opacity-70">{source[c.facet] === "you" ? "you added" : source[c.facet] === "inferred" ? "inferred, counts less" : "recorded"}</span>}
                  <button onClick={() => remove(c, i)} aria-label={`Remove ${c.label}`} className="rounded-full hover:bg-brand-100">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ),
            );
          })()}
        </div>
        {prompts.length > 0 && (
          <div className={cx("mt-1.5 flex-wrap gap-x-4 gap-y-1 px-3 sm:flex", chipsOpen ? "flex" : "hidden")}>
            {prompts.slice(0, 2).map((p) => (
              <div key={p.facet + p.question} className="flex flex-wrap items-center gap-1 text-xs">
                <span className="text-slate-500">{p.question}</span>
                {p.options.map((o) => (
                  <button key={String(o.value)} onClick={() => add(p.facet, o.value, p.concept)} className="chip border-line bg-white text-slate-700 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    <Plus className="h-3 w-3" /> {o.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
        {outcome.relaxed.length > 0 && <p className="mt-2 px-3 text-xs text-sky-700 dark:text-sky-300">Few results matched every detail, so we widened: {outcome.relaxed.join("; ")}.</p>}
        {base?.intent === "compare" && comparable.length >= 2 && (
          <Link to={compareHref(comparable[0], comparable[1], typeof facets.disease === "string" ? facets.disease : undefined)} className="mx-3 mt-2 block text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">
            Compare {data.compare.drugs[comparable[0]].name} and {data.compare.drugs[comparable[1]].name} side by side →
          </Link>
        )}
        <div className={cx("mt-3 flex flex-wrap items-center gap-1.5 border-t border-line px-3 pt-2.5 dark:border-slate-800", gated && "hidden")}>
          <span className="flex items-center gap-1 text-xs text-slate-500">
            <ListFilter className="h-3.5 w-3.5" /> Showing {list.ok.length + list.capped.length}
            {list.capped.length > 0 && ` (${list.ok.length} ${list.ok.length === 1 ? "match" : "matches"}, ${list.capped.length} not a match)`}
            {activeFilters.length > 0 ? ":" : ""}
          </span>
          {activeFilters.map(([k, label]) => (
            <span key={k} className="chip border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
              {label}
              <button onClick={() => setFilters({ ...filters, [k]: undefined })} aria-label={`Remove filter ${label}`} className="rounded-full hover:bg-slate-200">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {activeFilters.length > 0 && (
            <button onClick={() => setFilters({})} className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
              Clear
            </button>
          )}
          <SortMenu value={sort} onChange={setSort} />
        </div>
        {coverage.partial && <p className="mt-2 px-3 text-xs text-slate-500">{coverage.partial}</p>}
        {(base?.notices ?? symptomNotices).map((id) => {
          const n = data.vocabulary.notices.find((x) => x.id === id);
          return n ? (
            <div key={id} className="mx-3 mt-3">
              <Notice tone={n.tone} title={n.title}>
                <TemplateText t={n.text} />
              </Notice>
            </div>
          ) : null;
        })}
        {relatedConditions.length > 0 && (
          <div data-related-conditions className="mx-3 mt-3 rounded-xl border border-line px-3 py-2 text-sm dark:border-slate-800">
            <span className="font-semibold">Conditions where these symptoms can occur: </span>
            {relatedConditions.map((e, i) => (
              <span key={e.value}>
                {i > 0 && ", "}
                <Link to={`/search?q=${encodeURIComponent(e.short ?? e.label)}`} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  {e.label}
                </Link>
              </span>
            ))}
            .
            <span className="mt-0.5 block text-xs text-slate-500">
              {relatedConditions.length === 1 ? "The only one" : "The ones"} Pharmasight has collected so far. The results below are information about {relatedConditions.length === 1 ? "it" : "them"}; they are not matched to {rec ? `${rec.patient.nickname}'s` : "your"} symptoms.
              {rec && ` They come from the symptoms recorded for ${rec.patient.nickname}, not from a diagnosis; only a doctor can diagnose.`}
            </span>
          </div>
        )}
        {!!base?.corrections.length && (
          <p className="mt-2 px-3 text-sm text-slate-600 dark:text-slate-300">
            Showing results for <span className="font-semibold">“{base.text.trim()}”</span>.{" "}
            <Link to={`/search?q=${encodeURIComponent(q)}&exact=1`} className="text-brand-700 underline dark:text-brand-300">
              Search for “{q}” instead
            </Link>
          </p>
        )}
        {otherArea && rec && (
          <p className="mt-2 px-3 text-xs text-slate-500">
            Your words are about another area than {rec.patient.nickname}'s record, so the record's cancer details are set aside; {rec.patient.nickname}'s age,
            sex, and other personal details still count.
          </p>
        )}
        {(base?.notes ?? []).map((t) => (
          <p key={t} className="mt-2 px-3 text-xs text-slate-500">{t}</p>
        ))}
        {!edited && (base?.also.length ?? 0) > 0 && (
          <div className="mx-3 mt-3">
            <Notice tone="sky" title="Searched one area at a time.">
              Your search also mentions{" "}
              {base!.also.map((a, i) => (
                <span key={a.label}>
                  {i > 0 && " and "}
                  <Link to={`/search?q=${encodeURIComponent(a.query)}`} className="font-semibold underline">
                    {a.query}
                  </Link>
                </span>
              ))}
              , which Pharmasight collects separately; the results below are for {inText(chips.find((c) => c.facet === "disease")?.label ?? chips.find((c) => c.facet === "area")?.label ?? "the rest of your search")}. Select a link to search it on its own.
            </Notice>
          </div>
        )}
        {!edited && (base?.symptomAlso ?? []).map((s) => (
          <div key={s.query} className="mx-3 mt-3">
            <Notice tone="sky" title={`“${s.term}” can also be a symptom.`}>
              The results below read it as a condition.{" "}
              <Link to={`/search?q=${encodeURIComponent(s.query)}`} className="font-semibold underline">
                Search {s.label.toLowerCase()} as a symptom
              </Link>{" "}
              to see the conditions where it can occur.
            </Notice>
          </div>
        ))}
        {coverage.outside.length > 0 && (
          <div className="mx-3 mt-3">
            <Notice tone="sky" title={`${coverage.outside.map((e) => e.label).join(" and ")} ${coverage.outside.length > 1 ? "are" : "is"} not covered yet.`}>
              The evidence collected so far covers {coverage.covers}. Results below would be the closest matches from that evidence, not evidence about your search.{" "}
              {gated ? (
                <button onClick={() => setClosestAnyway(true)} className="font-semibold underline">
                  Show the closest matches anyway
                </button>
              ) : (
                <button onClick={() => setClosestAnyway(false)} className="font-semibold underline">
                  Hide them
                </button>
              )}
            </Notice>
          </div>
        )}
        <div className={cx("mt-3", gated && "hidden")}>
          {(tab === "all" || tab === "trial") && trialCounts.all > 0 && <TrialStatusBar value={trialStatus} counts={trialCounts} onChange={setTrialStatus} />}
          {!activeFilters.length && <Summary key={`${tab}-${JSON.stringify(facets)}`} only={tab === "all" ? undefined : tab} results={shown} facets={facets} query={q} onTab={changeTab} safety={safety} trialStatus={trialStatus} trialCounts={trialCounts} onTrialStatus={setTrialStatus} />}
          {sponsored && <ResultPost key={`sponsored-${sponsored.doc.id}`} r={sponsored} safety={safety} disease={facets.disease} sponsoredFor={rec!.patient.nickname} />}
          {list.ok.filter((r) => r !== sponsored).map((r) => (
            <ResultPost key={r.doc.id} r={r} safety={safety} disease={facets.disease} unmatched={symptomOnly} />
          ))}
          {list.ok.length === 0 && <p className="px-3 py-8 text-center text-sm text-slate-500">No matching results.</p>}
          {list.capped.length > 0 && (
            <div className="mt-2">
              <button onClick={() => setShowCapped(!showCapped)} className="flex w-full items-center gap-1 px-3 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400">
                {showCapped ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />} Not a match for your search ({list.capped.length})
              </button>
              {showCapped && list.capped.map((r) => <ResultPost key={r.doc.id} r={r} safety={safety} disease={facets.disease} />)}
            </div>
          )}
        </div>
        {!gated && <References />}
      </Main>
    </CitationScope>
  );
}
