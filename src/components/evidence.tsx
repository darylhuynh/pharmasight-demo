import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ExternalLink, Flag, Quote, ShieldCheck, TriangleAlert } from "lucide-react";
import { useData, useLazyData } from "../lib/data";
import { ciText, CitationScope, dayLabel, displayValue, monthLabel, parseTemplate, sourceShort, useCite } from "../lib/claims";
import type { Claim } from "../lib/types";
import { conceptLabel, FACET_LABEL, type MatchResult } from "../lib/match";
import { cx, Drawer, useToast } from "./ui";

const DrawerCtx = createContext<(id: string) => void>(() => {});
export const useEvidence = () => useContext(DrawerCtx);

// ?cite=<claim id> opens that citation, so a link (or the guided demo) can show where a number comes from.
export function EvidenceProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const fromUrl = useRef(false);
  const cite = params.get("cite");
  useEffect(() => {
    if (cite) {
      fromUrl.current = true;
      setId(cite);
    } else if (fromUrl.current) {
      fromUrl.current = false;
      setId(null);
    }
  }, [cite]);
  const close = () => {
    setId(null);
    if (cite) {
      setParams((p) => {
        p.delete("cite");
        return p;
      }, { replace: true });
    }
  };
  return (
    <DrawerCtx.Provider value={setId}>
      {children}
      <ClaimDrawer id={id} onClose={close} />
    </DrawerCtx.Provider>
  );
}

function ClaimDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { claims } = useData();
  const c = id ? claims[id] : null;
  if (!c) return null;
  return <ClaimDrawerBody c={c} onClose={onClose} />;
}

