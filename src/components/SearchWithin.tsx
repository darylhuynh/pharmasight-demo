import { useMemo, useState, type ReactNode } from "react";
import { Search as SearchIcon, X } from "lucide-react";
import { useData, useTrial } from "../lib/data";
import type { Claim, Comment, CoreData, SearchDoc, Trial } from "../lib/types";
import { Cite } from "./evidence";

interface Passage {
  label: string;
  text: string;
  cite?: string;
}

const SUGGEST: Record<string, string[]> = {
  treatment: ["side effects", "brain", "liver", "dose", "survival"],
  trial: ["brain", "prior", "ECOG", "HER2", "pregnan"],
  publication: ["survival", "brain", "response"],
  regulatory: ["lung", "indicated", "survival"],
  community: ["insurance", "dose", "brain"],
};

export function claimSentence(c: Claim): string {
  if (c.text) return c.text;
  const unit = (label: string) => (c.unit === "%" && !/\(n\)|months|median|hazard/i.test(label) ? "%" : c.unit === "months" ? " months" : "");
  const parts = [
    ...c.arms.map((a) => `${a.label} ${a.value_raw ?? a.value}${unit(a.label)}`),
    ...(c.items ?? []).map((i) => `${i.label} ${i.value_raw ?? i.value}${unit(i.label)}`),
  ];
  if (c.effect) parts.push(`hazard ratio ${c.effect.value_raw ?? c.effect.value}`);
  return `${c.population ? `${c.population}: ` : ""}${parts.join("; ")}`;
}

// Everyday words and the terms sources use for them.
const RELATED: [string, string[]][] = [
  ["side effects", ["side effect", "adverse", "toxicit"]],
  ["side effect", ["side effect", "adverse", "toxicit"]],
  ["brain", ["brain", "cns", "central nervous", "intracranial"]],
  ["liver", ["liver", "hepat"]],
  ["heart", ["heart", "cardiac", "lvef", "bradycardia", "qtc"]],
  ["lung", ["lung", "pulmonary", "ild", "pneumonitis"]],
  ["kidney", ["kidney", "renal"]],
  ["dose", ["dose", "dosage"]],
  ["women", ["women", "female"]],
  ["survival", ["survival", "alive", "died", "death"]],
  ["pregnancy", ["pregnan"]],
];

function termGroups(q: string): string[][] {
  let rest = ` ${q.toLowerCase()} `;
  const groups: string[][] = [];
  for (const [word, alts] of RELATED) {
    if (rest.includes(` ${word} `)) {
      groups.push(alts);
      rest = rest.replace(` ${word} `, " ");
    }
  }
  return [...groups, ...rest.split(/\s+/).filter((w) => w.length > 1).map((w) => [w])];
}

const sentences = (t: string) => t.split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);

function flatten(cs: Comment[] = []): Comment[] {
  return cs.flatMap((c) => [c, ...flatten(c.replies)]);
}

function passagesFor(doc: SearchDoc, data: CoreData, trial: Trial | undefined): Passage[] {
  const fromClaims = (cs: Claim[]) => cs.map((c) => ({ label: `${c.endpoint} · ${c.source.source_name}`, text: claimSentence(c), cite: c.id }));
  if (["treatment", "supportive-care", "local-treatment"].includes(doc.type) && doc.drug && data.drugs[doc.drug]) {
    const d = data.drugs[doc.drug];
    const ids = new Set([...(d.claims ?? []), ...data.claimList.filter((c) => c.drug === doc.drug && c.kind !== "eligibility").map((c) => c.id)]);
    return fromClaims([...ids].map((id) => data.claims[id]).filter(Boolean));
  }
  if (doc.type === "trial" && trial) {
    const t = trial;
    return [
      ...sentences(t.brief_summary).map((s) => ({ label: "Summary", text: s })),
      ...t.eligibility.inclusion.map((s) => ({ label: "Can join if", text: s })),
      ...t.eligibility.exclusion.map((s) => ({ label: "Cannot join if", text: s })),
      ...t.primary_outcomes.map((s) => ({ label: "Main outcome measured", text: s })),
      ...t.arms.map((a) => ({ label: `Group: ${a.label}`, text: a.description })),
      ...fromClaims(t.claims.map((id) => data.claims[id]).filter((c) => c && c.kind !== "eligibility")),
    ];
  }
  if (doc.type === "fda-approved") return fromClaims((doc.claims ?? []).map((id) => data.claims[id]).filter(Boolean));
  if (doc.type === "publication") {
    const cs = data.claimList.filter((c) => c.pub === doc.pmid);
    return [{ label: "Title", text: doc.title }, ...fromClaims(cs)];
  }
  if (doc.type === "regulatory") return sentences(doc.statement ?? "").map((s) => ({ label: "FDA letter", text: s }));
  if (doc.type === "community") {
    const p = data.app.community.find((x) => x.id === doc.id);
    if (!p) return [];
    return [{ label: `Post by ${p.author}`, text: p.body }, ...flatten(p.comments_list).map((c) => ({ label: `Comment by ${c.author}`, text: c.body }))];
  }
  return [];
}

