import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark, BookmarkCheck, GitCompare, TriangleAlert } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { CitationScope, fmtValue, pick } from "../lib/claims";
import { Banner, COMPARE_ALK_ID, Main, SideCard } from "../components/Shell";
import { Cite, References } from "../components/evidence";
import { Aid, Disclaimer, Notice, useToast } from "../components/ui";
import { trialLabel } from "./Trial";

const NOTE_KEY = "pharmasight-poc-note-alk";

export function ComparePage() {
  const { classAlk, claims, drugs, trials } = useData();
  const prefs = usePrefs();
  const toast = useToast();
  const clinical = prefs.view === "clinical";
  const saved = prefs.saved.includes(COMPARE_ALK_ID);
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
          <strong className="text-base tabular-nums text-slate-900 dark:text-white">{fmt === "raw" ? `${value} ${unit ?? ""}` : fmtValue(value, ci, fmt ?? "raw")}</strong>
          {clinical && ci && ci[0] != null && fmt !== "raw" && <span className="ml-1 text-xs text-slate-500">({ci[0]}–{ci[1]})</span>}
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
          {trialLabel(t)} <span className="text-xs font-normal text-slate-500">(vs. crizotinib)</span>
        </Link>
      );
    }
    const c = claims[spec];
    if (fmt === "hr" && c.effect) {
      return (
        <span>
          <strong className="text-base tabular-nums text-slate-900 dark:text-white">{c.effect.value_raw}</strong>
          {clinical && <span className="ml-1 text-xs text-slate-500">({c.effect.ci_raw?.[0]}–{c.effect.ci_raw?.[1]})</span>}
          <Cite id={spec} />
          <span className="block text-[11px] text-slate-500">{c.cutoff}</span>
        </span>
      );
    }
    return (
      <span className="text-sm leading-relaxed">
        “{c.text}”<Cite id={spec} />
      </span>
    );
  };

  return (
    <CitationScope>
      <Banner
        icon={<GitCompare className="h-9 w-9" />}
        title={classAlk.name}
        subtitle="Side-by-side, from each drug's main trial"
        actions={
          <button
            onClick={() => {
              prefs.toggleSaved(COMPARE_ALK_ID);
              toast(saved ? "Removed from Saved" : "Saved. Find it under Saved in the menu.");
            }}
            className={saved ? "btn-outline" : "btn-primary"}
          >
            {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />} {saved ? "Saved" : "Save"}
          </button>
        }
      />
      <Main
        right={
          <>
            <SideCard title="My notes">
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={5} placeholder="Add a private note" className="w-full rounded-lg border border-line bg-white p-2 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900" />
              <p className="mt-1 text-[11px] text-slate-500">Only you can see your notes.</p>
            </SideCard>
            <Disclaimer />
          </>
        }
      >
        <Notice tone="amber" icon={<TriangleAlert className="h-4 w-4" />} title="Results come from different trials and are not directly comparable.">
          {classAlk.comparator_note} <Aid id="not-comparable" />
        </Notice>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left">
            <thead>
              <tr className="border-b border-line dark:border-slate-800">
                <th className="w-48 py-2 pr-3" />
                {classAlk.drugs.map((d) => (
                  <th key={d} className="py-2 pr-3">
                    <Link to={`/drug/${d}`} className="text-sm font-semibold text-slate-900 hover:underline dark:text-white">
                      {drugs[d].name}
                    </Link>
                    <div className="text-xs font-normal text-slate-500">{drugs[d].brand}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {classAlk.rows.map((r) => (
                <tr key={r.label} className="border-b border-line align-top last:border-0 dark:border-slate-800">
                  <td className="py-2.5 pr-3 text-sm font-medium text-slate-600 dark:text-slate-300">
                    {r.aid ? <Aid id={r.aid}>{r.label}</Aid> : r.label}
                    {r.note && <div className="mt-1 text-[11px] font-normal text-amber-700 dark:text-amber-300">{r.note}</div>}
                  </td>
                  {classAlk.drugs.map((d) => (
                    <td key={d} className="py-2.5 pr-3">
                      {cell(r.cells[d], r.fmt, r.unit)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <References />
      </Main>
    </CitationScope>
  );
}
