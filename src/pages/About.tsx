import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CircleCheck, CircleDashed, ExternalLink, FlaskConical, MonitorSmartphone } from "lucide-react";
import { useData } from "../lib/data";
import { DESIGN_DOC_URL } from "../lib/config";
import { Page } from "../components/Layout";
import { Badge, cx, SectionTitle, Stat } from "../components/ui";

type Status = "real" | "simulated" | "planned";
const REQS: { id: string; text: string; status: Status; where?: string; route?: string }[] = [
  { id: "SRCH-01", text: "One search bar for drugs, treatments, trials, and results", status: "real", where: "Home", route: "/" },
  { id: "SRCH-02", text: "Free text translated into intent and ontology concepts", status: "real", where: "Search", route: "/search?q=oncology%20lung%20cancer%20woman%20age%2063%20Chinese" },
  { id: "SRCH-04", text: "Always return closest matches and say what was widened", status: "real", where: "Search (try 'EGFR lung cancer brain mets trials')", route: "/search?q=EGFR%20lung%20cancer%20brain%20mets%20trials" },
  { id: "SRCH-05", text: "Match % with per-facet breakdown (weighted facet match)", status: "real", where: "Every result card, 'Why this score'" },
  { id: "SRCH-07", text: "Editable 'We understood your search as' chips", status: "real", where: "Search" },
  { id: "SRCH-08", text: "Demographics mapped to trial-reported categories", status: "real", where: "'Chinese' to East Asian; '63F' to woman, 60-69" },
  { id: "SRCH-12", text: "Refinement prompts for missing facts", status: "real", where: "Search" },
  { id: "SRCH-14", text: "Search within any result", status: "real", where: "Result cards" },
  { id: "SRCH-15", text: "Pause, delete, or clear history", status: "simulated", where: "Settings", route: "/settings#history" },
  { id: "SRCH-16", text: "Never infer a sub-type from demographics", status: "real", where: "Search note under chips" },
  { id: "SRCH-18", text: "Cap Match % at 40 when content excludes a stated facet", status: "real", where: "Alectinib after alectinib; Enhertu lung trial excludes ALK" },
  { id: "SRCH-19", text: "'Good match?' feedback", status: "simulated", where: "Result cards" },
  { id: "TAX-02", text: "Consumer, Clinical, Research vocabularies", status: "real", where: "Header 'Words' toggle" },
  { id: "TAX-03/04", text: "Graph hierarchy with faceted Level 3", status: "real", where: "Curated facets (ALK, HER2-mutant, HER2 IHC 3+, stage, line)" },
  { id: "AI-01 to AI-08", text: "Concise, grounded, cited summaries with evidence level and cut-off; missing evidence stated", status: "real", where: "Search summary, drug pages", route: "/drug/lorlatinib" },
  { id: "AI-03", text: "Plain and Clinical views", status: "real", where: "Header 'View' toggle" },
  { id: "AI-04", text: "Natural frequencies with icon charts", status: "real", where: "Drug pages, 'Shrink the tumor' goal" },
  { id: "AI-09/10", text: "Treatment detail organized by user goal", status: "real", where: "Drug pages" },
  { id: "AI-12, STU-04", text: "Pharmacology from the label's clinical pharmacology section", status: "real", where: "Drug pages" },
  { id: "STU-03", text: "Learning aids (tap-for-definition)", status: "real", where: "(?) icons across the site" },
  { id: "STU-05", text: "Drug-class comparison with 'not directly comparable' notice", status: "real", where: "ALK inhibitors", route: "/compare/alk-inhibitors" },
  { id: "STU-07", text: "Approval and evidence timeline", status: "real", where: "Drug pages (P2 in the design, shown early)" },
  { id: "FEED-01/03/09", text: "Trending for you, newest first, with a Trending everywhere tab", status: "real", where: "Home (live source activity)" },
  { id: "FEED-07", text: "'Why am I seeing this?'", status: "real", where: "Home" },
  { id: "CNT-02/05/06", text: "Comments, votes, rewards; unsourced and moderation labels", status: "simulated", where: "Community (illustrative posts)", route: "/community" },
  { id: "RWD-01 to RWD-09", text: "Rewards store with verified opt-in credit", status: "simulated", where: "Settings, Community" },
  { id: "CNS-01 to CNS-06", text: "Data-use consent with affirmative choice", status: "simulated", where: "Settings" },
  { id: "VP-01 to VP-03", text: "Virtual patient with mCODE-style profile and explicit test status", status: "real", where: "Mom", route: "/patients/mom" },
  { id: "VP-04 to VP-06", text: "Time-anchored decision-point reviews, informational only", status: "real", where: "Mom's reviews", route: "/patients/mom/review/DP3" },
  { id: "VP-07", text: "Criterion-by-criterion trial eligibility", status: "real", where: "Reviews (P2 in the design, shown early)" },
  { id: "VLT-11/12/15", text: "Vault audit log, minimal facets for patient search, data minimization", status: "simulated", where: "Mom's vault tabs" },
  { id: "ING-01 to ING-13", text: "Scheduled ingestion, archive, playbooks, allowlist", status: "real", where: "Data and sources", route: "/data" },
  { id: "DQ-01/02/05/06", text: "Corroboration counts, conflict log, like-for-like comparison, precedence", status: "real", where: "Data and sources: Conflicts" },
  { id: "DQ-04/07/10", text: "Every fact referenced; automated verifier; quality dashboard", status: "real", where: "Evidence drawer, Data and sources" },
  { id: "DQ-09", text: "'Report an error' on every fact", status: "simulated", where: "Evidence drawer" },
  { id: "SEC-01/02", text: "AI crawler opt-out (robots.txt, noai, TDM reservation)", status: "real", where: "robots.txt, page meta tags" },
  { id: "UI-01 to UI-07", text: "Google-style results with Reddit-style community; compassionate design; dark mode; large text", status: "real", where: "Throughout" },
  { id: "PLAT-01", text: "Responsive, mobile-first with bottom tab bar", status: "real", where: "Resize the window" },
  { id: "L10N-01/02", text: "English at launch, language selector framework", status: "simulated", where: "Header language menu" },
  { id: "ORG-01 to ORG-10", text: "Organizations and sponsored placement", status: "planned", where: "Phase 2" },
  { id: "VLT-06, CMP-03", text: "Clinical (HIPAA) tenants", status: "planned", where: "Phase 2" },
  { id: "SEC-05/06", text: "WAF and rate limiting", status: "planned", where: "Needs a backend and edge" },
  { id: "AUTH-06", text: "Real sign-in with passkeys and MFA", status: "planned", where: "Needs identity provider" },
];

