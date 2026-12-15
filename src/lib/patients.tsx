import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { FacetKey, QueryFacets } from "./match";
import { loadedVocabulary } from "./match";
import type { RecordForm, ScopeInfo, SearchVocabulary, Treatment, Vault, VaultField, VocabularyEntry } from "./types";
import { useLazyData } from "./data";
import { readConcepts } from "./interpret";

// Virtual patients live in the protected vault in the product. In this demo they are kept in the browser.
export interface PatientRecord extends Vault {
  id: string;
  hasReviews: boolean;
}

const KEY = "pharmasight-poc-patients-v3";
// Seed records already offered to this browser, so a seed the user removed is not added back.
const SEEDED_KEY = "pharmasight-poc-seeded-v1";
export const PATIENT_LIMIT = 5;

// An archived record is kept for history: read-only, listed apart, and not counted toward the limit.
export const isArchived = (rec: PatientRecord) => !!rec.patient.archived_at;

type Group = { section: "core" | "oncology" | "general"; group: string; label: string };
export const GROUPS: Group[] = [
  { section: "core", group: "demographics", label: "About" },
  { section: "core", group: "body", label: "About" },
  { section: "general", group: "symptoms", label: "Symptoms and findings" },
  { section: "general", group: "findings", label: "Symptoms and findings" },
  { section: "general", group: "diagnosis", label: "Diagnosis" },
  { section: "oncology", group: "diagnosis", label: "Diagnosis" },
  { section: "general", group: "tests", label: "Tests and biomarkers" },
  { section: "oncology", group: "biomarkers", label: "Tests and biomarkers" },
  { section: "general", group: "risk", label: "Inherited risk and precautions" },
  { section: "oncology", group: "metastatic_sites", label: "Where the cancer has spread" },
  { section: "core", group: "function", label: "Health and function" },
  { section: "core", group: "comorbidities", label: "Health and function" },
  { section: "core", group: "lifestyle", label: "Health and function" },
  { section: "core", group: "medications", label: "Health and function" },
  { section: "core", group: "exploratory", label: "Health and function" },
  { section: "oncology", group: "adverse_events", label: "Side effects and care" },
  { section: "oncology", group: "care_context", label: "Side effects and care" },
  { section: "core", group: "goals", label: "Goals" },
];

// A section a record does not have (an older saved copy has no general section) has no fields.
export function groupFields(rec: PatientRecord, g: Group): VaultField[] {
  const sec = rec[g.section] as unknown as Record<string, VaultField[]> | undefined;
  return sec?.[g.group] ?? [];
}

// A record with a diagnosis entered: a cancer's site or histology, or another condition by name. A record of symptoms and
// findings has none.
export const hasDiagnosis = (rec: PatientRecord) => !!(valueOf(rec, "site") || valueOf(rec, "histology") || valueOf(rec, "condition"));

export function allFields(rec: PatientRecord): (VaultField & { key?: string })[] {
  return GROUPS.flatMap((g) => groupFields(rec, g)) as (VaultField & { key?: string })[];
}

export function field(rec: PatientRecord, key: string): (VaultField & { key?: string }) | undefined {
  return allFields(rec).find((f) => (f as { key?: string }).key === key);
}

export function valueOf(rec: PatientRecord, key: string): string | null {
  const f = field(rec, key);
  if (!f || f.status === "not recorded") return null;
  return (f.value ?? f.result ?? null) as string | null;
}

export function isMissing(f: VaultField): boolean {
  return f.status === "not recorded" || f.status === "inferred";
}

export function fieldName(f: VaultField): string {
  return (f.field ?? f.test ?? f.site ?? f.term ?? "") as string;
}

function blankField(key: string, name: string, kind: "field" | "test" | "site" | "term" = "field", extra: Partial<VaultField> = {}): VaultField & { key: string } {
  return { key, [kind]: name, value: null, ...(kind === "test" ? { result: null } : {}), status: "not recorded", ...extra } as VaultField & { key: string };
}

