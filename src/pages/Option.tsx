import { Link, useParams } from "react-router-dom";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { CitationScope, monthLabel } from "../lib/claims";
import { Crumbs, Page } from "../components/Layout";
import { SourcesList, TemplateText } from "../components/evidence";
import { Badge, Disclaimer, Notice } from "../components/ui";
import { ClinicalClaim } from "./Drug";
import { NotFound } from "./NotFound";

export function OptionPage() {
  const { id } = useParams();
  const { drugs, claims, trials, publications } = useData();
  const prefs = usePrefs();
  const o = id ? drugs[id] : undefined;
  if (!o || !o.option) return <NotFound />;
  return (
    <CitationScope>
      <Page className="max-w-4xl">
        <Crumbs items={["Oncology", "Lung cancer", "Non-small cell (NSCLC)", "ALK-positive", o.type_label ?? "Option"]} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {o.name} {o.brand && <span className="font-medium text-slate-400">({o.brand})</span>}
        </h1>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge tone="brand">{o.type_label}</Badge>
          <Badge>{o.kind}</Badge>
        </div>
        <div className="card mt-5 p-5">
          <p className="text-[15px] leading-relaxed">
            <TemplateText t={o.plain!} />
          </p>
          {id === "palliative" && (
            <div className="mt-3">
              <Notice tone="emerald" title="Palliative care is not only end-of-life care">
                It focuses on symptoms, mood, and quality of life, and can be given alongside cancer treatment at any stage. Pharmasight always includes it as an option in decision-point reviews.
              </Notice>
            </div>
          )}
          {id === "chemo" && (
            <div className="mt-3">
              <Notice tone="sky" title="Evidence level: retrospective study">This is real-world data from one cancer center's records, not a randomized trial, and it is not specific to the period after lorlatinib.</Notice>
            </div>
          )}
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {o.claims!.map((cid) => (
            <ClinicalClaim key={cid} c={claims[cid]} />
          ))}
        </div>
        {(o.trials?.length ?? 0) > 0 && (
          <div className="card mt-5 p-5">
            <div className="label mb-2">Trials</div>
            {o.trials!.map((t) => (
              <Link key={t} to={`/trial/${t}`} className="block text-[13.5px] font-semibold hover:underline">
                {trials[t].plain_title} <span className="font-normal text-slate-500">({t})</span>
              </Link>
            ))}
          </div>
        )}
        <div className="card mt-5 p-5">
          <div className="label mb-2">Publications</div>
          <ul className="space-y-1.5 text-[13.5px]">
            {o.publications!.map((p) => (
              <li key={p}>
                <a href={publications[p].url} target="_blank" rel="noreferrer" className="hover:underline">
                  {publications[p].title}
                </a>{" "}
                <span className="text-xs text-slate-500">
                  {publications[p].journal}, {monthLabel(publications[p].available_from)}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-5 space-y-4">
          {prefs.view === "plain" && <p className="text-xs text-slate-500">Switch View to Clinical for full statistics.</p>}
          <Disclaimer />
          <SourcesList />
        </div>
      </Page>
    </CitationScope>
  );
}
