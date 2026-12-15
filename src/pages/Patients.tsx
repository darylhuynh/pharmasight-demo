import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ChevronRight, Flower2, Lock, Pencil, Plus, RotateCcw, Search, Trash2, TriangleAlert, UserRound } from "lucide-react";
import { useData, useLoaded } from "../lib/data";
import { usePrefs } from "../lib/prefs";
import { CitationScope, monthLabel } from "../lib/claims";
import { allFields, applyCondition, blankPatient, conditionChoice, decisionPoints, diagnosisOf, diagnosisWords, field, fieldName, formChoices, GROUPS, groupFields, hasDiagnosis, isArchived, isMissing, PATIENT_LIMIT, usePatients, valueOf, type PatientRecord } from "../lib/patients";
import type { SearchVocabulary, Treatment, VaultField } from "../lib/types";
import { Banner, Main, SideCard, TabBar } from "../components/Shell";
import { Avatar, Dot, PostCard } from "../components/Post";
import { Cite, References } from "../components/evidence";
import { DecisionSummary, draftFor } from "../components/DecisionSummary";
import { CourseChart } from "../components/CourseChart";
import { notRecordedCount, recordChecks } from "../lib/recordChecks";
import { Badge, cx, Disclaimer, Notice, useToast } from "../components/ui";
import { ArchiveButton, ArchivedNotice, ReadOnly, RestoreButton } from "../components/Archived";
import { NotFound } from "./NotFound";

// Choices for details every record has. A condition's diagnosis and test fields take theirs from its record form
// (scope_spec.py, design 9.1).
const CHOICES: Record<string, string[]> = {
  sex: ["Female", "Male"],
  race: ["Asian", "Black or African American", "White", "American Indian or Alaska Native", "Native Hawaiian or Other Pacific Islander", "More than one race"],
  ancestry: ["East Asian (Chinese)", "East Asian (Japanese)", "East Asian (Korean)", "South Asian", "Southeast Asian", "Hispanic or Latino", "European", "African"],
  country: ["United States", "Canada", "United Kingdom", "Other"],
  smoking: ["Never smoked", "Former smoker", "Current smoker"],
  ecog: ["0 (fully active)", "1 (light activity only)", "2 (up and about, cannot work)", "3 (limited self-care)", "4 (completely disabled)"],
  ild_history: ["No", "Yes"],
  lvef: ["50% or higher", "40–49%", "Below 40%"],
  blood_type: ["O", "A", "B", "AB"],
  palliative_care: ["Not yet", "Yes, involved", "Declined"],
  hospice: ["No", "Yes"],
};

const STATUS: [string, string][] = [
  ["recorded", "Recorded"],
  ["approximate", "Approximate"],
  ["inferred", "Inferred, please confirm"],
  ["not recorded", "Not recorded"],
];


const RELATIONSHIPS = ["My mother", "My father", "My spouse or partner", "Myself", "Another family member", "A friend"];

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    recorded: ["Recorded", "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200"],
    computed: ["Computed", "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-200"],
    approximate: ["Approximate", "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-200"],
    "approximate dates": ["Approximate dates", "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-200"],
    inferred: ["Please confirm", "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-200"],
    "not recorded": ["Not recorded", "bg-slate-100 text-slate-500 dark:bg-slate-800"],
  };
  const [label, cls] = map[status] ?? [status, "bg-slate-100 text-slate-600"];
  return <span className={cx("inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium", cls)}>{label}</span>;
}

const SECTIONS = [...new Set(GROUPS.map((g) => g.label))];
const sectionId = (label: string) => label.toLowerCase().replace(/[^a-z]+/g, "-");
const lcFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const listOf = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

// Symptoms recorded, by name (a record entered as free text keeps them in one "Symptoms" field's value).
function symptomNames(rec: PatientRecord): string[] {
  return groupFields(rec, { section: "general", group: "symptoms", label: "" })
    .filter((f) => !isMissing(f))
    .map((f) => ((f as { key?: string }).key === "symptoms" ? String(f.value ?? "") : fieldName(f)))
    .filter(Boolean);
}

// The record's diagnosis in the vocabulary's names, broadest first (design 4): "Breast cancer · Triple-negative · BRCA1 or
// BRCA2 mutation". A record without a diagnosis names its first symptoms.
function summaryLine(rec: PatientRecord): string {
  const words = diagnosisWords(rec);
  if (words.length) return words.join(" · ");
  const sx = symptomNames(rec);
  if (!sx.length) return "Diagnosis not entered yet";
  const shown = sx.slice(0, 2).map((s, i) => (i ? lcFirst(s) : s));
  return `No diagnosis yet · ${sx.length > 2 ? `${shown.join(", ")} and ${sx.length - 2} more symptoms` : listOf(shown)}`;
}

// Conditions a record can be set to: each scope with a record form, by its condition's name, then another condition in
// the member's words, or symptoms only.
function conditionOptions(vocab: SearchVocabulary): [string, string][] {
  return [
    ...vocab.scopes.filter((s) => s.record_form).map((s): [string, string] => [s.id, vocab.entries.find((e) => e.facet === "disease" && e.value === s.record_form!.disease)?.label ?? s.name]),
    ["other", "Another condition"],
    ["none", "No diagnosis yet (symptoms and findings)"],
  ];
}

