import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Bookmark, ClipboardList, Plus, Scale, Search, Share2, UserRound, X } from "lucide-react";
import { useData } from "../lib/data";
import { savedSearchHref, usePrefs } from "../lib/prefs";
import { PATIENT_LIMIT, searchFacets, usePatients } from "../lib/patients";
import { chipsFromFacets } from "../lib/interpret";
import { dayLabel } from "../lib/claims";
import { rankFeed, sortFeed, type FeedSort, type Ranked } from "../lib/feed";
import { useSaved } from "../lib/saved";
import { Main, SideCard } from "../components/Shell";
import { Avatar, Dot, PostCard } from "../components/Post";
import { Badge, Popover, useToast } from "../components/ui";
import { TOUR_QUERY } from "../components/DemoTour";

const KIND: Record<string, { label: string; avatar: string; tone: "sky" | "violet" | "amber" | "brand" }> = {
  trial_update: { label: "Trial update", avatar: "CT", tone: "sky" },
  publication: { label: "New publication", avatar: "PM", tone: "violet" },
  approval: { label: "FDA approval", avatar: "FDA", tone: "amber" },
  label_update: { label: "Label update", avatar: "FDA", tone: "brand" },
};

const SORTS: { id: FeedSort; label: string }[] = [
  { id: "newest", label: "Newest" },
  { id: "relevant", label: "Most relevant" },
  { id: "oldest", label: "Oldest" },
  { id: "source", label: "By source (FDA first)" },
];

const FOLLOW_TOPIC = "ALK-positive lung cancer";

function FirstVisitCard({ onDismiss }: { onDismiss: () => void }) {
  const last = useData().app.last_decision;
  const entries = [
    { to: `/search?q=${encodeURIComponent(TOUR_QUERY)}`, icon: Search, label: "Search the way you'd ask", sub: `“${TOUR_QUERY}”` },
    { to: "/patients/mom", icon: ClipboardList, label: "Review Mom's treatment decisions", sub: "What the evidence said about every option at each decision" },
    { to: "/compare?drugs=alectinib,lorlatinib", icon: Scale, label: "Compare treatments", sub: "Any two, side by side, with sources: alectinib and lorlatinib to start" },
  ];
  return (
    <section aria-label="Welcome" className="card mx-1 mb-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-slate-500">Irene's question</div>
          <h2 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-white">What did the published evidence say about each of Mom's treatments, and the other options, at the time?</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Pharmasight finds treatments, trials, and FDA updates for a diagnosis described in plain words, and links every number to its source. It shows the evidence; it doesn't say which choice was right.</p>
        </div>
        <button onClick={onDismiss} aria-label="Dismiss welcome" className="-m-1 shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {entries.map((e) => (
          <Link key={e.to} to={e.to} className="flex gap-2 rounded-xl border border-line p-3 hover:border-brand-400 hover:bg-soft dark:border-slate-800 dark:hover:bg-slate-900">
            <e.icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-700 dark:text-brand-300" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-slate-900 dark:text-white">{e.label}</span>
              <span className="mt-0.5 block text-xs text-slate-500">{e.sub}</span>
            </span>
          </Link>
        ))}
      </div>
      <Link to={last.href} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">
        Start with the last decision: {last.drug}, {last.date_label} →
      </Link>
    </section>
  );
}

