import { useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { Activity, BookOpen, Brain, CalendarDays, ExternalLink, FlaskConical, HeartPulse, Pill, ShieldAlert, Target, Timer, TriangleAlert, Users } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { CitationScope, dayLabel, monthLabel } from "../lib/claims";
import { term } from "../lib/vocab";
import type { Claim, Drug } from "../lib/types";
import { Crumbs, Page } from "../components/Layout";
import { Cite, ClaimValues, IconArray, SourcesList, TemplateText } from "../components/evidence";
import { Aid, Badge, cx, Disclaimer, Notice, SectionTitle } from "../components/ui";
import { NotFound } from "./NotFound";

const GOALS: { id: string; label: string; icon: typeof HeartPulse; caveat: string; aid?: string }[] = [
  { id: "live_longer", label: "Live longer", icon: HeartPulse, caveat: "A median describes the middle patient in the trial, not any individual.", aid: "os" },
  { id: "control", label: "Keep the disease under control", icon: Timer, caveat: "Longer progression-free survival does not always mean longer life.", aid: "pfs" },
  { id: "shrink", label: "Shrink the tumor, including in the brain", icon: Target, caveat: "Shrinkage does not guarantee longer survival.", aid: "orr" },
  { id: "feel_better", label: "Feel better", icon: Activity, caveat: "Quality of life is often under-reported in trials.", aid: "serious-adverse" },
  { id: "cure", label: "Aim for cure", icon: Pill, caveat: "Usually applies to early-stage disease.", aid: undefined },
];

export function ClinicalClaim({ c }: { c: Claim }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="text-[13px] font-semibold text-slate-900 dark:text-white">
          {c.endpoint}
          {c.assessor && <span className="font-normal text-slate-500"> · {c.assessor}</span>}
          <Cite id={c.id} />
        </div>
        <div className="flex flex-wrap gap-1">
          {c.evidence && <Badge className="!py-0 !text-[10px]">{c.evidence}</Badge>}
          {c.status === "corroborated" && <Badge tone="emerald" className="!py-0 !text-[10px]">Corroborated ×{c.validation_count}</Badge>}
          {c.status === "conflicted" && <Badge tone="amber" className="!py-0 !text-[10px]">Under review</Badge>}
        </div>
      </div>
      <div className="mt-0.5 text-xs text-slate-500">
        {c.population}
        {c.cutoff && ` · ${c.cutoff}`}
        {c.available_from && ` · public since ${monthLabel(c.available_from)}`}
      </div>
      <div className="mt-2">
        <ClaimValues claim={c} compact />
      </div>
    </div>
  );
}

function Section({ id, title, icon: Icon, children, sub }: { id: string; title: string; icon: typeof Pill; children: ReactNode; sub?: ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-36 p-5">
      <SectionTitle sub={sub}>
        <span className="flex items-center gap-2">
          <Icon className="h-5 w-5 text-brand-600" /> {title}
        </span>
      </SectionTitle>
      {children}
    </section>
  );
}