export function blankPatient(nickname: string): PatientRecord {
  const id = `vp_${Date.now().toString(36)}`;
  const now = new Date().toISOString();
  return {
    id,
    hasReviews: false,
    tenant: {
      id: "tnt_personal_7f3a",
      type: "personal",
      owner_display: "Irene Au",
      isolation: "",
      key_ref: "",
      consent: { recorded_at: now, policy_version: "vault-consent-2026.1", statement: "" },
      virtual_patient_limit: PATIENT_LIMIT,
    },
    patient: { id, nickname, relationship: "", is_teaching_case: false, status: "living", review_mode: "current", dates_confidence: "as entered", created_at: now.slice(0, 10), updated_at: now.slice(0, 10) },
    core: {
      demographics: [blankField("birth_year", "Birth year"), blankField("sex", "Sex"), blankField("race", "Race"), blankField("ancestry", "Ancestry"), blankField("country", "Country of residence")],
      body: [blankField("height", "Height"), blankField("weight", "Weight"), blankField("weight_loss", "Recent weight loss")],
      lifestyle: [blankField("smoking", "Smoking history")],
      function: [blankField("ecog", "ECOG performance status")],
      comorbidities: [blankField("ild_history", "Lung disease history (ILD/pneumonitis)"), blankField("lvef", "Heart function (LVEF)")],
      medications: [blankField("medications", "Other medicines and supplements")],
      exploratory: [blankField("blood_type", "Blood type")],
      goals: [blankField("goals", "Goals and preferences")],
    },
    general: { risk: [], symptoms: [blankField("symptoms", "Symptoms")], findings: [blankField("findings", "Test findings")] },
    // Diagnosis and test fields come from the condition chosen (applyCondition).
    oncology: {
      diagnosis: [],
      biomarkers: [],
      metastatic_sites: [],
      treatments: [],
      adverse_events: [blankField("side_effects_dp3", "Side effects", "term")],
      care_context: [blankField("palliative_care", "Palliative care involvement")],
    },
    decision_points: [],
    audit_log: [{ at: now, actor: "Irene Au", action: "patient.created", detail: `Virtual patient '${nickname}'` }],
  };
}

interface Store {
  patients: PatientRecord[];
  /** Patients that are not archived; these count toward PATIENT_LIMIT. */
  active: PatientRecord[];
  ready: boolean;
  need: () => void;
  get: (id: string) => PatientRecord | undefined;
  save: (rec: PatientRecord, detail?: string) => void;
  add: (rec: PatientRecord) => void;
  remove: (id: string) => void;
  archive: (id: string) => void;
  unarchive: (id: string) => void;
  restoreMom: () => void;
  restore: (id: string) => void;
  isSeed: (id: string) => boolean;
  reset: () => void;
}

const Ctx = createContext<Store | null>(null);

