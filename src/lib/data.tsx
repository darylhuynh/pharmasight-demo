import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { AppData, Claim } from "./types";

const FILES = {
  claims: "claims.json",
  drugs: "drugs.json",
  trials: "trials.json",
  publications: "publications.json",
  index: "search-index.json",
  feed: "feed.json",
  sources: "sources.json",
  ingestion: "ingestion.json",
  quality: "quality.json",
  conflicts: "conflicts.json",
  classAlk: "class-alk.json",
  app: "app.json",
  vault: "vault-mom.json",
  reviews: "vault-mom-reviews.json",
} as const;

const DataContext = createContext<AppData | null>(null);

async function loadAll(): Promise<AppData> {
  const entries = await Promise.all(
    Object.entries(FILES).map(async ([key, file]) => {
      const res = await fetch(`data/${file}`);
      if (!res.ok) throw new Error(`Could not load ${file} (${res.status})`);
      return [key, await res.json()] as const;
    }),
  );
  const raw = Object.fromEntries(entries) as Record<keyof typeof FILES, unknown>;
  const claimList = raw.claims as Claim[];
  return {
    ...(raw as unknown as Omit<AppData, "claims" | "claimList">),
    claimList,
    claims: Object.fromEntries(claimList.map((c) => [c.id, c])),
  };
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadAll().then(setData).catch((e: Error) => setError(e.message));
  }, []);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-8 text-center">
        <div>
          <p className="text-lg font-semibold">The evidence data could not be loaded.</p>
          <p className="mt-2 text-sm text-slate-500">{error}</p>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-3 text-slate-500">
          <span className="h-3 w-3 animate-ping rounded-full bg-teal-600" />
          Loading verified evidence…
        </div>
      </div>
    );
  }
  return <DataContext.Provider value={data}>{children}</DataContext.Provider>;
}

export function useData(): AppData {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData outside DataProvider");
  return ctx;
}
