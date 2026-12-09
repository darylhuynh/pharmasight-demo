import { Link, useParams, useSearchParams } from "react-router-dom";
import { ExternalLink, FlaskConical } from "lucide-react";
import { Loading, useData, useTrial } from "../lib/data";
import { CitationScope, dayLabel, monthLabel } from "../lib/claims";
import { Banner, Main, SideCard, TabBar } from "../components/Shell";
import { ClaimCard, Cite, References } from "../components/evidence";
import { Badge, cx, Disclaimer, Notice } from "../components/ui";
import type { Trial } from "../lib/types";
import { Demographics } from "./Drug";
import { SideEffectsPanel } from "../components/SideEffects";
import { trialSideEffects } from "../lib/sideEffects";
import { NotFound } from "./NotFound";

type TabId = "overview" | "eligibility" | "people" | "safety" | "results";

export function trialLabel(t: Trial): string {
  return t.acronym ?? /\(([A-Z][A-Za-z0-9-]+)\)$/.exec(t.plain_title)?.[1] ?? t.id;
}

function phaseLabel(p: string[]) {
  return p.map((x) => x.replace("PHASE", "Phase ")).join("/") || "Phase n/a";
}

const pct = (n: number | null, of: number | null) => (n != null && of ? Math.round((100 * n) / of) : 0);

