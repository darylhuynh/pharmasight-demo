import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeftRight, Bookmark, BookmarkCheck, ChevronDown, GitCompare, Search, TriangleAlert, Users } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { useSaved } from "../lib/saved";
import { CitationScope, fmtValue, pick } from "../lib/claims";
import type { CompareCell, CompareDrug, CompareRow } from "../lib/types";
import { compareId, DEFAULT_PAIR } from "../lib/compare";
import { Banner, Main, SideCard } from "../components/Shell";
import { Cite, References, TemplateText } from "../components/evidence";
import { Aid, cx, Disclaimer, Notice, useToast } from "../components/ui";
import { trialLabel } from "./Trial";

const ROWS_KEY = "pharmasight-poc-compare-rows";

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function cellsFor(d: CompareDrug, condition?: string): Record<string, CompareCell> {
  return { ...d.cells, ...((condition && d.by_condition?.[condition]?.cells) || {}) };
}

function DrugPicker({ value, other, onChange, label }: { value?: string; other?: string; onChange: (key: string) => void; label: string }) {
  const { compare, vocabulary } = useData();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const areaLabel = (a: string) => vocabulary.entries.find((e) => e.facet === "area" && e.value === a)?.label ?? a;
  const ref = other ? compare.drugs[other] : undefined;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const options = Object.values(compare.drugs)
    .filter((d) => {
      const cls = d.cells.class && typeof d.cells.class === "object" && "text" in d.cells.class ? d.cells.class.text : "";
      const hay = `${d.title} ${d.key} ${cls} ${d.areas.map(areaLabel).join(" ")} ${d.conditions.join(" ")}`.toLowerCase();
      return d.key !== other && words.every((w) => hay.includes(w));
    })
    .sort((x, y) => {
      const near = (d: CompareDrug) => (ref ? (d.conditions.some((c) => ref.conditions.includes(c)) ? 2 : 0) + (d.areas.some((a) => ref.areas.includes(a)) ? 1 : 0) : 0);
      return near(y) - near(x) || x.name.localeCompare(y.name);
    })
    .slice(0, 40);
  const current = value ? compare.drugs[value] : undefined;
  return (
    <div ref={box} className="relative min-w-0 flex-1">
      <span className="mb-1 block text-xs font-semibold text-slate-500">{label}</span>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="listbox" className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2 text-left text-sm font-semibold text-slate-900 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
        <span className="truncate">{current ? current.title : "Choose a treatment"}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
      </button>
      {open && (
        <div className="absolute z-20 mt-1 w-full min-w-[280px] rounded-xl border border-line bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <label className="flex items-center gap-2 rounded-lg border border-line px-2 py-1.5 dark:border-slate-700">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
                if (e.key === "Enter" && options[0]) {
                  onChange(options[0].key);
                  setOpen(false);
                  setQ("");
                }
              }}
              placeholder="Search by medicine, brand, type, or condition"
              aria-label={`${label}: search treatments`}
              className="w-full bg-transparent text-sm outline-none"
            />
          </label>
          <ul role="listbox" className="mt-1 max-h-72 overflow-y-auto">
            {options.map((d) => (
              <li key={d.key}>
                <button
                  role="option"
                  aria-selected={d.key === value}
                  onClick={() => {
                    onChange(d.key);
                    setOpen(false);
                    setQ("");
                  }}
                  className={cx("w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-soft dark:hover:bg-slate-800", d.key === value && "bg-soft dark:bg-slate-800")}
                >
                  <span className="font-semibold text-slate-900 dark:text-white">{d.title}</span>
                  <span className="block text-[11px] text-slate-500">{d.areas.map(areaLabel).join(", ")}</span>
                </button>
              </li>
            ))}
            {options.length === 0 && <li className="px-2 py-2 text-sm text-slate-500">No treatment matches.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ComparePage() {
  const { compare, claims, trials, index, vocabulary } = useData();
  const [params, setParams] = useSearchParams();
  const prefs = usePrefs();
  const toast = useToast();
  const clinical = prefs.view === "clinical";
  const savedItems = useSaved();
  const chosen = (params.get("drugs") ?? DEFAULT_PAIR.join(",")).split(",").filter((k) => compare.drugs[k]);
  const [a, b] = [chosen[0], chosen[1] !== chosen[0] ? chosen[1] : undefined];
  const A = a ? compare.drugs[a] : undefined;
  const B = b ? compare.drugs[b] : undefined;
  const setDrugs = (x?: string, y?: string) => {
    const next = new URLSearchParams(params);
    next.set("drugs", [x, y].filter(Boolean).join(","));
    next.delete("for");
    setParams(next, { replace: true });
  };

  const diseaseLabel = (v: string) => vocabulary.entries.find((e) => e.facet === "disease" && e.value === v)?.label ?? v;
  // A comparison is read for one condition both are approved for, so each shows the label for it.
  const shared = A && B ? A.conditions.filter((c) => B.conditions.includes(c)) : [];
  const condition = shared.includes(params.get("for") ?? "") ? params.get("for")! : shared[0];
  const cellsA = A ? cellsFor(A, condition) : {};
  const cellsB = B ? cellsFor(B, condition) : {};
  const available = compare.rows.filter((r) => cellsA[r.key] !== undefined || cellsB[r.key] !== undefined);
  const stored = params.get("rows") ?? localStorage.getItem(ROWS_KEY);
  const picked = stored ? new Set(stored.split(",")) : null;
  const shown = available.filter((r) => !picked || picked.has(r.key));
  const toggleRow = (key: string) => {
    const set = new Set(shown.map((r) => r.key));
    if (set.has(key)) set.delete(key);
    else set.add(key);
    const value = compare.rows.filter((r) => set.has(r.key) || (picked?.has(r.key) && !available.some((x) => x.key === r.key))).map((r) => r.key).join(",");
    localStorage.setItem(ROWS_KEY, value);
    const next = new URLSearchParams(params);
    next.set("rows", value);
    setParams(next, { replace: true });
  };
  const resetRows = () => {
    localStorage.removeItem(ROWS_KEY);
    const next = new URLSearchParams(params);
    next.delete("rows");
    setParams(next, { replace: true });
  };

  const pair = A && B ? compare.pairs.find((p) => p.drugs.includes(A.key) && p.drugs.includes(B.key)) : undefined;
  // Collected trials of both whose title names both, by name or brand ("Upadacitinib to Dupilumab").
  const names = (d: CompareDrug) => d.title.toLowerCase().split(/[^a-z0-9-]+/).filter((w) => w.length > 3);
  const together = A && B
    ? index.filter((d) => d.type === "trial" && d.drugs?.includes(A.key) && d.drugs?.includes(B.key) && [A, B].every((x) => names(x).some((n) => d.title.toLowerCase().includes(n))))
    : [];
  const resultRows = shown.filter((r) => r.group === "Trial results" && r.key !== "pivotal");
  const id = A && B ? compareId(A.key, B.key) : null;
  const saved = id ? savedItems.isSaved(id) : false;
  const noteKey = id ? `pharmasight-poc-note-${id}` : null;
  const legacyNote = A && B && [A.key, B.key].sort().join(",") === "alectinib,lorlatinib" ? localStorage.getItem("pharmasight-poc-note-alk") : null;
  const [note, setNote] = useState("");
  useEffect(() => {
    setNote(noteKey ? (localStorage.getItem(noteKey) ?? legacyNote ?? "") : "");
  }, [noteKey, legacyNote]);
  useEffect(() => {
    if (noteKey && note) localStorage.setItem(noteKey, note);
  }, [noteKey, note]);

  const groups = useMemo(() => [...new Set(compare.rows.map((r) => r.group))], [compare.rows]);

  const cell = (d: CompareDrug, cells: Record<string, CompareCell>, r: CompareRow) => {
    const spec = cells[r.key];
    const note = d.notes?.[r.key];
    const body = (() => {
      if (spec === undefined) return <span className="text-xs text-slate-400">Not collected yet</span>;
      if (spec === "none") return <span className="text-slate-600 dark:text-slate-300">{r.key === "boxed" ? "None on its FDA label" : "None"}</span>;
      if (spec === "not-reported") return <span className="text-xs text-slate-500">Checked: not reported in the sources collected</span>;
      if (Array.isArray(spec)) {
        const [cid, sel, comp] = spec;
        const c = claims[cid];
        const { value, ci } = pick(c, sel);
        return (
          <span>
            <strong className="text-base tabular-nums text-slate-900 dark:text-white">{r.fmt === "raw" ? `${value} ${r.unit ?? ""}` : fmtValue(value, ci, r.fmt ?? "raw")}</strong>
            {clinical && ci && ci[0] != null && r.fmt !== "raw" && <span className="ml-1 text-xs text-slate-500">({ci[0]}–{ci[1]})</span>}
            {comp && <span className="ml-1 text-xs text-slate-500">vs. {fmtValue(pick(c, comp).value, null, r.fmt ?? "raw")} with {comp.toLowerCase()}</span>}
            <Cite id={cid} />
            <span className="block text-[11px] text-slate-500">{c.population}</span>
          </span>
        );
      }
      if (typeof spec === "object" && "date" in spec) {
        return (
          <span>
            {new Date(`${spec.date}T00:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
            <Cite id={spec.claim} />
            {spec.application && (
              <span className="block text-[11px] text-slate-500">
                {spec.product ? `${spec.product} (${spec.application})` : spec.application}
              </span>
            )}
          </span>
        );
      }
      if (typeof spec === "object") {
        return (
          <span>
            {spec.text}
            {spec.claim && <Cite id={spec.claim} />}
          </span>
        );
      }
      if (spec.startsWith("trial:")) {
        const t = trials[spec.slice(6)];
        return t ? (
          <Link to={`/trial/${t.id}`} className="link">
            {trialLabel(t)}
          </Link>
        ) : (
          <span>{spec.slice(6)}</span>
        );
      }
      const c = claims[spec];
      if (r.fmt === "hr" && c.effect) {
        return (
          <span>
            <strong className="text-base tabular-nums text-slate-900 dark:text-white">{c.effect.value_raw}</strong>
            {clinical && c.effect.ci_raw && <span className="ml-1 text-xs text-slate-500">({c.effect.ci_raw[0]}–{c.effect.ci_raw[1]})</span>}
            <Cite id={spec} />
            {c.cutoff && <span className="block text-[11px] text-slate-500">{c.cutoff}</span>}
          </span>
        );
      }
      // A structured claim without a quote (a label's list of common side effects) shows its first items.
      if (!c.text && c.items?.length) {
        return (
          <span className="text-sm leading-relaxed">
            {c.items
              .slice(0, 6)
              .map((i) => `${i.label} ${i.value_raw ?? i.value}${c.stat === "percent" ? "%" : ""}`)
              .join(", ")}
            <Cite id={spec} />
          </span>
        );
      }
      return (
        <span className="text-sm leading-relaxed">
          “{c.text}”<Cite id={spec} />
        </span>
      );
    })();
    return (
      <>
        {body}
        {note && spec !== undefined && <span className="mt-0.5 block text-[11px] text-slate-500">{note}</span>}
      </>
    );
  };

  const titleOf = (d: CompareDrug) => (condition && d.by_condition?.[condition]?.title) || d.title;

  return (
    <CitationScope>
      <Banner
        icon={<GitCompare className="h-9 w-9" />}
        title="Compare treatments"
        subtitle="Pick any two treatments and the details to show, each from its sources"
        actions={
          id && (
            <button
              onClick={() => {
                savedItems.toggle(id);
                toast(saved ? "Removed from Saved" : "Saved. Find it under Saved in the menu.");
              }}
              className={saved ? "btn-outline" : "btn-primary"}
            >
              {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />} {saved ? "Saved" : "Save"}
            </button>
          )
        }
      />
      <Main
        right={
          <>
            {id && (
              <SideCard title="My notes">
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={5} placeholder="Add a private note about this comparison" className="w-full rounded-lg border border-line bg-white p-2 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900" />
                <p className="mt-1 text-[11px] text-slate-500">Only you can see your notes.</p>
              </SideCard>
            )}
            <Disclaimer />
          </>
        }
      >
        <div className="flex flex-wrap items-end gap-2">
          <DrugPicker label="First treatment" value={a} other={b} onChange={(k) => setDrugs(k, b)} />
          <button onClick={() => setDrugs(b, a)} disabled={!a || !b} aria-label="Swap the two treatments" title="Swap" className="mb-0.5 rounded-full p-2 text-slate-500 hover:bg-soft disabled:opacity-40 dark:hover:bg-slate-800">
            <ArrowLeftRight className="h-4 w-4" />
          </button>
          <DrugPicker label="Second treatment" value={b} other={a} onChange={(k) => setDrugs(a, k)} />
        </div>

        {A && B && (
          <>
            {shared.length > 1 && (
              <label className="mt-3 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                Compare for
                <select
                  value={condition}
                  onChange={(e) => {
                    const next = new URLSearchParams(params);
                    next.set("for", e.target.value);
                    setParams(next, { replace: true });
                  }}
                  className="rounded-lg border border-line bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  {shared.map((c) => (
                    <option key={c} value={c}>
                      {diseaseLabel(c)}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="mt-3 space-y-2">
              <Notice tone="amber" icon={<TriangleAlert className="h-4 w-4" />} title="Results from different trials are not directly comparable.">
                {pair?.comparator_note ??
                  (together.length > 0 ? (
                    <>
                      Both were tested in{" "}
                      {together.slice(0, 3).map((t, i) => (
                        <span key={t.id}>
                          {i > 0 && ", "}
                          <Link to={t.href} className="link">
                            {t.title}
                          </Link>
                        </span>
                      ))}
                      ; see whether it compared them with each other.
                    </>
                  ) : (
                    `${A.name} and ${B.name} have not been compared with each other in a randomized trial in the sources collected.`
                  ))}{" "}
                <Aid id="not-comparable" />
              </Notice>
              {A.setting && B.setting && A.setting !== B.setting && resultRows.length > 0 && (
                <Notice tone="sky" title="Their trial results come from different settings.">
                  {A.name}: {lowerFirst(A.setting)}. {B.name}: {lowerFirst(B.setting)}.
                </Notice>
              )}
              {shared.length === 0 && A.conditions.length > 0 && B.conditions.length > 0 && (
                <Notice tone="sky" title="They are approved for different conditions.">
                  {A.name}: {A.conditions.map(diseaseLabel).join(", ")}. {B.name}: {B.conditions.map(diseaseLabel).join(", ")}. Side by side, the table shows how they differ, not which works better for one condition.
                </Notice>
              )}
            </div>

            {pair?.fit_scenario && (
              <section className="mt-4 rounded-xl border border-ai-200 bg-ai-50/40 p-4 dark:border-ai-700/50 dark:bg-ai-700/10">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <Users className="h-4 w-4 text-ai-600" /> {pair.fit_scenario.title}
                </h2>
                <ol className="mt-2 space-y-2 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {[
                    ["Overall", pair.fit_scenario.overall],
                    ["Asian patients", pair.fit_scenario.subgroup],
                    ["For Mom", pair.fit_scenario.fit],
                    ["By sex", pair.fit_scenario.sex],
                  ].map(([k, t]) => (
                    <li key={k} className="grid gap-1 sm:grid-cols-[110px_1fr] sm:gap-3">
                      <span className="pt-0.5 text-xs font-semibold text-slate-500">{k}</span>
                      <span>
                        <TemplateText t={t} citeOnce />
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="mt-2 text-[11px] text-slate-500">Subgroup and cross-study comparisons are less certain than a head-to-head trial in the same group.</p>
              </section>
            )}

            <details className="mt-4 rounded-xl border border-line p-3 dark:border-slate-800" open={!!picked}>
              <summary className="cursor-pointer text-sm font-semibold text-slate-700 dark:text-slate-300">
                Details shown: {shown.length} of {available.length}
              </summary>
              <div className="mt-2 space-y-2">
                {groups.map((g) => {
                  const rows = available.filter((r) => r.group === g);
                  if (!rows.length) return null;
                  return (
                    <div key={g} className="flex flex-wrap items-center gap-1.5">
                      <span className="w-24 shrink-0 text-xs font-semibold text-slate-500">{g}</span>
                      {rows.map((r) => {
                        const on = shown.includes(r);
                        return (
                          <button key={r.key} onClick={() => toggleRow(r.key)} aria-pressed={on} className={cx("rounded-full border px-2.5 py-1 text-xs font-semibold", on ? "border-brand-600 bg-brand-600 text-white" : "border-line text-slate-600 hover:border-brand-400 dark:border-slate-700 dark:text-slate-300")}>
                            {r.label}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
                {picked && (
                  <button onClick={resetRows} className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                    Show every detail collected
                  </button>
                )}
              </div>
            </details>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] text-left">
                <thead>
                  <tr className="border-b border-line dark:border-slate-800">
                    <th className="w-48 py-2 pr-3" />
                    {[A, B].map((d) => (
                      <th key={d.key} className="w-[40%] py-2 pr-3">
                        <Link to={d.href} className="text-sm font-semibold text-slate-900 hover:underline dark:text-white">
                          {titleOf(d)}
                        </Link>
                        {d.setting && resultRows.length > 0 && <div className="text-xs font-normal text-slate-500">Results {lowerFirst(d.setting)}</div>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.key} className="border-b border-line align-top last:border-0 dark:border-slate-800">
                      <td className="py-2.5 pr-3 text-sm font-medium text-slate-600 dark:text-slate-300">{r.aid ? <Aid id={r.aid}>{r.label}</Aid> : r.label}</td>
                      <td className="py-2.5 pr-3">{cell(A, cellsA, r)}</td>
                      <td className="py-2.5 pr-3">{cell(B, cellsB, r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {shown.length === 0 && <p className="py-4 text-sm text-slate-500">Choose details to show above.</p>}
            </div>
          </>
        )}
        {(!A || !B) && <p className="mt-6 text-sm text-slate-500">Choose {A ? "a second treatment" : "two treatments"} to see them side by side.</p>}
        <References />
      </Main>
    </CitationScope>
  );
}