function Highlight({ text, words }: { text: string; words: string[] }): ReactNode {
  if (!words.length) return text;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return text.split(re).map((part, i) => (i % 2 ? <mark key={i} className="rounded bg-amber-100 px-0.5 text-inherit dark:bg-amber-500/30">{part}</mark> : part));
}

export function SearchWithin({ doc, onClose }: { doc: SearchDoc; onClose: () => void }) {
  const data = useData();
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(5);
  const { trial } = useTrial(doc.type === "trial" ? doc.id : undefined);
  const passages = useMemo(() => passagesFor(doc, data, trial), [doc, data, trial]);
  const groups = useMemo(() => termGroups(q), [q]);
  const words = groups.flat();
  const related = groups.filter((g) => g.length > 1).flatMap((g) => g.slice(1));
  const hits = useMemo(() => {
    if (!groups.length) return [];
    return passages
      .map((p) => {
        const hay = `${p.label} ${p.text}`.toLowerCase();
        return { p, all: groups.every((g) => g.some((w) => hay.includes(w))), score: groups.flat().reduce((s, w) => s + hay.split(w).length - 1, 0) };
      })
      .filter((h) => h.all)
      .sort((a, b) => b.score - a.score);
  }, [passages, groups]);
  const kind = doc.type === "supportive-care" || doc.type === "local-treatment" ? "treatment" : doc.type;
  return (
    <div className="mt-2 rounded-xl border border-line bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setShown(5);
            }}
            placeholder={`Search inside this ${kind === "regulatory" ? "FDA update" : kind === "community" ? "post" : kind}`}
            aria-label="Search within this result"
            className="w-full rounded-full bg-soft py-1.5 pl-8 pr-3 text-sm outline-none ring-brand-500 focus:ring-2 dark:bg-slate-800"
          />
        </div>
        <button onClick={onClose} className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800" aria-label="Close search within">
          <X className="h-4 w-4" />
        </button>
      </div>
      {!words.length ? (
        <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-slate-500">
          <span>
            {passages.length} passages from this {kind === "regulatory" ? "update" : kind}. Try:
          </span>
          {(SUGGEST[kind] ?? []).map((s) => (
            <button key={s} onClick={() => setQ(s)} className="chip border-line bg-white text-slate-700 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              {s}
            </button>
          ))}
        </div>
      ) : (
        <>
          <p className="mt-2 text-xs text-slate-500">
            {hits.length} of {passages.length} passages mention “{q.trim()}”{related.length > 0 && ` (including related terms: ${related.join(", ")})`}
          </p>
          <ul className="mt-1 divide-y divide-line dark:divide-slate-800">
            {hits.slice(0, shown).map((h, i) => (
              <li key={i} className="py-2">
                <div className="text-[11px] font-semibold text-slate-500">{h.p.label}</div>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  <Highlight text={h.p.text} words={words} />
                  {h.p.cite && <Cite id={h.p.cite} />}
                </p>
              </li>
            ))}
          </ul>
          {hits.length > shown && (
            <button onClick={() => setShown(shown + 10)} className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
              Show {Math.min(10, hits.length - shown)} more
            </button>
          )}
        </>
      )}
    </div>
  );
}