// Patients saved in this browser load at once. A first visit seeds the demo records from the vault file, which is
// downloaded only when a page that uses patients asks for it (usePatients); the home page asks only when the browser has
// no saved patients yet, to offer their searches. Seeds added to the vault later are offered once to browsers that
// already have patients.
export function PatientsProvider({ children }: { children: ReactNode }) {
  const [wantVault, setWantVault] = useState(false);
  const seed = useLazyData("vault", wantVault);
  const seeds = useMemo<PatientRecord[] | null>(() => (seed ? seed.map((s) => structuredClone(s) as PatientRecord) : null), [seed]);
  const [patients, setPatients] = useState<PatientRecord[] | null>(() => {
    try {
      const s = localStorage.getItem(KEY);
      if (s) return JSON.parse(s);
    } catch {
      /* storage unavailable */
    }
    return null;
  });
  useEffect(() => {
    if (!seeds) return;
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem(SEEDED_KEY) ?? "[]");
    } catch {
      /* storage unavailable */
    }
    if (patients === null) setPatients(seeds);
    else {
      const add = seeds.filter((s) => !seen.includes(s.id) && !patients.some((p) => p.id === s.id));
      // A seed field added after this browser saved its copy fills in once, never over a value the user entered: the
      // date of death (when the status still matches), the remission fields, and a section the copy lacks.
      const filled = patients.map((p) => {
        const s = seeds.find((x) => x.id === p.id);
        if (!s) return p;
        let next = p;
        if (s.patient.date_of_death && p.patient.date_of_death === undefined && p.patient.status === s.patient.status)
          next = { ...next, patient: { ...next.patient, date_of_death: s.patient.date_of_death, date_of_death_status: s.patient.date_of_death_status, date_of_death_note: s.patient.date_of_death_note } };
        if (s.patient.remission_status && p.patient.remission_status === undefined && p.patient.status === s.patient.status)
          next = { ...next, patient: { ...next.patient, remission_status: s.patient.remission_status, remission_date: s.patient.remission_date, remission_date_status: s.patient.remission_date_status } };
        if (s.general && !p.general) next = { ...next, general: structuredClone(s.general) };
        // A renamed seed: a copy still showing the old seed name or relationship takes the new one; a name the member
        // chose is kept.
        const was = s.patient.renamed_from;
        if (was && (p.patient.nickname === was.nickname || p.patient.relationship === was.relationship))
          next = {
            ...next,
            patient: {
              ...next.patient,
              nickname: p.patient.nickname === was.nickname ? s.patient.nickname : p.patient.nickname,
              relationship: p.patient.relationship === was.relationship ? s.patient.relationship : p.patient.relationship,
            },
          };
        return next;
      });
      if (add.length || filled.some((p, i) => p !== patients[i])) setPatients([...filled, ...add]);
    }
    try {
      localStorage.setItem(SEEDED_KEY, JSON.stringify(Array.from(new Set([...seen, ...seeds.map((s) => s.id)]))));
    } catch {
      /* storage unavailable */
    }
    // Runs once per seed load; later edits to patients must not re-add seeds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seeds]);
  useEffect(() => {
    if (patients === null) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(patients));
    } catch {
      /* storage unavailable */
    }
  }, [patients]);
  const need = useCallback(() => setWantVault(true), []);
  const base = useCallback(() => seeds ?? [], [seeds]);

  const list = useMemo(() => patients ?? seeds ?? [], [patients, seeds]);
  const get = useCallback((id: string) => list.find((p) => p.id === id), [list]);
  const save = useCallback((rec: PatientRecord, detail = "Details updated") => {
    const now = new Date().toISOString();
    const next = { ...rec, patient: { ...rec.patient, updated_at: now.slice(0, 10) }, audit_log: [...rec.audit_log, { at: now, actor: "Irene Au", action: "patient.updated", detail }] };
    setPatients((ps) => (ps ?? base()).map((p) => (p.id === rec.id && !isArchived(p) ? next : p)));
  }, [base]);
  const setArchived = useCallback((id: string, archived: boolean) => {
    const now = new Date().toISOString();
    setPatients((ps) => {
      const all = ps ?? base();
      if (!archived && all.filter((p) => !isArchived(p)).length >= PATIENT_LIMIT) return all;
      return all.map((p) =>
        p.id !== id || isArchived(p) === archived
          ? p
          : {
              ...p,
              patient: { ...p.patient, archived_at: archived ? now.slice(0, 10) : null, updated_at: now.slice(0, 10) },
              audit_log: [...p.audit_log, { at: now, actor: "Irene Au", action: archived ? "patient.archived" : "patient.restored", detail: archived ? "Archived: record is read-only" : "Restored from the archive" }],
            },
      );
    });
  }, [base]);
  const archive = useCallback((id: string) => setArchived(id, true), [setArchived]);
  const unarchive = useCallback((id: string) => setArchived(id, false), [setArchived]);
  const add = useCallback((rec: PatientRecord) => setPatients((ps) => [...(ps ?? base()), rec]), [base]);
  const remove = useCallback((id: string) => setPatients((ps) => (ps ?? base()).filter((p) => p.id !== id)), [base]);
  const restore = useCallback((id: string) => {
    const s = seeds?.find((x) => x.id === id);
    if (s) setPatients((ps) => (ps ?? base()).map((p) => (p.id === id ? structuredClone(s) : p)));
  }, [seeds, base]);
  const restoreMom = useCallback(() => restore("mom"), [restore]);
  const isSeed = useCallback((id: string) => !!seeds?.some((s) => s.id === id), [seeds]);
  const reset = useCallback(() => seeds && setPatients(seeds.map((s) => structuredClone(s))), [seeds]);
  const active = useMemo(() => list.filter((p) => !isArchived(p)), [list]);

  return (
    <Ctx.Provider value={{ patients: list, active, ready: patients !== null || !!seeds, need, get, save, add, remove, archive, unarchive, restoreMom, restore, isSeed, reset }}>{children}</Ctx.Provider>
  );
}

