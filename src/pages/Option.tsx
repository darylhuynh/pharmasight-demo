import { Link, useParams } from "react-router-dom";
import { HeartHandshake } from "lucide-react";
import { useData } from "../lib/data";
import { CitationScope, monthLabel } from "../lib/claims";
import { Banner, Main, SideCard } from "../components/Shell";
import { ClaimCard, References, TemplateText } from "../components/evidence";
import { KeyFacts } from "../components/KeyFacts";
import { SideEffectsPanel } from "../components/SideEffects";
import { drugSideEffects } from "../lib/sideEffects";
import { Disclaimer, Notice } from "../components/ui";
import { NotFound } from "./NotFound";

export function OptionPage() {
  const { id } = useParams();
  const { drugs, claims, trials, publications } = useData();
  const o = id ? drugs[id] : undefined;
  if (!o || !o.option) return <NotFound />;
  return (
    <CitationScope>
      <Banner
        tone="dark"
        icon={<HeartHandshake className="h-9 w-9" />}
        title={
          <>
            {o.name} {o.brand && <span className="font-medium text-slate-400">({o.brand})</span>}
          </>
        }
        subtitle={`${o.type_label} · ${o.kind}`}
      />
      <Main
        right={
          <>
            <SideEffectsPanel status={drugSideEffects(o)} />
            {(o.trials?.length ?? 0) > 0 && (
              <SideCard title="Trials">
                {o.trials!.map((t) => (
                  <Link key={t} to={`/trial/${t}`} className="block py-1 font-medium hover:underline">
                    {trials[t].acronym ?? t} <span className="font-normal text-slate-500">· {trials[t].plain_title}</span>
                  </Link>
                ))}
              </SideCard>
            )}
            <SideCard title="Publications">
              <ul className="space-y-2">
                {o.publications!.map((p) => (
                  <li key={p}>
                    <a href={publications[p].url} target="_blank" rel="noreferrer" className="hover:underline">
                      {publications[p].title}
                    </a>
                    <div className="text-xs text-slate-500">
                      {publications[p].journal}, {monthLabel(publications[p].available_from)}
                    </div>
                  </li>
                ))}
              </ul>
            </SideCard>
            <Disclaimer />
          </>
        }
      >
        {o.key_facts ? (
          <div className="mt-1">
            <KeyFacts drug={o} />
          </div>
        ) : (
          <>
            <p className="mt-2 text-base leading-relaxed">
              <TemplateText t={o.plain!} />
            </p>
            <SideEffectsPanel status={drugSideEffects(o)} className="mt-3 xl:hidden" />
          </>
        )}
        {id === "palliative" && (
          <div className="mt-3">
            <Notice tone="emerald" title="Palliative care is not only end-of-life care.">
              It focuses on symptoms, mood, and quality of life, and can be given alongside cancer treatment at any stage.
            </Notice>
          </div>
        )}
        {id === "chemo" && (
          <div className="mt-3">
            <Notice tone="sky" title="Evidence level: retrospective study.">
              This is real-world data from one cancer center's records, not a randomized trial, and it is not specific to the period after lorlatinib.
            </Notice>
          </div>
        )}
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {o.claims!.map((cid) => (
            <ClaimCard key={cid} c={claims[cid]} />
          ))}
        </div>
        <References />
      </Main>
    </CitationScope>
  );
}
