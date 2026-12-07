import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowBigDown, ArrowBigUp, ArrowLeft, Heart, MessageSquare, Share2, ShieldAlert, Users } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { CitationScope } from "../lib/claims";
import type { Comment, Post } from "../lib/types";
import { Banner, Main, SideCard } from "../components/Shell";
import { Avatar, Dot, PostCard } from "../components/Post";
import { Cite, References } from "../components/evidence";
import { Badge, cx, useToast } from "../components/ui";
import { NotFound } from "./NotFound";

const COMMENTS_KEY = "pharmasight-poc-comments";
const TONES = ["brand", "sky", "violet", "amber", "rose", "emerald"] as const;
const toneFor = (s: string) => TONES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];

function Vote({ n, id }: { n: number; id: string }) {
  const [v, setV] = useState<0 | 1 | -1>(0);
  return (
    <span className={cx("inline-flex items-center rounded-full bg-soft text-xs font-semibold dark:bg-slate-800", v === 1 && "bg-brand-600 text-white dark:bg-brand-600", v === -1 && "bg-slate-600 text-white")}>
      <button aria-label="Upvote" onClick={() => setV(v === 1 ? 0 : 1)} className="rounded-full p-1.5 hover:bg-black/5">
        <ArrowBigUp className="h-4 w-4" />
      </button>
      <span className="min-w-6 text-center tabular-nums" id={`votes-${id}`}>
        {n + v}
      </span>
      <button aria-label="Downvote" onClick={() => setV(v === -1 ? 0 : -1)} className="rounded-full p-1.5 hover:bg-black/5">
        <ArrowBigDown className="h-4 w-4" />
      </button>
    </span>
  );
}

function Flairs({ p }: { p: Post }) {
  return (
    <>
      {p.sensitive && <Badge tone="violet">Sensitive space</Badge>}
      {p.unsourced && (
        <Badge tone="amber">
          <ShieldAlert className="h-3 w-3" /> Unsourced
        </Badge>
      )}
      {p.moderation && <Badge tone="rose">{p.moderation}</Badge>}
    </>
  );
}

function useSupport() {
  const prefs = usePrefs();
  const toast = useToast();
  return (id: string) => {
    const sent = (prefs.sentRewards[id] ?? []).includes("heart");
    prefs.set("sentRewards", { ...prefs.sentRewards, [id]: sent ? [] : ["heart"] });
    if (!sent) toast("Support sent");
  };
}

function useLocalComments(postId: string) {
  const [all, setAll] = useState<Record<string, Comment[]>>(() => {
    try {
      return JSON.parse(localStorage.getItem(COMMENTS_KEY) ?? "{}");
    } catch {
      return {};
    }
  });
  useEffect(() => {
    localStorage.setItem(COMMENTS_KEY, JSON.stringify(all));
  }, [all]);
  const add = (body: string, parent?: string) => {
    const c: Comment = { id: `local-${Date.now()}`, author: "u/irene_au", role: "Caregiver", age: "just now", body, upvotes: 1, replies: [] };
    const list = all[postId] ?? [];
    if (!parent) return setAll({ ...all, [postId]: [c, ...list] });
    setAll({ ...all, [postId]: [...list, { ...c, id: `${c.id}-r`, body, cites: [], replies: [], role: `reply:${parent}` }] });
  };
  return { local: all[postId] ?? [], add };
}