function TrialSideEffects({ t }: { t: Trial }) {
  const { drugs } = useData();
  const ae = t.adverse_events;
  const drugLinks = (
    <div className="mt-4">
      <h2 className="mb-1 text-base font-semibold">What's known about the drugs in this trial</h2>
      <ul className="space-y-1 text-sm">
        {t.drugs.map((id) => {
          const d = drugs[id];
          const name = d ? `${d.name}${d.brand ? ` (${d.brand})` : ""}` : id.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());
          return (
            <li key={id}>
              {d?.side_effects || d?.key_facts?.side_effects ? (
                <Link to={d.option ? `/option/${id}` : `/drug/${id}?tab=safety`} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  {name}: known side effects from its FDA label →
                </Link>
              ) : (
                <span>
                  {name}: <span className="text-slate-500">no FDA label in our sources (still investigational, or not covered in this demo).</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
  if (!ae) {
    const status = t.status.replace(/_/g, " ").toLowerCase();
    return (
      <div className="mt-3">
        <Notice tone="sky" title="No side-effect results released yet.">
          Side effects are recorded throughout a trial, but this one hasn't released them. It is {status}
          {t.enrollment ? ` (${t.enrollment} people ${t.status === "RECRUITING" ? "planned" : "enrolled"})` : ""}, and main data collection {t.status === "COMPLETED" || t.status === "UNKNOWN" ? "was expected to finish" : "is expected to finish"} around {monthLabel(t.dates.primary_completion)}.{" "}
          {t.status === "UNKNOWN" ? "The sponsor hasn't updated the registry recently, so its status is unknown." : "Results, including side effects, usually appear on ClinicalTrials.gov or in a journal after that."}
        </Notice>
        <p className="mt-2 text-xs text-slate-500">
          {t.publications.length ? "Related publications are listed on the Overview tab." : "None of the publications Pharmasight collected report results from this trial."} Registry record retrieved {dayLabel(t.retrieved_at.slice(0, 10))}.
        </p>
        {drugLinks}
      </div>
    );
  }
  const top = [...ae.top_serious]
    .map((e) => ({ ...e, total: ae.groups.reduce((sum, g) => sum + (e.stats[g.id]?.[0] ?? 0), 0) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);
  return (
    <div className="mt-3 space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="border-b border-line text-xs text-slate-500 dark:border-slate-800">
            <tr>
              <th className="py-2 pr-3 font-medium">Group</th>
              <th className="py-2 pr-3 font-medium">Serious side effects</th>
              <th className="py-2 font-medium">Deaths, any cause, during follow-up</th>
            </tr>
          </thead>
          <tbody>
            {ae.groups.map((g) => (
              <tr key={g.id} className="border-b border-line last:border-0 dark:border-slate-800">
                <td className="py-2 pr-3 font-medium">{g.title}</td>
                <td className="py-2 pr-3 tabular-nums">
                  <strong>{pct(g.serious[0], g.serious[1])}%</strong> <span className="text-xs text-slate-500">({g.serious[0]} of {g.serious[1]})</span>
                </td>
                <td className="py-2 tabular-nums">{g.deaths[0] != null ? `${g.deaths[0]} of ${g.deaths[1]}` : "not reported"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {top.length > 0 && (
        <div>
          <h2 className="mb-1 text-base font-semibold">Most common serious side effects</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead className="border-b border-line text-xs text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3 font-medium">Side effect</th>
                  {ae.groups.map((g) => (
                    <th key={g.id} className="py-2 pr-3 font-medium">
                      {g.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {top.map((e) => (
                  <tr key={e.term} className="border-b border-line last:border-0 dark:border-slate-800">
                    <td className="py-1.5 pr-3">
                      {e.term}
                      <span className="block text-[11px] text-slate-500">{e.organ_system}</span>
                    </td>
                    {ae.groups.map((g) => {
                      const v = e.stats[g.id];
                      return (
                        <td key={g.id} className="py-1.5 pr-3 tabular-nums">
                          {v ? `${v[0]} (${pct(v[0], v[1])}%)` : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="text-xs text-slate-500">
        {ae.time_frame}. From the trial's posted results on ClinicalTrials.gov, retrieved {dayLabel(t.retrieved_at.slice(0, 10))}.
      </p>
      {drugLinks}
    </div>
  );
}

export function TrialPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { claims, publications, claimList } = useData();
  const { trial: t, loading } = useTrial(id);
  if (loading) return <Loading full={false} label="Loading trial…" />;
  if (!t) return <NotFound />;
  const tab = (params.get("tab") as TabId) || "overview";
  const setTab = (v: TabId) => setParams((p) => { p.set("tab", v); return p; });
  const elig = claimList.filter((c) => c.kind === "eligibility" && c.trial === t.id);
  const facts = t.claims.map((c) => claims[c]).filter((c) => c && c.kind !== "eligibility" && c.kind !== "ctgov_eligibility");
  const statusTone = t.status === "RECRUITING" ? "emerald" : "slate";

  return (
    <CitationScope>
      <Banner
        tone="indigo"
        icon={<FlaskConical className="h-9 w-9" />}
        title={trialLabel(t)}
        subtitle={t.plain_title}
        actions={
          <a href={t.url} target="_blank" rel="noreferrer" className="btn-outline">
            ClinicalTrials.gov <ExternalLink className="h-3.5 w-3.5" />
          </a>
        }
      >
        <TabBar<TabId>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "overview", label: "Overview" },
            { id: "eligibility", label: "Who can join" },
            { id: "people", label: "Who joined" },
            { id: "safety", label: "Side effects" },
            { id: "results", label: "Posted results" },
          ]}
        />
      </Banner>
      <Main
        right={
          <>
            <SideCard title="Trial details">
              <div className="mb-2 flex flex-wrap gap-1">
                <Badge tone={statusTone}>{t.status.replace(/_/g, " ").toLowerCase()}</Badge>
                <Badge>{phaseLabel(t.phases)}</Badge>
              </div>
              <dl className="space-y-1.5 text-xs">
                {[
                  ["Sponsor", t.sponsor],
                  ["Participants", t.enrollment ?? "n/a"],
                  ["Started", monthLabel(t.dates.start)],
                  ["Primary completion", monthLabel(t.dates.primary_completion)],
                  ["Results posted", t.dates.results_first_posted ? monthLabel(t.dates.results_first_posted) : "Not yet"],
                  ["Sites", `${t.locations.count} in ${t.locations.countries.length} countries`],
                  ["US sites", t.locations.countries.includes("United States") ? "Yes" : "No"],
                ].map(([k, v]) => (
                  <div key={String(k)} className="flex justify-between gap-3">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="text-right">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-[11px] text-slate-500">Registry record last updated {monthLabel(t.dates.last_update)}; retrieved {dayLabel(t.retrieved_at.slice(0, 10))}.</p>
              {t.facets_source === "vocabulary" && (
                <p className="mt-2 text-[11px] text-slate-500">
                  Included because it is open to enrollment and names a sub-type in scope. Not reviewed by a curator: how it matches a search was read from its registry title and conditions.
                </p>
              )}
            </SideCard>
            <SideEffectsPanel status={trialSideEffects(t)} />
            <Disclaimer />
          </>
        }
      >
        <p className="text-xs text-slate-500">{t.title}</p>

        {tab === "overview" && (
          <div className="mt-3 space-y-5">
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{t.brief_summary}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {t.arms.map((a) => (
                <div key={a.label} className="rounded-xl border border-line p-3 text-sm dark:border-slate-800">
                  <div className="font-semibold">{a.label}</div>
                  <p className="mt-1 line-clamp-3 text-xs text-slate-600 dark:text-slate-400">{a.description}</p>
                </div>
              ))}
            </div>
            {facts.length > 0 && (
              <div>
                <h2 className="mb-2 text-base font-semibold">Key results</h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {facts.slice(0, 6).map((c) => (
                    <ClaimCard key={c.id} c={c} />
                  ))}
                </div>
              </div>
            )}
            {t.publications.length > 0 && (
              <div>
                <h2 className="mb-2 text-base font-semibold">Publications</h2>
                <ul className="space-y-1.5 text-sm">
                  {t.publications.map((p) => (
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
            )}
          </div>
        )}

        {tab === "eligibility" && (
          <div className="mt-3 space-y-4">
            {elig.length > 0 && (
              <Notice tone="ai" title="Key requirements:">
                <ul className="mt-1 space-y-1">
                  {elig.map((e) => (
                    <li key={e.id}>
                      <strong className="capitalize">{e.effect_on_match}</strong>: {e.value}
                      <Cite id={e.id} />
                    </li>
                  ))}
                </ul>
              </Notice>
            )}
            <div className="grid gap-5 md:grid-cols-2">
              {(["inclusion", "exclusion"] as const).map((k) => (
                <div key={k}>
                  <h2 className="mb-2 text-base font-semibold">{k === "inclusion" ? "Can join if" : "Cannot join if"}</h2>
                  <ul className="space-y-1.5 text-sm leading-relaxed">
                    {t.eligibility[k].map((line, i) => {
                      const hit = elig.find((e) => line.includes((e.text ?? "").slice(0, 40)));
                      return (
                        <li key={i} className={cx("rounded-lg px-2 py-1", hit && "bg-amber-50 dark:bg-amber-900/20")}>
                          {line}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
            {t.criteria_omitted && (t.criteria_omitted.inclusion > 0 || t.criteria_omitted.exclusion > 0) && (
              <p className="text-sm">
                Showing the first criteria only.{" "}
                <a href={`${t.url}#participation-criteria`} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  {t.criteria_omitted.inclusion + t.criteria_omitted.exclusion} more on ClinicalTrials.gov
                </a>
              </p>
            )}
            <p className="text-xs text-slate-500">
              Ages {t.eligibility.min_age ?? "any"} to {t.eligibility.max_age ?? "no upper limit"} · sex: {t.eligibility.sex?.toLowerCase()} · wording from ClinicalTrials.gov.
            </p>
          </div>
        )}

        {tab === "people" && (
          <div className="mt-3">
            <Demographics trial={t} momAge={67} />
          </div>
        )}

        {tab === "safety" && <TrialSideEffects t={t} />}

        {tab === "results" && (
          <div className="mt-3 space-y-3">
            {!t.has_results && (
              <Notice tone="sky" title="No results posted yet.">
                The sponsor has not posted results on ClinicalTrials.gov. Published results, when available, appear on the treatment pages.
              </Notice>
            )}
            {t.outcomes.map((o, i) => (
              <div key={i} className="rounded-xl border border-line p-3 dark:border-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="text-sm font-semibold">{o.title}</div>
                  <Badge className="!py-0 !text-[10px]">{o.type.toLowerCase()}</Badge>
                </div>
                <div className="text-xs text-slate-500">
                  {o.param?.toLowerCase().replace(/_/g, " ")} {o.unit && `· ${o.unit}`}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {o.values.map((v) => (
                    <div key={v.group} className="rounded-lg bg-soft px-3 py-1.5 text-sm dark:bg-slate-800/50">
                      <div className="text-[11px] text-slate-500">{v.group}</div>
                      <div className="font-semibold tabular-nums">
                        {v.value === "NA" ? "Not reached" : v.value}
                        {v.lower && <span className="font-normal text-slate-500"> ({v.lower}–{v.upper})</span>}
                      </div>
                    </div>
                  ))}
                  {o.analysis && (
                    <div className="rounded-lg bg-brand-50 px-3 py-1.5 text-sm dark:bg-brand-900/30">
                      <div className="text-[11px] text-slate-500">{o.analysis.param_type}</div>
                      <div className="font-semibold tabular-nums">
                        {o.analysis.value} <span className="font-normal text-slate-500">({o.analysis.ci_lower}–{o.analysis.ci_upper})</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {t.adverse_events && (
              <div className="rounded-xl border border-line p-3 dark:border-slate-800">
                <div className="text-sm font-semibold">Side effects reported (all causes)</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {t.adverse_events.groups.map((g) => (
                    <div key={g.title} className="rounded-lg bg-soft px-3 py-1.5 text-sm dark:bg-slate-800/50">
                      <div className="text-[11px] text-slate-500">{g.title}</div>
                      Serious: <strong>{g.serious[0]}</strong> of {g.serious[1]} · Deaths: {g.deaths[0] ?? "n/a"}
                    </div>
                  ))}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">Time frame: {t.adverse_events.time_frame}</div>
              </div>
            )}
          </div>
        )}
        <References />
        <p className="mt-4 text-xs text-slate-500">
          <Link className="link" to={`/search?q=${encodeURIComponent(t.acronym ?? t.id)}`}>
            Search related evidence
          </Link>
        </p>
      </Main>
    </CitationScope>
  );
}
