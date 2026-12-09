import { Link, useParams } from "react-router-dom";
import { ExternalLink, Pill } from "lucide-react";
import { useData } from "../lib/data";
import { CitationScope, monthLabel } from "../lib/claims";
import { Banner, Main, SideCard } from "../components/Shell";
import { Cite, References } from "../components/evidence";
import { Disclaimer, Notice } from "../components/ui";
import { NotFound } from "./NotFound";

// A drug in scope without a curated page (design GAP-62): only its verified FDA approval wording and label link.
export function ApprovedPage() {
  const { id } = useParams();
  const { index, claims, claimList, vocabulary } = useData();
  const doc = index.find((d) => d.id === `approved-${id}`);
  if (!doc || !id) return <NotFound />;
  const approvals = (doc.claims ?? []).map((c) => claims[c]).filter(Boolean);
  const label = claimList.find((c) => c.drug === id && c.source.source_id === "openfda_label");
  const trials = index.filter((d) => d.type === "trial" && (d.drugs ?? []).includes(id));
  const name = vocabulary.entries.find((e) => e.facet === "drug" && e.value === id)?.label.replace(/\s*\(.*\)$/, "") ?? doc.title;
  return (
    <CitationScope>
      <Banner tone="brand" icon={<Pill className="h-9 w-9" />} title={doc.title} subtitle={doc.subtitle} />
      <Main
        right={
          <>
            {label && (
              <SideCard title="Prescribing information">
                <a href={label.source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium hover:underline">
                  {label.source.title} <ExternalLink className="h-3.5 w-3.5" />
                </a>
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
        <Notice tone="sky" title="Not yet reviewed by a curator.">
          This page shows only the FDA's approval wording, from the approval letters. Results, side effects, and dosing will be added when a curator reviews this treatment; until then, see the prescribing information.
        </Notice>
        <h2 className="mt-5 text-base font-semibold">FDA approvals</h2>
        <ol className="mt-2 space-y-3">
          {approvals.map((c) => (
            <li key={c.id} className="rounded-xl border border-line p-3 text-sm leading-relaxed dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">{monthLabel(c.available_from)}</div>
              <p className="mt-1">
                “{c.text}”
                <Cite id={c.id} />
              </p>
            </li>
          ))}
        </ol>
        <References />
      </Main>
    </CitationScope>
  );
}
