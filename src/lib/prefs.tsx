import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Vocabulary = "consumer" | "clinical" | "research";
export type ViewMode = "plain" | "clinical";

export interface HistoryEntry {
  q: string;
  at: string;
  patient?: string;
}

export interface Prefs {
  vocabulary: Vocabulary;
  view: ViewMode;
  dark: boolean;
  largeText: boolean;
  learningAids: boolean;
  historyPaused: boolean;
  history: HistoryEntry[];
  saved: string[];
  feedback: Record<string, "up" | "down">;
  consent: "opted_in" | "opted_out";
  creditsSpent: number;
  sentRewards: Record<string, string[]>;
  tourDone: boolean;
  vaultReads: { at: string; what: string }[];
}

const DEFAULTS: Prefs = {
  vocabulary: "consumer",
  view: "plain",
  dark: false,
  largeText: false,
  learningAids: true,
  historyPaused: false,
  history: [],
  saved: [],
  feedback: {},
  consent: "opted_in",
  creditsSpent: 0,
  sentRewards: {},
  tourDone: false,
  vaultReads: [],
};

const KEY = "pharmasight-poc-prefs-v1";

interface PrefsApi extends Prefs {
  set: <K extends keyof Prefs>(key: K, value: Prefs[K]) => void;
  addHistory: (q: string, patient?: string) => void;
  removeHistory: (at: string) => void;
  clearHistory: () => void;
  toggleSaved: (id: string) => void;
  logVaultRead: (what: string) => void;
  reset: () => void;
}

const PrefsContext = createContext<PrefsApi | null>(null);

export function PrefsProvider({ children, seedHistory }: { children: ReactNode; seedHistory: HistoryEntry[] }) {
  const [prefs, setPrefs] = useState<Prefs>(() => {
    try {
      const stored = localStorage.getItem(KEY);
      if (stored) return { ...DEFAULTS, ...JSON.parse(stored) };
    } catch {
      /* storage unavailable */
    }
    return { ...DEFAULTS, history: seedHistory };
  });

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      /* storage unavailable */
    }
    document.documentElement.classList.toggle("dark", prefs.dark);
    document.documentElement.classList.toggle("large-text", prefs.largeText);
  }, [prefs]);

  const set = useCallback(<K extends keyof Prefs>(key: K, value: Prefs[K]) => {
    setPrefs((p) => ({ ...p, [key]: value }));
  }, []);

  const api = useMemo<PrefsApi>(
    () => ({
      ...prefs,
      set,
      addHistory: (q, patient) =>
        setPrefs((p) => {
          if (p.historyPaused || !q.trim()) return p;
          const rest = p.history.filter((h) => h.q.toLowerCase() !== q.toLowerCase());
          return { ...p, history: [{ q, at: new Date().toISOString(), patient }, ...rest].slice(0, 25) };
        }),
      removeHistory: (at) => setPrefs((p) => ({ ...p, history: p.history.filter((h) => h.at !== at) })),
      clearHistory: () => setPrefs((p) => ({ ...p, history: [] })),
      toggleSaved: (id) =>
        setPrefs((p) => ({ ...p, saved: p.saved.includes(id) ? p.saved.filter((s) => s !== id) : [...p.saved, id] })),
      logVaultRead: (what) =>
        setPrefs((p) => ({ ...p, vaultReads: [{ at: new Date().toISOString(), what }, ...p.vaultReads].slice(0, 30) })),
      reset: () => setPrefs({ ...DEFAULTS, history: seedHistory }),
    }),
    [prefs, set, seedHistory],
  );

  return <PrefsContext.Provider value={api}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): PrefsApi {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs outside PrefsProvider");
  return ctx;
}
