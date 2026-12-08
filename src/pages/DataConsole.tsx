import { useMemo, useState } from "react";
import { marked } from "marked";
import { Archive, ArrowRight, CircleCheck, Database, ExternalLink, FileSearch, GitMerge, ScrollText, ShieldCheck, TriangleAlert, Workflow } from "lucide-react";
import { useData, useLoaded } from "../lib/data";
import { CitationScope, dayLabel, sourceShort } from "../lib/claims";
import { ARCHIVE_BASE } from "../lib/config";
import { TabBar } from "../components/Shell";
import { useEvidence } from "../components/evidence";
import { Badge, cx, Notice, SectionTitle, Stat } from "../components/ui";

type Tab = "overview" | "pipeline" | "sources" | "ingestion" | "claims" | "conflicts";

function bytes(n: number) {
  return n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`;
}

export function DataPage() {
  const { quality, claimList, claims } = useData();
  const sources = useLoaded("sources");
  const ingestion = useLoaded("ingestion");
  const conflicts = useLoaded("conflicts");
  const open = useEvidence();
  const [tab, setTab] = useState<Tab>("overview");
  const [pb, setPb] = useState<string>(sources[0].id);
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState("all");
  const run = ingestion.runs[ingestion.runs.length - 1];

  const filtered = useMemo(() => {
    const f = filter.toLowerCase();
    return claimList.filter((c) => (status === "all" || c.status === status) && (!f || (c.id + c.endpoint + c.source.quote + (c.drug ?? "") + (c.trial ?? "")).toLowerCase().includes(f)));
  }, [claimList, filter, status]);

  const stages = [
    { name: "Fetch", detail: `${quality.archive_documents} documents from ${sources.filter((x) => x.active).length} official sources, identified user agent, polite rate limits`, icon: Database },
    { name: "Archive", detail: "Stored exactly as retrieved with URL, time, SHA-256, size (ING-06)", icon: Archive },
    { name: "Extract", detail: "Trials, label sections and tables, approval letters, abstracts", icon: FileSearch },
    { name: "Claims", detail: `${quality.claims_total} atomic claims, each tied to a source passage or JSON pointer`, icon: ScrollText },
    { name: "Reconcile", detail: `${quality.corroborated_claims} corroborated, ${quality.conflicts_open} conflicts, ${quality.context_records} not-a-conflict records`, icon: GitMerge },
    { name: "Verify", detail: `${quality.claims_passed}/${quality.claims_total} re-checked against the archive`, icon: ShieldCheck },
    { name: "Publish", detail: "Static JSON for this site; reviews written to the vault", icon: Workflow },
  ];

  return (
    <CitationScope>
      <div className="mx-auto max-w-[1120px] px-4 py-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Badge tone="violet">Admin view · data steward and medical reviewer</Badge>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Data, sources, and quality</h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-500">How every fact in this demo was gathered from reputable sources, archived, extracted, cross-checked, and verified. This is the proof point that the evidence is real.</p>
          </div>
          <div className="text-right text-xs text-slate-500">
            Verified {dayLabel(quality.generated_at.slice(0, 10))}
            <br />
            Last ingestion: {run?.status} in {run?.duration_s}s
          </div>
        </div>
        <TabBar<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "overview", label: "Overview" },
            { id: "pipeline", label: "Pipeline" },
            { id: "sources", label: "Sources and playbooks" },
            { id: "ingestion", label: "Ingestion runs" },
            { id: "claims", label: `Claims (${claimList.length})` },
            { id: "conflicts", label: `Conflicts (${conflicts.conflicts.length})` },
          ]}
        />

        {tab === "overview" && (
          <div className="mt-5 space-y-5">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Verifier pass rate" value={`${quality.verifier_pass_rate}%`} sub={`${quality.claims_passed} of ${quality.claims_total} claims`} tone="emerald" />
              <Stat label="Citation coverage" value={`${quality.citation_coverage}%`} sub="No source, no display" tone="emerald" />
              <Stat label="Archived documents" value={quality.archive_documents} sub={`${quality.archive_integrity_failures.length} integrity failures`} tone="brand" />
              <Stat label="Corroborated claims" value={quality.corroborated_claims} sub={`Up to ${quality.max_validation_count} independent sources`} />
              <Stat label="Open conflicts" value={quality.conflicts_open} sub={`${quality.conflicts_high} high severity`} tone="amber" />
              <Stat label="Not-a-conflict records" value={quality.context_records} sub="Different data cut-offs" />
              <Stat label="Median freshness" value={`${quality.freshness_hours_median} h`} sub="Daily cadence target: under 24 h" />
              <Stat label="Ingestion failures" value={quality.ingestion_failures.length} sub="Logged, not hidden (ING-09)" tone={quality.ingestion_failures.length ? "amber" : "emerald"} />
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="card p-5">
                <SectionTitle>Claims by source</SectionTitle>
                {Object.entries(quality.claims_by_source)
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, v]) => (
                    <div key={k} className="mb-2 flex items-center gap-3 text-[13px]">
                      <span className="w-52 shrink-0 truncate">{k}</span>
                      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <span className="block h-full rounded-full bg-brand-500" style={{ width: `${(100 * v) / quality.claims_total}%` }} />
                      </span>
                      <span className="w-10 text-right font-semibold tabular-nums">{v}</span>
                    </div>
                  ))}
              </div>
              <div className="card p-5">
                <SectionTitle>Claim status</SectionTitle>
                {Object.entries(quality.claims_by_status).map(([k, v]) => (
                  <div key={k} className="mb-2 flex items-center gap-3 text-[13px]">
                    <span className="w-32 shrink-0 capitalize">{k}</span>
                    <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <span className={cx("block h-full rounded-full", k === "conflicted" ? "bg-amber-500" : k === "corroborated" ? "bg-emerald-500" : "bg-slate-400")} style={{ width: `${(100 * v) / quality.claims_total}%` }} />
                    </span>
                    <span className="w-10 text-right font-semibold tabular-nums">{v}</span>
                  </div>
                ))}
                <p className="mt-3 text-xs text-slate-500">Corroborated means two or more independent documents report the same value for the same analysis (DQ-01). Single-source claims are still verified against their source.</p>
              </div>
            </div>
            {quality.ingestion_failures.length > 0 && (
              <Notice tone="amber" title="Ingestion failures in the last run">
                {quality.ingestion_failures.map((f) => (
                  <div key={f.id} className="text-[13px]">
                    <code>{f.id}</code>: {f.error} {f.url && <a className="underline" href={f.url} target="_blank" rel="noreferrer">(link)</a>}
                  </div>
                ))}
                <div className="mt-1 text-xs">A broken link at FDA. The run is marked partial and the gap is shown, not papered over.</div>
              </Notice>
            )}
          </div>
        )}

        {tab === "pipeline" && (
          <div className="mt-5 space-y-5">
            <div className="grid gap-3 md:grid-cols-7">
              {stages.map((s, i) => (
                <div key={s.name} className="relative">
                  <div className="card h-full p-4">
                    <s.icon className="h-5 w-5 text-brand-600" />
                    <div className="mt-2 font-semibold">{s.name}</div>
                    <div className="mt-1 text-xs text-slate-500">{s.detail}</div>
                  </div>
                  {i < stages.length - 1 && <ArrowRight className="absolute -right-3 top-1/2 z-10 hidden h-4 w-4 -translate-y-1/2 text-slate-300 md:block" />}
                </div>
              ))}
            </div>
            <div className="card p-5 text-[13.5px] leading-relaxed">
              <SectionTitle>How the language model is (and is not) used</SectionTitle>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400">In this POC</div>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    <li>A declarative spec says <em>where</em> each fact lives (JSON pointer, label table row, or a pattern over verbatim text). It never contains a result value.</li>
                    <li>Plain-language text uses templates whose numbers are bound to claims; the build fails if a template contains a typed number.</li>
                    <li>Label facts are dated by the earliest archived FDA label version that contains the passage, so reviews only count evidence that existed at the decision date.</li>
                  </ul>
                </div>
                <div>
                  <div className="font-semibold text-brand-700 dark:text-brand-300">In production (design 12.3)</div>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    <li>Agents extract and link claims inside the source allowlist; a grounded model writes summaries from retrieved claims only.</li>
                    <li>The same verifier blocks any sentence whose numbers or entities are not in the supplied claims, falling back to template text.</li>
                    <li>The pipeline repository refreshes the data with <code>poc/pipeline/run_all.sh --fetch</code>.</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "sources" && (
          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
            <div className="card overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Source</th>
                    <th className="px-2 py-2.5 font-medium">Class</th>
                    <th className="px-2 py-2.5 font-medium">Tier</th>
                    <th className="px-2 py-2.5 font-medium">Docs</th>
                    <th className="px-2 py-2.5 font-medium">Claims</th>
                  </tr>
                </thead>
                <tbody>
                  {sources.map((s) => (
                    <tr key={s.id} onClick={() => setPb(s.id)} className={cx("cursor-pointer border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40", pb === s.id && "bg-brand-50/60 dark:bg-brand-900/20")}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{s.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {s.publisher} · {s.terms_status}
                        </div>
                      </td>
                      <td className="px-2 py-2.5">
                        <Badge tone={s.access_class === "A" ? "emerald" : s.access_class === "B" ? "sky" : s.access_class === "C" ? "amber" : "rose"}>{s.access_class}</Badge>
                      </td>
                      <td className="px-2 py-2.5 text-xs">{s.trust_label}</td>
                      <td className="px-2 py-2.5 tabular-nums">{s.active ? s.documents : <span className="text-slate-400">inactive</span>}</td>
                      <td className="px-2 py-2.5 tabular-nums">{s.claims}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-slate-100 p-3 text-[11px] text-slate-500 dark:border-slate-800">Access classes: A automatic, B free registration, C agreement, D paid license, E manual review (design 11.2). Reddit, social media, and general web search are excluded (ING-03).</p>
            </div>
            <div className="card p-5">
              {(() => {
                const s = sources.find((x) => x.id === pb)!;
                return (
                  <>
                    <div className="flex items-center justify-between">
                      <div className="label">Playbook (ING-04) · {s.playbook}</div>
                      <Badge>{s.cadence}</Badge>
                    </div>
                    <div className="markdown mt-2 text-[13px] leading-relaxed" dangerouslySetInnerHTML={{ __html: marked.parse(s.playbook_md ?? "No playbook.") as string }} />
                  </>
                );
              })()}
            </div>
          </div>
        )}

        {tab === "ingestion" && (
          <div className="mt-5 space-y-5">
            <div className="card overflow-x-auto p-5">
              <SectionTitle>Runs</SectionTitle>
              <table className="w-full text-left text-[13px]">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-2 font-medium">Run (UTC)</th>
                    <th className="py-2 font-medium">Mode</th>
                    <th className="py-2 font-medium">Status</th>
                    <th className="py-2 font-medium">Duration</th>
                    <th className="py-2 font-medium">Fetched / skipped / failed</th>
                  </tr>
                </thead>
                <tbody>
                  {[...ingestion.runs].reverse().map((r) => {
                    const t = Object.values(r.per_source).reduce((a, s) => ({ f: a.f + s.fetched, s: a.s + s.skipped, x: a.x + s.failed }), { f: 0, s: 0, x: 0 });
                    return (
                      <tr key={r.run_id} className="border-t border-slate-100 dark:border-slate-800">
                        <td className="py-2 font-mono text-[11px]">{r.run_id}</td>
                        <td className="py-2">{r.mode}</td>
                        <td className="py-2">
                          <Badge tone={r.status === "success" ? "emerald" : "amber"}>{r.status}</Badge>
                        </td>
                        <td className="py-2 tabular-nums">{r.duration_s}s</td>
                        <td className="py-2 tabular-nums">
                          {t.f} / {t.s} / {t.x}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="card overflow-x-auto p-5">
              <SectionTitle sub={ARCHIVE_BASE ? "Immutable raw archive. Click a document to open the archived copy." : "Immutable raw archive, kept in the private pipeline repository. Each row links to the original source."}>Archived documents ({ingestion.documents.length})</SectionTitle>
              <table className="w-full text-left text-[12.5px]">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-2 font-medium">Document</th>
                    <th className="py-2 font-medium">Retrieved</th>
                    <th className="py-2 font-medium">Size</th>
                    <th className="py-2 font-medium">SHA-256</th>
                    <th className="py-2 font-medium">Origin</th>
                  </tr>
                </thead>
                <tbody>
                  {ingestion.documents.map((d) => (
                    <tr key={d.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-1.5 pr-2">
                        {ARCHIVE_BASE ? (
                          <a href={ARCHIVE_BASE + d.path} target="_blank" rel="noreferrer" className="font-mono text-[11.5px] hover:underline">
                            {d.id}
                          </a>
                        ) : (
                          <span className="font-mono text-[11.5px]">{d.id}</span>
                        )}
                      </td>
                      <td className="py-1.5 pr-2 font-mono text-[11px]">{d.retrieved_at.slice(0, 16).replace("T", " ")}</td>
                      <td className="py-1.5 pr-2 tabular-nums">{bytes(d.bytes)}</td>
                      <td className="py-1.5 pr-2 font-mono text-[11px] text-slate-500">{d.sha256.slice(0, 12)}…</td>
                      <td className="py-1.5">
                        <a href={d.url} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-brand-600">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "claims" && (
          <div className="mt-5 space-y-3">
            <div className="flex flex-wrap gap-2">
              <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter claims (for example CROWN, ILD, NCT04644237)" className="min-w-[260px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                <option value="all">All statuses</option>
                <option value="corroborated">Corroborated</option>
                <option value="conflicted">Conflicted</option>
                <option value="single-source">Single source</option>
              </select>
            </div>
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-[12.5px]">
                <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-3 py-2 font-medium">Claim</th>
                    <th className="px-3 py-2 font-medium">Source</th>
                    <th className="px-3 py-2 font-medium">Quote</th>
                    <th className="px-3 py-2 font-medium">Public since</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 120).map((c) => (
                    <tr key={c.id} onClick={() => open(c.id)} className="cursor-pointer border-t border-slate-100 align-top hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2">
                        <div className="font-mono text-[11px]">{c.id}</div>
                        <div className="text-slate-500">{c.endpoint}</div>
                      </td>
                      <td className="px-3 py-2">
                        {c.source.source_name}
                        <div className="max-w-[220px] truncate text-[11px] text-slate-500">{sourceShort(c)}</div>
                      </td>
                      <td className="max-w-[360px] px-3 py-2 text-slate-600 dark:text-slate-400">
                        <span className="line-clamp-2">{c.source.quote}</span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{c.available_from ?? "—"}</td>
                      <td className="px-3 py-2">
                        <span className="flex items-center gap-1">
                          <CircleCheck className="h-3.5 w-3.5 text-emerald-500" />
                          <Badge tone={c.status === "corroborated" ? "emerald" : c.status === "conflicted" ? "amber" : "slate"} className="!py-0 !text-[10px]">
                            {c.status}
                            {c.validation_count > 1 ? ` ×${c.validation_count}` : ""}
                          </Badge>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length > 120 && <p className="p-3 text-xs text-slate-500">Showing 120 of {filtered.length}. Refine the filter.</p>}
            </div>
          </div>
        )}

        {tab === "conflicts" && (
          <div className="mt-5 space-y-5">
            {conflicts.conflicts.map((cf) => (
              <div key={cf.id} className={cx("card p-5", cf.severity === "high" && "ring-2 ring-amber-400/50")}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TriangleAlert className="h-5 w-5 text-amber-500" />
                    <span className="font-semibold">{cf.id}</span>
                    <Badge tone={cf.severity === "high" ? "rose" : "amber"}>{cf.severity} severity</Badge>
                    <Badge>{cf.status}</Badge>
                  </div>
                  <div className="text-xs text-slate-500">
                    Queue: {cf.reviewer_queue} · {cf.cutoff}
                  </div>
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-500">{cf.group}</div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {cf.claims.map((c) => (
                    <button key={c.id} onClick={() => open(c.id)} className={cx("rounded-xl border p-3 text-left text-[12.5px] hover:shadow-card", cf.displayed_claim === c.id ? "border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-900/10" : "border-slate-200 dark:border-slate-800")}>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{c.source}</span>
                        {cf.displayed_claim === c.id && <Badge tone="emerald" className="!py-0 !text-[10px]">Shown while unresolved</Badge>}
                      </div>
                      <div className="mt-1 text-slate-600 dark:text-slate-400">“{c.quote}”</div>
                    </button>
                  ))}
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="text-[12.5px]">
                    <tbody>
                      {Object.entries(cf.values).map(([k, v]) => (
                        <tr key={k}>
                          <td className="pr-4 text-slate-500">{k}</td>
                          <td className="pr-4 font-semibold tabular-nums">{v[0]}</td>
                          <td className="pr-4 text-slate-400">vs</td>
                          <td className="font-semibold tabular-nums">{v[1]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-[13px] text-slate-700 dark:text-slate-300">{cf.note}</p>
                <p className="mt-1 text-xs text-slate-500">{cf.rule}.</p>
              </div>
            ))}
            <div className="card p-5">
              <SectionTitle sub="Same trial and endpoint, different data cut-offs. Stored together with context labels instead of being flagged (DQ-05).">Not a conflict ({conflicts.context.length})</SectionTitle>
              <ul className="space-y-2 text-[12.5px]">
                {conflicts.context.map((c, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/40">
                    <code className="text-[11px]">{c.group}</code>
                    {c.claims.map((id, j) => (
                      <button key={id} onClick={() => open(id)} className="rounded-md bg-white px-2 py-0.5 text-[11.5px] shadow-sm hover:text-brand-700 dark:bg-slate-900">
                        {claims[id].source.source_name}: {c.cutoffs[j]}
                      </button>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </CitationScope>
  );
}