function ApprovalTimeline({ drug }: { drug: Drug }) {
  const { vault, claims } = useData();
  const dps = vault.decision_points.map((d) => ({ ...d, date: d.evidence_date + "-15", label: `${d.id}: Mom ${vault.oncology.treatments.find((t) => t.decision_point === d.id)?.display ?? ""}` }));
  type Ev = { date: string; kind: "approval" | "dp"; title: string; body?: string; claim?: string | null };
  const events: Ev[] = [
    ...(drug.approvals ?? []).map((a) => ({ date: a.date_iso, kind: "approval" as const, title: `${a.submission} · ${a.class}`, body: a.statement ?? "Approval letter not available from FDA", claim: a.claim })),
    ...dps.map((d) => ({ date: d.date, kind: "dp" as const, title: d.label, body: d.summary })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <ol className="relative ml-2 space-y-4 border-l-2 border-slate-200 pl-6 dark:border-slate-700">
      {events.map((e, i) => (
        <li key={i} className="relative">
          <span className={cx("absolute -left-[31px] top-1 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white dark:ring-slate-900", e.kind === "dp" ? "bg-ai-500" : "bg-amber-500")} />
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{e.kind === "dp" ? `≈ ${monthLabel(e.date)}` : dayLabel(e.date)}</div>
          <div className={cx("text-[13.5px] font-semibold", e.kind === "dp" ? "text-ai-700 dark:text-ai-100" : "text-slate-900 dark:text-white")}>
            {e.kind === "approval" ? "FDA approval" : "Decision point"} · {e.title}
            {e.claim && claims[e.claim] && <Cite id={e.claim} />}
          </div>
          {e.body && <p className="mt-0.5 line-clamp-4 text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400">{e.body}</p>}
        </li>
      ))}
    </ol>
  );
}

export function DrugPage() {
  const { id } = useParams();
  const { drugs, claims, trials, publications, app, vault } = useData();
  const prefs = usePrefs();
  const [goal, setGoal] = useState("shrink");
  const drug = id ? drugs[id] : undefined;
  if (!drug || drug.option) return <NotFound />;
  const v = prefs.vocabulary;
  const clinical = prefs.view === "clinical";
  const g = drug.goals![goal];
  const se = drug.side_effects!;
  const inMomHistory = vault.oncology.treatments.find((t) => t.drug === drug.id);
  const ic = drug.icon_chart!;
  const icClaim = claims[ic.claim];
  const icVal = parseFloat(String(icClaim.arms.find((a) => a.label === ic.arm)?.value ?? 0));
  const posts = app.community.filter((p) => p.cites.some((c) => claims[c]?.drug === drug.id));

  const nav = [
    ["overview", "Overview"],
    ["works", term(v, "works")],
    ["side-effects", term(v, "sideEffects")],
    ["studied", term(v, "whoStudied")],
    ["pharmacology", "Pharmacology"],
    ["approvals", "Approvals"],
    ["trials", "Trials & publications"],
    ["options", term(v, "options")],
    ["discussion", "Discussion"],
  ];

  return (
    <CitationScope>
      <div className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <Page className="!pb-0">
          <Crumbs items={drug.hierarchy ?? []} />
          <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl dark:text-white">
                {drug.name} <span className="font-medium text-slate-400">({drug.brand})</span>
              </h1>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone="emerald">FDA-approved</Badge>
                <Badge tone="brand">{drug.drug_class}</Badge>
                <Badge>{drug.modality}</Badge>
                {se.boxed && (
                  <Badge tone="rose">
                    <ShieldAlert className="h-3 w-3" /> Boxed warning
                  </Badge>
                )}
                {inMomHistory && (
                  <Badge tone="ai">
                    In Mom's history: line {inMomHistory.line}, ≈ {monthLabel(inMomHistory.start)}
                  </Badge>
                )}
              </div>
            </div>
            <div className="text-right text-xs text-slate-500">
              <div>{drug.manufacturer}</div>
              <a href={drug.label!.dailymed_url} target="_blank" rel="noreferrer" className="link">
                FDA label v{drug.label!.version}, effective {dayLabel(drug.label!.effective_date)} <ExternalLink className="inline h-3 w-3" />
              </a>
            </div>
          </div>
          <nav className="scrollbar-thin -mb-px mt-4 flex gap-1 overflow-x-auto">
            {nav.map(([a, l]) => (
              <a key={a} href={`#${a}`} onClick={(e) => { e.preventDefault(); document.getElementById(a)?.scrollIntoView({ behavior: "smooth" }); }} className="whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-sm font-medium text-slate-500 hover:border-slate-300 hover:text-slate-800 dark:hover:text-slate-200">
                {l}
              </a>
            ))}
          </nav>
        </Page>
      </div>

      <Page className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          <Section id="overview" title="Overview" icon={Pill}>
            <div className="space-y-2 text-[14.5px] leading-relaxed">
              <p>
                <TemplateText t={drug.plain_what!} />
              </p>
              <p>
                <TemplateText t={drug.plain_how!} />
              </p>
            </div>
            <div className="mt-4">
              <div className="label mb-2">Approved for (current FDA label)</div>
              <ul className="space-y-2">
                {drug.indications!.map((cid) => (
                  <li key={cid} className="rounded-xl bg-slate-50 p-3 text-[13px] leading-relaxed dark:bg-slate-800/50">
                    “{claims[cid].text}”<Cite id={cid} />
                  </li>
                ))}
              </ul>
            </div>
            {clinical && (
              <div className="mt-4 grid gap-2 text-xs text-slate-600 sm:grid-cols-2 dark:text-slate-400">
                <div>
                  <span className="label">Established pharmacologic class</span>
                  <div>{drug.label!.pharm_class_epc?.join(", ") || "Not indexed in openFDA"}</div>
                </div>
                <div>
                  <span className="label">Route</span>
                  <div>{drug.label!.route?.join(", ")}</div>
                </div>
              </div>
            )}
          </Section>

          <Section id="works" title={term(v, "works")} icon={Target} sub="Organized by what matters to you. Results describe people in trials, not predictions for one person.">
            <div className="mb-4 flex flex-wrap gap-2">
              {GOALS.map((x) => (
                <button key={x.id} onClick={() => setGoal(x.id)} className={cx("chip !px-3 !py-1.5 !text-[12.5px] transition", goal === x.id ? "border-brand-500 bg-brand-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300")}>
                  <x.icon className="h-3.5 w-3.5" /> {x.label}
                </button>
              ))}
            </div>
            {goal === "shrink" && !clinical && (
              <div className="mb-4 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/40">
                <IconArray value={icVal} label={ic.label} />
                <div className="mt-2 text-right">
                  <Cite id={ic.claim} />
                </div>
              </div>
            )}
            <div className="space-y-2 text-[14.5px] leading-relaxed">
              {g.plain.map((t, i) => (
                <p key={i}>
                  <TemplateText t={t} />
                </p>
              ))}
            </div>
            {g.claims.length === 0 && <Notice tone="sky" title="Missing evidence is stated, not filled in (AI-08)">No published results for this goal were found in the collected sources.</Notice>}
            <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
              <TriangleAlert className="h-3.5 w-3.5" /> {GOALS.find((x) => x.id === goal)!.caveat} {GOALS.find((x) => x.id === goal)!.aid && <Aid id={GOALS.find((x) => x.id === goal)!.aid!}>{" "}</Aid>}
            </p>
            {clinical && g.claims.length > 0 && (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {g.claims.map((cid) => (
                  <ClinicalClaim key={cid} c={claims[cid]} />
                ))}
              </div>
            )}
            {!clinical && g.claims.length > 0 && <p className="mt-3 text-xs text-slate-500">Switch View to <strong>Clinical</strong> in the header to see {g.claims.length} sourced results with confidence intervals, assessors, and data cut-offs.</p>}
            <div className="mt-4">
              <Notice tone="sky" icon={<BookOpen className="h-4 w-4" />} title="Not directly comparable">
                Results from different trials enrolled different people. Head-to-head comparisons are labeled as such. <Aid id="not-comparable" />
              </Notice>
            </div>
          </Section>

          <Section id="side-effects" title={term(v, "sideEffects")} icon={ShieldAlert}>
            {se.boxed && (
              <div className="mb-4 rounded-xl border-2 border-rose-300 bg-rose-50 p-4 dark:border-rose-800 dark:bg-rose-900/20">
                <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                  <ShieldAlert className="h-4 w-4" /> Boxed warning <Aid id="boxed-warning" />
                </div>
                <p className="mt-1 text-[13.5px] text-rose-900 dark:text-rose-100">
                  “{claims[se.boxed].text}”<Cite id={se.boxed} />
                </p>
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-3">
              {[se.serious, se.discontinuation, se.fatal].map((cid) => {
                const c = claims[cid];
                const it = c.items?.[0];
                return (
                  <div key={cid} className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/40">
                    <div className="text-xs text-slate-500">{it?.label}</div>
                    <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                      {it?.value_raw}% <Cite id={cid} />
                    </div>
                    <div className="text-[11px] text-slate-500">{c.population}</div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4">
              <div className="label mb-2">Most common side effects</div>
              <div className="space-y-1.5">
                {claims[se.common].items!.map((it) => (
                  <div key={it.label} className="flex items-center gap-3 text-[13px]">
                    <span className="w-56 shrink-0 truncate text-slate-700 dark:text-slate-300">{it.label}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <span className="block h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, Number(it.value))}%` }} />
                    </span>
                    <span className="w-10 text-right font-semibold tabular-nums">{it.value_raw}%</span>
                  </div>
                ))}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {claims[se.common].population} <Cite id={se.common} />
              </div>
            </div>
            {se.special.length > 0 && (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {se.special.map((cid) => (
                  <ClinicalClaim key={cid} c={claims[cid]} />
                ))}
              </div>
            )}
          </Section>

          <Section id="studied" title={term(v, "whoStudied")} icon={Users} sub="Trial populations compared with Mom's recorded facts (only minimal facets are used).">
            <div className="grid gap-3 md:grid-cols-2">
              {drug.who_studied!.filter((cid) => claims[cid]).map((cid) => (
                <ClinicalClaim key={cid} c={claims[cid]} />
              ))}
            </div>
            <div className="mt-4 rounded-xl border border-ai-100 bg-ai-50 p-4 text-[13px] dark:border-ai-700/40 dark:bg-ai-700/15">
              <div className="font-semibold text-ai-700 dark:text-ai-100">Compared with Mom</div>
              <ul className="mt-1.5 space-y-1 text-slate-700 dark:text-slate-300">
                <li>Woman: these trials enrolled women and men and did not report results separately by sex.</li>
                <li>East Asian ancestry: Asian patients were enrolled{drug.id === "alectinib" ? "; ALESIA enrolled only Asian patients" : drug.id === "lorlatinib" ? "; a study in China reports results after one earlier ALK pill" : ""}.</li>
                <li>Age 60-69: adults were enrolled with no upper age limit.</li>
                {drug.id === "trastuzumab-deruxtecan" && (
                  <li className="font-medium text-rose-700 dark:text-rose-300">
                    ALK-positive: the main lung trial excluded people with a known ALK fusion <Cite id="elig-dl02-elig-alk-excluded" />, and required prior platinum chemotherapy <Cite id="elig-dl02-elig-platinum" />, which is not in Mom's history.
                  </li>
                )}
              </ul>
            </div>
          </Section>

          <Section id="pharmacology" title="Pharmacology" icon={FlaskConical} sub="From the label's clinical pharmacology section (AI-12, STU-04).">
            <div className="space-y-2">
              {drug.pharmacology!.map((cid) => {
                const c = claims[cid];
                return (
                  <div key={cid} className="flex gap-3 rounded-xl bg-slate-50 p-3 text-[13px] dark:bg-slate-800/40">
                    <span className="w-36 shrink-0 font-semibold text-slate-600 dark:text-slate-400">
                      {c.endpoint} {c.endpoint === "Half-life" && <Aid id="half-life" />}
                    </span>
                    <span className="flex-1">
                      {c.items?.length ? c.items.map((i) => `${i.label}: ${i.value_raw}`).join(" · ") : `“${c.text}”`}
                      <Cite id={cid} />
                    </span>
                  </div>
                );
              })}
              <div className="flex gap-3 rounded-xl bg-slate-50 p-3 text-[13px] dark:bg-slate-800/40">
                <span className="w-36 shrink-0 font-semibold text-slate-600 dark:text-slate-400">How it's taken</span>
                <span className="flex-1">
                  “{claims[drug.dosing!].text}”<Cite id={drug.dosing!} />
                </span>
              </div>
            </div>
          </Section>

          <Section id="approvals" title="Approval and evidence timeline" icon={CalendarDays} sub="Every FDA action with the approval letter's own words. Purple marks Mom's decision points.">
            <ApprovalTimeline drug={drug} />
          </Section>

          <Section id="trials" title="Trials and publications" icon={BookOpen}>
            <div className="grid gap-2 md:grid-cols-2">
              {drug.trials!.map((t) => (
                <Link key={t} to={`/trial/${t}`} className="rounded-xl border border-slate-200 p-3 text-[13px] hover:border-brand-300 dark:border-slate-800">
                  <div className="font-semibold">{trials[t].plain_title}</div>
                  <div className="text-xs text-slate-500">
                    {t} · {trials[t].phases.map((p) => p.replace("PHASE", "Phase ")).join("/")} · {trials[t].status.replace(/_/g, " ").toLowerCase()}
                  </div>
                </Link>
              ))}
            </div>
            <ul className="mt-4 space-y-1.5 text-[13px]">
              {drug.publications!.map((p) => (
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
          </Section>

          <Section id="options" title={term(v, "options")} icon={Brain}>
            <div className="grid gap-2 sm:grid-cols-2">
              {drug.other_options!.map((o) => {
                const key = o.startsWith("trial-") ? null : o;
                if (!key) return null;
                const od = drugs[key];
                return (
                  <Link key={o} to={od.option ? `/option/${key}` : `/drug/${key}`} className="rounded-xl border border-slate-200 p-3 text-[13px] hover:border-brand-300 dark:border-slate-800">
                    <div className="font-semibold">{od.name}{od.brand ? ` (${od.brand})` : ""}</div>
                    <div className="text-xs text-slate-500">{od.kind ?? od.drug_class}</div>
                  </Link>
                );
              })}
              <Link to="/compare/alk-inhibitors" className="rounded-xl border border-dashed border-ai-200 p-3 text-[13px] text-ai-700 hover:border-ai-500 dark:border-ai-700 dark:text-ai-100">
                <div className="font-semibold">Compare ALK inhibitors</div>
                <div className="text-xs">Side-by-side class comparison</div>
              </Link>
            </div>
          </Section>

          <Section id="discussion" title="Discussion" icon={Users} sub="Community content is labeled and kept separate from curated evidence (UI-04).">
            {posts.length === 0 && <p className="text-sm text-slate-500">No discussion yet.</p>}
            {posts.map((p) => (
              <Link key={p.id} to={`/community#${p.id}`} className="block rounded-xl border border-rose-100 bg-rose-50/40 p-3 text-[13px] hover:border-rose-200 dark:border-rose-900/50 dark:bg-rose-900/10">
                <Badge tone="rose" className="!py-0 !text-[10px]">Community · illustrative</Badge>
                <div className="mt-1 font-semibold">{p.title}</div>
                <div className="text-xs text-slate-500">
                  {p.author} · {p.role} · ▲ {p.upvotes} · {p.comments} comments
                </div>
              </Link>
            ))}
          </Section>
          <SourcesList />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-32 lg:self-start">
          <div className="card p-4">
            <div className="label">Questions for your care team</div>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[13px] text-slate-700 dark:text-slate-300">
              {drug.id === "alectinib" && (
                <>
                  <li>How often will liver tests and brain scans be done?</li>
                  <li>What should we do about muscle pain or swelling?</li>
                </>
              )}
              {drug.id === "lorlatinib" && (
                <>
                  <li>Was the tumor re-tested for ALK resistance mutations before starting?</li>
                  <li>Who should we call about mood, memory, or sleep changes?</li>
                  <li>How will cholesterol and triglycerides be checked?</li>
                </>
              )}
              {drug.id === "trastuzumab-deruxtecan" && (
                <>
                  <li>Which HER2 test was done, and what did it show?</li>
                  <li>What breathing symptoms should we report right away?</li>
                  <li>Was ALK-positive cancer studied with this drug?</li>
                </>
              )}
              <li>Is palliative care available alongside this treatment?</li>
            </ul>
          </div>
          <Disclaimer />
          <div className="card p-4 text-xs text-slate-500">
            <div className="label mb-1">About this page</div>
            Built from verified claims. Label version {drug.label!.version} (effective {dayLabel(drug.label!.effective_date)}). Plain view targets a grade 6-8 reading level; Clinical view keeps full statistics.
          </div>
        </aside>
      </Page>
    </CitationScope>
  );
}