// load=false reads whatever is already in the browser without downloading the vault (used by the home page).
export function usePatients({ load = true }: { load?: boolean } = {}): Store {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePatients outside PatientsProvider");
  const { need } = c;
  useEffect(() => {
    if (load) need();
  }, [load, need]);
  return c;
}

/* ---------- diagnosis, read through the search vocabulary (design 4, 9.1) ---------- */

export interface Diagnosis {
  // The scope the condition belongs to, and its record form when it has one.
  scope?: ScopeInfo;
  form?: RecordForm;
  // Hierarchy levels 1 to 3: treatment area, condition, and cancer type.
  area?: VocabularyEntry;
  condition?: VocabularyEntry;
  histology?: VocabularyEntry;
  // The condition as entered, for one the vocabulary does not name.
  conditionText: string;
  // Level 3 sub-types the record's results show, in the order search uses them, each with the field it was read from.
  subtypes: { entry: VocabularyEntry; from: string }[];
  // A cancer diagnosis (site or histology), which has a stage, spread, and lines of treatment.
  cancer: boolean;
}

const entryOf = (vocab: SearchVocabulary, facet: string, value?: string) => (value ? vocab.entries.find((e) => e.facet === facet && e.value === value) : undefined);
const lower = (s?: string | null) => (s ?? "").toLowerCase();

// What the record's diagnosis is, in the vocabulary's own names: the scope whose form the record follows (its cancer
// site, or the condition the form records), otherwise the condition the diagnosis text names.
export function diagnosisOf(rec: PatientRecord, vocab: SearchVocabulary | null = loadedVocabulary()): Diagnosis | null {
  if (!hasDiagnosis(rec)) return null;
  const site = valueOf(rec, "site") ?? "";
  const hist = valueOf(rec, "histology") ?? "";
  const cond = valueOf(rec, "condition") ?? "";
  const cancer = !!(site || hist);
  const conditionText = cond || hist || site;
  if (!vocab) return { conditionText, subtypes: [], cancer };
  const read = readConcepts(` ${lower([site, hist, cond].join(". "))} `, vocab).found.map((x) => x.entry);
  const forms = vocab.scopes.filter((s) => s.record_form);
  let scope = forms.find((s) => (site && lower(s.record_form!.site) === lower(site)) || (cond && lower(entryOf(vocab, "disease", s.record_form!.disease)?.label) === lower(cond)));
  const condition = scope ? entryOf(vocab, "disease", scope.record_form!.disease) : read.find((e) => e.facet === "disease");
  scope ??= forms.find((s) => condition?.scopes.includes(s.id)) ?? vocab.scopes.find((s) => s.id === condition?.scopes[0]);
  const form = scope?.record_form;
  const subtypes = (form?.subtypes ?? []).flatMap((r) => {
    const from =
      r.positive?.find((k) => isPositive(rec, k)) ??
      (r.negative?.length && r.negative.every((k) => isNegative(rec, k)) ? r.negative[0] : undefined) ??
      Object.entries(r.words ?? {}).find(([k, ws]) => ws.some((w) => lower(valueOf(rec, k)).includes(w)))?.[0];
    const entry = entryOf(vocab, "biomarker", r.value);
    return from && entry ? [{ entry, from }] : [];
  });
  return {
    scope,
    form,
    area: entryOf(vocab, "area", scope?.area ?? (cancer ? "oncology" : undefined)),
    condition,
    histology: read.find((e) => e.facet === "histology"),
    conditionText,
    subtypes,
    cancer,
  };
}

