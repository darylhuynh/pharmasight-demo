import { useState } from "react";
import { ChevronDown, ChevronUp, Pencil } from "lucide-react";
import { useData } from "../lib/data";
import { parseTemplate } from "../lib/claims";
import { isArchived, treatmentStory, usePatients, type PatientRecord } from "../lib/patients";
import type { DecisionNotes, Treatment } from "../lib/types";
import { ReadOnly } from "./Archived";
import { TemplateText } from "./evidence";
import { cx, useToast } from "./ui";

export type Story = { plan: string; happened: string; stopped: string; next: string };
const FIELDS: [keyof Story, string][] = [
  ["plan", "The plan"],
  ["happened", "What happened"],
  ["stopped", "Why it stopped"],
  ["next", "Next step"],
];

const monthOf = (ym?: string) => {
  if (!ym) return "not entered";
  const [y, m] = ym.split("-");
  return m ? `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][parseInt(m, 10) - 1]} ${y}` : y;
};

// Mom's reviewed draft is used only while her treatment details match the record it was written from.
export function draftFor(rec: PatientRecord, index: number, seed: Treatment[], reviewed?: Story): { story: Story; cited: boolean } {
  const t = rec.oncology.treatments[index];
  const s = seed[index];
  const same = !!s && (["drug", "start", "stop", "best_response", "stop_reason"] as const).every((k) => s[k] === t[k]) && rec.oncology.treatments.length === seed.length;
  return reviewed && same ? { story: reviewed, cited: true } : { story: treatmentStory(rec, index), cited: false };
}

// Saves the family's own words onto the treatment, so they move with it if treatments are reordered.
export function useTreatmentNotes(rec: PatientRecord, index: number) {
  const { save } = usePatients();
  const notes = rec.oncology.treatments[index]?.notes ?? {};
  const update = (patch: DecisionNotes, detail: string) => {
    const copy = structuredClone(rec);
    const merged = { ...(copy.oncology.treatments[index].notes ?? {}), ...patch };
    copy.oncology.treatments[index].notes = Object.fromEntries(Object.entries(merged).filter(([, v]) => v && v.trim())) as DecisionNotes;
    save(copy, detail);
  };
  return { notes, update };
}

function Inputs({ rec, index, cited }: { rec: PatientRecord; index: number; cited: boolean }) {
  const t = rec.oncology.treatments[index];
  const next = rec.oncology.treatments[index + 1];
  const rows: [string, string][] = [
    ["Treatment", t.display],
    ["Started", `≈ ${monthOf(t.start)}`],
    ["Stopped", t.stop ? `≈ ${monthOf(t.stop)}` : "Still taking"],
    ["How well it worked", t.best_response || "not entered"],
    ["Why it stopped", t.stop_reason || "not entered"],
    ["Next treatment", next ? next.display : rec.patient.status === "deceased" ? "None (in memory)" : "None yet"],
  ];
  return (
    <div className="mt-2 rounded-lg bg-soft p-3 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-400">
      <p>The draft is assembled from these details in {rec.patient.nickname}'s record{cited ? ", plus facts from the cited sources (numbered links)" : ""}. Change a detail and the draft changes with it.</p>
      <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-2">
            <dt className="w-32 shrink-0 font-semibold">{k}</dt>
            <dd className="text-slate-800 dark:text-slate-200">{v}</dd>
          </div>
        ))}
      </dl>
      {cited && <p className="mt-2">In the product, a language model writes this draft from the same inputs, and every number is checked against its source before it is shown.</p>}
    </div>
  );
}

export function DecisionSummary({ rec, index, draft, cited = false, compact = false }: { rec: PatientRecord; index: number; draft: Story; cited?: boolean; compact?: boolean }) {
  const { claims } = useData();
  const toast = useToast();
  const { notes, update } = useTreatmentNotes(rec, index);
  const [editing, setEditing] = useState(false);
  const [how, setHow] = useState(false);
  const [form, setForm] = useState<Story>({ plan: "", happened: "", stopped: "", next: "" });
  const plain = (t: string) => parseTemplate(t, claims).map((p) => p.text).join("");
  const own = FIELDS.filter(([k]) => notes[k]).length;
  const startEdit = () => {
    setForm({ plan: notes.plan ?? "", happened: notes.happened ?? "", stopped: notes.stopped ?? "", next: notes.next ?? "" });
    setEditing(true);
  };
  const show = (k: keyof Story) => (notes[k] ? <span>{notes[k]}</span> : <TemplateText t={draft[k]} citeOnce />);
  const source = own === 4 ? "In your words" : own ? "Partly in your words, partly a draft" : `Draft from ${rec.patient.nickname}'s record`;

  if (editing)
    return (
      <div className="space-y-2 rounded-xl border border-line p-3 dark:border-slate-700" onClick={(e) => e.stopPropagation()}>
        {FIELDS.map(([k, label]) => (
          <label key={k} className="block text-xs font-semibold text-slate-500">
            {label}
            <textarea
              value={form[k]}
              onChange={(e) => setForm({ ...form, [k]: e.target.value })}
              rows={2}
              placeholder={plain(draft[k])}
              className="mt-0.5 w-full rounded-lg border border-line bg-white p-2 text-sm font-normal text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
        ))}
        <p className="text-xs text-slate-500">Leave a box empty to keep the draft for that part. Only you can see what you write.</p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              update(form, "Decision summary updated");
              setEditing(false);
              toast("Saved");
            }}
            className="btn-primary"
          >
            Save
          </button>
          <button onClick={() => setForm({ ...draft, plan: plain(draft.plan), happened: plain(draft.happened), stopped: plain(draft.stopped), next: plain(draft.next) })} className="btn-ghost">
            Start from the draft
          </button>
          <button onClick={() => setEditing(false)} className="btn-ghost">
            Cancel
          </button>
          {own > 0 && (
            <button
              onClick={() => {
                update({ plan: "", happened: "", stopped: "", next: "" }, "Decision summary reset to draft");
                setEditing(false);
              }}
              className="btn-ghost"
            >
              Use the draft
            </button>
          )}
        </div>
      </div>
    );

  return (
    <div>
      {compact ? (
        <div className="space-y-1">
          <p>
            {show("plan")} {show("happened")} {show("stopped")}
          </p>
          <p className="font-medium text-slate-900 dark:text-white">{show("next")}</p>
        </div>
      ) : (
        <dl className="space-y-2 text-sm">
          {FIELDS.map(([k, label]) => (
            <div key={k} className="grid gap-1 sm:grid-cols-[130px_1fr] sm:gap-3">
              <dt className="pt-0.5 text-xs font-semibold text-slate-500">{label}</dt>
              <dd className="text-slate-900 dark:text-slate-100">
                {show(k)}
                {notes[k] && <span className="ml-1.5 rounded bg-slate-100 px-1 text-[10px] font-semibold uppercase text-slate-500 dark:bg-slate-800">your words</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        <span>{source}</span>
        {own < 4 && (
          <button onClick={() => setHow(!how)} className="inline-flex items-center gap-0.5 font-semibold hover:text-slate-800 dark:hover:text-slate-200">
            How this draft was made {how ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        )}
        {isArchived(rec) ? (
          <ReadOnly what="Can't edit" />
        ) : (
          <button onClick={startEdit} className={cx("inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline dark:text-brand-300")}>
            <Pencil className="h-3 w-3" /> {own ? "Edit" : "Write it in your words"}
          </button>
        )}
      </div>
      {how && own < 4 && <Inputs rec={rec} index={index} cited={cited} />}
    </div>
  );
}