function FeedPost({ row }: { row: Ranked }) {
  const toast = useToast();
  const item = row.item;
  const k = KIND[item.kind];
  const internal = item.kind === "trial_update" && item.internal ? `/trial/${item.id}` : item.drug && item.kind !== "approval" ? `/drug/${item.drug}` : null;
  const savedItems = useSaved();
  const saved = savedItems.isSaved(item.id);
  const parts = item.meta.split(" · ");
  return (
    <PostCard
      avatar={<Avatar label={k.avatar} tone={k.tone} />}
      meta={
        <>
          <span className="font-semibold text-slate-700 dark:text-slate-300">{item.source}</span>
          <Dot />
          <span>{dayLabel(item.date)}</span>
        </>
      }
      title={item.title}
      href={internal ?? item.url}
      external={!internal}
      flairs={
        <>
          <Badge tone={k.tone}>{k.label}</Badge>
          {item.kind === "trial_update" && parts.slice(1, 3).map((p) => <Badge key={p}>{p}</Badge>)}
        </>
      }
      actions={
        <>
          <Popover trigger={(_, toggle) => <button onClick={toggle} className="action">Why am I seeing this?</button>}>
            <span className="block">{row.reason ?? "New from the sources Pharmasight checks"}.</span>
            <span className="mt-1 block text-xs text-slate-500">Your patients' private details are never used for your feed.</span>
          </Popover>
          <button onClick={() => { savedItems.toggle(item.id); toast(saved ? "Removed" : "Saved"); }} className="action">
            <Bookmark className="h-3.5 w-3.5" /> {saved ? "Saved" : "Save"}
          </button>
          <button onClick={() => toast("Link copied")} className="action">
            <Share2 className="h-3.5 w-3.5" /> Share
          </button>
        </>
      }
    >
      {item.summary && (
        <p className="line-clamp-3">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{item.summary_basis}:</span>
          {item.summary}
        </p>
      )}
      {(item.kind === "trial_update" || item.kind === "publication") && <span className="mt-0.5 block truncate text-xs text-slate-500">{item.kind === "trial_update" ? parts.slice(3).join(" · ") || parts[0] : item.meta}</span>}
    </PostCard>
  );
}

// One compact row under the search bar: apply any patient's profile to a search in one click (design 5.x, Home). A
// browser with no saved patients downloads the seed records here once, so a new visitor sees them too.
function PatientSearchRow() {
  const store = usePatients({ load: false });
  const { ready, need, active } = store;
  useEffect(() => {
    if (!ready) need();
  }, [ready, need]);
  if (!ready) return null;
  return (
    <nav data-patient-search aria-label="Search for a patient" className="mx-1 mb-3 flex items-center gap-1.5 overflow-x-auto rounded-xl bg-soft px-3 py-2 scrollbar-thin dark:bg-slate-900">
      <span className="shrink-0 text-xs font-semibold text-slate-500">Search for:</span>
      {active.map((p) => (
        <Link
          key={p.id}
          to={`/search?patient=${p.id}`}
          title={`Search with ${p.patient.nickname}'s profile${p.patient.relationship ? ` (${p.patient.relationship.toLowerCase()})` : ""}`}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-brand-400 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <UserRound className="h-3.5 w-3.5" /> {p.patient.nickname}
        </Link>
      ))}
      {active.length < PATIENT_LIMIT && (
        <Link to="/patients/new" className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
          <Plus className="h-3.5 w-3.5" /> {active.length ? "Add" : "Add a patient"}
        </Link>
      )}
    </nav>
  );
}

