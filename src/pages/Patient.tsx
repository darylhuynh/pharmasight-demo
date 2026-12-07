import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, EyeOff, Fingerprint, Flower2, KeyRound, Lock, Search, ShieldCheck, TriangleAlert } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { CitationScope, dayLabel, monthLabel } from "../lib/claims";
import type { VaultField } from "../lib/types";
import { Page } from "../components/Layout";
import { Cite, SourcesList } from "../components/evidence";
import { Badge, cx, Disclaimer, SectionTitle, Tabs } from "../components/ui";

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    recorded: ["Recorded", "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200"],
    computed: ["Computed", "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-900/30 dark:text-sky-200"],
    approximate: ["Approximate date", "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-900/30 dark:text-sky-200"],
    "approximate dates": ["Approximate dates", "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-900/30 dark:text-sky-200"],
    inferred: ["Inferred, please confirm", "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200"],
    "not recorded": ["Not recorded", "border-dashed border-slate-300 bg-white text-slate-500 dark:border-slate-600 dark:bg-slate-900"],
  };
  const [label, cls] = map[status] ?? [status, "border-slate-200 bg-slate-50 text-slate-600"];
  return <span className={cx("chip !py-0.5 !text-[10.5px]", cls)}>{label}</span>;
}

function FieldRow({ f }: { f: VaultField }) {
  const name = f.field ?? f.test ?? f.site ?? f.term;
  const value = f.value ?? f.result;
  return (
    <div className="grid grid-cols-1 gap-1 border-b border-slate-100 py-2.5 last:border-0 sm:grid-cols-[220px_1fr_auto] sm:items-start dark:border-slate-800">
      <div className="text-[13px] font-medium text-slate-600 dark:text-slate-400">
        {name}
        {f.timepoint && <span className="block text-[11px] font-normal text-slate-400">{f.timepoint}</span>}
      </div>
      <div className="text-[13.5px]">
        {value ? <span className="font-medium text-slate-900 dark:text-white">{value}</span> : <span className="text-slate-400">—</span>}
        {f.note && <span className="block text-xs text-slate-500">{f.note}</span>}
        {f.subtype && <span className="block text-xs text-slate-500">{f.subtype}</span>}
        {f.matters_for && (
          <span className="mt-0.5 block text-xs text-amber-700 dark:text-amber-300">
            Why it matters: {f.matters_for}
            {f.evidence_claim && <Cite id={f.evidence_claim} />}
          </span>
        )}
      </div>
      <div>
        <StatusPill status={f.status} />
      </div>
    </div>
  );
}

