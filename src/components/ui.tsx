import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, CircleCheck, CircleHelp, FlaskConical, GitCompare, HeartHandshake, Info, Landmark, MessageSquare, Pill, SearchCheck, Target, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(" ");
}

type Tone = "slate" | "brand" | "ai" | "amber" | "rose" | "emerald" | "sky" | "violet";
const FLAIR: Record<Tone, string> = {
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  brand: "bg-brand-50 text-brand-800 dark:bg-brand-900/50 dark:text-brand-200",
  ai: "bg-ai-50 text-ai-700 dark:bg-ai-700/30 dark:text-ai-100",
  amber: "bg-amber-50 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  rose: "bg-rose-50 text-rose-700 dark:bg-rose-900/40 dark:text-rose-200",
  emerald: "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  sky: "bg-sky-50 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200",
  violet: "bg-violet-50 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200",
};

export function Badge({ tone = "slate", children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cx("flair", FLAIR[tone], className)}>
      {children}
    </span>
  );
}

export const TYPE_INFO: Record<string, { label: string; tone: Tone }> = {
  treatment: { label: "Treatment", tone: "brand" },
  "fda-approved": { label: "FDA-approved treatment", tone: "brand" },
  trial: { label: "Clinical trial", tone: "sky" },
  publication: { label: "Publication", tone: "violet" },
  regulatory: { label: "FDA update", tone: "amber" },
  community: { label: "Community", tone: "rose" },
  "supportive-care": { label: "Supportive care", tone: "emerald" },
  "local-treatment": { label: "Local treatment", tone: "brand" },
};

export type SavedKind = "search" | "treatment" | "supportive-care" | "local-treatment" | "trial" | "publication" | "regulatory" | "community" | "comparison";

// What a saved item is, shown by its icon in the Saved list.
export const SAVED_KIND: Record<SavedKind, { label: string; icon: LucideIcon }> = {
  search: { label: "Saved search", icon: SearchCheck },
  treatment: { label: "Saved treatment", icon: Pill },
  "supportive-care": { label: "Saved supportive care", icon: HeartHandshake },
  "local-treatment": { label: "Saved local treatment", icon: Target },
  trial: { label: "Saved clinical trial", icon: FlaskConical },
  publication: { label: "Saved publication", icon: BookOpen },
  regulatory: { label: "Saved FDA update", icon: Landmark },
  community: { label: "Saved community post", icon: MessageSquare },
  comparison: { label: "Saved comparison", icon: GitCompare },
};

const KIND_OF_TYPE: Record<string, SavedKind> = {
  treatment: "treatment", "fda-approved": "treatment", "supportive-care": "supportive-care", "local-treatment": "local-treatment",
  trial: "trial", trial_update: "trial", publication: "publication", regulatory: "regulatory", approval: "regulatory",
  label_update: "regulatory", community: "community",
};

// A search result type or feed item kind as a saved item kind; unknown types read as publications, the plainest icon.
export function savedKindOf(type: string): SavedKind {
  return KIND_OF_TYPE[type] ?? "publication";
}

export const RELEVANCE_HELP = "How closely this result matches what you searched for. It does not tell you how well a treatment works.";