// The diagnosis in plain words, broadest first: the condition, then its cancer type and sub-types in vocabulary order.
export function diagnosisWords(rec: PatientRecord, vocab: SearchVocabulary | null = loadedVocabulary()): string[] {
  const dx = diagnosisOf(rec, vocab);
  if (!dx) return [];
  const at = (e: VocabularyEntry) => vocab?.entries.indexOf(e) ?? 0;
  const subs = dx.subtypes.map((s) => s.entry).sort((a, b) => at(a) - at(b));
  return [dx.condition?.label ?? dx.conditionText, dx.histology ? dx.histology.short ?? dx.histology.label : null, ...subs.map((e) => e.label)].filter((x): x is string => !!x);
}

// The diagnosis and test groups a condition's form fills; choosing another condition clears them.
const FORM_GROUPS: Record<"oncology" | "general", string[]> = { oncology: ["diagnosis", "biomarkers", "metastatic_sites"], general: ["diagnosis", "tests"] };

// A condition the record can be set to: a scope with a record form (by id), "other" (named in the member's words), or
// "none" (symptoms and findings only).
export function conditionChoice(rec: PatientRecord, vocab: SearchVocabulary | null = loadedVocabulary()): string {
  const dx = diagnosisOf(rec, vocab);
  return dx?.form && dx.scope ? dx.scope.id : dx || field(rec, "condition") ? "other" : "none";
}

export function applyCondition(rec: PatientRecord, choice: string, vocab: SearchVocabulary | null = loadedVocabulary()): PatientRecord {
  const next = structuredClone(rec);
  next.general = { ...(next.general ?? {}) };
  const sections = { oncology: next.oncology as unknown as Record<string, VaultField[]>, general: next.general as Record<string, VaultField[]> };
  for (const [sec, groups] of Object.entries(FORM_GROUPS)) for (const g of groups) sections[sec as keyof typeof sections][g] = [];
  if (choice === "other") sections.general.diagnosis = [blankField("condition", "Diagnosis"), blankField("diagnosis_date", "Diagnosis date")];
  const form = vocab?.scopes.find((s) => s.id === choice)?.record_form;
  if (!form || !vocab) return next;
  const sec = sections[form.section];
  sec.diagnosis = [
    form.section === "oncology"
      ? { ...blankField("site", "Primary site"), value: form.site ?? null, status: "recorded" }
      : { ...blankField("condition", "Diagnosis"), value: entryOf(vocab, "disease", form.disease)?.label ?? form.disease, status: "recorded" },
  ];
  for (const f of form.fields) (sec[f.group] ??= []).push(blankField(f.key, f.name, f.kind ?? "field"));
  return next;
}

// Choices for a field in the record's condition form, when the form offers any.
export function formChoices(rec: PatientRecord, key: string): string[] | undefined {
  const form = diagnosisOf(rec)?.form;
  return form?.fields.find((f) => f.key === key)?.choices ?? form?.choices?.[key];
}

