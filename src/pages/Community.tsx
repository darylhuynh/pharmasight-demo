import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowBigDown, ArrowBigUp, ArrowLeft, Bookmark, BookmarkCheck, Heart, MessageSquare, Share2, ShieldAlert } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { useSaved } from "../lib/saved";
import { CitationScope } from "../lib/claims";
import type { Comment, Community, Post } from "../lib/types";
import { Main, SideCard } from "../components/Shell";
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

const daysAgo = (age: string) => {
  const n = parseInt(age, 10) || 1;
  if (/just now|hour/.test(age)) return 0;
  if (/week/.test(age)) return 7 * n;
  if (/month/.test(age)) return 30 * n;
  return /day/.test(age) ? n : 0;
};
type FeedSort = "hot" | "new" | "top";
const sortPosts = (posts: Post[], sort: FeedSort) =>
  [...posts].sort((a, b) => (sort === "new" ? daysAgo(a.age) - daysAgo(b.age) : sort === "top" ? b.upvotes - a.upvotes : b.upvotes / (daysAgo(b.age) + 2) - a.upvotes / (daysAgo(a.age) + 2)));

function JoinButton({ c }: { c: Community }) {
  const prefs = usePrefs();
  const toast = useToast();
  const joined = prefs.joinedCommunities.includes(c.id);
  return (
    <button
      onClick={() => {
        prefs.toggleCommunity(c.id);
        toast(joined ? `Left ${c.name}` : `Joined ${c.name}`);
      }}
      className={joined ? "btn-outline !py-1 text-xs" : "btn-primary !py-1 text-xs"}
      aria-pressed={joined}
    >
      {joined ? "Leave" : "Join"}
    </button>
  );
}

function CommunityTag({ c }: { c: Community }) {
  return (
    <Link to={`/community?c=${c.id}`} className="flex items-center gap-1.5 font-semibold text-slate-800 hover:underline dark:text-slate-200">
      <Avatar label={c.name.slice(0, 1)} tone={c.color} />
      {c.name}
    </Link>
  );
}

