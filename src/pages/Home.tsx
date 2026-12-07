import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark, Lock, Plus, Share2 } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { usePatients } from "../lib/patients";
import { dayLabel } from "../lib/claims";
import type { FeedItem } from "../lib/types";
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

function FeedPost({ item }: { item: FeedItem }) {
  const toast = useToast();
  const prefs = usePrefs();
  const k = KIND[item.kind];
  const internal = item.kind === "trial_update" && item.internal ? `/trial/${item.id}` : item.drug && item.kind !== "approval" ? `/drug/${item.drug}` : null;
  const saved = prefs.saved.includes(item.id);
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
            <span className="block">{item.why}.</span>
            <span className="mt-1 block text-xs text-slate-500">Based on your saved topics. Mom's private details are never used for your feed.</span>
          </Popover>
          <button onClick={() => { prefs.toggleSaved(item.id); toast(saved ? "Removed" : "Saved"); }} className="action">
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

export function HomePage() {
  const { feed, app } = useData();
  const { patients } = usePatients();
  const [tab, setTab] = useState<"you" | "everywhere">("you");
  const items = useMemo(() => (tab === "you" ? feed.items : feed.items.filter((i) => i.kind !== "trial_update")).slice(0, 15), [feed, tab]);

  return (
    <Main
      right={
        <>
          <SideCard title="Welcome back, Irene">
            <p className="text-sm">Search treatments and trials in your own words. Every number links to where it came from.</p>
            <div className="mt-3 space-y-1.5">
              {[TOUR_QUERY, "enhertu lung side effects", "trials after lorlatinib brain mets"].map((q) => (
                <Link key={q} to={`/search?q=${encodeURIComponent(q)}`} className="block truncate rounded-lg bg-white px-3 py-1.5 text-xs text-slate-700 hover:text-brand-700 dark:bg-slate-800 dark:text-slate-300">
                  {q}
                </Link>
              ))}
            </div>
          </SideCard>
          <SideCard title="My patients" action={<Link to="/patients/new" className="text-xs font-semibold text-brand-700 dark:text-brand-300">+ Add</Link>}>
            <ul className="space-y-2">
              {patients.map((p) => (
                <li key={p.id}>
                  <Link to={`/patients/${p.id}`} className="flex items-center gap-2 hover:underline">
                    <Lock className="h-4 w-4 text-slate-400" />
                    <span className="font-medium">{p.patient.nickname}</span>
                    <span className="text-xs text-slate-500">{p.oncology.treatments.length} treatments</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-500">
              {patients.length} of 5 · private to you
            </p>
          </SideCard>
          <SideCard title="Saved topics">
            <ul className="space-y-1.5">
              {app.user.saved_hierarchies.map((s) => (
                <li key={s.id}>
                  <Link to={`/search?q=${encodeURIComponent(s.query)}`} className="hover:underline">
                    {s.name}
                  </Link>
                </li>
              ))}
            </ul>
          </SideCard>
          <p className="px-2 text-xs text-slate-500">For information only. Not a medical recommendation.</p>
        </>
      }
    >
      <div className="flex items-center justify-between px-3 pb-2">
        <div className="flex gap-1">
          {(["you", "everywhere"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={tab === t ? "action !bg-slate-200 dark:!bg-slate-700" : "btn-ghost !px-3 !py-1.5 !text-xs"}>
              {t === "you" ? "For you" : "Everywhere"}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">Newest first</span>
      </div>
      {patients.length === 0 && (
        <Link to="/patients/new" className="card mb-3 flex items-center gap-2 p-3 text-sm">
          <Plus className="h-4 w-4" /> Add a virtual patient
        </Link>
      )}
      {items.map((i) => (
        <FeedPost key={i.kind + i.id} item={i} />
      ))}
    </Main>
  );
}
