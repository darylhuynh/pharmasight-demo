import { useEffect, useId, useRef, useState, type ComponentType, type FocusEvent, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Bookmark, ChevronDown, Database, Home, Lock, Menu, Moon, Search, Settings, ShieldCheck, Sun, Type, Users, X } from "lucide-react";
import { useData } from "../lib/data";
import { savedSearchHref, usePrefs } from "../lib/prefs";
import { useSaved } from "../lib/saved";
import { cx, Popover, SAVED_KIND, savedKindOf, type SavedKind } from "./ui";
import { DemoTour } from "./DemoTour";

export const SHOW_ADMIN = import.meta.env.VITE_SHOW_ADMIN === "true";

export function Logo() {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="Pharmasight home">
      <img src="./favicon.svg" alt="" className="h-8 w-8" />
      <span className="hidden text-lg font-bold tracking-tight text-slate-900 sm:inline dark:text-white">
        pharma<span className="text-brand-600 dark:text-brand-400">sight</span>
      </span>
    </Link>
  );
}

export function SearchBox({ initial = "" }: { initial?: string }) {
  const [q, setQ] = useState(initial);
  const nav = useNavigate();
  useEffect(() => setQ(initial), [initial]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`);
  };
  return (
    <form onSubmit={submit} role="search" className="relative w-full">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search treatments, trials, and results"
        aria-label="Search"
        className="w-full rounded-full bg-[#eaedef] py-2 pl-10 pr-4 text-sm text-slate-900 outline-none ring-brand-500 placeholder:text-slate-500 hover:bg-[#e2e7e9] focus:bg-white focus:ring-2 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400 dark:hover:bg-slate-700 dark:focus:bg-slate-900"
      />
    </form>
  );
}

function UserMenu() {
  const { app } = useData();
  const p = usePrefs();
  return (
    <Popover
      align="right"
      width="w-56"
      trigger={(_, toggle) => (
        <button onClick={toggle} aria-label="Account menu" className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-ai-500 text-xs font-bold text-white">
          {app.user.initials}
        </button>
      )}
    >
      <span className="block font-semibold">{app.user.display_name}</span>
      <span className="block text-xs text-slate-500">{app.user.role}</span>
      <span className="mt-2 flex flex-col text-sm">
        <Link to="/patients" className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">
          <Lock className="h-4 w-4" /> My patients
        </Link>
        <Link to="/settings" className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">
          <Settings className="h-4 w-4" /> Settings
        </Link>
        <button onClick={() => p.set("dark", !p.dark)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
          {p.dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />} {p.dark ? "Light mode" : "Dark mode"}
        </button>
        <button onClick={() => p.set("largeText", !p.largeText)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
          <Type className="h-4 w-4" /> {p.largeText ? "Normal text" : "Larger text"}
        </button>
      </span>
    </Popover>
  );
}

function NavItem({ to, icon: Icon, children, end }: { to: string; icon: typeof Home; children: ReactNode; end?: boolean }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => cx("flex items-center gap-3 rounded-lg px-4 py-2 text-sm transition", isActive ? "bg-[#eaedef] font-medium text-slate-900 dark:bg-slate-800 dark:text-white" : "text-slate-900 hover:bg-soft dark:text-slate-200 dark:hover:bg-slate-900")}>
      <Icon className="h-5 w-5 shrink-0 stroke-[1.6]" />
      <span className="truncate">{children}</span>
    </NavLink>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="border-t border-line py-2 dark:border-slate-800">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {title}
        <ChevronDown className={cx("h-4 w-4 transition", !open && "-rotate-90")} />
      </button>
      {open && <div>{children}</div>}
    </div>
  );
}

// Saved before comparisons took any two treatments.
const COMPARE_ALK_ID = "compare-alk-inhibitors";

// Things the user saved with a Save button, resolved to a label and a link.
function useSavedItems(): { id: string; kind: SavedKind; label: string; to?: string; href?: string }[] {
  const { drugs, trials, index, feed, compare } = useData();
  const { ids } = useSaved();
  return ids.flatMap((id) => {
    if (id === COMPARE_ALK_ID) return [{ id, kind: "comparison", label: "Alectinib vs. Lorlatinib", to: "/compare?drugs=alectinib,lorlatinib" }];
    if (id.startsWith("compare:")) {
      const keys = id.slice(8).split(",");
      return [{ id, kind: "comparison", label: keys.map((k) => compare.drugs[k]?.name ?? k).join(" vs. "), to: `/compare?drugs=${keys.join(",")}` }];
    }
    const d = drugs[id];
    if (d) return [{ id, kind: savedKindOf(index.find((x) => x.drug === id && x.type !== "trial")?.type ?? "treatment"), label: d.brand ? `${d.name} (${d.brand})` : d.name, to: d.option ? `/option/${id}` : `/drug/${id}` }];
    const t = trials[id];
    if (t) return [{ id, kind: "trial", label: t.acronym ?? t.plain_title, to: `/trial/${id}` }];
    const doc = index.find((x) => x.id === id);
    if (doc) return [{ id, kind: savedKindOf(doc.type), label: doc.title, ...(doc.external ? { href: doc.href } : { to: doc.href }) }];
    const f = feed.items.find((x) => x.id === id);
    if (f) return [{ id, kind: savedKindOf(f.kind), label: f.title, href: f.url }];
    return [];
  });
}

// A menu link with an "x" that removes it. The x shows on hover or focus with a mouse, and always on touch layouts. Labels
// wrap to two lines; a label still cut off shows in full, with what the item is, on hover or keyboard focus.
function RemovableRow({ icon: Icon, label, title, to, href, removeLabel, onRemove, full }: { icon: ComponentType<{ className?: string }>; label: string; title?: string; to?: string; href?: string; removeLabel: string; onRemove: () => void; full?: boolean }) {
  const text = useRef<HTMLSpanElement>(null);
  const tipId = useId();
  const [tip, setTip] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener("scroll", hide, true);
    return () => window.removeEventListener("scroll", hide, true);
  }, [tip]);
  const show = (e: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
    const el = text.current;
    if (!el || el.scrollHeight <= el.clientHeight + 1) return;
    const r = e.currentTarget.getBoundingClientRect();
    const roomRight = r.right + 8 + TIP_WIDTH <= window.innerWidth;
    setTip(roomRight ? { top: r.top, left: r.right + 8 } : { top: r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - TIP_WIDTH - 8)) });
  };
  const hide = () => setTip(null);
  const cls = "flex min-w-0 flex-1 items-start gap-3 py-2 pl-4 text-sm text-slate-900 dark:text-slate-200";
  const body = (
    <>
      <Icon className="h-5 w-5 shrink-0 stroke-[1.6]" />
      <span ref={text} className={cx("break-words", !full && "line-clamp-2")}>
        {label}
      </span>
    </>
  );
  const events = { onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide, "aria-describedby": tip ? tipId : undefined, "data-kind": title };
  return (
    <div className="group flex items-center rounded-lg pr-1.5 hover:bg-soft dark:hover:bg-slate-900">
      {to ? (
        <Link to={to} className={cls} {...events}>
          {body}
        </Link>
      ) : (
        <a href={href} target="_blank" rel="noreferrer" className={cls} {...events}>
          {body}
        </a>
      )}
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onRemove();
        }}
        aria-label={removeLabel}
        title={removeLabel}
        className="ml-1 shrink-0 rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      {tip &&
        createPortal(
          <div role="tooltip" id={tipId} style={{ top: tip.top, left: tip.left, width: TIP_WIDTH }} className="pointer-events-none fixed z-50 rounded-lg bg-slate-900 px-3 py-2 text-sm text-white shadow-pop dark:bg-slate-700">
            {label}
            {title && <span className="mt-0.5 block text-xs text-slate-300">{title}</span>}
          </div>,
          document.body,
        )}
    </div>
  );
}

const TIP_WIDTH = 288;

// The saved searches and items, as removable rows; shared by the left menu and the Saved page, which shows labels in full.
export function SavedRows({ full }: { full?: boolean }) {
  const prefs = usePrefs();
  const saved = useSavedItems();
  const { toggle } = useSaved();
  return (
    <>
      {prefs.savedSearches.map((s) => (
        <RemovableRow key={s.id} icon={SAVED_KIND.search.icon} label={s.label} title={SAVED_KIND.search.label} to={savedSearchHref(s)} removeLabel={`Remove saved search ${s.label}`} onRemove={() => prefs.removeSavedSearch(s.id)} full={full} />
      ))}
      {!prefs.savedSearches.length && !saved.length && <p className="px-4 py-1 text-xs text-slate-500">Nothing saved yet. Use Save on a search or a page to keep it here.</p>}
      {saved.map((s) => (
        <RemovableRow key={s.id} icon={SAVED_KIND[s.kind].icon} label={s.label} title={SAVED_KIND[s.kind].label} to={s.to} href={s.href} removeLabel={`Remove saved item ${s.label}`} onRemove={() => toggle(s.id)} full={full} />
      ))}
    </>
  );
}

export function RecentRows({ limit, full }: { limit?: number; full?: boolean }) {
  const prefs = usePrefs();
  return (
    <>
      {prefs.history.slice(0, limit).map((h) => (
        <RemovableRow key={h.at} icon={Search} label={h.q} title="Recent search" to={`/search?q=${encodeURIComponent(h.q)}`} removeLabel={`Remove recent search ${h.q}`} onRemove={() => prefs.removeHistory(h.at)} full={full} />
      ))}
    </>
  );
}

function LeftNav({ onNavigate }: { onNavigate?: () => void }) {
  const prefs = usePrefs();
  return (
    <nav aria-label="Main" className="flex h-full flex-col overflow-y-auto px-3 py-3 scrollbar-thin" onClick={onNavigate}>
      <div className="pb-2">
        <NavItem to="/" icon={Home} end>
          Home
        </NavItem>
        <NavItem to="/patients" icon={Lock}>
          My patients
        </NavItem>
        <NavItem to="/community" icon={Users}>
          Community
        </NavItem>
        <NavItem to="/how-we-check" icon={ShieldCheck}>
          How we check facts
        </NavItem>
      </div>
      <Section title="Saved">
        <SavedRows />
      </Section>
      {prefs.history.length > 0 && (
        <Section title="Recent">
          <RecentRows limit={5} />
        </Section>
      )}
      {SHOW_ADMIN && (
        <Section title="Internal">
          <NavItem to="/admin/data" icon={Database}>
            Data and sources (admin)
          </NavItem>
        </Section>
      )}
      <div className="mt-auto border-t border-line px-4 pt-3 text-xs text-slate-500 dark:border-slate-800">
        For information only. Not a medical recommendation. In an emergency, call 911.
      </div>
    </nav>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const loc = useLocation();
  const [drawer, setDrawer] = useState(false);
  const q = new URLSearchParams(loc.search).get("q") ?? "";
  useEffect(() => setDrawer(false), [loc.pathname, loc.search]);
  return (
    <div className="min-h-screen pb-14 lg:pb-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 dark:focus:bg-slate-900">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-white px-4 dark:border-slate-800 dark:bg-[#0b1416]">
        <button onClick={() => setDrawer(true)} className="btn-ghost !p-2 lg:hidden" aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <Logo />
        <div className="mx-auto w-full max-w-xl">
          <SearchBox initial={q} />
        </div>
        <UserMenu />
      </header>
      <div className="flex">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-64 shrink-0 border-r border-line lg:block dark:border-slate-800">
          <LeftNav />
        </aside>
        <main id="main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/30" onClick={() => setDrawer(false)} />
          <div className="animate-in absolute inset-y-0 left-0 w-72 bg-white shadow-pop dark:bg-[#0b1416]">
            <div className="flex h-14 items-center justify-between border-b border-line px-4 dark:border-slate-800">
              <Logo />
              <button onClick={() => setDrawer(false)} className="btn-ghost !p-2" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="h-[calc(100%-3.5rem)]">
              <LeftNav onNavigate={() => setDrawer(false)} />
            </div>
          </div>
        </div>
      )}
      <nav aria-label="Mobile" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white lg:hidden dark:border-slate-800 dark:bg-[#0b1416]">
        {[
          { to: "/", label: "Home", icon: Home },
          { to: "/saved", label: "Saved", icon: Bookmark },
          { to: "/patients", label: "Patients", icon: Lock },
          { to: "/community", label: "Community", icon: Users },
          { to: "/settings", label: "Settings", icon: Settings },
        ].map((n) => (
          <NavLink key={n.label} to={n.to} end={n.to === "/"} className={({ isActive }) => cx("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", isActive ? "text-brand-700 dark:text-brand-300" : "text-slate-500")}>
            <n.icon className="h-5 w-5" />
            {n.label}
          </NavLink>
        ))}
      </nav>
      <DemoTour />
    </div>
  );
}

// Center feed plus an optional right sidebar, like a subreddit page.
export function Main({ children, right, header, narrow }: { children: ReactNode; right?: ReactNode; header?: ReactNode; narrow?: boolean }) {
  return (
    <div>
      {header}
      <div className={cx("mx-auto flex gap-6 px-4 pt-5 pb-10", narrow ? "max-w-3xl" : "max-w-[1120px]")}>
        <div className="min-w-0 flex-1">{children}</div>
        {right && <aside className="hidden w-80 shrink-0 space-y-4 xl:block">{right}</aside>}
      </div>
    </div>
  );
}

// Community-style banner header used on treatment, trial, and patient pages.
export function Banner({ title, subtitle, icon, actions, tone = "brand", children }: { title: ReactNode; subtitle?: ReactNode; icon: ReactNode; actions?: ReactNode; tone?: "brand" | "dark" | "rose" | "indigo"; children?: ReactNode }) {
  const bg = { brand: "from-brand-600 to-brand-400", dark: "from-slate-800 to-slate-600", rose: "from-rose-600 to-rose-400", indigo: "from-indigo-600 to-indigo-400" }[tone];
  return (
    <div className="mx-auto max-w-[1120px] px-4 pt-4">
      <div className={cx("h-24 rounded-xl bg-gradient-to-r sm:h-28", bg)} />
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-2 sm:px-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="-mt-10 flex h-[88px] w-[88px] shrink-0 items-center justify-center rounded-full border-4 border-white bg-white text-brand-700 shadow-sm dark:border-[#0b1416] dark:bg-slate-900">{icon}</div>
          <div className="min-w-0 pt-3">
            <h1 className="text-2xl font-bold leading-8 text-slate-900 sm:text-[28px] dark:text-white">{title}</h1>
            {subtitle && <div className="mt-0.5 text-sm text-slate-500">{subtitle}</div>}
          </div>
        </div>
        {actions && <div className="flex gap-2 pt-4">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function TabBar<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="mt-3 flex gap-1 overflow-x-auto border-b border-line px-2 scrollbar-thin dark:border-slate-800">
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)} className={cx("relative whitespace-nowrap px-3 py-2.5 text-sm font-medium", value === t.id ? "text-slate-900 dark:text-white" : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200")}>
          {t.label}
          {value === t.id && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand-600" />}
        </button>
      ))}
    </div>
  );
}

export function SideCard({ title, children, action }: { title: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="side-card">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h2>
        {action}
      </div>
      <div className="text-sm text-slate-700 dark:text-slate-300">{children}</div>
    </section>
  );
}