function Directory() {
  const { app } = useData();
  const prefs = usePrefs();
  const sorted = [...app.communities].sort((a, b) => {
    const ja = prefs.joinedCommunities.includes(a.id) ? 0 : 1;
    const jb = prefs.joinedCommunities.includes(b.id) ? 0 : 1;
    return ja - jb || (ja === 0 ? a.name.localeCompare(b.name) : b.members - a.members);
  });
  return (
    <div>
      <p className="px-3 pb-2 text-sm text-slate-600 dark:text-slate-400">Join communities to share experiences and see their posts in your feed. You can leave any time.</p>
      <ul className="divide-y divide-line dark:divide-slate-800">
        {sorted.map((c) => {
          const posts = app.community.filter((p) => p.community === c.id).length;
          const joined = prefs.joinedCommunities.includes(c.id);
          return (
            <li key={c.id} className="flex items-start gap-3 px-3 py-3">
              <span className="pt-0.5">
                <Avatar label={c.name.slice(0, 1)} tone={c.color} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{c.name}</span>
                  {joined && <Badge tone="emerald">Joined</Badge>}
                  {c.sensitive && <Badge tone="violet">Supportive space</Badge>}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400">{c.about}</p>
                <p className="text-xs text-slate-500">
                  {c.members.toLocaleString("en-US")} members · {posts} {posts === 1 ? "post" : "posts"}
                </p>
              </div>
              <JoinButton c={c} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function CommunityPage() {
  const { app } = useData();
  const prefs = usePrefs();
  const support = useSupport();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [sort, setSort] = useState<FeedSort>("hot");
  const joined = app.communities.filter((c) => prefs.joinedCommunities.includes(c.id));
  const view = params.get("view") ?? (joined.length ? "feed" : "browse");
  const only = params.get("c");
  const byId = Object.fromEntries(app.communities.map((c) => [c.id, c]));
  const inFeed = only ? [only] : joined.map((c) => c.id);
  const posts = sortPosts(app.community.filter((p) => inFeed.includes(p.community)), sort);
  const discover = app.communities.filter((c) => !prefs.joinedCommunities.includes(c.id)).sort((a, b) => b.members - a.members).slice(0, 3);
  const setView = (v: string) => setParams(v === "feed" ? {} : { view: v });
  return (
    <CitationScope>
      <Main
        right={
          <>
            <SideCard title="Your communities">
              {joined.length ? (
                <ul className="space-y-2">
                  {joined.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2">
                      <CommunityTag c={c} />
                      <JoinButton c={c} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">You haven't joined any communities yet.</p>
              )}
            </SideCard>
            {discover.length > 0 && (
              <SideCard title="Discover">
                <ul className="space-y-2">
                  {discover.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2">
                      <CommunityTag c={c} />
                      <JoinButton c={c} />
                    </li>
                  ))}
                </ul>
                <button onClick={() => setView("browse")} className="mt-2 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  See all communities
                </button>
              </SideCard>
            )}
            <SideCard title="Community guidelines">
              <ul className="space-y-1.5 text-xs">
                <li>Posts share experience, not medical advice.</li>
                <li>Facts should link to a source; links to verified evidence show as [1].</li>
                <li>Unsourced health claims are labeled.</li>
              </ul>
              <p className="mt-2 text-[11px] text-slate-500">Communities, posts, and comments in this demo are fictional.</p>
            </SideCard>
          </>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2">
          <div className="flex gap-1">
            {joined.length > 0 && (
              <button onClick={() => setView("feed")} className={view === "feed" ? "action !bg-slate-200 dark:!bg-slate-700" : "btn-ghost !px-3 !py-1.5 !text-xs"}>
                Your feed
              </button>
            )}
            <button onClick={() => setView("browse")} className={view === "browse" ? "action !bg-slate-200 dark:!bg-slate-700" : "btn-ghost !px-3 !py-1.5 !text-xs"}>
              Browse communities ({app.communities.length})
            </button>
          </div>
          {view === "feed" && (
            <div className="flex items-center gap-2">
              <button onClick={() => toast("Posting opens after the beta")} className="btn-primary !py-1 text-xs">
                Create post
              </button>
              <select value={sort} onChange={(e) => setSort(e.target.value as FeedSort)} aria-label="Sort posts" className="rounded-full border border-line bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900">
                <option value="hot">Hot</option>
                <option value="new">New</option>
                <option value="top">Top</option>
              </select>
            </div>
          )}
        </div>
        {view === "browse" ? (
          <Directory />
        ) : (
          <>
            {joined.length > 1 && (
              <div className="flex flex-wrap gap-1.5 px-3 pb-2">
                <button onClick={() => setParams({})} className={cx("chip", !only ? "border-slate-900 bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "border-line bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300")}>
                  All joined
                </button>
                {joined.map((c) => (
                  <button key={c.id} onClick={() => setParams({ c: c.id })} className={cx("chip", only === c.id ? "border-slate-900 bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "border-line bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300")}>
                    {c.name}
                  </button>
                ))}
              </div>
            )}
            {only && !prefs.joinedCommunities.includes(only) && byId[only] && (
              <div className="mx-3 mb-2 flex items-center justify-between gap-2 rounded-xl bg-soft p-3 text-sm dark:bg-slate-900">
                <span>
                  You're viewing <strong>{byId[only].name}</strong>. Join to see it in your feed.
                </span>
                <JoinButton c={byId[only]} />
              </div>
            )}
            {posts.map((p) => {
              const supported = (prefs.sentRewards[p.id] ?? []).includes("heart");
              const c = byId[p.community];
              return (
                <PostCard
                  key={p.id}
                  avatar={null}
                  meta={
                    <>
                      {c && <CommunityTag c={c} />}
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
                    {p.cites.map((cid) => (
                      <Cite key={cid} id={cid} />
                    ))}
                  </p>
                </PostCard>
              );
            })}
            {!posts.length && <p className="px-3 py-8 text-center text-sm text-slate-500">No posts yet in the communities you joined.</p>}
            <References />
          </>
        )}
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
  const savedItems = useSaved();
  const { local, add } = useLocalComments(id);
  const [sort, setSort] = useState<"best" | "new">("best");
  const p = app.community.find((x) => x.id === id);
  if (!p) return <NotFound />;
  const community = app.communities.find((c) => c.id === p.community);
  const top = local.filter((c) => !c.role.startsWith("reply:"));
  const replies = local.filter((c) => c.role.startsWith("reply:"));
  const seeded = [...(p.comments_list ?? [])].sort((a, b) => (sort === "best" ? b.upvotes - a.upvotes : 0));
  const thread = [...top, ...seeded];
  const supported = (prefs.sentRewards[p.id] ?? []).includes("heart");
  const saved = savedItems.isSaved(p.id);
  return (
    <CitationScope>
      <Main
        right={
          <>
            {community && (
              <SideCard title={community.name} action={<JoinButton c={community} />}>
                <p className="text-xs">{community.about}</p>
                <p className="mt-1 text-xs text-slate-500">{community.members.toLocaleString("en-US")} members</p>
                <Link to={`/community?c=${community.id}`} className="btn-outline mt-3 w-full">
                  More from this community
                </Link>
              </SideCard>
            )}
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
          {community ? <CommunityTag c={community} /> : <span className="font-semibold text-slate-800 dark:text-slate-200">{p.space}</span>}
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
          <button onClick={() => { savedItems.toggle(p.id); toast(saved ? "Removed" : "Saved"); }} className={cx("action", saved && "!bg-slate-200 dark:!bg-slate-700")}>
            {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />} {saved ? "Saved" : "Save"}
          </button>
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