// Shown to users as "Relevance to your search" (design GAP-51); never placed next to efficacy numbers.
export function MatchPill({ pct, capped }: { pct: number; capped?: boolean }) {
  const tone = capped ? "bg-rose-50 text-rose-700 dark:bg-rose-900/40 dark:text-rose-200" : pct >= 85 ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200" : pct >= 60 ? "bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200" : "bg-slate-100 text-slate-600 dark:bg-slate-800";
  return <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums", tone)} title={RELEVANCE_HELP}>Relevance {pct}%</span>;
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="inline-flex items-center gap-2">
      {label && <span className="text-xs text-slate-500">{label}</span>}
      <div className="inline-flex rounded-full bg-soft p-0.5 dark:bg-slate-800">
        {options.map((o) => (
          <button key={o.id} onClick={() => onChange(o.id)} aria-pressed={value === o.id} className={cx("rounded-full px-3 py-1 text-xs font-semibold transition", value === o.id ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white" : "text-slate-500 hover:text-slate-800 dark:text-slate-400")}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function useClickOutside<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", k);
    return () => {
      document.removeEventListener("mousedown", h);
      document.removeEventListener("keydown", k);
    };
  }, [open, onClose]);
  return ref;
}

export function Popover({ trigger, children, align = "left", width = "w-72" }: { trigger: (open: boolean, toggle: () => void) => ReactNode; children: ReactNode; align?: "left" | "right"; width?: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useClickOutside<HTMLSpanElement>(open, close);
  return (
    <span ref={ref} className="relative inline-block">
      {trigger(open, () => setOpen((o) => !o))}
      {open && (
        <span className={cx("animate-in absolute z-40 mt-2 block rounded-xl border border-line bg-white p-3 text-left text-sm font-normal normal-case tracking-normal text-slate-700 shadow-pop dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", width, align === "right" ? "right-0" : "left-0")}>
          {children}
        </span>
      )}
    </span>
  );
}

// Learning aids: tap-for-definition on clinical and statistical terms.
export function Aid({ id, children }: { id: string; children?: ReactNode }) {
  const { learningAids } = usePrefs();
  const { app } = useData();
  const aid = app.learning_aids[id];
  if (!aid || !learningAids) return <>{children}</>;
  return (
    <span className="inline-flex items-center gap-1">
      {children}
      <Popover
        trigger={(_, toggle) => (
          <button onClick={toggle} aria-label={`What is ${aid.term}?`} className="inline-flex text-slate-400 hover:text-brand-600">
            <CircleHelp className="h-3.5 w-3.5" />
          </button>
        )}
      >
        <span className="block font-semibold text-slate-900 dark:text-white">{aid.term}</span>
        <span className="mt-1 block text-sm leading-relaxed">{aid.text}</span>
      </Popover>
    </span>
  );
}

export function Disclaimer() {
  return (
    <p className="flex items-start gap-1.5 text-xs text-slate-500">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      For information only. Not a medical recommendation. Discuss options with your care team.
    </p>
  );
}

export function Notice({ tone = "amber", title, children, icon }: { tone?: "amber" | "rose" | "sky" | "emerald" | "ai"; title?: ReactNode; children: ReactNode; icon?: ReactNode }) {
  const t: Record<string, string> = {
    amber: "bg-amber-50 text-amber-900 dark:bg-amber-900/20 dark:text-amber-100",
    rose: "bg-rose-50 text-rose-900 dark:bg-rose-900/20 dark:text-rose-100",
    sky: "bg-sky-50 text-sky-900 dark:bg-sky-900/20 dark:text-sky-100",
    emerald: "bg-emerald-50 text-emerald-900 dark:bg-emerald-900/20 dark:text-emerald-100",
    ai: "bg-ai-50 text-ai-700 dark:bg-ai-700/15 dark:text-ai-100",
  };
  return (
    <div className={cx("flex gap-2 rounded-xl p-3 text-sm", t[tone])}>
      <span className="mt-0.5 shrink-0">{icon ?? <TriangleAlert className="h-4 w-4" />}</span>
      <div className="leading-relaxed">
        {title && <span className="font-semibold">{title} </span>}
        {children}
      </div>
    </div>
  );
}

const ToastContext = createContext<(msg: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string }[]>([]);
  const push = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, msg }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 2800);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-20 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2 lg:bottom-6">
        {items.map((t) => (
          <div key={t.id} className="animate-in pointer-events-auto flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-pop dark:bg-white dark:text-slate-900">
            <CircleCheck className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
            {t.msg}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);

export function Drawer({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <aside role="dialog" aria-modal="true" className="animate-in relative flex h-full w-full max-w-md flex-col bg-white shadow-pop dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3 dark:border-slate-800">
          <div className="min-w-0 flex-1">{title}</div>
          <button onClick={onClose} className="btn-ghost !p-1.5" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </aside>
    </div>
  );
}

export function Stat({ label, value, sub, tone = "slate" }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "slate" | "emerald" | "amber" | "rose" | "brand" }) {
  const c: Record<string, string> = { slate: "text-slate-900 dark:text-white", emerald: "text-emerald-600", amber: "text-amber-600", rose: "text-rose-600", brand: "text-brand-700 dark:text-brand-300" };
  return (
    <div className="card p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={cx("mt-0.5 text-xl font-bold", c[tone])}>{value}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function SectionTitle({ children, sub, right }: { children: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">{children}</h2>
        {sub && <p className="text-xs text-slate-500">{sub}</p>}
      </div>
      {right}
    </div>
  );
}