const STATUS: Record<Status, { label: string; tone: "emerald" | "sky" | "slate"; icon: typeof CircleCheck }> = {
  real: { label: "Working with real data", tone: "emerald", icon: CircleCheck },
  simulated: { label: "Working in the browser (no backend)", tone: "sky", icon: MonitorSmartphone },
  planned: { label: "Planned", tone: "slate", icon: CircleDashed },
};

export function AboutPage() {
  const { quality, sources } = useData();
  const [f, setF] = useState<Status | "all">("all");
  const list = useMemo(() => REQS.filter((r) => f === "all" || r.status === f), [f]);
  return (
    <Page className="max-w-5xl space-y-6">
      <div>
        <Badge tone="ai">
          <FlaskConical className="h-3 w-3" /> Proof of concept
        </Badge>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">What this demo shows</h1>
        <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
          A working slice of Pharmasight for the caregiver persona: Irene Au researching her mother's ALK-positive lung cancer treatment (alectinib, then lorlatinib, then trastuzumab deruxtecan). Everything clinical on screen was collected from official sources by the Pharmasight data pipeline and re-verified against an archived copy. There is no backend: the site is static and loads JSON files.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Verified claims" value={quality.claims_total} sub={`${quality.verifier_pass_rate}% pass`} tone="emerald" />
        <Stat label="Archived documents" value={quality.archive_documents} sub={`${sources.filter((s) => s.active).length} active sources`} />
        <Stat label="Corroborated" value={quality.corroborated_claims} sub="2+ sources agree" />
        <Stat label="Real conflicts found" value={quality.conflicts_open} sub="Sent to reviewer queue" tone="amber" />
      </div>

      <section className="card p-5">
        <SectionTitle sub="What is real, what runs only in the browser, and what is planned.">Requirement coverage</SectionTitle>
        <div className="mb-3 flex flex-wrap gap-2">
          {(["all", "real", "simulated", "planned"] as const).map((s) => (
            <button key={s} onClick={() => setF(s)} className={cx("chip !py-1", f === s ? "border-brand-500 bg-brand-600 text-white" : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900")}>
              {s === "all" ? `All (${REQS.length})` : `${STATUS[s].label} (${REQS.filter((r) => r.status === s).length})`}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="py-2 font-medium">ID</th>
                <th className="py-2 font-medium">Requirement</th>
                <th className="py-2 font-medium">Status</th>
                <th className="py-2 font-medium">Where to see it</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const s = STATUS[r.status];
                return (
                  <tr key={r.id} className="border-t border-slate-100 align-top dark:border-slate-800">
                    <td className="whitespace-nowrap py-2 pr-3 font-mono text-[11.5px]">{r.id}</td>
                    <td className="py-2 pr-3">{r.text}</td>
                    <td className="py-2 pr-3">
                      <Badge tone={s.tone} className="!py-0 !text-[10.5px] whitespace-nowrap">
                        <s.icon className="h-3 w-3" /> {s.label}
                      </Badge>
                    </td>
                    <td className="py-2 text-slate-600 dark:text-slate-400">{r.route ? <Link to={r.route} className="link">{r.where}</Link> : r.where}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        <div className="card p-5 text-[13.5px] leading-relaxed">
          <SectionTitle>Real data, honestly labeled</SectionTitle>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Trial designs, eligibility, and posted results from ClinicalTrials.gov API v2.</li>
            <li>Current FDA labels from openFDA, and 20 historical label versions from Drugs@FDA so past decisions use the label in force at the time.</li>
            <li>The exact wording of 33 FDA approval letters.</li>
            <li>Publication facts from PubMed abstracts, shown as short quotes with links, never full abstracts.</li>
            <li>Mom's decision-point dates are approximate placeholders until the family confirms them; HER2 results, resistance testing, and performance status are not recorded and are flagged.</li>
            <li>Community posts and authors are fictional, to show community features.</li>
          </ul>
        </div>
        <div className="card p-5 text-[13.5px] leading-relaxed">
          <SectionTitle>Design document</SectionTitle>
          <p>Built from the Pharmasight application design document v0.5 (Sections 3 to 16). Reference Case A is the founding example in Section 2.</p>
          {DESIGN_DOC_URL ? (
            <a className="link mt-2 inline-flex items-center gap-1" href={DESIGN_DOC_URL} target="_blank" rel="noreferrer">
              Read the design document <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : (
            <p className="mt-2 text-xs text-slate-500">The design document and the data pipeline are kept in a separate, private repository.</p>
          )}
          <div className="label mt-4">Refresh the data (pipeline repository)</div>
          <pre className="mt-1 overflow-x-auto rounded-xl bg-slate-900 p-3 text-[12px] text-slate-100">poc/pipeline/run_all.sh --fetch</pre>
          <p className="mt-2 text-xs text-slate-500">Fetches from the sources, re-extracts, rebuilds claims, re-verifies, regenerates reviews, and rebuilds the site data.</p>
        </div>
      </section>
    </Page>
  );
}