function ClaimDrawerBody({ c, onClose }: { c: Claim; onClose: () => void }) {
  const { claims, quality } = useData();
  const toast = useToast();
  // The conflict log loads only when a conflicted claim's drawer opens.
  const conflicts = useLazyData("conflicts", c.status === "conflicted");
  const conflict = conflicts?.conflicts.find((cf) => cf.claims.some((x) => x.id === c.id));
  const others = c.corroborated_by.map((o) => claims[o].source.source_name).filter((v, i, a) => a.indexOf(v) === i && v !== c.source.source_name);
  return (
    <Drawer
      open
      onClose={onClose}
      title={
        <div>
          <div className="text-xs text-slate-500">Where this comes from</div>
          <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">{c.endpoint}</div>
          {c.population && <div className="text-xs text-slate-500">{c.population}</div>}
        </div>
      }
    >
      <div className="space-y-4 text-sm">
        <ClaimValues claim={c} />
        <div>
          <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-500">
            <Quote className="h-3 w-3" /> From the source
          </div>
          <blockquote className="rounded-xl border-l-4 border-brand-500 bg-soft p-3 text-[13px] leading-relaxed text-slate-800 dark:bg-slate-800 dark:text-slate-200">{c.source.quote}</blockquote>
        </div>
        <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1.5 text-[13px]">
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
          <dt className="text-slate-500">Published</dt>
          <dd>{monthLabel(c.available_from)}</dd>
          {c.cutoff && (
            <>
              <dt className="text-slate-500">Data as of</dt>
              <dd>{c.cutoff}</dd>
            </>
          )}
          <dt className="text-slate-500">Retrieved</dt>
          <dd>{dayLabel(c.source.retrieved_at.slice(0, 10))}</dd>
        </dl>
        {others.length > 0 && <p className="text-xs text-emerald-700 dark:text-emerald-300">Also reported by {others.join(" and ")}.</p>}
        <p className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span>Checked: this number and quote are re-checked against Pharmasight's saved copy of the source on every build. Last checked {dayLabel(quality.generated_at.slice(0, 10))}.</span>
        </p>
        {conflict && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-100">
            <div className="flex items-center gap-1.5 font-semibold">
              <TriangleAlert className="h-3.5 w-3.5" /> Sources disagree ({conflict.id}, {conflict.status})
            </div>
            <ul className="mt-1.5 space-y-1">
              {conflict.claims.map((x) => (
                <li key={x.id}>
                  <span className="font-semibold">{x.source}:</span> “{x.quote}”
                </li>
              ))}
            </ul>
            <p className="mt-1.5">We show the {claims[conflict.displayed_claim]?.source.source_name ?? "FDA label"} value while a reviewer checks which is right.</p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <a href={c.source.url} target="_blank" rel="noreferrer" className="btn-outline !py-1 text-xs">
            <ExternalLink className="h-3.5 w-3.5" /> View source
          </a>
          <button className="btn-ghost !py-1 text-xs" onClick={() => toast("Thanks. We'll review it.")}>
            <Flag className="h-3.5 w-3.5" /> Report an error
          </button>
          <Link to="/how-we-check" onClick={onClose} className="btn-ghost !py-1 text-xs">
            <ShieldCheck className="h-3.5 w-3.5" /> How we check facts
          </Link>
        </div>
      </div>
    </Drawer>
  );
}

export function ClaimValues({ claim }: { claim: Claim }) {
  const rows = [
    ...claim.arms.map((a) => ({ label: a.label, v: displayValue(a.value_raw ?? a.value, claim.unit), ci: ciText(a.ci_raw ?? a.ci), n: a.n })),
    ...(claim.items ?? []).map((i) => ({
      label: i.label,
      v: String(i.value_raw ?? i.value) + (claim.unit === "%" && !/\(n\)|months|hours|days|hazard/i.test(i.label) ? "%" : "") + (i.of ? ` of ${i.of}` : ""),
      ci: ciText(i.ci_raw),
      n: (i as { n?: number }).n,
    })),
  ];
  if (!rows.length && !claim.effect && claim.text) return <p className="text-sm italic text-slate-600 dark:text-slate-300">“{claim.text}”</p>;
  return (
    <div className="overflow-hidden rounded-xl border border-line dark:border-slate-800">
      <table className="w-full text-left text-[13px]">
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-b border-line last:border-0 dark:border-slate-800">
              <td className="px-3 py-1.5 text-slate-600 dark:text-slate-400">
                {r.label}
                {r.n != null && <span className="text-slate-400"> (n={String(r.n)})</span>}
              </td>
              <td className="px-3 py-1.5 text-right font-semibold tabular-nums">
                {r.v}
                {r.ci && <span className="ml-1 font-normal text-slate-500">({r.ci})</span>}
              </td>
            </tr>
          ))}
          {claim.effect && (
            <tr className="bg-soft dark:bg-slate-800/50">
              <td className="px-3 py-1.5 text-slate-600 dark:text-slate-400">{claim.effect.type}</td>
              <td className="px-3 py-1.5 text-right font-semibold tabular-nums">
                {String(claim.effect.value_raw ?? claim.effect.value)}
                {claim.effect.ci_raw && <span className="ml-1 font-normal text-slate-500">({claim.effect.ci_raw[0]}–{claim.effect.ci_raw[1]})</span>}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function ClaimCard({ c }: { c: Claim }) {
  return (
    <div className="rounded-xl border border-line p-3 dark:border-slate-800">
      <div className="text-sm font-semibold text-slate-900 dark:text-white">
        {c.endpoint}
        <Cite id={c.id} />
      </div>
      <div className="mb-2 text-[11px] text-slate-500">{[c.population, c.evidence, c.cutoff ?? monthLabel(c.available_from)].filter(Boolean).join(" · ")}</div>
      <ClaimValues claim={c} />
    </div>
  );
}

export function Cite({ id }: { id: string }) {
  const { cite } = useCite();
  const open = useEvidence();
  const { claims } = useData();
  const n = cite(id);
  const c = claims[id];
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        open(id);
      }}
      title={c ? `${c.source.source_name}, ${monthLabel(c.available_from)}` : id}
      className="mx-0.5 inline-flex h-4 min-w-4 -translate-y-1.5 items-center justify-center rounded px-1 align-baseline text-[10px] font-bold leading-none text-brand-700 hover:bg-brand-50 dark:text-brand-300"
    >
      [{n}]
    </button>
  );
}