// Only these minimal, de-identified facets leave the vault for a search. A record with a cancer diagnosis searches its
// cancer; a record of symptoms and no diagnosis searches by its first recorded symptom, read through the search
// vocabulary (design 5.4, 9.x), so the area comes from the symptom, never from a diagnosis the record does not hold.
export function facetsFor(rec: PatientRecord, treatmentsBefore?: Treatment[], brainOverride?: boolean, year?: number, vocab?: SearchVocabulary): QueryFacets {
  const f: QueryFacets = {};
  const v = vocab ?? loadedVocabulary();
  if (!hasDiagnosis(rec)) {
    const said = groupFields(rec, { section: "general", group: "symptoms", label: "" })
      .filter((s) => s.status !== "not recorded")
      .map((s) => `${fieldName(s)}. ${s.value ?? ""}`)
      .join(". ")
      .toLowerCase();
    const symptom = v ? readConcepts(` ${said} `, v).found.filter((x) => v.facets[x.entry.facet]?.related_only).sort((a, b) => a.at - b.at)[0] : undefined;
    if (symptom && v) {
      f.concepts = { [symptom.entry.facet]: symptom.entry.value };
      f.area = v.scopes.find((s) => s.id === symptom.entry.scopes[0])?.area;
    }
    return { ...f, ...personFacets(rec, year) };
  }
  // A diagnosed record searches its condition by hierarchy level, one sub-type per search: the first its form's rules
  // find (design 4, 9.1). Stage, line of treatment, and brain spread apply to a cancer.
  const dx = diagnosisOf(rec, v)!;
  f.area = dx.area?.value;
  f.disease = dx.condition?.value;
  f.histology = dx.histology?.value;
  f.biomarker = dx.subtypes[0]?.entry.value;
  if (!dx.cancer) return { ...f, ...personFacets(rec, year) };
  const stage = String(field(rec, "stage")?.value ?? "").toLowerCase();
  if (/metastatic|stage iv|stage 4/.test(stage)) f.stage = "metastatic";
  else if (/stage i|stage 1|resected|early/.test(stage)) f.stage = "resected";
  const tx = treatmentsBefore ?? rec.oncology.treatments;
  const last = tx[tx.length - 1];
  const after = last && `after-${last.drug}`;
  f.line = !last ? "first-line" : v?.line_keys.includes(after) ? (after as QueryFacets["line"]) : "after-any";
  const brain = brainOverride ?? rec.oncology.metastatic_sites.some((s) => s.status === "recorded" && /brain/i.test(fieldName(s)) && /yes/i.test(String(s.value)));
  if (brain) {
    f.brain = true;
    f.stage = "metastatic";
  }
  return { ...f, ...personFacets(rec, year) };
}

// Sex, age at the decision, ancestry, and country: what any record shares with a search.
function personFacets(rec: PatientRecord, year?: number): QueryFacets {
  const f: QueryFacets = {};
  const sex = valueOf(rec, "sex");
  if (sex) f.sex = /female|woman/i.test(sex) ? "female" : "male";
  const by = parseInt(valueOf(rec, "birth_year") ?? "", 10);
  if (by) f.age = (year ?? new Date().getFullYear()) - by;
  if (/asian|chinese|japanese|korean|taiwan|vietnam|filipino|thai/i.test(`${valueOf(rec, "race") ?? ""} ${valueOf(rec, "ancestry") ?? ""}`)) f.ancestry = "east-asian";
  if (/united states|usa|\bus\b/i.test(valueOf(rec, "country") ?? "")) f.country = "US";
  return f;
}

export function isPositive(rec: PatientRecord, key: string): boolean {
  const f = field(rec, key);
  if (!f || f.status === "not recorded") return false;
  const t = String(f.result ?? f.value ?? "");
  return !/not detected|negative|not tested|^no\b/i.test(t) && /positive|detected|yes|3\+/i.test(t);
}

export function isNegative(rec: PatientRecord, key: string): boolean {
  const f = field(rec, key);
  if (!f || f.status === "not recorded") return false;
  return /negative|not detected|^no\b/i.test(String(f.result ?? f.value ?? ""));
}

export interface DecisionPoint {
  id: string;
  title: string;
  date: string | null;
  drug: string | null;
  display: string | null;
}

// One decision point per treatment started, plus "now" while the patient is still deciding. Each later one is a
// progression (a line of therapy) unless the record names a decision point that is not one ("After surgery").
export function decisionPoints(rec: PatientRecord): DecisionPoint[] {
  const tx = rec.oncology.treatments;
  const named = (id: string) => rec.decision_points.find((d) => d.id === id && !d.line_facet)?.title;
  const dps: DecisionPoint[] = tx.map((t, i) => ({ id: `DP${i + 1}`, title: named(`DP${i + 1}`) ?? (i === 0 ? "Diagnosis" : `Progression ${i}`), date: t.start, drug: t.drug, display: t.display }));
  if (rec.patient.status !== "deceased") dps.push({ id: `DP${tx.length + 1}`, title: tx.length ? `Now (after ${tx[tx.length - 1].display})` : "Now", date: null, drug: null, display: null });
  return dps;
}

export type FacetSource = "recorded" | "inferred" | "you";

