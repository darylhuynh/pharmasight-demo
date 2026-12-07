import { useState } from "react";
import { ArrowBigUp, Award, Heart, MessageSquare, ShieldAlert, Sparkles } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { CitationScope } from "../lib/claims";
import { Page } from "../components/Layout";
import { Cite, SourcesList } from "../components/evidence";
import { Badge, cx, Notice, useToast } from "../components/ui";

const REWARDS = [
  { id: "heart", label: "Support", icon: Heart, cost: 10, supportive: true },
  { id: "medal", label: "Helpful medal", icon: Award, cost: 50, supportive: false },
];

export function CommunityPage() {
  const { app } = useData();
  const prefs = usePrefs();
  const toast = useToast();
  const [votes, setVotes] = useState<Record<string, boolean>>({});
  const balance = app.user.credits.balance - prefs.creditsSpent;

  const send = (postId: string, rewardId: string, cost: number) => {
    if (balance < cost) return toast("Not enough credits");
    prefs.set("creditsSpent", prefs.creditsSpent + cost);
    prefs.set("sentRewards", { ...prefs.sentRewards, [postId]: [...(prefs.sentRewards[postId] ?? []), rewardId] });
    toast(`Sent. ${cost} promotional credits used (rewards never affect ranking).`);
  };

  return (
    <CitationScope>
      <Page className="max-w-4xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Community</h1>
            <p className="mt-1 text-sm text-slate-500">Posts, comments, votes, and rewards. Always labeled and kept separate from verified evidence.</p>
          </div>
          <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
            <Sparkles className="mr-1 inline h-3.5 w-3.5" />
            {balance} store credits
          </div>
        </div>
        <div className="mt-4">
          <Notice tone="sky" title="Illustrative content">
            These posts and authors are fictional, written to show community features (labels, moderation, rewards). Facts they cite link to the same verified claims as the rest of the site.
          </Notice>
        </div>
        <div className="mt-5 space-y-4">
          {app.community.map((p) => {
            const sent = prefs.sentRewards[p.id] ?? [];
            const up = votes[p.id];
            return (
              <article key={p.id} id={p.id} className={cx("card flex gap-4 p-4", p.sensitive && "border-violet-200 dark:border-violet-900")}>
                <div className="flex flex-col items-center gap-1 text-slate-500">
                  <button onClick={() => setVotes({ ...votes, [p.id]: !up })} aria-label="Upvote" className={cx("rounded-md p-1 hover:bg-slate-100 dark:hover:bg-slate-800", up && "text-brand-600")}>
                    <ArrowBigUp className="h-6 w-6" />
                  </button>
                  <span className="text-sm font-semibold tabular-nums">{p.upvotes + (up ? 1 : 0)}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <Badge tone="rose" className="!py-0 !text-[10px] uppercase">Community</Badge>
                    <span className="font-medium text-slate-700 dark:text-slate-300">{p.space}</span>
                    <span>·</span>
                    <span>{p.author}</span>
                    <Badge className="!py-0 !text-[10px]">{p.role}</Badge>
                    <span>· {p.age}</span>
                  </div>
                  <h2 className="mt-1 text-[15px] font-semibold text-slate-900 dark:text-white">{p.title}</h2>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-300">
                    {p.body}
                    {p.cites.map((c) => (
                      <Cite key={c} id={c} />
                    ))}
                  </p>
                  {p.unsourced && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge tone="amber">
                        <ShieldAlert className="h-3 w-3" /> Unsourced
                      </Badge>
                      {p.moderation && <Badge tone="rose">{p.moderation}</Badge>}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <MessageSquare className="h-3.5 w-3.5" /> {p.comments} comments
                    </span>
                    {Object.entries(p.rewards).map(([k, n]) => (
                      <span key={k} className="flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                        {k === "heart" ? <Heart className="h-3 w-3 text-rose-500" /> : <Award className="h-3 w-3 text-amber-500" />}
                        {n + sent.filter((s) => s === k).length}
                      </span>
                    ))}
                    {!p.unsourced &&
                      REWARDS.filter((r) => !p.sensitive || r.supportive).map((r) => (
                        <button key={r.id} onClick={() => send(p.id, r.id, r.cost)} className="btn-ghost !px-2 !py-1 text-xs">
                          <r.icon className="h-3.5 w-3.5" /> {r.label} · {r.cost}
                        </button>
                      ))}
                    {p.sensitive && <span className="text-[11px] text-violet-600 dark:text-violet-300">Sensitive space: supportive rewards only (RWD-08)</span>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        <div className="mt-6">
          <SourcesList />
        </div>
      </Page>
    </CitationScope>
  );
}
