import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CalendarDays, ClipboardList, ExternalLink, FlaskConical, Globe, MapPin, Users } from "lucide-react";
import { useData } from "../lib/data";
import { CitationScope, dayLabel, monthLabel } from "../lib/claims";
import { Crumbs, Page } from "../components/Layout";
import { Cite, SourcesList } from "../components/evidence";
import { Badge, cx, Disclaimer, Notice, SectionTitle, Tabs } from "../components/ui";
import { ClinicalClaim } from "./Drug";
import { NotFound } from "./NotFound";

function phaseLabel(p: string[]) {
  return p.map((x) => x.replace("PHASE", "Phase ")).join(" / ") || "Phase n/a";
}

export function TrialPage() {
  const { id } = useParams();
  const { trials, claims, publications, claimList } = useData();
  const [tab, setTab] = useState<"overview" | "eligibility" | "results">("overview");
  const t = id ? trials[id] : undefined;
  if (!t) return <NotFound />;
  const elig = claimList.filter((c) => c.kind === "eligibility" && c.trial === t.id);
  const facts = t.claims.map((c) => claims[c]).filter((c) => c && c.kind !== "eligibility");
  const statusTone = t.status === "RECRUITING" ? "emerald" : t.status === "COMPLETED" ? "slate" : "sky";

  return (
    <CitationScope>
      <Page className="max-w-5xl">
        <Crumbs items={["Oncology", "Lung cancer", "Clinical trials", t.id]} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t.plain_title}</h1>
        <p className="mt-1 text-sm text-slate-500">{t.title}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge tone={statusTone}>{t.status.replace(/_/g, " ").toLowerCase()}</Badge>
          <Badge>{phaseLabel(t.phases)}</Badge>
          {t.allocation && <Badge>{t.allocation.toLowerCase().replace("_", " ")}</Badge>}
          {t.enrollment != null && (
            <Badge>
              <Users className="h-3 w-3" /> {t.enrollment} participants
            </Badge>
          )}
          {t.has_results && <Badge tone="brand">Results posted</Badge>}
          {t.locations.countries.includes("United States") && (
            <Badge>
              <MapPin className="h-3 w-3" /> US sites
            </Badge>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={t.url} target="_blank" rel="noreferrer" className="btn-outline !py-1.5 text-xs">
            <ExternalLink className="h-3.5 w-3.5" /> View on ClinicalTrials.gov
          </a>
          <span className="self-center text-[11px] text-slate-400">Registry record retrieved {dayLabel(t.retrieved_at.slice(0, 10))}</span>
        </div>

        <Tabs
          className="mt-5"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "overview", label: "Overview" },
            { id: "eligibility", label: `Eligibility (${t.eligibility.inclusion.length + t.eligibility.exclusion.length})` },
            { id: "results", label: t.has_results ? "Posted results" : "Results" },
          ]}
        />

        {tab === "overview" && (
          <div className="mt-5 grid gap-5 md:grid-cols-[1fr_280px]">
            <div className="space-y-5">
              <div className="card p-5">
                <SectionTitle>Summary</SectionTitle>
                <p className="text-[14px] leading-relaxed text-slate-700 dark:text-slate-300">{t.brief_summary}</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {t.arms.map((a) => (
                    <div key={a.label} className="rounded-xl bg-slate-50 p-3 text-[13px] dark:bg-slate-800/40">
                      <div className="font-semibold">{a.label}</div>
                      <div className="text-xs text-slate-500">{a.type?.replace(/_/g, " ").toLowerCase()}</div>
                      <p className="mt-1 line-clamp-4 text-xs text-slate-600 dark:text-slate-400">{a.description}</p>
                    </div>
                  ))}
                </div>
              </div>
              {facts.length > 0 && (
                <div className="card p-5">
                  <SectionTitle sub="Verified facts linked to this trial from the registry, FDA labels, and publications.">Key results</SectionTitle>
                  <div className="grid gap-3 md:grid-cols-2">
                    {facts.slice(0, 12).map((c) => (
                      <ClinicalClaim key={c.id} c={c} />
                    ))}
                  </div>
                </div>
              )}
              {t.publications.length > 0 && (
                <div className="card p-5">
                  <SectionTitle>Publications</SectionTitle>
                  <ul className="space-y-1.5 text-[13.5px]">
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
            <aside className="space-y-4">
              <div className="card space-y-3 p-4 text-[13px]">
                <div className="flex gap-2">
                  <FlaskConical className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <div className="label">Sponsor</div>
                    {t.sponsor}
                  </div>
                </div>
                <div className="flex gap-2">
                  <CalendarDays className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <div className="label">Dates (registered)</div>
                    Start {monthLabel(t.dates.start)}
                    <br />
                    Primary completion {monthLabel(t.dates.primary_completion)}
                    {t.dates.results_first_posted && (
                      <>
                        <br />
                        Results first posted {monthLabel(t.dates.results_first_posted)}
                      </>
                    )}
                    <br />
                    Last update {monthLabel(t.dates.last_update)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Globe className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <div className="label">{t.locations.count} sites</div>
                    {t.locations.countries.slice(0, 10).join(", ")}
                    {t.locations.countries.length > 10 && ` +${t.locations.countries.length - 10} more`}
                  </div>
                </div>
                <div className="flex gap-2">
                  <ClipboardList className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <div className="label">Primary outcome</div>
                    {t.primary_outcomes.slice(0, 2).join("; ")}
                  </div>
                </div>
              </div>
              <Disclaimer compact />
            </aside>
          </div>
        )}

        {tab === "eligibility" && (
          <div className="mt-5 space-y-5">
            {elig.length > 0 && (
              <Notice tone="ai" title="Criteria Pharmasight uses for matching">
                <ul className="mt-1 space-y-1">
                  {elig.map((e) => (
                    <li key={e.id}>
                      <strong className="capitalize">{e.effect_on_match}</strong> {e.value} <Cite id={e.id} />
                    </li>
                  ))}
                </ul>
              </Notice>
            )}
            <div className="grid gap-5 md:grid-cols-2">
              {(["inclusion", "exclusion"] as const).map((k) => (
                <div key={k} className="card p-5">
                  <SectionTitle>{k === "inclusion" ? "Inclusion criteria" : "Exclusion criteria"}</SectionTitle>
                  <ul className="space-y-2 text-[13px] leading-relaxed">
                    {t.eligibility[k].map((line, i) => {
                      const hit = elig.find((e) => line.includes((e.text ?? "").slice(0, 40)));
                      return (
                        <li key={i} className={cx("rounded-lg px-2 py-1", hit && "bg-amber-50 dark:bg-amber-900/20")}>
                          {line}
                          {hit && <Cite id={hit.id} />}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Ages {t.eligibility.min_age ?? "any"} to {t.eligibility.max_age ?? "no upper limit"} · sex: {t.eligibility.sex?.toLowerCase()} · verbatim from ClinicalTrials.gov.
            </p>
          </div>
        )}

        {tab === "results" && (
          <div className="mt-5 space-y-4">
            {!t.has_results && <Notice tone="sky" title="No results posted yet">The sponsor has not posted results on ClinicalTrials.gov. Pharmasight says so rather than filling the gap (AI-08).</Notice>}
            {t.outcomes.map((o, i) => (
              <div key={i} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="text-[13.5px] font-semibold">{o.title}</div>
                  <Badge className="!py-0 !text-[10px]">{o.type.toLowerCase()}</Badge>
                </div>
                <div className="text-xs text-slate-500">
                  {o.param?.toLowerCase().replace(/_/g, " ")} {o.unit && `· ${o.unit}`} {o.class && `· ${o.class}`}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {o.values.map((v) => (
                    <div key={v.group} className="rounded-lg bg-slate-50 px-3 py-2 text-[13px] dark:bg-slate-800/50">
                      <div className="text-[11px] text-slate-500">{v.group}</div>
                      <div className="font-semibold tabular-nums">
                        {v.value === "NA" ? "Not reached" : v.value}
                        {v.lower && <span className="font-normal text-slate-500"> ({v.lower}–{v.upper})</span>}
                      </div>
                    </div>
                  ))}
                  {o.analysis && (
                    <div className="rounded-lg bg-brand-50 px-3 py-2 text-[13px] dark:bg-brand-900/30">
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
              <div className="card p-4">
                <div className="text-[13.5px] font-semibold">Adverse events (all causes)</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {t.adverse_events.groups.map((g) => (
                    <div key={g.title} className="rounded-lg bg-slate-50 px-3 py-2 text-[13px] dark:bg-slate-800/50">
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
        <div className="mt-6">
          <SourcesList />
        </div>
        <p className="mt-4 text-xs text-slate-500">
          See also: <Link className="link" to={`/search?q=${encodeURIComponent(t.acronym ?? t.id)}`}>search related evidence</Link>
        </p>
      </Page>
    </CitationScope>
  );
}