// With citeOnce, a source behind several numbers is marked once, after its last number.
export function TemplateText({ t, className, citeOnce }: { t: string; className?: string; citeOnce?: boolean }) {
  const { claims } = useData();
  const parts = parseTemplate(t, claims);
  // Keep a unit that follows a number ("600 mg", "2 weeks") together with it, ahead of the citation mark.
  for (let i = 0; i < parts.length - 1; i++) {
    const next = parts[i + 1];
    const m = parts[i].kind === "value" && next.kind === "text" ? /^ (mg\/kg|mg|months?|years?|weeks?|days?|hours?|percentage points)\b/.exec(next.text) : null;
    if (m) {
      parts[i] = { ...parts[i], text: parts[i].text + m[0] };
      parts[i + 1] = { ...next, text: next.text.slice(m[0].length) };
    }
  }
  const showCite = (i: number) => !citeOnce || !parts.slice(i + 1).some((q) => q.claimId === parts[i].claimId);
  return (
    <span className={className}>
      {parts.map((p, i) => {
        if (p.kind === "text") return <span key={i}>{p.text}</span>;
        if (p.kind === "cite") return showCite(i) ? <Cite key={i} id={p.claimId!} /> : null;
        if (p.kind === "quote")
          return (
            <span key={i}>
              “{p.text}”{showCite(i) && <Cite id={p.claimId!} />}
            </span>
          );
        return (
          <span key={i} className="whitespace-nowrap">
            <strong className="font-semibold text-slate-900 dark:text-white">{p.text}</strong>
            {showCite(i) && <Cite id={p.claimId!} />}
          </span>
        );
      })}
    </span>
  );
}

export function References({ title = "References" }: { title?: string }) {
  const { ids } = useCite();
  const { claims } = useData();
  const open = useEvidence();
  const list = ids();
  if (!list.length) return null;
  return (
    <section className="mt-6 border-t border-line pt-4 dark:border-slate-800">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</h3>
      <ol className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
        {list.map((id, i) => {
          const c = claims[id];
          return (
            <li key={id} className="flex gap-2">
              <span className="w-6 shrink-0 text-right font-semibold text-brand-700 dark:text-brand-300">[{i + 1}]</span>
              <span>
                <button onClick={() => open(id)} className="text-left hover:underline">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{c.source.source_name}.</span> {sourceShort(c)}
                  {c.source.section ? `, ${c.source.section}` : ""}.
                </button>{" "}
                Published {monthLabel(c.available_from)}; retrieved {dayLabel(c.source.retrieved_at.slice(0, 10))}.{" "}
                <a href={c.source.url} target="_blank" rel="noreferrer" className="inline-flex items-center text-brand-700 hover:underline dark:text-brand-300">
                  Link <ExternalLink className="ml-0.5 h-3 w-3" />
                </a>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export { CitationScope };

export function IconArray({ value, label }: { value: number; label: string }) {
  const n = Math.round(value);
  return (
    <div className="flex items-center gap-4">
      <div className="grid shrink-0 grid-cols-10 gap-[3px]" role="img" aria-label={`${n} out of 100 people ${label}`}>
        {Array.from({ length: 100 }, (_, i) => (
          <span key={i} className={cx("h-2 w-2 rounded-full", i < n ? "bg-brand-600" : "bg-slate-200 dark:bg-slate-700")} />
        ))}
      </div>
      <div>
        <div className="text-2xl font-bold text-slate-900 dark:text-white">
          {n} <span className="text-sm font-medium text-slate-500">out of 100</span>
        </div>
        <div className="text-sm text-slate-600 dark:text-slate-300">{label}</div>
      </div>
    </div>
  );
}

// Each detail's score, what it means, and how much it counts: the overall score is the weighted average of the rows.
export function MatchReasons({ m }: { m: MatchResult }) {
  const total = m.breakdown.reduce((s, b) => s + (b.weight ?? 0), 0);
  const num = (x: number) => String(Math.round(x * 100) / 100);
  return (
    <div className="text-xs">
      <ul className="space-y-1">
        {m.breakdown.map((b) => {
          const v = Math.round(b.score * 100);
          return (
            <li key={b.facet + (b.concept ?? "")} className="flex gap-2">
              <span className={cx("w-9 shrink-0 text-right font-semibold tabular-nums", b.excluded ? "text-rose-600" : v >= 85 ? "text-emerald-600" : v >= 60 ? "text-slate-700 dark:text-slate-300" : "text-amber-600")}>{v}%</span>
              <span className="w-24 shrink-0 text-slate-500">{b.concept ? conceptLabel(b.concept) : FACET_LABEL[b.facet]}</span>
              <span className="min-w-0 flex-1 text-slate-600 dark:text-slate-400">
                {b.reason ?? (v === 100 ? "Exact match" : b.tier)}
                {b.claim && <Cite id={b.claim} />}
                {b.weight !== undefined && total > 0 && (
                  <span data-weight className="ml-1 whitespace-nowrap text-slate-400">
                    · counts {num(b.weight)} of {num(total)}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {total > 0 && <p className="mt-1.5 text-[11px] text-slate-500">Relevance is the average of these scores, each weighted by how much it counts.</p>}
    </div>
  );
}
