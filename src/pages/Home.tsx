import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, BellOff, BookOpen, ChevronRight, FileText, FlaskConical, History, Landmark, Lock, ScrollText, ShieldCheck, Sparkles, TrendingUp } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { dayLabel, monthLabel } from "../lib/claims";
import type { FeedItem } from "../lib/types";
import { Page, SearchBox } from "../components/Layout";
import { Badge, cx, Popover, Tabs } from "../components/ui";
import { TOUR_QUERY } from "../components/DemoTour";

const EXAMPLES = [
  TOUR_QUERY,
  "oncology lung cancer woman age 63 Chinese",
  "enhertu lung side effects",
  "trials after lorlatinib brain mets",
  "compare ALK inhibitors brain mets",
];

const KIND: Record<string, { label: string; icon: typeof FlaskConical; tone: "sky" | "violet" | "amber" | "brand" }> = {
  trial_update: { label: "Trial update", icon: FlaskConical, tone: "sky" },
  publication: { label: "New publication", icon: BookOpen, tone: "violet" },
  approval: { label: "FDA approval", icon: Landmark, tone: "amber" },
  label_update: { label: "Label change", icon: ScrollText, tone: "brand" },
};

function FeedRow({ item }: { item: FeedItem }) {
  const k = KIND[item.kind];
  const internal = item.kind === "trial_update" && item.internal ? `/trial/${item.id}` : item.drug && item.kind !== "approval" ? `/drug/${item.drug}` : null;
  const Title = internal ? (
    <Link to={internal} className="font-semibold text-slate-900 hover:text-brand-700 dark:text-white dark:hover:text-brand-300">
      {item.title}
    </Link>
  ) : (
    <a href={item.url} target="_blank" rel="noreferrer" className="font-semibold text-slate-900 hover:text-brand-700 dark:text-white dark:hover:text-brand-300">
      {item.title}
    </a>
  );
  return (
    <li className="flex gap-3 border-b border-slate-100 py-3.5 last:border-0 dark:border-slate-800">
      <div className={cx("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", k.tone === "sky" ? "bg-sky-50 text-sky-600 dark:bg-sky-900/30" : k.tone === "violet" ? "bg-violet-50 text-violet-600 dark:bg-violet-900/30" : k.tone === "amber" ? "bg-amber-50 text-amber-600 dark:bg-amber-900/30" : "bg-brand-50 text-brand-600 dark:bg-brand-900/30")}>
        <k.icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <span className="font-semibold uppercase tracking-wide">{k.label}</span>
          <span>·</span>
          <span>{dayLabel(item.date)}</span>
          <span>·</span>
          <span>{item.source}</span>
        </div>
        <div className="mt-0.5 text-[14px] leading-snug">{Title}</div>
        <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{item.meta}</div>
        <Popover
          trigger={(_, toggle) => (
            <button onClick={toggle} className="mt-1 text-[11px] font-medium text-ai-600 hover:underline dark:text-ai-100">
              Why am I seeing this?
            </button>
          )}
        >
          <span className="block text-[13px]">{item.why}.</span>
          <span className="mt-1 block text-[11px] text-slate-500">Trending for you uses your own saved topics and history. You can pause or clear history in settings (SRCH-15). Mom's vault data is never used for Trending (VLT-04).</span>
        </Popover>
      </div>
    </li>
  );
}