export function HomePage() {
  const { feed, vocabulary } = useData();
  const prefs = usePrefs();
  const toast = useToast();
  const { get } = usePatients({ load: false });
  const [tab, setTab] = useState<"you" | "everywhere">("you");
  const [sort, setSort] = useState<FeedSort>("newest");

  const saved = useMemo(
    () =>
      prefs.savedSearches.map((s) => {
        const rec = s.patient ? get(s.patient) : undefined;
        const profile = rec ? chipsFromFacets(searchFacets(rec, s.dp), vocabulary).map((c) => c.label).join(" ") : "";
        return { label: s.label, q: `${profile} ${s.q}`.trim() };
      }),
    [prefs.savedSearches, get, vocabulary],
  );
  const history = useMemo(() => prefs.history.filter((h) => !h.patient).slice(0, 10).map((h) => ({ label: h.q, q: h.q })), [prefs.history]);

  const rows = useMemo(() => {
    const ranked = tab === "you" ? rankFeed(feed.items, saved, "Matches your saved search", vocabulary) : history.length ? rankFeed(feed.items, history, "Related to your search", vocabulary) : feed.items.map((item) => ({ item, score: 0, reason: null }));
    const kept = tab === "everywhere" && !history.length ? ranked : ranked.filter((r) => r.score > 0);
    return sortFeed(kept, sort).slice(0, 20);
  }, [tab, feed, saved, history, sort, vocabulary]);

  const recentToSave = prefs.history.filter((h) => !h.patient && !prefs.savedSearches.some((s) => s.q === h.q && !s.patient)).slice(0, 4);

  return (
    <Main
      right={
        <>
          <SideCard title="Welcome back, Irene">
            <p className="text-sm">Search treatments and trials in your own words. Every number links to where it came from.</p>
            <div className="mt-3 space-y-1.5">
              {[TOUR_QUERY, "enhertu lung side effects", "trials after lorlatinib brain mets", "weight-loss shots for sleep apnea"].map((q) => (
                <Link key={q} to={`/search?q=${encodeURIComponent(q)}`} className="block truncate rounded-lg bg-white px-3 py-1.5 text-xs text-slate-700 hover:text-brand-700 dark:bg-slate-800 dark:text-slate-300">
                  {q}
                </Link>
              ))}
            </div>
          </SideCard>
          <SideCard title="Saved searches">
            {prefs.savedSearches.length ? (
              <ul className="space-y-1.5">
                {prefs.savedSearches.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2">
                    <Link to={savedSearchHref(s)} className="truncate hover:underline">
                      {s.label}
                    </Link>
                    <button onClick={() => prefs.removeSavedSearch(s.id)} aria-label={`Remove saved search ${s.label}`} className="rounded p-0.5 text-slate-400 hover:text-slate-700">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500">None yet. Your For you feed is built from the searches you save.</p>
            )}
          </SideCard>
          <p className="px-2 text-xs text-slate-500">For information only. Not a medical recommendation.</p>
        </>
      }
    >
      <PatientSearchRow />
      {!prefs.welcomeDismissed && <FirstVisitCard onDismiss={() => prefs.set("welcomeDismissed", true)} />}
      <div className="flex items-center justify-between px-3 pb-2">
        <div className="flex gap-1">
          {(["you", "everywhere"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={tab === t ? "action !bg-slate-200 dark:!bg-slate-700" : "btn-ghost !px-3 !py-1.5 !text-xs"}>
              {t === "you" ? "For you" : "Everywhere"}
            </button>
          ))}
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value as FeedSort)} aria-label="Sort feed" className="rounded-full border border-line bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900">
          {SORTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <p className="px-3 pb-2 text-xs text-slate-500">
        {tab === "you"
          ? saved.length
            ? `New items matching your ${saved.length} saved search${saved.length > 1 ? "es" : ""}.`
            : "Built from the searches you save."
          : history.length
            ? `New items related to your ${history.length} recent searches.`
            : "Everything new from the sources Pharmasight checks."}
      </p>
      {tab === "you" && (!saved.length || recentToSave.length > 0) && (
        <div className={saved.length ? "mx-1 mb-3 rounded-xl bg-soft px-3 py-2.5 dark:bg-slate-900" : "card mx-1 mb-3 p-4"}>
          {!saved.length && (
            <>
              <div className="font-semibold">Save a search to build your feed</div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Run a search and click Save search. New trials, papers, and FDA updates that match it will appear here.</p>
              <button
                onClick={() => {
                  prefs.toggleSavedSearch({ q: FOLLOW_TOPIC, label: FOLLOW_TOPIC });
                  toast("Following ALK-positive lung cancer");
                }}
                className="btn-primary mt-3"
              >
                <Bell className="h-4 w-4" /> Follow ALK-positive lung cancer updates
              </button>
            </>
          )}
          {recentToSave.length > 0 && (
            <>
              <div className={saved.length ? "text-xs font-semibold text-slate-500" : "mt-3 text-xs font-semibold text-slate-500"}>{saved.length ? "Add more of your recent searches" : "Or save one of your recent searches"}</div>
              <ul className="mt-1 space-y-1">
                {recentToSave.map((h) => (
                  <li key={h.at} className="flex items-center justify-between gap-2 text-sm">
                    <Link to={`/search?q=${encodeURIComponent(h.q)}`} className="truncate hover:underline">
                      {h.q}
                    </Link>
                    <span className="flex shrink-0 items-center gap-1">
                      <button
                        onClick={() => {
                          prefs.toggleSavedSearch({ q: h.q, label: h.q });
                          toast("Search saved");
                        }}
                        className="action"
                      >
                        <Bookmark className="h-3.5 w-3.5" /> Save
                      </button>
                      <button onClick={() => prefs.removeHistory(h.at)} aria-label={`Remove recent search ${h.q}`} title="Remove from recent searches" className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {rows.map((r) => (
        <FeedPost key={r.item.kind + r.item.id} row={r} />
      ))}
      {!rows.length && (tab === "everywhere" || saved.length > 0) && <p className="px-3 py-8 text-center text-sm text-slate-500">Nothing new matches yet.</p>}
    </Main>
  );
}
