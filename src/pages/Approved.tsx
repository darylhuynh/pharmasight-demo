import { Link, useParams } from "react-router-dom";
import { ExternalLink, Pill, TriangleAlert } from "lucide-react";
import { useData } from "../lib/data";
import { CitationScope, monthLabel } from "../lib/claims";
import { Banner, Main, SideCard } from "../components/Shell";
import { ClaimCard, Cite, References, TemplateText } from "../components/evidence";
import { Disclaimer, Notice } from "../components/ui";
import type { Claim } from "../lib/types";
import { NotFound } from "./NotFound";

const SAFETY = new Set(["Boxed warning", "Most common side effects"]);

// A drug without a curated page (design GAP-62, 11.8): its FDA-approved uses, the trial results and warnings a curator
// pointed to in claims_spec.py, and its approval history, each a verified claim. Plain-language summaries come later.
export function ApprovedPage() {
  const { id } = useParams();
  const { index, claimList, vocabulary } = useData();
  const doc = index.find((d) => d.id === `approved-${id}`);
  if (!doc || !id) return <NotFound />;
  const mine = claimList.filter((c) => c.drug === id && c.kind !== "eligibility" && c.kind !== "ctgov_eligibility");
  const indications = mine.filter((c) => c.id.endsWith("-label-indication"));
  const populations = mine.filter((c) => c.id.endsWith("-label-population"));
  const approvals = mine.filter((c) => c.kind === "approval").sort((a, b) => (b.available_from ?? "").localeCompare(a.available_from ?? ""));
  const safety = mine.filter((c) => SAFETY.has(c.endpoint));
  const results = mine.filter((c) => !indications.includes(c) && !populations.includes(c) && c.kind !== "approval" && !SAFETY.has(c.endpoint) && c.endpoint !== "Established pharmacologic class");
  const limits = Object.entries(doc.facets?.measures ?? {});
  const boxed = safety.filter((c) => c.endpoint === "Boxed warning");
  const common = safety.filter((c) => c.endpoint !== "Boxed warning");
  const labels = [...new Map([...indications, ...safety].map((c) => [c.source.url, c] as const)).values()];
  const trials = index.filter((d) => d.type === "trial" && (d.drugs ?? []).includes(id));
  const name = vocabulary.entries.find((e) => e.facet === "drug" && e.value === id)?.label.replace(/\s*\(.*\)$/, "") ?? doc.title;
  const curated = !!doc.curated_facts;
  const quote = (c: Claim) => (
    <p className="text-sm leading-relaxed">
      “{c.text}”
      <Cite id={c.id} />
    </p>
  );
  return (
    <CitationScope>
      <Banner tone="brand" icon={<Pill className="h-9 w-9" />} title={doc.title} subtitle={doc.subtitle} />
      <Main
        right={
          <>
            {labels.length > 0 && (
              <SideCard title="Prescribing information">
                {labels.map((c) => (
                  <a key={c.source.url} href={c.source.url} target="_blank" rel="noreferrer" className="block py-1 font-medium hover:underline">
                    {c.source.title} <ExternalLink className="inline h-3.5 w-3.5" />
                  </a>
                ))}
              </SideCard>
            )}
            {trials.length > 0 && (
              <SideCard title={`Trials testing ${name.toLowerCase()} (${trials.length})`}>
                {trials.slice(0, 8).map((t) => (
                  <Link key={t.id} to={t.href} className="block py-1 text-sm font-medium hover:underline">
                    {t.title}
                  </Link>
                ))}
                {trials.length > 8 && (
                  <Link to={`/search?q=${encodeURIComponent(`${name} trials`)}`} className="mt-1 block text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                    All {trials.length} →
                  </Link>
                )}
              </SideCard>
            )}
            <Disclaimer />
          </>
        }
      >
        {doc.summary ? (
          <section className="rounded-2xl border border-line p-4 dark:border-slate-800">
            <h2 className="text-base font-semibold">In plain words</h2>
            <dl className="mt-2 space-y-3 text-sm leading-relaxed">
              {([["What it is", [doc.summary.what]], ["Who it's for", [doc.summary.who]], ["How it's taken", [doc.summary.how]], ["How well it worked", doc.summary.results], ["Side effects and warnings", doc.summary.safety]] as const).map(([label, ts]) => (
                <div key={label}>
                  <dt className="font-semibold text-slate-900 dark:text-white">{label}</dt>
                  {ts.map((t) => (
                    <dd key={t} className="mt-0.5 text-slate-700 dark:text-slate-300">
                      <TemplateText t={t} citeOnce />
                    </dd>
                  ))}
                </div>
              ))}
              {doc.questions && (
                <div>
                  <dt className="font-semibold text-slate-900 dark:text-white">Questions for your care team</dt>
                  <dd>
                    <ul className="mt-0.5 list-disc pl-5 text-slate-700 dark:text-slate-300">
                      {doc.questions.map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              )}
            </dl>
            <p className="mt-3 text-xs text-slate-500">Written by a curator from the facts on this page; each number and statement links to its source. Results come from different trials, so they are not a head-to-head comparison with other medicines.</p>
          </section>
        ) : curated ? (
          <Notice tone="sky" title="Facts checked, summary not written yet.">
            A curator chose the trial results and warnings below, and each is checked against its source on every build. Plain-language explanations and comparisons are not written yet.
          </Notice>
        ) : (
          <Notice tone="sky" title="Not yet reviewed by a curator.">
            This page shows only the FDA's wording for what it is approved for, from {approvals.length > 0 ? "its label and approval letters" : "its label"}. Results, side effects, and dosing will be added when a curator reviews this treatment; until then, see the prescribing information.
          </Notice>
        )}

        {indications.length > 0 && (
          <section className="mt-5">
            <h2 className="text-base font-semibold">What it is approved for</h2>
            <div className="mt-2 space-y-3">
              {indications.map((c) => (
                <div key={c.id} className="rounded-xl border border-line p-3 dark:border-slate-800">
                  <div className="mb-1 text-xs font-semibold text-slate-500">{c.source.title}</div>
                  {quote(c)}
                </div>
              ))}
              {populations.filter((p) => !indications.some((c) => c.text?.includes(p.text ?? ""))).map((c) => (
                <div key={c.id} className="rounded-xl border border-line p-3 dark:border-slate-800">
                  <div className="mb-1 text-xs font-semibold text-slate-500">Who it covers · {c.source.title}</div>
                  {quote(c)}
                </div>
              ))}
              {limits.map(([key, r]) => (
                <p key={key} className="text-sm text-slate-600 dark:text-slate-400">
                  {r.reason}
                  {r.claims.map((id) => (
                    <Cite key={id} id={id} />
                  ))}
                  .
                </p>
              ))}
            </div>
          </section>
        )}

        {results.length > 0 && (
          <section className="mt-6">
            <h2 className="text-base font-semibold">{doc.summary ? "Trial results" : "How well it worked"}</h2>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {results.map((c) => (
                <ClaimCard key={c.id} c={c} />
              ))}
            </div>
          </section>
        )}

        {safety.length > 0 && (
          <section className="mt-6 space-y-3">
            <h2 className="text-base font-semibold">Safety</h2>
            {boxed.map((c) => (
              <Notice key={c.id} tone="rose" icon={<TriangleAlert className="h-4 w-4" />} title="Boxed warning:">
                {quote(c)}
              </Notice>
            ))}
            {common.map((c) => (
              <div key={c.id} className="rounded-xl border border-line p-3 dark:border-slate-800">
                <div className="mb-1 text-xs font-semibold text-slate-500">Most common side effects</div>
                {quote(c)}
              </div>
            ))}
          </section>
        )}

        {approvals.length > 0 && (
          <details className="mt-6" open={!indications.length && !results.length}>
            <summary className="cursor-pointer text-base font-semibold">FDA approval history ({approvals.length})</summary>
            <ol className="mt-2 space-y-3">
              {approvals.map((c) => (
                <li key={c.id} className="rounded-xl border border-line p-3 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-500">{monthLabel(c.available_from)}</div>
                  <div className="mt-1">{quote(c)}</div>
                </li>
              ))}
            </ol>
          </details>
        )}
        <References />
      </Main>
    </CitationScope>
  );
}
