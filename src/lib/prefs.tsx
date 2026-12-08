import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Vocabulary = "consumer" | "clinical" | "research";
export type ViewMode = "plain" | "clinical";

export interface HistoryEntry {
  q: string;
  at: string;
  patient?: string;
}

export interface SavedSearch {
  id: string;
  q: string;
  patient?: string;
  dp?: string;
  label: string;
  at: string;
}

export function savedSearchHref(s: Pick<SavedSearch, "q" | "patient" | "dp">): string {
  if (!s.patient) return `/search?q=${encodeURIComponent(s.q)}`;
  return `/search?patient=${s.patient}${s.dp ? `&dp=${s.dp}` : ""}${s.q ? `&add=${encodeURIComponent(s.q)}` : ""}`;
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
  savedSearches: SavedSearch[];
  joinedCommunities: string[];
  feedback: Record<string, "up" | "down">;
  consent: "opted_in" | "opted_out";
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
  savedSearches: [],
  joinedCommunities: [],
  feedback: {},
  consent: "opted_in",
  sentRewards: {},
  tourDone: false,
  vaultReads: [],
};

const KEY = "pharmasight-poc-prefs-v2";

interface PrefsApi extends Prefs {
  set: <K extends keyof Prefs>(key: K, value: Prefs[K]) => void;
  addHistory: (q: string, patient?: string) => void;
  removeHistory: (at: string) => void;
  clearHistory: () => void;
  toggleSaved: (id: string) => void;
  toggleSavedSearch: (s: Omit<SavedSearch, "id" | "at">) => void;
  removeSavedSearch: (id: string) => void;
  toggleCommunity: (id: string) => void;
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
      toggleSavedSearch: (s) =>
        setPrefs((p) => {
          const same = (x: SavedSearch) => x.q === s.q && x.patient === s.patient && x.dp === s.dp;
          return p.savedSearches.some(same)
            ? { ...p, savedSearches: p.savedSearches.filter((x) => !same(x)) }
            : { ...p, savedSearches: [{ ...s, id: `ss_${Date.now().toString(36)}`, at: new Date().toISOString() }, ...p.savedSearches] };
        }),
      removeSavedSearch: (id) => setPrefs((p) => ({ ...p, savedSearches: p.savedSearches.filter((x) => x.id !== id) })),
      toggleCommunity: (id) =>
        setPrefs((p) => ({ ...p, joinedCommunities: p.joinedCommunities.includes(id) ? p.joinedCommunities.filter((c) => c !== id) : [...p.joinedCommunities, id] })),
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
