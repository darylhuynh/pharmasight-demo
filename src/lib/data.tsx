import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { setSearchVocabulary } from "./match";
import type { AppData, Claim, CoreData, LazyKey, SearchVocabulary, Trial } from "./types";

// Loaded before the first screen: what Home, Search, and the drug and trial pages need.
const CORE_FILES = {
  claims: "claims.json",
  drugs: "drugs.json",
  trials: "trials.json",
  publications: "publications.json",
  index: "search-index.json",
  vocabulary: "vocabulary.json",
  feed: "feed.json",
  quality: "quality.json",
  classAlk: "class-alk.json",
  app: "app.json",
} as const;

// Loaded the first time a page asks for them.
const LAZY_FILES: Record<LazyKey, string> = {
  sources: "sources.json",
  ingestion: "ingestion.json",
  conflicts: "conflicts.json",
  vault: "vault-patients.json",
  reviews: "vault-reviews.json",
  trialDetails: "trials-detail.json",
};

async function fetchJson(file: string): Promise<unknown> {
  const res = await fetch(`data/${file}`);
  if (!res.ok) throw new Error(`Could not load ${file} (${res.status})`);
  return res.json();
}

async function loadCore(): Promise<CoreData> {
  const entries = await Promise.all(Object.entries(CORE_FILES).map(async ([key, file]) => [key, await fetchJson(file)] as const));
  const raw = Object.fromEntries(entries) as Record<keyof typeof CORE_FILES, unknown>;
  const claimList = raw.claims as Claim[];
  setSearchVocabulary((raw.vocabulary as SearchVocabulary).drug_classes, (raw.vocabulary as SearchVocabulary).facets);
  return {
    ...(raw as unknown as Omit<CoreData, "claims" | "claimList">),
    claimList,
    claims: Object.fromEntries(claimList.map((c) => [c.id, c])),
  };
}

type Lazy = Partial<Pick<AppData, LazyKey>>;
interface LazyApi {
  values: Lazy;
  ensure: (key: LazyKey) => void;
  error: string | null;
}

const DataContext = createContext<CoreData | null>(null);
const LazyContext = createContext<LazyApi | null>(null);

function Loading({ label = "Loading verified evidence…", full = true }: { label?: string; full?: boolean }) {
  return (
    <div className={full ? "flex min-h-screen items-center justify-center" : "flex items-center justify-center py-16"}>
      <div className="flex items-center gap-3 text-slate-500">
        <span className="h-3 w-3 animate-ping rounded-full bg-teal-600" />
        {label}
      </div>
    </div>
  );
}

function LoadError({ error }: { error: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center p-8 text-center">
      <div>
        <p className="text-lg font-semibold">The evidence data could not be loaded.</p>
        <p className="mt-2 text-sm text-slate-500">{error}</p>
      </div>
    </div>
  );
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<CoreData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Lazy>({});
  const [lazyError, setLazyError] = useState<string | null>(null);
  const pending = useRef(new Set<LazyKey>());

  useEffect(() => {
    loadCore().then(setData).catch((e: Error) => setError(e.message));
  }, []);

  const ensure = useCallback((key: LazyKey) => {
    if (pending.current.has(key)) return;
    pending.current.add(key);
    fetchJson(LAZY_FILES[key])
      .then((v) => setValues((cur) => ({ ...cur, [key]: v })))
      .catch((e: Error) => setLazyError(e.message));
  }, []);
  const lazy = useMemo(() => ({ values, ensure, error: lazyError }), [values, ensure, lazyError]);

  if (error) return <LoadError error={error} />;
  if (!data) return <Loading />;
  return (
    <DataContext.Provider value={data}>
      <LazyContext.Provider value={lazy}>{children}</LazyContext.Provider>
    </DataContext.Provider>
  );
}

export function useData(): CoreData {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData outside DataProvider");
  return ctx;
}

function useLazy(): LazyApi {
  const ctx = useContext(LazyContext);
  if (!ctx) throw new Error("useLazyData outside DataProvider");
  return ctx;
}

// Starts loading a page-specific file and returns it once it has arrived (undefined until then).
export function useLazyData<K extends LazyKey>(key: K, load = true): AppData[K] | undefined {
  const { values, ensure } = useLazy();
  useEffect(() => {
    if (load) ensure(key);
  }, [key, load, ensure]);
  return values[key] as AppData[K] | undefined;
}

// Renders children only after the listed files have loaded; inside, useLoaded() returns them.
export function NeedsData({ keys, children }: { keys: LazyKey[]; children: ReactNode }) {
  const { values, ensure, error } = useLazy();
  useEffect(() => {
    keys.forEach(ensure);
  }, [keys, ensure]);
  if (error) return <LoadError error={error} />;
  if (keys.some((k) => values[k] === undefined)) return <Loading full={false} label="Loading…" />;
  return <>{children}</>;
}

export function useLoaded<K extends LazyKey>(key: K): AppData[K] {
  const v = useLazy().values[key];
  if (v === undefined) throw new Error(`${key} used before it loaded; wrap the page in <NeedsData keys={["${key}"]}>`);
  return v as AppData[K];
}

// A trial's full record. Uncurated trials load their detail file first; until then trial is undefined and loading is true.
export function useTrial(id?: string): { trial: Trial | undefined; loading: boolean } {
  const { trials } = useData();
  const t = id ? trials[id] : undefined;
  const details = useLazyData("trialDetails", t?.detail === "lazy");
  if (!t || t.detail !== "lazy") return { trial: t, loading: false };
  return details ? { trial: { ...t, ...details[t.id] } as Trial, loading: false } : { trial: undefined, loading: true };
}

export { Loading };