export function PatientPage() {
  const { vault, reviews, app } = useData();
  const prefs = usePrefs();
  const [tab, setTab] = useState<"timeline" | "profile" | "missing" | "audit" | "privacy">("timeline");
  useEffect(() => {
    prefs.logVaultRead("Opened Mom's vault record");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const groups: [string, VaultField[]][] = [
    ["Diagnosis", vault.oncology.diagnosis],
    ["Biomarkers and tests", vault.oncology.biomarkers],
    ["Metastatic sites", vault.oncology.metastatic_sites],
    ["Demographics", vault.core.demographics],
    ["Body measures", vault.core.body],
    ["Function", vault.core.function],
    ["Comorbidities and organ function", vault.core.comorbidities],
    ["Lifestyle", vault.core.lifestyle],
    ["Medications", vault.core.medications],
    ["Exploratory attributes", vault.core.exploratory],
    ["Side effects", vault.oncology.adverse_events],
    ["Care context", vault.oncology.care_context],
    ["Goals and preferences", vault.core.goals],
  ];
  const allFields = groups.flatMap(([g, fs]) => fs.map((f) => ({ ...f, group: g })));
  const missing = allFields.filter((f) => f.status === "not recorded" || f.status === "inferred");

  return (
    <CitationScope>
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 text-white">
        <Page className="!py-8">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Lock className="h-3.5 w-3.5" /> Protected health vault · personal tenant · visible only to {vault.tenant.owner_display}
          </div>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">{vault.patient.nickname}</h1>
              <p className="mt-1 text-slate-300">
                {vault.patient.relationship} · ALK-positive non-small cell lung cancer · retrospective review
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs">Born {vault.core.demographics[0].value}</span>
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs">Female · East Asian (Chinese)</span>
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs">Blood type O</span>
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs">Dates are approximate</span>
              </div>
            </div>
            <div className="grid gap-1.5 text-xs text-slate-300">
              <span className="flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" /> {vault.tenant.isolation}
              </span>
              <span className="flex items-center gap-1.5">
                <Fingerprint className="h-3.5 w-3.5" /> Consent {dayLabel(vault.tenant.consent.recorded_at.slice(0, 10))}, policy {vault.tenant.consent.policy_version}
              </span>
              <span className="flex items-center gap-1.5">
                <EyeOff className="h-3.5 w-3.5" /> Never used for Trending, model training, sponsors, or other tenants
              </span>
            </div>
          </div>
        </Page>
      </div>
      <Page>
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-violet-200 bg-violet-50/60 p-4 text-[13.5px] text-violet-900 dark:border-violet-900 dark:bg-violet-900/15 dark:text-violet-100">
          <Flower2 className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <div className="font-semibold">In memory</div>
            This is a retrospective review. It explains what the evidence said at each decision, in plain language, to help the family understand. It never says what "should have" happened.{" "}
            <a href={app.support[0].url} target="_blank" rel="noreferrer" className="underline">
              Grief and bereavement support
            </a>{" "}
            is available.
          </div>
        </div>

        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "timeline", label: "Timeline and reviews" },
            { id: "profile", label: "Clinical profile" },
            { id: "missing", label: `Missing data (${missing.length})` },
            { id: "audit", label: "Vault audit log" },
            { id: "privacy", label: "Privacy and data minimization" },
          ]}
        />

        {tab === "timeline" && (
          <div className="mt-5 space-y-5">
            <div className="card overflow-x-auto p-5">
              <SectionTitle sub="Lines of therapy as entered by Irene. Month-and-year dates only (VLT-15).">Treatment timeline</SectionTitle>
              <div className="relative min-w-[640px] pt-6">
                <div className="absolute left-0 right-0 top-[38px] h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
                <div className="relative grid grid-cols-[2fr_1.2fr_0.6fr] gap-3">
                  {vault.oncology.treatments.map((t, i) => (
                    <div key={t.line}>
                      <div className={cx("h-4 rounded-full", i === 0 ? "bg-teal-500" : i === 1 ? "bg-indigo-500" : "bg-rose-500")} />
                      <div className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Line {t.line} · ≈ {monthLabel(t.start)} to {monthLabel(t.stop)}
                      </div>
                      <Link to={`/drug/${t.drug}`} className="mt-0.5 block text-[14px] font-semibold text-slate-900 hover:text-brand-700 dark:text-white">
                        {t.display}
                      </Link>
                      <div className="text-xs text-slate-500">{t.best_response}</div>
                      <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">Stopped: {t.stop_reason}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {reviews.decision_points.map((r) => {
                const tr = vault.oncology.treatments.find((t) => t.decision_point === r.id)!;
                return (
                  <div key={r.id} className="card flex flex-col p-5">
                    <div className="flex items-center justify-between">
                      <Badge tone="ai">{r.id}</Badge>
                      <span className="text-xs text-slate-500">≈ {r.evidence_date_label} · age {r.age_at_decision}</span>
                    </div>
                    <h3 className="mt-2 font-semibold text-slate-900 dark:text-white">{r.title}</h3>
                    <p className="text-[13px] text-slate-600 dark:text-slate-400">{r.summary}</p>
                    <p className="mt-2 text-[13px]">
                      Chosen: <strong>{tr.display}</strong>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {r.facets.map((f) => (
                        <span key={f} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10.5px] text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          {f}
                        </span>
                      ))}
                    </div>
                    <div className="mt-2 text-xs text-slate-500">
                      {r.options.length} options compared · {r.missing_data.length} missing-data flags
                    </div>
                    <div className="mt-auto flex flex-wrap gap-2 pt-4">
                      <Link to={`/patients/mom/review/${r.id}`} className="btn-primary !py-1.5 text-xs">
                        Open review <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                      <Link to={`/search?patient=mom&dp=${r.id}`} className="btn-outline !py-1.5 text-xs">
                        <Search className="h-3.5 w-3.5" /> Search for Mom
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "profile" && (
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            {groups.map(([g, fs]) => (
              <div key={g} className="card p-5">
                <SectionTitle>{g}</SectionTitle>
                {fs.map((f, i) => (
                  <FieldRow key={i} f={f} />
                ))}
              </div>
            ))}
            <p className="text-xs text-slate-500 lg:col-span-2">Aligned with HL7 FHIR mCODE and US Core (VP-03). "Not tested" or "not recorded" is never treated as negative.</p>
          </div>
        )}

        {tab === "missing" && (
          <div className="mt-5 space-y-3">
            <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
              <TriangleAlert className="mt-0.5 h-4 w-4 text-amber-500" /> These details would change the matches and reviews. Adding them (for example from a pathology or NGS report) makes the comparison more specific.
            </div>
            {missing.map((f, i) => (
              <div key={i} className="card flex flex-wrap items-start justify-between gap-3 p-4">
                <div>
                  <div className="text-[13.5px] font-semibold">{f.field ?? f.test ?? f.site ?? f.term}</div>
                  <div className="text-xs text-slate-500">{f.group}{f.timepoint ? ` · ${f.timepoint}` : ""}</div>
                  {(f.matters_for || f.note) && (
                    <div className="mt-1 text-[13px] text-slate-700 dark:text-slate-300">
                      {f.matters_for ?? f.note}
                      {f.evidence_claim && <Cite id={f.evidence_claim} />}
                    </div>
                  )}
                </div>
                <StatusPill status={f.status} />
              </div>
            ))}
          </div>
        )}

        {tab === "audit" && (
          <div className="card mt-5 p-5">
            <SectionTitle sub="Every read, write, export, and patient-context search is logged inside the tenant (VLT-11). Retained 6 years by default.">Vault audit log</SectionTitle>
            <table className="w-full text-left text-[13px]">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-2 font-medium">When (UTC)</th>
                  <th className="py-2 font-medium">Actor</th>
                  <th className="py-2 font-medium">Action</th>
                  <th className="py-2 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody>
                {prefs.vaultReads.map((r, i) => (
                  <tr key={`s${i}`} className="border-t border-slate-100 bg-brand-50/40 dark:border-slate-800 dark:bg-brand-900/10">
                    <td className="py-2 pr-3 font-mono text-[11px]">{r.at.replace("T", " ").slice(0, 19)}</td>
                    <td className="py-2 pr-3">Irene Au</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">vault.read</td>
                    <td className="py-2">{r.what} <span className="text-[10px] text-brand-700">(this session)</span></td>
                  </tr>
                ))}
                {[...vault.audit_log].reverse().map((e, i) => (
                  <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-2 pr-3 font-mono text-[11px]">{e.at.replace("T", " ").slice(0, 19)}</td>
                    <td className="py-2 pr-3">{e.actor}</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">{e.action}</td>
                    <td className="py-2">{e.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "privacy" && (
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <div className="card p-5">
              <SectionTitle>What is stored, and what is not</SectionTitle>
              <table className="w-full text-left text-[13px]">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-2 font-medium">Data</th>
                    <th className="py-2 font-medium">Stored as</th>
                    <th className="py-2 font-medium">Never stored</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["Name", "Nickname “Mom”", "Real name"],
                    ["Age", "Birth year (1957)", "Full date of birth"],
                    ["Location", "Country (United States)", "City, street, ZIP"],
                    ["Event dates", "Month and year", "Exact day"],
                    ["Identifiers", "Nothing", "Phone, email, record numbers, photos"],
                    ["Uploaded reports (P2)", "Extracted fields after redaction", "The original file"],
                  ].map((r) => (
                    <tr key={r[0]} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-2 pr-2 font-medium">{r[0]}</td>
                      <td className="py-2 pr-2">{r[1]}</td>
                      <td className="py-2 text-slate-500">{r[2]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card space-y-3 p-5 text-[13.5px]">
              <SectionTitle>How the vault protects Mom's data</SectionTitle>
              <p className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> Separate database cluster on an isolated network, reachable only through the vault service, with a per-member encryption key and field-level encryption for test results.
              </p>
              <p className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> Searches "for Mom" send only minimal facets: ALK-positive, NSCLC, metastatic, line of therapy, brain metastases, female, age band, East Asian.
              </p>
              <p className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> Language-model calls on vault data use a zero-retention endpoint; prompts and outputs stay in the tenant.
              </p>
              <p className="flex gap-2 text-amber-700 dark:text-amber-300">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> Demo note: this static site loads Mom's record from a file so the review can be shown without a backend. In the product, vault data is never served publicly, indexed, or cached (VLT-09).
              </p>
            </div>
          </div>
        )}
        <div className="mt-6 space-y-4">
          <Disclaimer />
          <SourcesList />
        </div>
      </Page>
    </CitationScope>
  );
}
