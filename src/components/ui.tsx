import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CircleCheck, CircleHelp, Info, TriangleAlert, X } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(" ");
}

type Tone = "slate" | "brand" | "ai" | "amber" | "rose" | "emerald" | "sky" | "violet";
const TONES: Record<Tone, string> = {
  slate: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  brand: "border-brand-200 bg-brand-50 text-brand-800 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-200",
  ai: "border-ai-100 bg-ai-50 text-ai-700 dark:border-ai-700/50 dark:bg-ai-700/20 dark:text-ai-100",
  amber: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-900/30 dark:text-amber-200",
  rose: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-200",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200",
  sky: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-900/30 dark:text-sky-200",
  violet: "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-900/30 dark:text-violet-200",
};

export function Badge({ tone = "slate", children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cx("chip", TONES[tone], className)}>
      {children}
    </span>
  );
}

export function TypeLabel({ type }: { type: string }) {
  const map: Record<string, [string, Tone]> = {
    treatment: ["Treatment", "brand"],
    trial: ["Clinical trial", "sky"],
    publication: ["Publication", "violet"],
    regulatory: ["Regulatory update", "amber"],
    community: ["Community", "rose"],
    "supportive-care": ["Supportive care", "emerald"],
    "local-treatment": ["Local treatment", "brand"],
  };
  const [label, tone] = map[type] ?? [type, "slate"];
  return (
    <Badge tone={tone} className="!rounded-md !px-1.5 !py-0.5 !text-[10px] uppercase tracking-wide">
      {label}
    </Badge>
  );
}

export function MatchBadge({ pct, capped, size = "md" }: { pct: number; capped?: boolean; size?: "sm" | "md" | "lg" }) {
  const tone = capped ? "from-rose-500 to-rose-600" : pct >= 85 ? "from-emerald-500 to-emerald-600" : pct >= 60 ? "from-brand-500 to-brand-600" : "from-slate-400 to-slate-500";
  const dims = size === "lg" ? "h-16 w-16 text-xl" : size === "sm" ? "h-10 w-10 text-xs" : "h-12 w-12 text-sm";
  return (
    <div className={cx("relative flex shrink-0 flex-col items-center justify-center rounded-2xl bg-gradient-to-br font-bold text-white shadow-sm", tone, dims)} title={capped ? "Capped at 40%: content excludes a stated facet" : "Match % (weighted facet match)"}>
      <span>{pct}%</span>
      <span className="text-[8px] font-medium uppercase tracking-wider opacity-90">match</span>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cx("flex gap-1 overflow-x-auto scrollbar-thin border-b border-slate-200 dark:border-slate-800", className)}>
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            "relative whitespace-nowrap px-3 py-2.5 text-sm font-medium transition",
            value === t.id ? "text-brand-700 dark:text-brand-300" : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
          )}
        >
          {t.label}
          {value === t.id && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand-600" />}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="inline-flex items-center gap-1.5">
      {label && <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</span>}
      <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => onChange(o.id)}
            aria-pressed={value === o.id}
            className={cx(
              "rounded-md px-2 py-1 text-[11px] font-semibold transition",
              value === o.id ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white" : "text-slate-500 hover:text-slate-800 dark:text-slate-400",
            )}
          >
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
        <span className={cx("animate-in absolute z-40 mt-2 block rounded-xl border border-slate-200 bg-white p-3 text-left text-sm font-normal normal-case tracking-normal text-slate-700 shadow-pop dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", width, align === "right" ? "right-0" : "left-0")}>
          {children}
        </span>
      )}
    </span>
  );
}

// Learning aids (STU-03): tap-for-definition on clinical and statistical terms.
export function Aid({ id, children }: { id: string; children?: ReactNode }) {
  const { learningAids } = usePrefs();
  const { app } = useData();
  const aid = app.learning_aids[id];
  if (!aid || !learningAids) return <>{children}</>;
  return (
    <span className="inline-flex items-center gap-0.5">
      {children}
      <Popover
        trigger={(_, toggle) => (
          <button onClick={toggle} aria-label={`What is ${aid.term}?`} className="inline-flex text-ai-500 hover:text-ai-700 dark:text-ai-100">
            <CircleHelp className="h-3.5 w-3.5" />
          </button>
        )}
      >
        <span className="label mb-1 block !text-ai-600">Learning aid</span>
        <span className="block font-semibold text-slate-900 dark:text-white">{aid.term}</span>
        <span className="mt-1 block text-[13px] leading-relaxed">{aid.text}</span>
        <span className="mt-2 block text-[11px] text-slate-400">Written and reviewed by medical reviewers (POC: draft text).</span>
      </Popover>
    </span>
  );
}

export function Disclaimer({ compact }: { compact?: boolean }) {
  return (
    <div className={cx("flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400", compact ? "p-2 text-[11px]" : "p-3 text-xs")}>
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>
        <strong className="font-semibold text-slate-700 dark:text-slate-300">For information. Not a medical recommendation.</strong> Discuss options with your care team. If this is an emergency, call 911.
      </span>
    </div>
  );
}

export function Notice({ tone = "amber", title, children, icon }: { tone?: "amber" | "rose" | "sky" | "emerald" | "ai"; title?: ReactNode; children: ReactNode; icon?: ReactNode }) {
  const t: Record<string, string> = {
    amber: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-700/50 dark:bg-amber-900/20 dark:text-amber-100",
    rose: "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-100",
    sky: "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-900/20 dark:text-sky-100",
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-100",
    ai: "border-ai-100 bg-ai-50 text-ai-700 dark:border-ai-700/40 dark:bg-ai-700/15 dark:text-ai-100",
  };
  return (
    <div className={cx("flex gap-2.5 rounded-xl border p-3 text-sm", t[tone])}>
      <span className="mt-0.5 shrink-0">{icon ?? <TriangleAlert className="h-4 w-4" />}</span>
      <div>
        {title && <div className="font-semibold">{title}</div>}
        <div className={cx(title ? "mt-0.5" : "", "leading-relaxed")}>{children}</div>
      </div>
    </div>
  );
}

// Toasts
const ToastContext = createContext<(msg: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string }[]>([]);
  const push = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, msg }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3200);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-20 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2 md:bottom-6">
        {items.map((t) => (
          <div key={t.id} className="animate-in pointer-events-auto flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-pop dark:bg-white dark:text-slate-900">
            <CircleCheck className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
            {t.msg}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);

export function Drawer({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-[2px]" onClick={onClose} />
      <aside role="dialog" aria-modal="true" className={cx("animate-in relative flex h-full w-full flex-col bg-white shadow-pop dark:bg-slate-900", wide ? "max-w-2xl" : "max-w-lg")}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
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
  const c: Record<string, string> = { slate: "text-slate-900 dark:text-white", emerald: "text-emerald-600 dark:text-emerald-400", amber: "text-amber-600 dark:text-amber-400", rose: "text-rose-600 dark:text-rose-400", brand: "text-brand-700 dark:text-brand-300" };
  return (
    <div className="card p-4">
      <div className="label">{label}</div>
      <div className={cx("mt-1 text-2xl font-bold tracking-tight", c[tone])}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{sub}</div>}
    </div>
  );
}

export function SectionTitle({ children, sub, right, id }: { children: ReactNode; sub?: ReactNode; right?: ReactNode; id?: string }) {
  return (
    <div id={id} className="mb-3 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">{children}</h2>
        {sub && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">{children}</div>;
}
