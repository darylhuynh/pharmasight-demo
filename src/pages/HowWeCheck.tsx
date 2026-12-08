import { Link } from "react-router-dom";
import { FileCheck2, Fingerprint, Quote, ShieldCheck, Table2, TriangleAlert, Hash } from "lucide-react";
import { useData, useLoaded } from "../lib/data";
import { CitationScope, dayLabel } from "../lib/claims";
import { Main, SideCard } from "../components/Shell";
import { Cite, References } from "../components/evidence";
import { Badge, Disclaimer, Stat } from "../components/ui";

// The checks run by poc/pipeline/verify.py on every build, in plain words.
const CHECKS = [
  { icon: Fingerprint, title: "The saved copy hasn't changed", text: "Each archived document must still match the fingerprint (SHA-256 hash) recorded when it was saved." },
  { icon: FileCheck2, title: "Values from data feeds match", text: "Every value taken from a structured source, such as ClinicalTrials.gov or Drugs@FDA, must equal the value at its exact place in the saved file." },
  { icon: Table2, title: "Table rows exist", text: "Every row quoted from an FDA label table must be found in the saved table." },
  { icon: Quote, title: "Quotes are word for word", text: "Every quoted passage must appear verbatim in the saved document." },
  { icon: Hash, title: "No re-typed numbers", text: "Every number shown must appear in the quote it came from." },
];

const ACCESS: Record<string, string> = {
  A: "Open public data",
  B: "Free registration",
  C: "Agreement",
  D: "Paid license",
  E: "Manual review",
};

// Read-only and public-safe: counts, plain-language checks, the conflict log, and the source list. No admin actions and no
// links into the private repository.
export function HowWeCheckPage() {
  const { quality, claims } = useData();
  const sources = useLoaded("sources");
  const { conflicts, context } = useLoaded("conflicts");
  const lastChecked = sources.map((s) => s.last_retrieved).filter(Boolean).sort().at(-1) ?? null;
  return (
    <CitationScope>
      <Main
        right={
          <>
            <SideCard title="In short">
              <p className="text-sm">Every number on Pharmasight comes from an official source, is saved with a fingerprint, and is checked again against that saved copy every time the site is built. A number that fails is not shown.</p>
            </SideCard>
            <Disclaimer />
          </>
        }
      >
        <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
          <ShieldCheck className="h-5 w-5 text-emerald-600" /> How we check facts
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">What happens to every fact before it appears on this site. Last checked {dayLabel(quality.generated_at.slice(0, 10))}.</p>

        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <Stat label="Facts checked" value={quality.claims_total} sub={`${quality.claims_passed} passed`} tone="emerald" />
          <Stat label="Sources" value={sources.length} sub={lastChecked ? `Last checked ${dayLabel(lastChecked.slice(0, 10))}` : undefined} />
          <Stat label="Saved documents" value={quality.archive_documents} sub="Each with a fingerprint" />
          <Stat label="Conflicts caught" value={conflicts.length} sub={`${context.length} differences explained by data dates`} tone="amber" />
        </div>

        <h2 className="mt-6 text-base font-semibold">The checks</h2>
        <p className="text-xs text-slate-500">All five run on every fact, every build. A fact that fails any of them blocks the build, so it never appears.</p>
        <ol className="mt-2 grid gap-2 sm:grid-cols-2">
          {CHECKS.map((c, i) => (
            <li key={c.title} className="flex gap-3 rounded-xl border border-line p-3 dark:border-slate-800">
              <c.icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-700 dark:text-brand-300" />
              <span>
                <span className="block text-sm font-semibold text-slate-900 dark:text-white">
                  {i + 1}. {c.title}
                </span>
                <span className="text-sm text-slate-600 dark:text-slate-400">{c.text}</span>
              </span>
            </li>
          ))}
        </ol>

        <h2 className="mt-6 flex items-center gap-2 text-base font-semibold">
          <TriangleAlert className="h-4 w-4 text-amber-500" /> Conflicts caught
        </h2>
        <p className="text-xs text-slate-500">When two sources report different numbers for the same analysis and data date, the difference is flagged and sent to a reviewer. Results from different data dates are not conflicts; they are shown as earlier and later analyses.</p>
        <div className="mt-2 space-y-3">
          {conflicts.map((cf) => (
            <div key={cf.id} className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-sm dark:border-amber-800 dark:bg-amber-900/10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">{cf.id}</span>
                <Badge tone="amber">{cf.status}</Badge>
                {cf.severity === "high" && <Badge tone="rose">high severity</Badge>}
                <span className="text-xs text-slate-500">{cf.cutoff}</span>
              </div>
              <ul className="mt-2 space-y-1.5">
                {cf.claims.map((x) => (
                  <li key={x.id}>
                    <span className="font-semibold">{x.source}</span>
                    {x.id === cf.displayed_claim && <span className="ml-1 text-xs text-slate-500">(shown while under review)</span>}: “{x.quote}”
                    {claims[x.id] && <Cite id={x.id} />}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{cf.rule}.</p>
            </div>
          ))}
        </div>

        <h2 className="mt-6 text-base font-semibold">Sources</h2>
        <p className="text-xs text-slate-500">Only reputable public sources are used. The access class says how each one can be collected.</p>
        <div className="mt-2 overflow-x-auto rounded-xl border border-line dark:border-slate-800">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-soft text-xs text-slate-500 dark:bg-slate-900">
              <tr>
                <th className="px-3 py-2 font-medium">Source</th>
                <th className="px-3 py-2 font-medium">Access</th>
                <th className="px-3 py-2 font-medium">Saved documents</th>
                <th className="px-3 py-2 font-medium">Facts</th>
                <th className="px-3 py-2 font-medium">Last retrieved</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.id} className="border-t border-line align-top dark:border-slate-800">
                  <td className="px-3 py-2">
                    <span className="font-medium text-slate-900 dark:text-white">{s.name}</span>
                    <span className="block text-xs text-slate-500">{s.publisher}</span>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {s.access_class} · {ACCESS[s.access_class] ?? s.access_class}
                    {!s.active && <span className="block text-slate-500">Not collected yet</span>}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{s.documents}</td>
                  <td className="px-3 py-2 tabular-nums">{s.claims}</td>
                  <td className="px-3 py-2 text-xs">{s.last_retrieved ? dayLabel(s.last_retrieved.slice(0, 10)) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Click any [number] on the site to see the quoted passage, the source document, and its date. <Link to="/" className="font-semibold text-brand-700 hover:underline dark:text-brand-300">Back to home</Link>
        </p>
        <References />
      </Main>
    </CitationScope>
  );
}