function ConditionSelect({ rec, onChange, id = "f-condition-choice", value }: { rec: PatientRecord; onChange: (r: PatientRecord, choice: string) => void; id?: string; value?: string }) {
  const { vocabulary } = useData();
  return (
    <select
      id={id}
      value={value ?? conditionChoice(rec, vocabulary)}
      onChange={(e) => onChange(applyCondition(rec, e.target.value, vocabulary), e.target.value)}
      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900"
    >
      {value === "" && <option value="">Choose</option>}
      {conditionOptions(vocabulary).map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

function completeness(rec: PatientRecord) {
  const fs = allFields(rec);
  const done = fs.filter((f) => !isMissing(f)).length;
  return { done, total: fs.length, pct: Math.round((100 * done) / Math.max(1, fs.length)) };
}

function initials(name: string) {
  return name.trim().slice(0, 1).toUpperCase() || "?";
}

/* ---------- list ---------- */

export function PatientsPage() {
  const { patients, active, reset } = usePatients();
  const toast = useToast();
  const archived = patients.filter(isArchived);
  return (
    <Main
      right={
        <>
          <SideCard title="About virtual patients">
            <p>Create a private profile for someone you care for. Pharmasight uses it to find matching evidence and explain past decisions.</p>
            <p className="mt-2 text-xs text-slate-500">
              Profiles keep only a nickname, birth year, country, and month-and-year dates. Only you can see them. You can add up to {PATIENT_LIMIT}; archived patients don't count.
            </p>
          </SideCard>
          <Disclaimer />
        </>
      }
    >
      <div className="flex items-center justify-between px-3">
        <h1 className="text-lg font-bold">My patients</h1>
        <Link to="/patients/new" className={cx("btn-primary", active.length >= PATIENT_LIMIT && "pointer-events-none opacity-50")}>
          <Plus className="h-4 w-4" /> Add a patient
        </Link>
      </div>
      <div className="mt-2">
        {active.map((p) => (
          <PatientCard key={p.id} p={p} />
        ))}
        {!active.length && <p className="px-3 py-4 text-sm text-slate-500">No patients yet.</p>}
      </div>
      {archived.length > 0 && (
        <details data-archived-list className="group mt-4 rounded-xl border border-line dark:border-slate-800">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm font-semibold">
            <ChevronRight className="h-4 w-4 transition group-open:rotate-90" /> Archived ({archived.length})
            <span className="font-normal text-slate-500">Read-only records kept for history</span>
          </summary>
          <div className="border-t border-line dark:border-slate-800">
            {archived.map((p) => (
              <PatientCard key={p.id} p={p} />
            ))}
          </div>
        </details>
      )}
      <button
        onClick={() => {
          reset();
          toast("Demo patients reset");
        }}
        className="mt-4 ml-3 inline-flex items-center gap-1 text-xs text-slate-500 hover:underline"
      >
        <RotateCcw className="h-3 w-3" /> Reset demo patients
      </button>
    </Main>
  );
}

function PatientCard({ p }: { p: PatientRecord }) {
  const c = completeness(p);
  const archived = isArchived(p);
  return (
    <PostCard
      avatar={<Avatar label={initials(p.patient.nickname)} tone={archived ? "slate" : p.patient.status === "deceased" ? "violet" : "brand"} />}
      meta={
        <>
          <span className="font-semibold text-slate-800 dark:text-slate-200">{p.patient.relationship || "Virtual patient"}</span>
          <Dot />
          <span>{archived ? `archived ${p.patient.archived_at}` : `updated ${p.patient.updated_at}`}</span>
        </>
      }
      title={p.patient.nickname}
      href={`/patients/${p.id}`}
      flairs={
        <>
          {archived && <Badge>Archived</Badge>}
          <Badge tone={p.patient.status === "deceased" ? "violet" : "emerald"}>{p.patient.status === "deceased" ? "In memory" : "Living"}</Badge>
          <Badge>{summaryLine(p)}</Badge>
          {p.patient.remission_date && <Badge tone="emerald">In remission</Badge>}
          {(p.oncology.treatments.length > 0 || hasDiagnosis(p)) && <Badge>{p.oncology.treatments.length} treatments</Badge>}
        </>
      }
      actions={
        <>
          {archived ? (
            <RestoreButton rec={p} className="action" />
          ) : (
            <>
              <Link to={`/patients/${p.id}/edit`} className="action">
                <Pencil className="h-3.5 w-3.5" /> Edit details
              </Link>
              <ArchiveButton rec={p} className="action" />
            </>
          )}
          <Link to={`/search?patient=${p.id}`} className="action">
            <Search className="h-3.5 w-3.5" /> Search for {p.patient.nickname}
          </Link>
          <span className="ml-auto flex items-center gap-2 text-xs text-slate-500">
            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <span className="block h-full bg-brand-500" style={{ width: `${c.pct}%` }} />
            </span>
            {c.done} of {c.total} details
          </span>
        </>
      }
    />
  );
}

/* ---------- shared editors ---------- */

function FieldInput({ f, onChange, id, choices }: { f: VaultField; onChange: (f: VaultField) => void; id: string; choices?: string[] }) {
  const isTest = "test" in f;
  const value = String((isTest ? f.result : f.value) ?? "");
  const opts = choices ?? CHOICES[f.key ?? ""] ?? [];
  const set = (v: string) => onChange({ ...f, [isTest ? "result" : "value"]: v || null, status: v ? (f.status === "not recorded" ? "recorded" : f.status) : "not recorded" });
  const cls = "w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900";
  if (f.key === "diagnosis_date") return <input id={id} type="month" value={value} onChange={(e) => set(e.target.value)} className={cls} />;
  if (f.key === "birth_year") return <input id={id} type="number" min={1900} max={2026} value={value} onChange={(e) => set(e.target.value)} placeholder="e.g. 1957" className={cls} />;
  if (opts.length && opts.length <= 5 && (!value || opts.includes(value)))
    return (
      <select id={id} value={value} onChange={(e) => set(e.target.value)} className={cls}>
        <option value="">Not recorded</option>
        {opts.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  return (
    <>
      <input id={id} list={opts.length ? `${id}-list` : undefined} value={value} onChange={(e) => set(e.target.value)} placeholder="Not recorded" className={cls} />
      {opts.length > 0 && (
        <datalist id={`${id}-list`}>
          {opts.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      )}
    </>
  );
}

function FieldRow({ f, onChange, rec }: { f: VaultField; onChange: (f: VaultField) => void; rec: PatientRecord }) {
  const id = `f-${f.key ?? fieldName(f)}`;
  return (
    <div className="grid gap-2 border-b border-line py-3 last:border-0 sm:grid-cols-[200px_1fr_160px] sm:items-start dark:border-slate-800">
      <label htmlFor={id} className="pt-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
        {fieldName(f)}
        {f.timepoint && <span className="block text-[11px] font-normal text-slate-500">{f.timepoint}</span>}
      </label>
      <div>
        <FieldInput f={f} onChange={onChange} id={id} choices={formChoices(rec, f.key ?? "")} />
        {f.matters_for && <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">Why it matters: {f.matters_for}</p>}
      </div>
      <select aria-label={`${fieldName(f)} status`} value={f.status} onChange={(e) => onChange({ ...f, status: e.target.value })} className="rounded-lg border border-line bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
        {(STATUS.some(([s]) => s === f.status) ? STATUS : [[f.status, f.status.charAt(0).toUpperCase() + f.status.slice(1)] as [string, string], ...STATUS]).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}

function renumber(tx: Treatment[]): Treatment[] {
  return tx.map((t, i) => ({ ...t, line: i + 1, decision_point: `DP${i + 1}` }));
}

function TreatmentEditor({ value, onChange }: { value: Treatment[]; onChange: (t: Treatment[]) => void }) {
  const { vocabulary } = useData();
  // Treatments with an RxNorm identifier in the search vocabulary, then a free choice.
  const DRUGS: [string, string][] = [
    ...vocabulary.entries
      .filter((e) => e.facet === "drug" && e.sources.rxnorm.length)
      .map((e): [string, string] => [e.value, e.label])
      .sort((a, b) => a[1].localeCompare(b[1])),
    ["other", "Other treatment"],
  ];
  const cls = "w-full rounded-lg border border-line bg-white px-2 py-1.5 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900";
  const upd = (i: number, patch: Partial<Treatment>) => onChange(renumber(value.map((t, j) => (j === i ? { ...t, ...patch } : t))));
  return (
    <div className="space-y-3">
      {value.map((t, i) => (
        <div key={i} className="rounded-xl border border-line p-3 dark:border-slate-800">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Treatment {i + 1}</span>
            <button onClick={() => onChange(renumber(value.filter((_, j) => j !== i)))} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Remove treatment">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs text-slate-500">
              Treatment
              <select value={t.drug} onChange={(e) => upd(i, { drug: e.target.value, display: DRUGS.find(([d]) => d === e.target.value)?.[1] ?? e.target.value })} className={cls}>
                {DRUGS.map(([d, l]) => (
                  <option key={d} value={d}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-500">
              Why it stopped
              <select value={t.stop ? t.stop_reason : "Still taking"} onChange={(e) => upd(i, { stop_reason: e.target.value, ...(e.target.value === "Still taking" ? { stop: "" } : {}) })} className={cls}>
                {["Progression", "Side effects", "Still taking", "Other"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-500">
              Started (month)
              <input type="month" value={t.start} onChange={(e) => upd(i, { start: e.target.value })} className={cls} />
            </label>
            <label className="text-xs text-slate-500">
              Stopped (month)
              <input type="month" value={t.stop} onChange={(e) => upd(i, { stop: e.target.value })} className={cls} />
            </label>
            <label className="text-xs text-slate-500 sm:col-span-2">
              Best response (optional)
              <input value={t.best_response} onChange={(e) => upd(i, { best_response: e.target.value })} placeholder="e.g. Tumor shrank, stable for 2 years" className={cls} />
            </label>
          </div>
          <details className="mt-3 rounded-lg bg-soft p-2.5 dark:bg-slate-800/50" open={!!t.notes && Object.keys(t.notes).length > 0}>
            <summary className="cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">Summary in your own words (optional)</summary>
            <p className="mt-1 text-[11px] text-slate-500">Shown on the decision instead of the draft. Leave blank to use the draft built from the details above.</p>
            <div className="mt-2 grid gap-2">
              {(
                [
                  ["plan", "The plan", "What did the doctors propose, and why?"],
                  ["happened", "What happened", "How did it go? Side effects, scans, how she felt."],
                  ["stopped", "Why it stopped", "What led to stopping?"],
                  ["next", "Next step", "What came next?"],
                  ["lookback", "Your notes looking back", "What the doctors said, her wishes, your thoughts."],
                ] as const
              ).map(([k, label, ph]) => (
                <label key={k} className="text-xs text-slate-500">
                  {label}
                  <textarea
                    value={t.notes?.[k] ?? ""}
                    onChange={(e) => upd(i, { notes: { ...(t.notes ?? {}), [k]: e.target.value } })}
                    rows={2}
                    placeholder={ph}
                    className={cls}
                  />
                </label>
              ))}
            </div>
          </details>
        </div>
      ))}
      <button
        onClick={() => onChange(renumber([...value, { line: 0, decision_point: "", drug: DRUGS[0][0], display: DRUGS[0][1], regimen: "", start: "", stop: "", intent: "", best_response: "", stop_reason: "Still taking", status: "as entered" }]))}
        className="btn-outline"
      >
        <Plus className="h-4 w-4" /> Add a treatment
      </button>
    </div>
  );
}

function updateField(rec: PatientRecord, key: string, next: VaultField): PatientRecord {
  const copy = structuredClone(rec);
  for (const g of GROUPS) {
    const list = groupFields(copy, g);
    const i = list.findIndex((f) => f.key === key && fieldName(f) === fieldName(next));
    if (i >= 0) {
      list[i] = next;
      return copy;
    }
  }
  return copy;
}

/* ---------- new patient wizard ---------- */

const STEPS = ["Who", "About", "Diagnosis", "Tests", "Treatments"];

export function NewPatientPage() {
  const { active, add } = usePatients();
  const nav = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [rec, setRec] = useState<PatientRecord>(() => blankPatient(""));
  const [choice, setChoice] = useState("");
  const { vocabulary } = useData();
  const form = vocabulary.scopes.find((s) => s.id === choice)?.record_form;
  // Each step's fields: About for everyone; Diagnosis and Tests from the chosen condition's record form, a condition
  // named in the member's words, or symptoms and findings.
  const stepFields = (n: number): VaultField[] => {
    const at = (keys: string[]) => keys.map((k) => field(rec, k)).filter((f): f is VaultField => !!f);
    if (n === 1) return at(["birth_year", "sex", "race", "ancestry", "country"]);
    if (n === 2) return form ? at(form.fields.filter((f) => f.ask && f.group === "diagnosis").map((f) => f.key)) : choice === "other" ? at(["condition", "diagnosis_date"]) : choice === "none" ? groupFields(rec, { section: "general", group: "symptoms", label: "" }) : [];
    if (n === 3) return form ? at(form.fields.filter((f) => f.ask && f.group !== "diagnosis").map((f) => f.key)) : choice ? groupFields(rec, { section: "general", group: "findings", label: "" }) : [];
    return [];
  };
  const full = active.length >= PATIENT_LIMIT;
  const canNext = step !== 0 || rec.patient.nickname.trim().length > 0;
  const create = () => {
    const final = { ...rec, patient: { ...rec.patient, review_mode: rec.patient.status === "deceased" ? "retrospective" : "current" }, audit_log: [{ ...rec.audit_log[0], detail: `Virtual patient '${rec.patient.nickname}'` }] };
    add(final);
    toast(`${rec.patient.nickname} added`);
    nav(`/patients/${rec.id}`);
  };
  const setPatient = (patch: Partial<PatientRecord["patient"]>) => setRec({ ...rec, patient: { ...rec.patient, ...patch } });
  const input = "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900";

  return (
    <Main narrow>
      <Link to="/patients" className="inline-flex items-center gap-1 text-xs text-slate-500 hover:underline">
        <ArrowLeft className="h-3 w-3" /> My patients
      </Link>
      <h1 className="mt-2 text-xl font-bold">Add a patient</h1>
      <p className="text-sm text-slate-500">Everything except a nickname is optional. You can add or change details later.</p>
      {full && (
        <div className="mt-3">
          <Notice tone="amber" title="Limit reached.">You can keep up to {PATIENT_LIMIT} virtual patients. Archive or remove one to add another.</Notice>
        </div>
      )}
      <ol className="mt-5 flex gap-1">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <div className={cx("h-1 rounded-full", i <= step ? "bg-brand-600" : "bg-slate-200 dark:bg-slate-700")} />
            <div className={cx("mt-1 text-[11px]", i === step ? "font-semibold text-slate-900 dark:text-white" : "text-slate-500")}>{s}</div>
          </li>
        ))}
      </ol>

      <div className="card mt-4 p-5">
        {step === 0 && (
          <div className="space-y-4">
            <label className="block text-sm font-medium">
              Nickname
              <input autoFocus value={rec.patient.nickname} onChange={(e) => setPatient({ nickname: e.target.value })} placeholder="e.g. Dad, Aunt May" className={cx(input, "mt-1")} />
              <span className="mt-1 block text-xs font-normal text-slate-500">Use a nickname, not a real name.</span>
            </label>
            <label className="block text-sm font-medium">
              Relationship
              <select value={rec.patient.relationship} onChange={(e) => setPatient({ relationship: e.target.value })} className={cx(input, "mt-1")}>
                <option value="">Choose</option>
                {RELATIONSHIPS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <fieldset>
              <legend className="text-sm font-medium">This profile is for someone who is</legend>
              <div className="mt-1 flex gap-2">
                {[
                  ["living", "Living", "Find options for decisions ahead"],
                  ["deceased", "In memory", "Understand decisions that were made"],
                ].map(([v, l, d]) => (
                  <button key={v} onClick={() => setPatient({ status: v })} className={cx("flex-1 rounded-xl border p-3 text-left text-sm", rec.patient.status === v ? "border-brand-500 bg-brand-50 dark:bg-brand-900/20" : "border-line dark:border-slate-700")}>
                    <div className="font-semibold">{l}</div>
                    <div className="text-xs text-slate-500">{d}</div>
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        )}
        {step === 2 && (
          <div className="border-b border-line pb-3 dark:border-slate-800">
            <label htmlFor="f-condition-choice" className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Condition
            </label>
            <div className="mt-1">
              <ConditionSelect
                rec={rec}
                value={choice}
                onChange={(r, c) => {
                  setRec(r);
                  setChoice(c);
                }}
              />
            </div>
            {choice === "none" && <p className="mt-1 text-xs text-slate-500">Record symptoms and test findings as they are. Only a doctor can diagnose.</p>}
          </div>
        )}
        {step === 3 && !choice && <p className="text-sm text-slate-500">Choose a condition in the Diagnosis step to see its tests.</p>}
        {stepFields(step).length > 0 && (
          <div>
            {stepFields(step).map((f) => (
              <FieldRow key={f.key ?? fieldName(f)} rec={rec} f={f} onChange={(n) => setRec(updateField(rec, f.key ?? "", n))} />
            ))}
          </div>
        )}
        {step === 4 && (
          <div>
            <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">Add treatments in the order they were given. Each one becomes a decision point you can review.</p>
            <TreatmentEditor value={rec.oncology.treatments} onChange={(t) => setRec({ ...rec, oncology: { ...rec.oncology, treatments: t } })} />
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between">
        <button onClick={() => setStep(step - 1)} disabled={step === 0} className="btn-ghost disabled:opacity-40">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        {step < STEPS.length - 1 ? (
          <button onClick={() => setStep(step + 1)} disabled={!canNext} className="btn-primary disabled:opacity-50">
            Next <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button onClick={create} disabled={full || !rec.patient.nickname.trim()} className="btn-primary disabled:opacity-50">
            Create {rec.patient.nickname || "patient"}
          </button>
        )}
      </div>
      <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500">
        <Lock className="h-3.5 w-3.5" /> Private to you. Never shared with other members, sponsors, or used for training.
      </p>
    </Main>
  );
}

/* ---------- patient page ---------- */

// Symptoms and test findings, recorded as such (design 9.x): never a diagnosis, and the page says so.
function SymptomsPanel({ rec }: { rec: PatientRecord }) {
  const list = (group: string) => groupFields(rec, { section: "general", group, label: "" }).filter((f) => !isMissing(f));
  const rows = (fs: VaultField[]) => (
    <ul className="mt-1 space-y-1">
      {fs.map((f, i) => (
        <li key={i} className="text-sm">
          <span className="font-medium">{fieldName(f)}</span>
          {f.value && <span className="text-slate-600 dark:text-slate-400">: {f.value}</span>}
          {f.timepoint && <span className="text-xs text-slate-500"> · {f.timepoint}</span>}
        </li>
      ))}
    </ul>
  );
  const findings = list("findings");
  return (
    <section data-symptoms className="rounded-xl border border-line p-4 dark:border-slate-800">
      <h2 className="text-base font-semibold">Symptoms and findings</h2>
      <p className="text-xs text-slate-500">As recorded. {hasDiagnosis(rec) ? "" : "No diagnosis is recorded; only a doctor can diagnose."}</p>
      {rows(list("symptoms"))}
      {findings.length > 0 && (
        <>
          <h3 className="mt-3 text-sm font-semibold">Test findings</h3>
          {rows(findings)}
        </>
      )}
    </section>
  );
}


type PTab = "overview" | "details" | "missing" | "privacy";

function DetailList({ rec }: { rec: PatientRecord }) {
  return (
    <div className="space-y-5">
      {SECTIONS.filter((label) => GROUPS.some((g) => g.label === label && groupFields(rec, g).length)).map((label) => {
        const fs = GROUPS.filter((g) => g.label === label).flatMap((g) => groupFields(rec, g));
        return (
          <section key={label}>
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-base font-semibold">{label}</h2>
              {isArchived(rec) ? (
                <ReadOnly />
              ) : (
                <Link to={`/patients/${rec.id}/edit#${sectionId(label)}`} className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  Edit
                </Link>
              )}
            </div>
            {fs.map((f, i) => {
              const v = f.value ?? f.result;
              return (
                <div key={i} className="flex flex-wrap items-start gap-x-3 gap-y-1 border-b border-line py-2 text-sm last:border-0 dark:border-slate-800">
                  <span className="w-52 shrink-0 text-slate-500">
                    {fieldName(f)}
                    {f.timepoint && <span className="block text-[11px]">{f.timepoint}</span>}
                  </span>
                  <span className="min-w-0 flex-1">{v ? <span className="font-medium text-slate-900 dark:text-white">{v}</span> : <span className="text-slate-400">—</span>}</span>
                  <StatusPill status={f.status} />
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

export function PatientPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { get } = usePatients();
  const { app, claims, vocabulary } = useData();
  const allReviews = useLoaded("reviews");
  const seeds = useLoaded("vault");
  const prefs = usePrefs();
  const rec = id ? get(id) : undefined;
  const reviews = rec ? allReviews[rec.id] : undefined;
  const seed = rec ? seeds.find((s) => s.id === rec.id) : undefined;
  useEffect(() => {
    if (rec) prefs.logVaultRead(`Opened ${rec.patient.nickname}'s record`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!rec) return <NotFound />;
  const tab = (params.get("tab") as PTab) || "overview";
  const setTab = (t: PTab) => setParams((p) => { p.set("tab", t); return p; });
  const dps = decisionPoints(rec);
  const missing = allFields(rec).filter(isMissing);
  const c = completeness(rec);
  const memorial = rec.patient.status === "deceased";
  const by = valueOf(rec, "birth_year");
  const archived = isArchived(rec);
  const dx = diagnosisOf(rec, vocabulary);

  return (
    <CitationScope>
      <Banner
        tone="dark"
        icon={<UserRound className="h-9 w-9" />}
        title={rec.patient.nickname}
        subtitle={[rec.patient.relationship, summaryLine(rec), memorial ? "In memory" : null, archived ? "Archived" : null].filter(Boolean).join(" · ")}
        actions={
          <>
            {archived ? (
              <RestoreButton rec={rec} />
            ) : (
              <>
                <Link to={`/patients/${rec.id}/edit`} className="btn-outline">
                  <Pencil className="h-4 w-4" /> Edit details
                </Link>
                <ArchiveButton rec={rec} />
              </>
            )}
            <Link to={`/search?patient=${rec.id}`} className="btn-primary">
              <Search className="h-4 w-4" /> Search for {rec.patient.nickname}
            </Link>
          </>
        }
      >
        <TabBar<PTab>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "overview", label: "Overview" },
            { id: "details", label: "Details" },
            { id: "missing", label: `Missing (${missing.length})` },
            { id: "privacy", label: "Privacy" },
          ]}
        />
      </Banner>
      <Main
        right={
          <>
            <SideCard title="Profile">
              <dl className="space-y-1 text-xs">
                {[
                  ["Born", by],
                  ["Sex", valueOf(rec, "sex")],
                  ["Ancestry", valueOf(rec, "ancestry") ?? valueOf(rec, "race")],
                  ...(dx
                    ? [
                        ["Treatment area", dx.area?.label],
                        ["Condition", dx.condition?.label ?? dx.conditionText],
                        ...(diagnosisWords(rec).length > 1 ? [["Sub-type", diagnosisWords(rec).slice(1).join(", ")]] : []),
                        ...(dx.cancer && valueOf(rec, "stage") ? [["Stage at diagnosis", valueOf(rec, "stage")]] : []),
                        ["Diagnosed", valueOf(rec, "diagnosis_date") ? monthLabel(valueOf(rec, "diagnosis_date")) : null],
                      ]
                    : [
                        ["Diagnosis", "None recorded"],
                        ["Symptoms", symptomNames(rec).length ? `${symptomNames(rec).length} recorded` : null],
                      ]),
                  ...(rec.patient.remission_date ? [["Remission", `since ${monthLabel(rec.patient.remission_date)}`]] : []),
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="text-right">{v ?? "—"}</dd>
                  </div>
                ))}
              </dl>
            </SideCard>
            <SideCard title="Completeness">
              <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div className="h-full bg-brand-500" style={{ width: `${c.pct}%` }} />
              </div>
              <p className="mt-1.5 text-xs">
                {c.done} of {c.total} details recorded. More details make matches more specific.
              </p>
              {!archived && (
                <Link to={`/patients/${rec.id}/edit`} className="mt-2 inline-block text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  Add details →
                </Link>
              )}
            </SideCard>
            {memorial && (
              <SideCard title="Support">
                <a href={app.support[0].url} target="_blank" rel="noreferrer" className="link">
                  {app.support[0].name}
                </a>
                <span className="block text-[11px] text-slate-500">{app.support[0].publisher}</span>
              </SideCard>
            )}
          </>
        }
      >
        <ArchivedNotice rec={rec} restore={false} />
        {tab === "overview" && (
          <div className="space-y-4">
            {memorial && (
              <div className="flex items-start gap-2 rounded-xl bg-violet-50 p-3 text-sm text-violet-900 dark:bg-violet-900/20 dark:text-violet-100">
                <Flower2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>In memory. Each review explains what happened and shows what the published evidence said about every option at the time, and how strong it was.</span>
              </div>
            )}
            <CourseChart rec={rec} reviews={rec.hasReviews ? reviews : undefined} />
            {groupFields(rec, { section: "general", group: "symptoms", label: "" }).some((f) => !isMissing(f)) && <SymptomsPanel rec={rec} />}
            {!hasDiagnosis(rec) && !rec.oncology.treatments.length ? (
              <div className="px-3">
                <Link to={`/search?patient=${rec.id}`} className="btn-primary">
                  <Search className="h-4 w-4" /> Search with {rec.patient.nickname}'s symptoms
                </Link>
                <p className="mt-2 text-xs text-slate-500">No treatments are recorded, so there are no decision points to review.</p>
              </div>
            ) : (
              <>
            <h2 className="px-3 text-base font-semibold">Decision points</h2>
            {dps.length === 0 && <p className="px-3 text-sm text-slate-500">Add treatments to see decision points.</p>}
            {!rec.hasReviews && rec.oncology.treatments.length > 0 && (
              <p data-no-reviews className="px-3 text-xs text-slate-500">
                Each decision point links to the evidence published by that date, so you can see what was known when each decision was made.{" "}
                {dx?.scope?.reviews
                  ? `Full reviews of every option are prepared ahead of time for the demo patients, not yet for patients you add.`
                  : `Full reviews of every option are built for ${listOf(vocabulary.scopes.filter((s) => s.reviews).map((s) => lcFirst(s.name)))} so far, not yet for ${lcFirst(dx?.condition?.label ?? "this condition")}.`}
              </p>
            )}
            <div>
              {dps.map((d) => {
                const t = rec.oncology.treatments.find((x) => x.decision_point === d.id);
                const review = rec.hasReviews ? reviews?.decision_points.find((r) => r.id === d.id) : undefined;
                return (
                  <PostCard
                    key={d.id}
                    avatar={<Avatar label={d.id.replace("DP", "")} tone={t ? "slate" : "emerald"} />}
                    meta={
                      <>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{d.title}</span>
                        {d.date && (
                          <>
                            <Dot />
                            <span>≈ {monthLabel(d.date)}</span>
                          </>
                        )}
                      </>
                    }
                    title={t ? `Plan: ${t.display}` : "What are the options now?"}
                    href={review ? `/patients/${rec.id}/review/${d.id}` : `/search?patient=${rec.id}&dp=${d.id}`}
                    flairs={
                      review ? (
                        (() => {
                          const n = notRecordedCount(recordChecks(rec, review, { claims, classes: app.drug_classes }));
                          return <Badge>Review ready{n ? ` · ${n} detail${n > 1 ? "s" : ""} not recorded` : ""}</Badge>;
                        })()
                      ) : t && !t.stop ? (
                        <Badge tone="emerald">Ongoing</Badge>
                      ) : undefined
                    }
                    actions={
                      <>
                        {review && (
                          <Link to={`/patients/${rec.id}/review/${d.id}`} className="action">
                            <ChevronRight className="h-3.5 w-3.5" /> Open review ({review.options.length} options)
                          </Link>
                        )}
                        <Link to={`/search?patient=${rec.id}&dp=${d.id}`} className="action">
                          <Search className="h-3.5 w-3.5" /> Evidence at this point
                        </Link>
                      </>
                    }
                  >
                    {t ? (
                      (() => {
                        const i = rec.oncology.treatments.indexOf(t);
                        const d = draftFor(rec, i, rec.hasReviews ? seed?.oncology.treatments ?? [] : [], review?.story);
                        return <DecisionSummary rec={rec} index={i} draft={d.story} cited={d.cited} compact />;
                      })()
                    ) : (
                      <p>Search with {rec.patient.nickname}'s details to see treatments and trials that fit now.</p>
                    )}
                  </PostCard>
                );
              })}
            </div>
              </>
            )}
          </div>
        )}
        {tab === "details" && <DetailList rec={rec} />}
        {tab === "missing" && (
          <div>
            <p className="mb-3 flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /> These details would change matches and reviews.{dx?.form ? ` ${dx.form.records_from} usually has them.` : ""}
            </p>
            {missing.map((f, i) => (
              <div key={i} className="flex flex-wrap items-start justify-between gap-2 border-b border-line py-2.5 dark:border-slate-800">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{fieldName(f)}</div>
                  {(f.matters_for || f.note) && (
                    <div className="text-xs text-slate-500">
                      {f.matters_for ?? f.note}
                      {f.evidence_claim && <Cite id={f.evidence_claim} />}
                    </div>
                  )}
                </div>
                <StatusPill status={f.status} />
                {archived ? (
                  <ReadOnly what="Can't add" />
                ) : (
                  <Link to={`/patients/${rec.id}/edit#${sectionId(GROUPS.find((g) => groupFields(rec, g).includes(f))?.label ?? "")}`} className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                    Add
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
        {tab === "privacy" && (
          <div className="space-y-5">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-2 font-medium">Data</th>
                  <th className="py-2 font-medium">Kept as</th>
                  <th className="py-2 font-medium">Never kept</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Name", `Nickname “${rec.patient.nickname}”`, "Real name"],
                  ["Age", `Birth year${by ? ` (${by})` : ""}`, "Full date of birth"],
                  ["Location", "Country", "City, street, ZIP"],
                  ["Dates", "Month and year", "Exact day"],
                  ["Identifiers", "Nothing", "Phone, email, record numbers, photos"],
                ].map((r) => (
                  <tr key={r[0]} className="border-t border-line dark:border-slate-800">
                    <td className="py-2 pr-2 font-medium">{r[0]}</td>
                    <td className="py-2 pr-2">{r[1]}</td>
                    <td className="py-2 text-slate-500">{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-sm text-slate-600 dark:text-slate-400">Searches for {rec.patient.nickname} send only general details such as diagnosis, test results, treatment line, sex, and age range. They are never used for trends, sponsors, or model training.</p>
            <div>
              <h2 className="mb-2 text-base font-semibold">Activity</h2>
              <ul className="text-sm">
                {[...prefs.vaultReads.map((r) => ({ at: r.at, detail: r.what })), ...[...rec.audit_log].reverse().map((e) => ({ at: e.at, detail: e.detail }))].slice(0, 12).map((e, i) => (
                  <li key={i} className="flex gap-3 border-b border-line py-1.5 last:border-0 dark:border-slate-800">
                    <span className="w-24 shrink-0 text-xs text-slate-500">{e.at.slice(0, 10)}</span>
                    <span>{e.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        <References />
      </Main>
    </CitationScope>
  );
}

/* ---------- edit / configure ---------- */

function Section({ id, title, children, sub }: { id: string; title: string; children: ReactNode; sub?: string }) {
  return (
    <section id={id} className="card scroll-mt-20 p-5">
      <h2 className="text-base font-semibold">{title}</h2>
      {sub && <p className="text-xs text-slate-500">{sub}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

export function EditPatientPage() {
  const { id } = useParams();
  const { get, save, remove, restore, isSeed } = usePatients();
  const nav = useNavigate();
  const toast = useToast();
  const rec = id ? get(id) : undefined;
  const [draft, setDraft] = useState<PatientRecord | undefined>(() => (rec ? structuredClone(rec) : undefined));
  useEffect(() => {
    const h = window.location.hash.split("#").pop();
    if (h) setTimeout(() => document.getElementById(h)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }, []);
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(rec), [draft, rec]);
  if (!rec || !draft) return <NotFound />;
  if (isArchived(rec))
    return (
      <Main>
        <Link to={`/patients/${rec.id}`} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:underline">
          <ArrowLeft className="h-3 w-3" /> {rec.patient.nickname}
        </Link>
        <h1 className="mt-1 mb-3 text-xl font-bold">{rec.patient.nickname}'s details can't be changed</h1>
        <ArchivedNotice rec={rec} restore={false} />
        <p className="text-sm text-slate-600 dark:text-slate-400">
          To make changes, restore {rec.patient.nickname} from{" "}
          <Link to={`/patients/${rec.id}`} className="link">
            the patient page
          </Link>
          .
        </p>
      </Main>
    );
  const setPatient = (patch: Partial<PatientRecord["patient"]>) => setDraft({ ...draft, patient: { ...draft.patient, ...patch } });
  const input = "w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900";
  const changed = () => {
    const before = allFields(rec);
    const n = allFields(draft).filter((f, i) => JSON.stringify(f) !== JSON.stringify(before[i])).length;
    const tx = JSON.stringify(draft.oncology.treatments) !== JSON.stringify(rec.oncology.treatments);
    return [n ? `${n} detail${n > 1 ? "s" : ""} updated` : "", tx ? "treatments updated" : ""].filter(Boolean).join(", ") || "Profile updated";
  };
  const onSave = () => {
    save(draft, changed());
    toast("Saved");
    nav(`/patients/${rec.id}?tab=details`);
  };
  const jump = (sid: string) => document.getElementById(sid)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <Main
      right={
        <>
          <SideCard title="Sections">
            <nav className="space-y-0.5">
              {["profile", ...SECTIONS.map(sectionId), "treatments"].map((sid, i) => (
                <button key={sid} onClick={() => jump(sid)} className="block w-full rounded-lg px-2 py-1 text-left text-sm hover:bg-soft dark:hover:bg-slate-800">
                  {i === 0 ? "Profile" : sid === "treatments" ? "Treatments" : SECTIONS[i - 1]}
                </button>
              ))}
            </nav>
          </SideCard>
          <SideCard title="How details are used">
            <p className="text-xs">Matches, eligibility checks, and missing-data flags update as soon as you save. “Not recorded” is never treated as a negative result.</p>
          </SideCard>
        </>
      }
    >
      <Link to={`/patients/${rec.id}`} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:underline">
        <ArrowLeft className="h-3 w-3" /> {rec.patient.nickname}
      </Link>
      <h1 className="mt-1 text-xl font-bold">Edit {rec.patient.nickname}'s details</h1>
      <p className="text-sm text-slate-500">Changes are private to you and logged in {rec.patient.nickname}'s activity.</p>

      <div className="mt-4 space-y-4 pb-20">
        <Section id="profile" title="Profile">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs text-slate-500">
              Nickname
              <input value={draft.patient.nickname} onChange={(e) => setPatient({ nickname: e.target.value })} className={input} />
            </label>
            <label className="text-xs text-slate-500">
              Relationship
              <select value={draft.patient.relationship} onChange={(e) => setPatient({ relationship: e.target.value })} className={input}>
                <option value="">Choose</option>
                {[...new Set([draft.patient.relationship, ...RELATIONSHIPS])].filter(Boolean).map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-500">
              Status
              <select value={draft.patient.status} onChange={(e) => setPatient({ status: e.target.value, review_mode: e.target.value === "deceased" ? "retrospective" : "current" })} className={input}>
                <option value="living">Living</option>
                <option value="deceased">In memory</option>
              </select>
            </label>
            <label className="text-xs text-slate-500 sm:col-span-3">
              Condition
              <ConditionSelect id="f-condition" rec={draft} onChange={(r) => setDraft(r)} />
              <span className="mt-1 block text-[11px]">Choosing another condition replaces the diagnosis and test details with that condition's. Nothing changes until you save.</span>
            </label>
            {draft.patient.status === "deceased" && (
              <label className="text-xs text-slate-500">
                Date of death (month)
                <span className="mt-1 flex gap-2">
                  <input type="month" value={draft.patient.date_of_death ?? ""} onChange={(e) => setPatient({ date_of_death: e.target.value || null })} className={input} />
                  <select value={draft.patient.date_of_death_status ?? "approximate"} onChange={(e) => setPatient({ date_of_death_status: e.target.value })} className={input} aria-label="How sure is this date">
                    <option value="approximate">Approximate</option>
                    <option value="exact">Exact</option>
                  </select>
                </span>
              </label>
            )}
            {draft.patient.status === "living" && hasDiagnosis(draft) && (
              <label className="text-xs text-slate-500">
                Remission (month it was recorded)
                <span className="mt-1 flex gap-2">
                  <input type="month" value={draft.patient.remission_date ?? ""} onChange={(e) => setPatient({ remission_date: e.target.value || null, remission_status: e.target.value ? draft.patient.remission_status || "In remission" : null })} className={input} aria-label="Remission since" />
                  <select value={draft.patient.remission_date_status ?? "recorded"} onChange={(e) => setPatient({ remission_date_status: e.target.value })} className={input} aria-label="How sure is the remission date">
                    <option value="recorded">Recorded</option>
                    <option value="approximate">Approximate</option>
                  </select>
                </span>
              </label>
            )}
          </div>
        </Section>

        {SECTIONS.filter((label) => GROUPS.some((g) => g.label === label && groupFields(draft, g).length)).map((label) => (
          <Section key={label} id={sectionId(label)} title={label}>
            {GROUPS.filter((g) => g.label === label)
              .flatMap((g) => groupFields(draft, g))
              .map((f, i) => (
                <FieldRow key={`${f.key}-${i}`} rec={draft} f={f} onChange={(n) => setDraft(updateField(draft, f.key ?? "", n))} />
              ))}
          </Section>
        ))}

        <Section id="treatments" title="Treatments" sub="In the order given. Each treatment is a decision point.">
          <TreatmentEditor value={draft.oncology.treatments} onChange={(t) => setDraft({ ...draft, oncology: { ...draft.oncology, treatments: t } })} />
        </Section>

        <Section id="remove" title={isSeed(rec.id) ? "Reset" : "Remove patient"}>
          {isSeed(rec.id) ? (
            <button
              onClick={() => {
                restore(rec.id);
                toast(`${rec.patient.nickname}'s demo record restored`);
                nav(`/patients/${rec.id}`);
              }}
              className="btn-outline"
            >
              <RotateCcw className="h-4 w-4" /> Restore the original demo record
            </button>
          ) : (
            <button
              onClick={() => {
                remove(rec.id);
                toast(`${rec.patient.nickname} removed`);
                nav("/patients");
              }}
              className="btn-outline !border-rose-200 !text-rose-700"
            >
              <Trash2 className="h-4 w-4" /> Remove {rec.patient.nickname}
            </button>
          )}
        </Section>
      </div>

      <div className={cx("fixed inset-x-0 bottom-14 z-50 border-t border-line bg-white/95 px-4 py-2.5 backdrop-blur transition lg:bottom-0 lg:left-64 dark:border-slate-800 dark:bg-[#0b1416]/95", dirty ? "translate-y-0" : "pointer-events-none translate-y-full opacity-0")}>
        <div className="mx-auto flex max-w-[1120px] items-center justify-end gap-2">
          <span className="mr-auto text-sm text-slate-500">You have unsaved changes</span>
          <button onClick={() => setDraft(structuredClone(rec))} className="btn-ghost">
            Discard
          </button>
          <button onClick={onSave} className="btn-primary">
            Save changes
          </button>
        </div>
      </div>
    </Main>
  );
}