export function CommunityPage() {
  const { app } = useData();
  const prefs = usePrefs();
  const support = useSupport();
  const toast = useToast();
  return (
    <CitationScope>
      <Banner
        tone="rose"
        icon={<Users className="h-9 w-9" />}
        title="ALK-positive community"
        subtitle="Caregivers and patients sharing experience"
        actions={
          <button onClick={() => toast("Posting opens after the beta")} className="btn-primary">
            Create post
          </button>
        }
      />
      <Main
        right={
          <>
            <SideCard title="About this community">
              <p>Share what helped, ask questions, and support each other. Posts are experiences, not medical advice.</p>
              <ul className="mt-3 space-y-1.5 text-xs">
                <li>
                  <strong>1.</strong> Facts should link to a source. Links to verified evidence show as <span className="font-bold text-brand-700">[1]</span>.
                </li>
                <li>
                  <strong>2.</strong> Unsourced health claims are labeled.
                </li>
                <li>
                  <strong>3.</strong> Grief spaces allow supportive replies only.
                </li>
              </ul>
            </SideCard>
            <SideCard title="Demo content">
              <p className="text-xs">These posts, comments, and authors are fictional, written to show how the community works. Facts they cite link to the same verified sources as the rest of the site.</p>
            </SideCard>
          </>
        }
      >
        {app.community.map((p) => {
          const supported = (prefs.sentRewards[p.id] ?? []).includes("heart");
          return (
            <PostCard
              key={p.id}
              avatar={<Avatar label={p.author.slice(2, 3).toUpperCase()} tone={toneFor(p.author)} />}
              meta={
                <>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{p.space}</span>
                  <Dot />
                  <span>{p.author}</span>
                  <Badge className="!py-0 !text-[10px]">{p.role}</Badge>
                  <Dot />
                  <span>{p.age}</span>
                </>
              }
              title={p.title}
              href={`/community/${p.id}`}
              flairs={p.sensitive || p.unsourced ? <Flairs p={p} /> : undefined}
              actions={
                <>
                  <Vote n={p.upvotes} id={p.id} />
                  <Link to={`/community/${p.id}`} className="action">
                    <MessageSquare className="h-4 w-4" /> {p.comments}
                  </Link>
                  {!p.unsourced && (
                    <button onClick={() => support(p.id)} className={cx("action", supported && "!text-rose-600")}>
                      <Heart className={cx("h-4 w-4", supported && "fill-current")} /> {(p.rewards.heart ?? 0) + (supported ? 1 : 0)}
                    </button>
                  )}
                  <button onClick={() => toast("Link copied")} className="action">
                    <Share2 className="h-4 w-4" /> Share
                  </button>
                </>
              }
            >
              <p className="line-clamp-2">
                {p.body}
                {p.cites.map((c) => (
                  <Cite key={c} id={c} />
                ))}
              </p>
            </PostCard>
          );
        })}
        <References />
      </Main>
    </CitationScope>
  );
}

function Composer({ onSubmit, placeholder = "Add a comment", autoFocus, onCancel, sensitive }: { onSubmit: (s: string) => void; placeholder?: string; autoFocus?: boolean; onCancel?: () => void; sensitive?: boolean }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(!!autoFocus);
  return (
    <div className={cx("rounded-2xl border border-line bg-white dark:border-slate-700 dark:bg-slate-900", open && "ring-1 ring-slate-300")}>
      <textarea
        autoFocus={autoFocus}
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(e) => setText(e.target.value)}
        rows={open ? 3 : 1}
        placeholder={placeholder}
        className="w-full resize-none rounded-2xl bg-transparent px-4 py-2.5 text-sm outline-none"
      />
      {open && (
        <div className="flex items-center justify-between gap-2 px-3 pb-2">
          <span className="text-[11px] text-slate-500">{sensitive ? "Supportive replies only in this space." : "Be kind. Share experience, not medical advice."}</span>
          <span className="flex gap-2">
            <button
              onClick={() => {
                setText("");
                setOpen(false);
                onCancel?.();
              }}
              className="btn-ghost !py-1 text-xs"
            >
              Cancel
            </button>
            <button
              disabled={!text.trim()}
              onClick={() => {
                onSubmit(text.trim());
                setText("");
                setOpen(false);
              }}
              className="btn-primary !py-1 text-xs disabled:opacity-50"
            >
              Comment
            </button>
          </span>
        </div>
      )}
    </div>
  );
}

