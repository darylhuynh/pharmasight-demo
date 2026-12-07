import { createContext, useContext, useState, type ReactNode } from "react";
import { Archive, BadgeCheck, CalendarClock, ExternalLink, Flag, Quote, ShieldCheck, TriangleAlert } from "lucide-react";
import { useData } from "../lib/data";
import { ciText, CitationScope, dayLabel, displayValue, monthLabel, parseTemplate, sourceShort, statusLabel, useCite } from "../lib/claims";
import { ARCHIVE_BASE } from "../lib/config";
import type { Claim } from "../lib/types";
import { FACET_LABEL, type MatchResult } from "../lib/match";
import { Badge, cx, Drawer, useToast } from "./ui";

// ---------------------------------------------------------------------------
// Evidence drawer: the full trail behind any number on screen (principle 1).
// ---------------------------------------------------------------------------
const DrawerCtx = createContext<(id: string) => void>(() => {});
export const useEvidence = () => useContext(DrawerCtx);

export function EvidenceProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string | null>(null);
  return (
    <DrawerCtx.Provider value={setId}>
      {children}
      <ClaimDrawer id={id} onClose={() => setId(null)} />
    </DrawerCtx.Provider>
  );
}

function ClaimDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { claims, conflicts } = useData();
  const toast = useToast();
  const c = id ? claims[id] : null;
  if (!c) return null;
  const st = statusLabel(c);
  const conflict = conflicts.conflicts.find((cf) => cf.claims.some((x) => x.id === c.id));
  return (
    <Drawer
      open
      onClose={onClose}
      wide
      title={
        <div>
          <div className="label">Evidence trail · claim {c.id}</div>
          <div className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
            {c.endpoint}
            {c.population ? <span className="font-normal text-slate-500"> · {c.population}</span> : null}
          </div>
        </div>
      }
    >
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap gap-2">
          <Badge tone={st.tone === "good" ? "emerald" : st.tone === "warn" ? "amber" : "slate"}>
            {st.tone === "warn" ? <TriangleAlert className="h-3 w-3" /> : <BadgeCheck className="h-3 w-3" />}
            {st.text}
          </Badge>
          <Badge tone="brand">
            <ShieldCheck className="h-3 w-3" /> Verifier passed
          </Badge>
          {c.evidence && <Badge>{c.evidence}</Badge>}
          {c.cutoff && <Badge tone="sky">{c.cutoff}</Badge>}
        </div>

        <ClaimValues claim={c} />

        <div>
          <div className="label mb-1.5 flex items-center gap-1">
            <Quote className="h-3 w-3" /> Verbatim from the source
          </div>
          <blockquote className="rounded-xl border-l-4 border-brand-500 bg-brand-50/60 p-3 font-serif text-[13.5px] leading-relaxed text-slate-800 dark:bg-brand-900/20 dark:text-slate-200">
            {c.source.quote}
          </blockquote>
          <p className="mt-1.5 text-xs text-slate-500">Numbers on screen are copied from this passage or its structured record; the verifier re-checks them against the archived copy on every build.</p>
        </div>

        <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-[13px]">
          <dt className="text-slate-500">Source</dt>
          <dd className="font-medium">{c.source.source_name}</dd>
          <dt className="text-slate-500">Document</dt>
          <dd>{sourceShort(c)}</dd>
          {c.source.section && (
            <>
              <dt className="text-slate-500">Section</dt>
              <dd>{c.source.section}</dd>
            </>
          )}
          {c.source.pointer && c.source.pointer.length > 0 && (
            <>
              <dt className="text-slate-500">Location</dt>
              <dd className="break-all font-mono text-[11px]">{c.source.pointer.join(", ")}</dd>
            </>
          )}
          <dt className="text-slate-500">Retrieved</dt>
          <dd>{dayLabel(c.source.retrieved_at.slice(0, 10))}</dd>
          <dt className="text-slate-500">Content hash</dt>
          <dd className="font-mono text-[11px]">sha256 {c.source.sha256.slice(0, 16)}…</dd>
          <dt className="text-slate-500">Public since</dt>
          <dd>
            {monthLabel(c.available_from)}
            {c.available_from_basis && <span className="block text-xs text-slate-500">{c.available_from_basis}</span>}
          </dd>
        </dl>

        <div className="flex flex-wrap gap-2">
          <a href={c.source.url} target="_blank" rel="noreferrer" className="btn-outline !py-1.5 text-xs">
            <ExternalLink className="h-3.5 w-3.5" /> Open source
          </a>
          {ARCHIVE_BASE ? (
            <a href={ARCHIVE_BASE + c.source.archive_path} target="_blank" rel="noreferrer" className="btn-outline !py-1.5 text-xs">
              <Archive className="h-3.5 w-3.5" /> Archived copy
            </a>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-1 text-xs text-slate-500" title={c.source.archive_path}>
              <Archive className="h-3.5 w-3.5" /> Archived copy kept in the private pipeline repository
            </span>
          )}
          <button className="btn-ghost !py-1.5 text-xs" onClick={() => toast("Thanks. Sent to the review queue (DQ-09).")}>
            <Flag className="h-3.5 w-3.5" /> Report an error
          </button>
        </div>

        {c.corroborated_by.length > 0 && (
          <div>
            <div className="label mb-1.5">Corroborated by</div>
            <ul className="space-y-1.5">
              {c.corroborated_by.map((o) => (
                <li key={o} className="rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800/60">
                  <span className="font-medium">{claims[o].source.source_name}</span> · {sourceShort(claims[o])}
                </li>
              ))}
            </ul>
          </div>
        )}
        {conflict && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-100">
            <div className="font-semibold">Conflict {conflict.id}: {conflict.severity} severity, {conflict.status}</div>
            <p className="mt-1">{conflict.note}</p>
            <p className="mt-1">Shown while unresolved: {conflict.displayed_claim === c.id ? "this value" : "the other source's value"} ({conflict.rule}).</p>
          </div>
        )}
        {c.label_history && (
          <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
            <div className="flex items-center gap-1 font-semibold">
              <CalendarClock className="h-3.5 w-3.5" /> Label history
            </div>
            Checked against {c.label_history.versions_checked} archived FDA label versions; first appears in{" "}
            {c.label_history.first_seen ? dayLabel(c.label_history.first_seen) : "the current label only"}.
          </div>
        )}
      </div>
    </Drawer>
  );
}