export function HomePage() {
  const { feed, app, vault, reviews, quality } = useData();
  const prefs = usePrefs();
  const [tab, setTab] = useState<"you" | "everywhere">("you");
  const items = useMemo(() => {
    if (tab === "you") return feed.items.slice(0, 14);
    return feed.items.filter((i) => i.kind === "approval" || i.kind === "label_update" || i.kind === "publication").slice(0, 14);
  }, [feed, tab]);
  const missing = reviews.decision_points.reduce((n, r) => n + r.missing_data.length, 0);

  return (
    <div>
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-white to-slate-50 dark:border-slate-800 dark:from-slate-950 dark:to-slate-900">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[48rem] -translate-x-1/2 rounded-full bg-gradient-to-r from-brand-200/40 via-ai-100/50 to-brand-100/30 blur-3xl dark:from-brand-900/30 dark:via-ai-700/20 dark:to-brand-900/20" />
        <div className="relative mx-auto max-w-3xl px-4 pb-10 pt-12 text-center md:pt-16">
          <Badge tone="ai" className="mb-4">
            <Sparkles className="h-3 w-3" /> Every fact links to its source
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 md:text-4xl dark:text-white">Welcome back, Irene</h1>
          <p className="mx-auto mt-2 max-w-xl text-slate-600 dark:text-slate-400">Search treatments and trials the way you'd describe them. We translate your words, show how well each result matches, and cite every number.</p>
          <div className="mx-auto mt-6 max-w-2xl">
            <SearchBox big />
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {EXAMPLES.map((e) => (
              <Link key={e} to={`/search?q=${encodeURIComponent(e)}`} className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 transition hover:border-brand-300 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                {e}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <Page className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
              <TrendingUp className="h-5 w-5 text-brand-600" /> Trending
            </h2>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              Sort:
              <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900" defaultValue="newest" aria-label="Sort feed">
                <option value="newest">Newest</option>
                <option disabled>Top commented (needs usage data)</option>
                <option disabled>Top viewed (needs usage data)</option>
                <option disabled>Top upvoted (needs usage data)</option>
              </select>
            </div>
          </div>
          <Tabs className="mt-2" value={tab} onChange={setTab} tabs={[{ id: "you", label: "Trending for you" }, { id: "everywhere", label: "Trending everywhere" }]} />
          <p className="mt-3 text-xs text-slate-500">
            Live from ClinicalTrials.gov, PubMed, Drugs@FDA, and openFDA, collected {dayLabel(feed.generated_at.slice(0, 10))}.{" "}
            {feed.trials_total ? `${feed.trials_total} ALK-positive lung cancer trials were updated since June 2026.` : ""}
          </p>
          <ul className="mt-1">{items.map((i) => <FeedRow key={i.kind + i.id} item={i} />)}</ul>
        </section>

        <aside className="space-y-4">
          <Link to="/patients/mom" className="card block overflow-hidden transition hover:shadow-pop">
            <div className="bg-gradient-to-br from-slate-800 to-slate-900 p-4 text-white">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                <Lock className="h-3.5 w-3.5" /> Protected health vault · personal tenant
              </div>
              <div className="mt-2 flex items-end justify-between">
                <div>
                  <div className="text-xl font-semibold">{vault.patient.nickname}</div>
                  <div className="text-xs text-slate-300">ALK-positive NSCLC · retrospective review</div>
                </div>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">1 of {vault.tenant.virtual_patient_limit} patients</span>
              </div>
            </div>
            <div className="p-4">
              <ol className="relative space-y-3 border-l border-slate-200 pl-4 dark:border-slate-700">
                {reviews.decision_points.map((r) => (
                  <li key={r.id} className="text-[13px]">
                    <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-brand-500" />
                    <div className="font-medium text-slate-800 dark:text-slate-100">
                      {r.id} · {r.title} <span className="font-normal text-slate-500">≈ {r.evidence_date_label}</span>
                    </div>
                    <div className="text-xs text-slate-500">{vault.oncology.treatments.find((t) => t.decision_point === r.id)?.display}</div>
                  </li>
                ))}
              </ol>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-amber-700 dark:text-amber-300">{missing} missing-data flags across reviews</span>
                <span className="flex items-center gap-0.5 font-semibold text-brand-700 dark:text-brand-300">
                  Open <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          </Link>

          <div className="card p-4">
            <h3 className="text-sm font-semibold">Saved topics</h3>
            <ul className="mt-2 space-y-1.5">
              {app.user.saved_hierarchies.map((s) => (
                <li key={s.id}>
                  <Link to={`/search?q=${encodeURIComponent(s.query)}`} className="flex items-start justify-between gap-2 rounded-lg p-2 text-[13px] hover:bg-slate-50 dark:hover:bg-slate-800">
                    <span>
                      <span className="font-medium">{s.name}</span>
                      <span className="block text-[11px] text-slate-500">{s.path.join(" › ")}</span>
                    </span>
                    {s.alerts ? <Bell className="h-3.5 w-3.5 text-brand-600" aria-label="Alerts on" /> : <BellOff className="h-3.5 w-3.5 text-slate-300" aria-label="Alerts off" />}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <History className="h-4 w-4" /> Recent searches
              </h3>
              <Link to="/settings#history" className="text-[11px] text-slate-500 hover:underline">
                {prefs.historyPaused ? "History paused" : "Manage"}
              </Link>
            </div>
            <ul className="mt-2 space-y-1">
              {prefs.history.slice(0, 5).map((h) => (
                <li key={h.at}>
                  <Link to={`/search?q=${encodeURIComponent(h.q)}`} className="block truncate rounded-lg px-2 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                    {h.q}
                    {h.patient && <span className="ml-1 text-[10px] text-slate-400">(for {h.patient}, logged in vault)</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <Link to="/data" className="card flex items-center gap-3 p-4 transition hover:shadow-pop">
            <ShieldCheck className="h-8 w-8 text-emerald-600" />
            <div className="text-[13px]">
              <div className="font-semibold">
                {quality.claims_passed} of {quality.claims_total} facts verified
              </div>
              <div className="text-xs text-slate-500">
                {quality.archive_documents} archived source documents · {quality.corroborated_claims} corroborated · {quality.conflicts_open} under review
              </div>
            </div>
          </Link>

          <div className="card p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <FileText className="h-4 w-4" /> My Community <Badge className="!py-0 !text-[10px]">Phase 2</Badge>
            </h3>
            <p className="mt-1 text-xs text-slate-500">You're not following anyone yet. See what caregivers are discussing in ALK-positive lung cancer.</p>
            <Link to="/community" className="mt-2 inline-block text-xs font-semibold text-brand-700 dark:text-brand-300">
              Browse community →
            </Link>
          </div>
          <p className="px-1 text-[11px] text-slate-400">Data built {monthLabel(app.built_at.slice(0, 10))}. Sources refresh daily in production (ING-01).</p>
        </aside>
      </Page>
    </div>
  );
}