function CommentNode({ c, depth, onReply, sensitive, localReplies }: { c: Comment; depth: number; onReply: (parent: string, body: string) => void; sensitive?: boolean; localReplies: Comment[] }) {
  const [replying, setReplying] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const replies = [...(c.replies ?? []), ...localReplies.filter((r) => r.role === `reply:${c.id}`).map((r) => ({ ...r, role: "Caregiver" }))];
  return (
    <div className="flex gap-2">
      <div className="flex flex-col items-center">
        <Avatar label={c.author.slice(2, 3).toUpperCase()} tone={toneFor(c.author)} />
        {!collapsed && (replies.length > 0 || replying) && <button aria-label="Collapse thread" onClick={() => setCollapsed(true)} className="mt-1 ml-2 w-3 flex-1 border-l-2 border-slate-300 hover:border-slate-500 dark:border-slate-700" />}
      </div>
      <div className="min-w-0 flex-1 pb-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <span className="font-semibold text-slate-800 dark:text-slate-200">{c.author}</span>
          <Badge className="!py-0 !text-[10px]">{c.role}</Badge>
          <Dot />
          <span>{c.age}</span>
          {collapsed && (
            <button onClick={() => setCollapsed(false)} className="text-brand-700 hover:underline">
              Show {replies.length} {replies.length === 1 ? "reply" : "replies"}
            </button>
          )}
        </div>
        <p className="mt-1 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
          {c.body}
          {c.cites?.map((id) => (
            <Cite key={id} id={id} />
          ))}
        </p>
        <div className="mt-1 flex items-center gap-1">
          <Vote n={c.upvotes} id={c.id} />
          {depth < 3 && (
            <button onClick={() => setReplying(!replying)} className="action">
              <MessageSquare className="h-3.5 w-3.5" /> Reply
            </button>
          )}
        </div>
        {replying && (
          <div className="mt-2">
            <Composer
              autoFocus
              sensitive={sensitive}
              placeholder={`Reply to ${c.author}`}
              onCancel={() => setReplying(false)}
              onSubmit={(s) => {
                onReply(c.id, s);
                setReplying(false);
              }}
            />
          </div>
        )}
        {!collapsed && replies.length > 0 && (
          <div className="mt-3">
            {replies.map((r) => (
              <CommentNode key={r.id} c={r} depth={depth + 1} onReply={onReply} sensitive={sensitive} localReplies={localReplies} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function PostPage() {
  const { id = "" } = useParams();
  const { app } = useData();
  const prefs = usePrefs();
  const support = useSupport();
  const toast = useToast();
  const { local, add } = useLocalComments(id);
  const [sort, setSort] = useState<"best" | "new">("best");
  const p = app.community.find((x) => x.id === id);
  if (!p) return <NotFound />;
  const top = local.filter((c) => !c.role.startsWith("reply:"));
  const replies = local.filter((c) => c.role.startsWith("reply:"));
  const seeded = [...(p.comments_list ?? [])].sort((a, b) => (sort === "best" ? b.upvotes - a.upvotes : 0));
  const thread = [...top, ...seeded];
  const supported = (prefs.sentRewards[p.id] ?? []).includes("heart");
  return (
    <CitationScope>
      <Main
        right={
          <>
            <SideCard title="ALK-positive community">
              <p className="text-xs">Caregivers and patients sharing experience. Posts are experiences, not medical advice.</p>
              <Link to="/community" className="btn-outline mt-3 w-full">
                Back to community
              </Link>
            </SideCard>
            <SideCard title="Demo content">
              <p className="text-xs">Posts and comments are fictional. Cited facts link to verified sources.</p>
            </SideCard>
          </>
        }
      >
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Link to="/community" aria-label="Back" className="rounded-full bg-soft p-1.5 hover:bg-slate-200 dark:bg-slate-800">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <Avatar label={p.author.slice(2, 3).toUpperCase()} tone={toneFor(p.author)} />
          <span className="font-semibold text-slate-800 dark:text-slate-200">{p.space}</span>
          <Dot />
          <span>{p.age}</span>
        </div>
        <div className="mt-1 pl-9 text-xs text-slate-500">
          {p.author} <Badge className="!py-0 !text-[10px]">{p.role}</Badge>
        </div>
        <h1 className="mt-2 text-2xl font-bold leading-snug text-slate-900 dark:text-white">{p.title}</h1>
        {(p.sensitive || p.unsourced) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Flairs p={p} />
          </div>
        )}
        <p className="mt-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
          {p.body}
          {p.cites.map((c) => (
            <Cite key={c} id={c} />
          ))}
        </p>
        {p.unsourced && <p className="mt-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-200">This post makes a health claim without a source. Moderators added a label. See verified treatment results on the treatment pages.</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Vote n={p.upvotes} id={p.id} />
          <span className="action">
            <MessageSquare className="h-4 w-4" /> {p.comments + local.length}
          </span>
          {!p.unsourced && (
            <button onClick={() => support(p.id)} className={cx("action", supported && "!text-rose-600")}>
              <Heart className={cx("h-4 w-4", supported && "fill-current")} /> Support
            </button>
          )}
          <button onClick={() => toast("Link copied")} className="action">
            <Share2 className="h-4 w-4" /> Share
          </button>
        </div>
        <div className="mt-4">
          <Composer sensitive={p.sensitive} onSubmit={(s) => add(s)} />
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
          Sort by:
          <select value={sort} onChange={(e) => setSort(e.target.value as "best" | "new")} className="rounded-full border-0 bg-transparent font-semibold text-slate-700 dark:text-slate-300">
            <option value="best">Best</option>
            <option value="new">New</option>
          </select>
        </div>
        <div className="mt-3">
          {thread.map((c) => (
            <CommentNode key={c.id} c={c} depth={0} onReply={(parent, body) => add(body, parent)} sensitive={p.sensitive} localReplies={replies} />
          ))}
          {p.comments > (p.comments_list?.length ?? 0) && <p className="pl-8 text-xs text-slate-500">Showing a sample of {p.comments} comments in this demo.</p>}
        </div>
        <References />
      </Main>
    </CitationScope>
  );
}