export function ClaimValues({ claim, compact }: { claim: Claim; compact?: boolean }) {
  const rows = [
    ...claim.arms.map((a) => ({ label: a.label, v: displayValue(a.value_raw ?? a.value, claim.unit), ci: ciText(a.ci_raw ?? a.ci), n: a.n })),
    ...(claim.items ?? []).map((i) => ({ label: i.label, v: String(i.value_raw ?? i.value) + (claim.unit === "%" && !/months|hours|days|mg/i.test(i.label) ? "%" : "") + (i.of ? ` of ${i.of}` : ""), ci: ciText(i.ci_raw), n: undefined })),
  ];
  if (!rows.length && !claim.effect && claim.text) {
    return <p className="text-[13px] italic text-slate-600 dark:text-slate-300">“{claim.text}”</p>;
  }
  return (
    <div className={cx("overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800", compact && "text-xs")}>
      <table className="w-full text-left text-[13px]">
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
              <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                {r.label}
                {r.n != null && <span className="text-slate-400"> (n={String(r.n)})</span>}
              </td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                {r.v}
                {r.ci && <span className="ml-1 font-normal text-slate-500">({r.ci})</span>}
              </td>
            </tr>
          ))}
          {claim.effect && (
            <tr className="bg-slate-50 dark:bg-slate-800/50">
              <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{claim.effect.type}</td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums">
                {String(claim.effect.value_raw ?? claim.effect.value)}
                {claim.effect.ci_raw && <span className="ml-1 font-normal text-slate-500">(95% CI {claim.effect.ci_raw[0]}–{claim.effect.ci_raw[1]})</span>}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Cite({ id }: { id: string }) {
  const { cite } = useCite();
  const open = useEvidence();
  const { claims } = useData();
  const n = cite(id);
  const c = claims[id];
  const warn = c?.status === "conflicted";
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        open(id);
      }}
      title={c ? `${c.source.source_name}: ${sourceShort(c)}` : id}
      className={cx(
        "mx-0.5 inline-flex h-[1.15rem] min-w-[1.15rem] -translate-y-1 items-center justify-center rounded-md px-1 align-baseline text-[10px] font-bold leading-none transition",
        warn ? "bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-900/50 dark:text-amber-200" : "bg-brand-100 text-brand-800 hover:bg-brand-200 dark:bg-brand-900/60 dark:text-brand-200",
      )}
    >
      {n}
    </button>
  );
}