// Where each search detail came from. Inferred details count for less in matching than recorded ones.
export function profileSearch(rec: PatientRecord, dp?: string, vocab?: SearchVocabulary): { facets: QueryFacets; source: Partial<Record<FacetKey, FacetSource>> } {
  const facets = searchFacets(rec, dp, vocab);
  const st = (key: string): FacetSource => (field(rec, key)?.status === "inferred" ? "inferred" : "recorded");
  const pick = (...keys: string[]): FacetSource => (keys.some((k) => field(rec, k) && field(rec, k)!.status !== "not recorded" && st(k) === "recorded") ? "recorded" : "inferred");
  const source: Partial<Record<FacetKey, FacetSource>> = {};
  if (facets.disease) source.disease = pick("site", "histology", "condition");
  if (facets.histology) source.histology = st("histology");
  if (facets.biomarker) source.biomarker = st(diagnosisOf(rec, vocab ?? loadedVocabulary())?.subtypes[0]?.from ?? "histology");
  if (facets.concepts) source.concepts = "recorded";
  if (facets.stage) source.stage = facets.brain && st("stage") === "inferred" ? "recorded" : st("stage");
  if (facets.line) source.line = "recorded";
  if (facets.brain) source.brain = "recorded";
  if (facets.sex) source.sex = st("sex");
  if (facets.age) source.age = st("birth_year");
  if (facets.ancestry) source.ancestry = pick("race", "ancestry");
  if (facets.country) source.country = st("country");
  return { facets, source };
}

const monthOf = (ym: string) => {
  const [y, m] = ym.split("-");
  return m ? `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][parseInt(m, 10) - 1]} ${y}` : y;
};

// A plain-language account of one treatment from what the family entered.
export function treatmentStory(rec: PatientRecord, i: number): { plan: string; happened: string; stopped: string; next: string } {
  const tx = rec.oncology.treatments;
  const t = tx[i];
  const next = tx[i + 1];
  const name = rec.patient.nickname;
  const when = t.start ? ` in about ${monthOf(t.start)}` : "";
  // A named decision point that is not a progression ("After chemotherapy") says why the step came.
  const dp = rec.decision_points.find((d) => d.id === t.decision_point && !d.line_facet);
  const plan = i === 0 ? `${name} started treatment with ${t.display}${when}.` : dp ? `${dp.summary.replace(/\.$/, "")}: ${name} had ${t.display}${when}.` : `When the cancer grew again, ${name} switched to ${t.display}${when}.`;
  const happened = t.best_response && !/not recorded|not assessed/i.test(t.best_response) ? `${t.best_response.replace(/\.$/, "")}.` : "How well it worked was not recorded.";
  const stopped = !t.stop ? `${name} is still taking it.` : `It was stopped in about ${monthOf(t.stop)}: ${t.stop_reason.charAt(0).toLowerCase()}${t.stop_reason.slice(1).replace(/\.$/, "")}.`;
  const nextStep = next ? `Next step: ${next.display}.` : !t.stop ? "The next decision comes if the cancer grows or side effects become too much." : rec.patient.status === "deceased" ? "No further cancer treatment." : rec.patient.remission_date ? `${rec.patient.remission_status ?? "In remission"} since about ${monthOf(rec.patient.remission_date)}.` : "Next step: not yet decided.";
  return { plan, happened, stopped, next: nextStep };
}

export function searchFacets(rec: PatientRecord, dp?: string, vocab?: SearchVocabulary): QueryFacets {
  const tx = rec.oncology.treatments;
  const n = dp ? parseInt(dp.replace("DP", ""), 10) || 1 : tx.length + 1;
  const at = tx[n - 1];
  const applies = (tp?: string) => {
    const m = /progression (\d)/i.exec(tp ?? "");
    return !m || parseInt(m[1], 10) <= n - 1;
  };
  const brain = rec.oncology.metastatic_sites.some((s) => s.status !== "not recorded" && /brain/i.test(fieldName(s)) && /^yes/i.test(String(s.value ?? "")) && applies(s.timepoint));
  const year = at ? parseInt(at.start.slice(0, 4), 10) : undefined;
  return facetsFor(rec, tx.slice(0, n - 1), brain, year, vocab);
}
