import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookmarkPlus, GraduationCap, TriangleAlert } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { CitationScope, fmtValue, pick } from "../lib/claims";
import { level } from "../lib/vocab";
import { Crumbs, Page } from "../components/Layout";
import { Cite, SourcesList } from "../components/evidence";
import { Aid, Badge, Disclaimer, Notice, useToast } from "../components/ui";

const NOTE_KEY = "pharmasight-poc-note-alk";

export function ComparePage() {
  const { classAlk, claims, drugs, trials } = useData();
  const prefs = usePrefs();
  const toast = useToast();
  const [note, setNote] = useState(() => localStorage.getItem(NOTE_KEY) ?? "");
  useEffect(() => {
    localStorage.setItem(NOTE_KEY, note);
  }, [note]);

  const cell = (spec: string | string[], fmt?: string, unit?: string) => {
    if (Array.isArray(spec)) {
      const [cid, sel] = spec;
      const { value, ci } = pick(claims[cid], sel);
      return (
        <span>
          <strong className="text-lg tabular-nums text-slate-900 dark:text-white">{fmt === "raw" ? `${value} ${unit ?? ""}` : fmtValue(value, ci, fmt ?? "raw")}</strong>
          {ci && ci[0] != null && fmt !== "raw" && <span className="ml-1 text-xs text-slate-500">({ci[0]}–{ci[1]})</span>}
          <Cite id={cid} />
          <span className="block text-[11px] text-slate-500">{claims[cid].population}</span>
        </span>
      );
    }
    if (spec === "none") return <span className="text-slate-500">None</span>;
    if (spec.startsWith("trial:")) {
      const t = trials[spec.slice(6)];
      return (
        <Link to={`/trial/${t.id}`} className="link">
          {t.acronym ?? t.id} <span className="text-xs font-normal text-slate-500">({t.id}, vs. crizotinib)</span>
        </Link>
      );
    }
    const c = claims[spec];
    if (fmt === "hr" && c.effect) {
      return (
        <span>
          <strong className="text-lg tabular-nums text-slate-900 dark:text-white">{c.effect.value_raw}</strong>
          <span className="ml-1 text-xs text-slate-500">(95% CI {c.effect.ci_raw?.[0]}–{c.effect.ci_raw?.[1]})</span>
          <Cite id={spec} />
          <span className="block text-[11px] text-slate-500">{c.assessor} assessed · {c.cutoff}</span>
        </span>
      );
    }
    return (
      <span className="text-[13px] leading-relaxed">
        “{c.text}”<Cite id={spec} />
      </span>
    );
  };

  return (
    <CitationScope>
      <Page className="max-w-6xl">
        <Crumbs items={classAlk.hierarchy} />
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Drug class: {classAlk.name}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {level(prefs.vocabulary, 3)} comparison · learning aids {prefs.learningAids ? "on" : "off"}
            </p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => prefs.set("learningAids", !prefs.learningAids)} className="btn-outline !py-1.5 text-xs">
              <GraduationCap className="h-4 w-4" /> Learning aids: {prefs.learningAids ? "On" : "Off"}
            </button>
            <button onClick={() => toast("Saved to collection: Oncology reading list (STU-06)")} className="btn-outline !py-1.5 text-xs">
              <BookmarkPlus className="h-4 w-4" /> Save to collection
            </button>
          </div>
        </div>

        <div className="mt-4">
          <Notice tone="amber" icon={<TriangleAlert className="h-4 w-4" />} title="Results come from different trials and are not directly comparable">
            {classAlk.comparator_note} <Aid id="not-comparable" />
          </Notice>
        </div>

        <div className="card mt-5 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="w-56 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500" />
                {classAlk.drugs.map((d) => (
                  <th key={d} className="px-4 py-3">
                    <Link to={`/drug/${d}`} className="text-base font-semibold text-slate-900 hover:text-brand-700 dark:text-white">
                      {drugs[d].name} <span className="font-normal text-slate-400">({drugs[d].brand})</span>
                    </Link>
                    <div className="mt-0.5">
                      <Badge tone="brand" className="!py-0 !text-[10px]">{drugs[d].drug_class}</Badge>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {classAlk.rows.map((r) => (
                <tr key={r.label} className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800">
                  <td className="px-4 py-3 text-[13px] font-semibold text-slate-600 dark:text-slate-300">
                    {r.aid ? <Aid id={r.aid}>{r.label}</Aid> : r.label}
                    {r.note && <div className="mt-1 text-[11px] font-normal text-amber-700 dark:text-amber-300">{r.note}</div>}
                  </td>
                  {classAlk.drugs.map((d) => (
                    <td key={d} className="px-4 py-3">
                      {cell(r.cells[d], r.fmt, r.unit)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-[1fr_320px]">
          <div className="card p-5">
            <div className="label mb-2">Private note (study collection)</div>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} placeholder="Add a private note. Notes are scanned for identifiers before saving in the product." className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900" />
            <p className="mt-1 text-[11px] text-slate-500">Stored only in this browser for the demo.</p>
          </div>
          <Disclaimer />
        </div>
        <div className="mt-5">
          <SourcesList />
        </div>
      </Page>
    </CitationScope>
  );
}