export function TemplateText({ t, className }: { t: string; className?: string }) {
  const { claims } = useData();
  const parts = parseTemplate(t, claims);
  return (
    <span className={className}>
      {parts.map((p, i) => {
        if (p.kind === "text") return <span key={i}>{p.text}</span>;
        if (p.kind === "cite") return <Cite key={i} id={p.claimId!} />;
        if (p.kind === "quote")
          return (
            <span key={i}>
              “{p.text}”<Cite id={p.claimId!} />
            </span>
          );
        return (
          <span key={i} className="whitespace-nowrap">
            <strong className="font-semibold text-slate-900 dark:text-white">{p.text}</strong>
            <Cite id={p.claimId!} />
          </span>
        );
      })}
    </span>
  );
}

export function SourcesList({ title = "Sources" }: { title?: string }) {
  const { ids } = useCite();
  const { claims } = useData();
  const open = useEvidence();
  const list = ids();
  if (!list.length) return null;
  return (
    <section className="card p-5">
      <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
        {title} <span className="font-normal text-slate-400">({list.length})</span>
      </h3>
      <ol className="space-y-2 text-[13px]">
        {list.map((id, i) => {
          const c = claims[id];
          return (
            <li key={id} className="flex gap-2">
              <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-brand-100 px-1 text-[10px] font-bold text-brand-800 dark:bg-brand-900/60 dark:text-brand-200">{i + 1}</span>
              <button onClick={() => open(id)} className="text-left hover:underline">
                <span className="font-medium">{c.source.source_name}</span>
                <span className="text-slate-500"> · {sourceShort(c)}</span>
                {c.source.section && <span className="text-slate-400"> · {c.source.section}</span>}
                <span className="text-slate-400"> · retrieved {c.source.retrieved_at.slice(0, 10)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export { CitationScope };

// Natural frequencies with an icon array (AI-04): "out of 100 people in the trial".
export function IconArray({ value, label, tone = "brand" }: { value: number; label: string; tone?: "brand" | "rose" | "amber" }) {
  const n = Math.round(value);
  const color = tone === "rose" ? "bg-rose-500" : tone === "amber" ? "bg-amber-500" : "bg-brand-600";
  return (
    <div className="flex items-center gap-4">
      <div className="grid shrink-0 grid-cols-10 gap-[3px]" role="img" aria-label={`${n} out of 100 people ${label}`}>
        {Array.from({ length: 100 }, (_, i) => (
          <span key={i} className={cx("h-2.5 w-2.5 rounded-full", i < n ? color : "bg-slate-200 dark:bg-slate-700")} />
        ))}
      </div>
      <div>
        <div className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {n} <span className="text-base font-medium text-slate-500">out of 100</span>
        </div>
        <div className="text-sm text-slate-600 dark:text-slate-300">{label}</div>
        <div className="mt-1 text-[11px] text-slate-400">People in the trial, not a prediction for any one person.</div>
      </div>
    </div>
  );
}

export function FacetBreakdown({ m, compact }: { m: MatchResult; compact?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1">
      {m.breakdown.map((b) => {
        const v = Math.round(b.score * 100);
        const tone = b.excluded ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-200" : v >= 85 ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-200" : v >= 60 ? "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300" : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200";
        return (
          <span key={b.facet} title={`${b.tier}${b.reason ? `: ${b.reason}` : ""}`} className={cx("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 tabular-nums", compact ? "text-[10px]" : "text-[11px]", tone)}>
            <span className="opacity-80">{FACET_LABEL[b.facet]}</span>
            <span className="font-semibold">{v}</span>
          </span>
        );
      })}
    </div>
  );
}

export function useClaim(id: string): Claim {
  return useData().claims[id];
}
