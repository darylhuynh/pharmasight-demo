import { useState, type FormEvent, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Compass, Database, Home, Languages, Lock, Moon, Search, Sun, TrendingUp, Type, User, Users } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs, type Vocabulary } from "../lib/prefs";
import { VOCAB_LABEL } from "../lib/vocab";
import { cx, Popover, Segmented } from "./ui";
import { DemoTour } from "./DemoTour";

export function Logo({ small }: { small?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2" aria-label="Pharmasight home">
      <img src="./favicon.svg" alt="" className={small ? "h-7 w-7" : "h-8 w-8"} />
      <span className={cx("font-bold tracking-tight text-slate-900 dark:text-white", small ? "text-base" : "text-lg")}>
        Pharma<span className="text-brand-600 dark:text-brand-400">sight</span>
      </span>
    </Link>
  );
}

export function SearchBox({ initial = "", big, autoFocus }: { initial?: string; big?: boolean; autoFocus?: boolean }) {
  const [q, setQ] = useState(initial);
  const nav = useNavigate();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`);
  };
  return (
    <form onSubmit={submit} className="relative w-full" role="search">
      <Search className={cx("pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400", big ? "left-5 h-5 w-5" : "left-3 h-4 w-4")} />
      <input
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => setQ(e.target.value)}
        placeholder={big ? "Search drugs, treatments, clinical trials, and results…" : "Search evidence…"}
        aria-label="Search"
        className={cx(
          "w-full rounded-full border border-slate-300 bg-white text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-brand-900/50",
          big ? "py-4 pl-14 pr-32 text-base md:text-lg" : "py-2 pl-9 pr-3 text-sm",
        )}
      />
      {big && (
        <button type="submit" className="btn-primary absolute right-2 top-1/2 -translate-y-1/2 !rounded-full !px-5">
          Search
        </button>
      )}
    </form>
  );
}

function Toggles() {
  const p = usePrefs();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Segmented label="View" value={p.view} onChange={(v) => p.set("view", v)} options={[{ id: "plain", label: "Plain" }, { id: "clinical", label: "Clinical" }]} />
      <Segmented<Vocabulary> label="Words" value={p.vocabulary} onChange={(v) => p.set("vocabulary", v)} options={(["consumer", "clinical", "research"] as Vocabulary[]).map((v) => ({ id: v, label: VOCAB_LABEL[v] }))} />
    </div>
  );
}

function UserMenu() {
  const { app } = useData();
  const p = usePrefs();
  const u = app.user;
  return (
    <Popover
      align="right"
      width="w-64"
      trigger={(_, toggle) => (
        <button onClick={toggle} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Account menu">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-ai-500 text-xs font-bold text-white">{u.initials}</span>
          <span className="hidden text-left leading-tight lg:block">
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">{u.display_name}</span>
            <span className="block text-[10px] text-slate-500">{u.role} · signed in</span>
          </span>
        </button>
      )}
    >
      <span className="block text-sm font-semibold">{u.display_name}</span>
      <span className="block text-xs text-slate-500">
        {u.role} ({u.role_status}) · member since {u.member_since}
      </span>
      <span className="mt-3 flex flex-col gap-1 text-sm">
        <Link className="rounded-lg px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" to="/patients/mom">
          Virtual patient: Mom
        </Link>
        <Link className="rounded-lg px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" to="/settings">
          Profile, privacy and rewards
        </Link>
        <button className="flex items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => p.set("dark", !p.dark)}>
          Dark mode {p.dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
        <button className="flex items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => p.set("largeText", !p.largeText)}>
          Large text <Type className="h-4 w-4" />
        </button>
      </span>
    </Popover>
  );
}

function LanguageMenu() {
  return (
    <Popover
      align="right"
      width="w-60"
      trigger={(_, toggle) => (
        <button onClick={toggle} className="btn-ghost !px-2 !py-1.5 text-xs" aria-label="Language">
          <Languages className="h-4 w-4" /> EN
        </button>
      )}
    >
      <span className="label block">Language</span>
      <span className="mt-2 flex flex-col gap-1 text-sm">
        <span className="rounded-lg bg-brand-50 px-2 py-1.5 font-medium text-brand-800 dark:bg-brand-900/40 dark:text-brand-200">English (launch)</span>
        {["日本語 Japanese", "简体中文 Simplified Chinese", "Español Spanish"].map((l) => (
          <span key={l} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-slate-400">
            {l} <span className="text-[10px]">Tier 1, P2</span>
          </span>
        ))}
      </span>
      <span className="mt-2 block text-[11px] text-slate-400">Translations are generated from verified English text with a medical glossary and human review of safety content (L10N-03).</span>
    </Popover>
  );
}

const NAV = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/patients/mom", label: "Mom", icon: Lock },
  { to: "/community", label: "Community", icon: Users },
  { to: "/data", label: "Data & sources", icon: Database },
  { to: "/about", label: "About the POC", icon: Compass },
];

export function Layout({ children }: { children: ReactNode }) {
  const loc = useLocation();
  const home = loc.pathname === "/";
  const q = new URLSearchParams(loc.search).get("q") ?? "";
  return (
    <div className="min-h-screen pb-16 md:pb-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-lg dark:border-slate-800 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-2.5">
          <Logo />
          <div className="hidden flex-1 md:block">{!home && <div className="max-w-xl"><SearchBox key={q} initial={q} /></div>}</div>
          <div className="ml-auto flex items-center gap-1">
            <LanguageMenu />
            <UserMenu />
          </div>
        </div>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pb-2">
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx("flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition", isActive ? "bg-brand-50 text-brand-800 dark:bg-brand-900/40 dark:text-brand-200" : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800")}>
                <n.icon className="h-3.5 w-3.5" />
                {n.label}
              </NavLink>
            ))}
          </nav>
          <Toggles />
        </div>
        {!home && (
          <div className="px-4 pb-2 md:hidden">
            <SearchBox key={q} initial={q} />
          </div>
        )}
      </header>
      <main id="main">{children}</main>
      <footer className="mt-16 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 text-xs text-slate-500 md:grid-cols-3">
          <div>
            <Logo small />
            <p className="mt-2 leading-relaxed">Proof of concept built from the Pharmasight design document (v0.5). Evidence comes only from reputable sources: FDA labels and approval letters, ClinicalTrials.gov, and PubMed.</p>
          </div>
          <div className="leading-relaxed">
            <p className="font-semibold text-slate-700 dark:text-slate-300">For information. Not a medical recommendation.</p>
            <p className="mt-1">Pharmasight compares published evidence and suggests questions for your care team. It does not tell anyone what to take. In an emergency, call 911.</p>
          </div>
          <div className="leading-relaxed">
            <p>Demo account: Irene Au (caregiver). The virtual patient "Mom" is shown from a static file for this demo; in the product, vault data is never served publicly (VLT-09).</p>
            <p className="mt-1">AI crawlers opted out via robots.txt, noai meta tags, and TDM reservation (SEC-01, SEC-02).</p>
          </div>
        </div>
      </footer>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden dark:border-slate-800 dark:bg-slate-950/95" aria-label="Mobile">
        {[
          { to: "/search", label: "Search", icon: Search },
          { to: "/", label: "Trending", icon: TrendingUp },
          { to: "/community", label: "Community", icon: Users },
          { to: "/patients/mom", label: "Patients", icon: Lock },
          { to: "/settings", label: "Profile", icon: User },
        ].map((n) => (
          <NavLink key={n.label} to={n.to} end className={({ isActive }) => cx("flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium", isActive ? "text-brand-700 dark:text-brand-300" : "text-slate-500")}>
            <n.icon className="h-5 w-5" />
            {n.label}
          </NavLink>
        ))}
      </nav>
      <DemoTour />
    </div>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-auto max-w-7xl px-4 py-6", className)}>{children}</div>;
}

export function Crumbs({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <span className="text-slate-300">›</span>}
          {it}
        </span>
      ))}
    </div>
  );
}
