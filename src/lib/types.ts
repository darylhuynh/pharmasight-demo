export type Tier = "specific" | "included" | "not-stated" | "excluded";
export type LineKey = "first-line" | "after-crizotinib" | "after-alectinib" | "after-lorlatinib";

export interface Arm {
  label: string;
  value: number | string | null;
  value_raw?: string | null;
  ci?: (number | string | null)[] | null;
  ci_raw?: (string | null)[] | null;
  n?: number | string | null;
  note?: string | null;
  affected?: number;
}

export interface Item {
  label: string;
  value: number | string | null;
  value_raw?: string | null;
  ci_raw?: (string | null)[] | null;
  of?: number;
  kind?: string;
}

export interface Source {
  doc: string;
  source_id: string;
  source_name: string;
  title: string | null;
  url: string;
  api_url: string;
  section: string | null;
  pointer?: string[] | null;
  anchor?: string | null;
  quote: string;
  retrieved_at: string;
  sha256: string;
  archive_path: string;
  table_caption?: string;
  row_label?: string;
  field?: string | null;
}

export interface EligibilityTest {
  attribute: string;
  op: "equals" | "includes" | "excludes" | "at most" | "at least" | "present" | "absent";
  value?: string | number;
}

export interface Claim {
  id: string;
  kind: string;
  // Drugs@FDA approvals: application and submission ("NDA019872/ORIG-1").
  approval_id?: string;
  drug?: string | null;
  comparator?: string | null;
  trial?: string | null;
  pub?: string | null;
  endpoint: string;
  stat: string;
  assessor?: string | null;
  unit?: string | null;
  population?: string | null;
  subgroup?: string | null;
  setting?: Record<string, string> | null;
  evidence?: string | null;
  group?: string | null;
  cutoff?: string | null;
  arms: Arm[];
  items?: Item[];
  effect?: { type: string; value: number | string | null; value_raw?: string | null; ci?: (number | string | null)[] | null; ci_raw?: (string | null)[] | null; p?: string | null } | null;
  text?: string;
  dims?: string[];
  facet?: string;
  effect_on_match?: string;
  value?: string;
  list?: string;
  // Structured test of an eligibility criterion (design 12.8).
  test?: EligibilityTest | null;
  source: Source;
  available_from?: string | null;
  available_from_basis?: string;
  label_history?: { versions_checked: number; versions_containing: string[]; first_seen: string | null; first_seen_doc: string | null };
  label_version?: string;
  status: "corroborated" | "conflicted" | "single-source";
  corroborated_by: string[];
  validation_count: number;
  conflicts_with: string[];
  time_frame?: string;
}

// From the claim's setting.line; key is the coarse group used to match a patient's line of treatment.
export interface GlanceSetting {
  line: string;
  key: "first-line" | "later-line" | "adjuvant";
  label: string;
}

// Limits on a measurement (BMI, HbA1c), read by rule from trial criteria or a label's indication, with the claims behind
// them. comorbid_min: a lower limit that applies only with a weight-related condition.
export interface MeasureRange {
  min?: number;
  min_inclusive?: boolean;
  max?: number;
  max_inclusive?: boolean;
  comorbid_min?: number;
  claims: string[];
  reason: string;
}

export interface Facets {
  area?: string;
  // A drug in several scopes' areas (clonidine: blood pressure, ADHD, pain) matches a search in any of them.
  areas?: string[];
  disease?: string | string[];
  concepts?: Record<string, string[]>;
  measures?: Record<string, MeasureRange>;
  histology?: string[];
  biomarkers?: Record<string, "required" | "excluded" | "not-stated">;
  stage?: string[];
  lines?: Partial<Record<LineKey, Tier>> & { "requires-platinum"?: boolean };
  brain?: Tier;
  ancestry?: Tier;
  goal?: string;
  reasons?: Record<string, string>;
  claims?: Record<string, string>;
  sex?: SexFacet;
  age?: AgeFacet;
}

// Population facets read from claims by the pipeline (design 5.4). Reasons are generated from cited data.
export interface SexFacet {
  results?: { claim: string; reason: string };
  trials?: { trial: string; eligible: "ALL" | "FEMALE" | "MALE"; claim: string; reason: string }[];
}

export interface AgeFacet {
  // lo inclusive, hi exclusive, as stated by the claim ("under 65", "65 or older").
  subgroups?: { claim: string; bands: { label: string; lo: number | null; hi: number | null }[]; reason: string }[];
  // Registered eligibility limits in years, both inclusive.
  trials?: { trial: string; min: number | null; max: number | null; claim: string; reason: string }[];
}

export interface Approval {
  id: string;
  drug: string;
  application: string;
  submission: string;
  class: string;
  date: string;
  date_iso: string;
  statement: string | null;
  letter_url: string | null;
  claim: string | null;
}

export interface DrugUnit {
  id: string;
  label: string;
  trials: string[];
  facets: Facets;
  requires?: string;
  headline: string;
}

export interface Goal {
  plain: string[];
  claims: string[];
}

export type KeyFact = "efficacy" | "subgroups" | "side_effects" | "dosage" | "interactions" | "duration" | "stop" | "follow_up" | "cost";
// Efficacy and subgroup facts are sentences tagged with the setting of the claims they cite.
export interface SettingSentence {
  text: string;
  setting: GlanceSetting | null;
}
export type KeyFacts = Partial<Record<Exclude<KeyFact, "efficacy" | "subgroups">, string>> & { efficacy?: SettingSentence[]; subgroups?: SettingSentence[] };
export type LineKey3 = GlanceSetting["key"];

export interface Drug {
  id: string;
  name: string;
  brand: string | null;
  manufacturer?: string;
  modality?: string;
  drug_class?: string;
  class_id?: string;
  route?: string;
  hierarchy?: string[];
  curated?: boolean;
  color?: string;
  plain_what?: string;
  plain_how?: string;
  units?: DrugUnit[];
  goals?: Record<string, Goal>;
  icon_chart?: { claim: string; arm: string; label: string };
  side_effects?: { common: string; serious: string; fatal: string; discontinuation: string; boxed: string | null; special: string[] };
  who_studied?: string[];
  pharmacology?: string[];
  dosing?: string;
  indications?: string[];
  trials?: string[];
  publications?: string[];
  other_options?: string[];
  label?: { version: string; effective_date: string; set_id: string; dailymed_url: string; manufacturer: string; pharm_class_epc: string[]; pharm_class_moa: string[]; route: string[] };
  approvals?: Approval[];
  at_a_glance?: { metric: string; claim: string; arm: string; vs?: string; fmt: string; note: string; setting: GlanceSetting }[];
  key_facts?: KeyFacts | null;
  side_effects_status?: { level: string; text: string } | null;
  trial_results?: {
    trial: string;
    label: string;
    setting: string;
    comparator: string | null;
    endpoints: string[];
    groups: string[];
    safety: string[];
    people: string[];
    note?: string;
    cautions?: string[];
    safety_table: {
      caption: string;
      columns: string[];
      subcolumns: string[];
      groups: { name: string; rows: { term: string; values: string[] }[] }[];
      source: { doc: string; pointer: string; url: string; title: string; section: string; label_effective: string; retrieved_at: string };
    } | null;
  }[];
  option?: boolean;
  kind?: string;
  type_label?: string;
  plain?: string;
  claims?: string[];
  facets?: Facets;
}

// Design 5.6: concepts and synonyms generated from NCI Thesaurus and RxNorm by poc/pipeline/scope.py.
export interface VocabularyEntry {
  // Built-in facets (area, disease, histology, biomarker, drug) or a scope's concept facet (comorbidity, drug_class).
  facet: string;
  scopes: string[];
  value: string;
  label: string;
  short?: string;
  broader?: string;
  // How much of the concept the collected scope covers (design 5.6, SRCH-22).
  coverage: "covered" | "partial" | "outside";
  coverage_note?: string;
  synonyms: string[];
  sources: { ncit: string[]; rxnorm: string[] };
}

export interface RecordFormField {
  key: string;
  name: string;
  kind?: "field" | "test" | "site";
  group: string;
  ask?: boolean;
  choices?: string[];
}

// How a scope's virtual patients are recorded (design 9.1): see scope_spec.py.
export interface RecordForm {
  disease: string;
  section: "oncology" | "general";
  site?: string;
  records_from: string;
  fields: RecordFormField[];
  choices?: Record<string, string[]>;
  subtypes: { value: string; positive?: string[]; negative?: string[]; words?: Record<string, string[]> }[];
}

export interface ScopeInfo {
  id: string;
  name: string;
  area: string;
  facets: string[];
  // Decision-point reviews are built for records in this scope.
  reviews: boolean;
  // A scope's own wording for the sub-type question when its sub-types are not tumor tests (ALS: a SOD1 gene change).
  biomarker_question?: string;
  record_form?: RecordForm;
}

export interface SearchVocabulary {
  generated_at: string;
  scopes: ScopeInfo[];
  // Facets the scopes declare: how search labels, weighs, and asks about them. "measure" facets are numbers the searcher
  // states (BMI 32), named by "terms" and plausible within "plausible". "related_only" facets (symptoms) relate a search
  // to an area without matching content (design 11.13).
  facets: Record<string, { kind: "concept" | "measure"; label: string; weight: number; prompt: string | null; unit?: string; terms?: string[]; plausible?: [number, number]; related_only?: boolean }>;
  line_keys: string[];
  entries: VocabularyEntry[];
  // Search notices a scope shows when a search uses one of its terms or states an age under under_age (design 11.8).
  notices: { id: string; scope: string | null; area: string | null; tone: "sky" | "amber"; title: string; text: string; terms: string[]; under_age?: number }[];
  drug_classes: Record<string, string>;
  spelling?: { protect: string[]; frequency: Record<string, number> };
}

export interface Trial {
  id: string;
  acronym: string | null;
  title: string;
  official_title: string;
  plain_title: string;
  role: string;
  drugs: string[];
  facets: Facets | null;
  // "vocabulary": collected by the scope rules and read from the registry entry, not reviewed by a curator.
  facets_source: "curated" | "vocabulary";
  // "lazy": the fields in trials-detail.json load when the trial page opens (useTrial).
  detail?: "lazy";
  criteria_omitted: { inclusion: number; exclusion: number } | null;
  sponsor: string;
  status: string;
  why_stopped: string | null;
  phases: string[];
  allocation: string | null;
  masking: string | null;
  enrollment: number | null;
  dates: Record<string, string | null>;
  conditions: string[];
  interventions: { type: string; name: string; other_names: string[] }[];
  arms: { label: string; type: string; description: string }[];
  primary_outcomes: string[];
  brief_summary: string;
  eligibility: { min_age: string | null; max_age: string | null; sex: string; inclusion: string[]; exclusion: string[] };
  locations: { count: number; countries: string[]; us_states: string[] };
  has_results: boolean;
  outcomes: { type: string; title: string; unit: string | null; param: string | null; class: string | null; values: { group: string; value: string; lower: string | null; upper: string | null }[]; analysis: { param_type: string; value: string; ci_lower: string; ci_upper: string; p_value: string } | null; time_frame: string }[];
  adverse_events: { time_frame: string; groups: { id: string; title: string; deaths: (number | null)[]; serious: (number | null)[]; other: (number | null)[] }[]; top_serious: { term: string; organ_system: string; stats: Record<string, (number | null)[]> }[] } | null;
  baseline: { groups: string[]; total_n: string | null; measures: { title: string; param: string | null; unit: string | null; rows: { label: string | null; total: string | null; spread: string | null; by_group: Record<string, string> }[] }[] } | null;
  claims: string[];
  publications: string[];
  url: string;
  retrieved_at: string;
}

export interface Publication {
  id: string;
  title: string;
  journal: string;
  authors: string[];
  print_date: string | null;
  epub_date: string | null;
  available_from: string | null;
  doi: string | null;
  pmc: string | null;
  pub_types: string[];
  trial_ids: string[];
  url: string;
}

export interface SearchDoc {
  id: string;
  type: string;
  drug?: string | null;
  drugs?: string[];
  title: string;
  subtitle?: string;
  facets: Facets | null;
  facets_source?: "curated" | "vocabulary";
  // fda-approved results: the verified approval claims they show, and whether a curator pointed to further facts.
  claims?: string[];
  curated_facts?: boolean;
  // A curator's plain-language summary (templates) and questions for the care team.
  summary?: { what: string; who: string; how: string; results: string[]; safety: string[] };
  questions?: string[];
  requires?: string;
  headline?: string;
  statement?: string;
  // Drugs-only scopes: the label sentence naming each condition, keyed by condition, when a drug has more than one.
  // A drug sold both ways (oxymetazoline: a monograph nasal spray, Rhofade cream by prescription) marks each quote's label.
  // Its name in that condition's area, and boxed: false when that label carries no boxed warning (topical minoxidil).
  statements?: Record<string, { text: string; claim: string; otc?: "monograph" | "otc"; title?: string; boxed?: false }>;
  // Over-the-counter: "monograph" (no application of its own) or "otc" (FDA-approved, sold without a prescription).
  otc?: "monograph" | "otc";
  // Drugs-only scopes: the label's boxed warning title and controlled-substance schedule, each a verified claim.
  boxed?: { text: string; claim: string };
  schedule?: { value: string; claim: string };
  trials?: string[];
  href: string;
  external?: boolean;
  status?: string;
  us_sites?: boolean;
  has_results?: boolean;
  evidence?: string;
  keywords: string[];
  updated?: string | null;
  pmid?: string;
}

export interface FeedItem {
  kind: string;
  id: string;
  title: string;
  date: string;
  meta: string;
  url: string;
  internal?: boolean;
  drug?: string;
  source: string;
  summary?: string | null;
  summary_basis?: string | null;
}

export interface SourceInfo {
  id: string;
  name: string;
  publisher: string;
  access_class: string;
  trust_tier: number;
  trust_label: string;
  method: string;
  base_urls: string[];
  terms: string;
  terms_status: string;
  cadence: string;
  playbook: string;
  active: boolean;
  documents: number;
  bytes: number;
  last_retrieved: string | null;
  claims: number;
  playbook_md: string | null;
}

export interface Conflict {
  id: string;
  group: string;
  cutoff: string;
  severity: string;
  status: string;
  fields: string[];
  values: Record<string, string[]>;
  claims: { id: string; source: string; doc: string; quote: string }[];
  displayed_claim: string;
  rule: string;
  note: string;
  reviewer_queue: string;
}

export interface Quality {
  generated_at: string;
  claims_total: number;
  claims_passed: number;
  verifier_pass_rate: number;
  citation_coverage: number;
  archive_documents: number;
  archive_integrity_failures: string[];
  documents_by_source: Record<string, number>;
  claims_by_source: Record<string, number>;
  claims_by_status: Record<string, number>;
  claims_by_kind: Record<string, number>;
  corroborated_claims: number;
  max_validation_count: number;
  conflicts_open: number;
  conflicts_high: number;
  context_records: number;
  freshness_hours_median: number;
  freshness_hours_max: number;
  last_ingestion_run: { run_id: string; status: string; duration_s: number; per_source: Record<string, Record<string, number>> };
  ingestion_failures: { id: string; url?: string; error: string }[];
  failed_claims: unknown[];
}

export interface VaultField {
  key?: string;
  field?: string;
  test?: string;
  site?: string;
  term?: string;
  value?: string | null;
  result?: string | null;
  status: string;
  note?: string;
  matters_for?: string;
  evidence_claim?: string;
  timepoint?: string;
  subtype?: string;
}

export interface DecisionNotes {
  plan?: string;
  happened?: string;
  stopped?: string;
  next?: string;
  lookback?: string;
}

export interface Treatment {
  notes?: DecisionNotes;
  line: number;
  decision_point: string;
  drug: string;
  display: string;
  regimen: string;
  start: string;
  stop: string;
  intent: string;
  best_response: string;
  stop_reason: string;
  status: string;
}

export interface Vault {
  tenant: { id: string; type: string; owner_display: string; isolation: string; key_ref: string; consent: { recorded_at: string; policy_version: string; statement: string }; virtual_patient_limit: number };
  // renamed_from: a seed's earlier name and relationship, so saved copies still showing them take the new ones.
  patient: { id: string; nickname: string; relationship: string; renamed_from?: { nickname: string; relationship: string }; is_teaching_case: boolean; synthetic?: boolean; status: string; date_of_death?: string | null; date_of_death_status?: string; date_of_death_note?: string; remission_status?: string | null; remission_date?: string | null; remission_date_status?: string; archived_at?: string | null; review_mode: string; dates_confidence: string; created_at: string; updated_at: string };
  core: Record<string, VaultField[]>;
  // Details that are not oncology-specific (design 9.x): inherited risk and precautions, symptoms, and test findings
  // recorded as findings, not a diagnosis. Older saved copies have no such section.
  general?: { risk?: VaultField[]; symptoms?: VaultField[]; findings?: VaultField[]; diagnosis?: VaultField[]; tests?: VaultField[] };
  oncology: { diagnosis: VaultField[]; biomarkers: VaultField[]; metastatic_sites: VaultField[]; treatments: Treatment[]; adverse_events: VaultField[]; care_context: VaultField[] };
  decision_points: { id: string; title: string; summary: string; evidence_date: string; line_facet?: string; chosen_drug: string; facets: string[]; story?: Review["story"] }[];
  audit_log: { at: string; actor: string; action: string; detail: string }[];
}

// The same analysis across data cut-offs, for the separate "What is known today" view.
export interface ResultHistory {
  claim: string;
  changed: boolean;
  history: { claim: string; cutoff: string | null; available_from: string; then: boolean }[];
}

export type MissingReason = "not-applicable" | "not-yet-published" | "not-mature" | "not-reported" | "not-reported-line" | "not-collected";

// One option's result for one goal (design 6.2, "What it showed"). Every number comes from the claim; `template` is the
// plain-language sentence, `selector`/`fmt` give the clinical value.
export interface ReviewResult {
  goal: string;
  label: string | null;
  claim: string | null;
  missing?: { reason: MissingReason; text: string };
  selector?: string;
  fmt?: string;
  measure?: string;
  measure_label?: string;
  template?: string;
  kind?: "rate" | "hr" | "median" | "score";
  trial?: string | null;
  phase?: string | null;
  population?: string | null;
  comparator?: string | null;
  n?: number | null;
  // "trial" when the count is the whole trial's enrollment because the source gives no count for this group.
  n_source?: "arm" | "population" | "trial" | null;
  dose?: string | null;
  cutoff?: string | null;
  available_then?: boolean;
  available_from?: string | null;
  // The most recent data cut-off public at the decision date, and older analyses that were public then.
  cutoff_label?: string | null;
  earlier_analyses?: { claim: string; cutoff: string | null; cutoff_label: string; available_from: string | null }[];
  flags?: { different: string | null; reasons?: string[]; small: number | null };
  // "at 6.4 mg/kg, higher than the approved 5.4 mg/kg" when the result's dose differs from the approved dose.
  dose_note?: string | null;
  group?: string | null;
  // Shown collapsed under "Not reported for this line": the best result from another line, with its flag.
  other_lines?: ReviewResult[];
  // Quotes both arms of a trial (care added to treatment, radiosurgery); the template is shown in both views.
  both_arms?: boolean;
  then_note?: { reason: MissingReason; text: string };
  today?: ResultHistory | null;
  today_entry?: ReviewResult;
}

export interface TrialSummary {
  drugs: string[];
  phase: string;
  primary_endpoint: string;
  recruiting: string;
  recruiting_text: string;
  results: string;
}

export interface StandsOut {
  rule: "chosen-eligibility" | "head-to-head" | "randomized-qol-survival" | "published-later";
  text: string;
  label?: string;
  n?: number;
  link?: "today";
  entries?: { option: string; level: string; endpoints: string[]; cites: string }[];
}

export interface ReviewOption {
  id: string;
  name: string;
  category: string;
  chosen?: boolean;
  page?: string;
  trial?: string;
  evidence_then: string[];
  evidence_later: string[];
  approvals?: { approval: string; date: string; in_force: boolean; claim: string | null; statement: string | null }[];
  window?: { status: string; text: string; registry_status_today: string; start: string; primary_completion: string; countries: string[]; us_sites: boolean; sites: number };
  eligibility?: { claim: string; criterion: string; list: string; result: string; why: string }[];
  availability?: string;
  what_it_is?: { text: string; page: string | null } | null;
  trial_summary?: TrialSummary | null;
  // Which result applies depends on a test result; the note says so and the missing items are linked.
  results_note?: string | null;
  results_missing?: string[];
  // Approved for this use, but no results for this line were collected.
  data_gap?: string | null;
  panel: EvidencePanel;
  panel_today: EvidencePanel;
  group: "drug" | "nondrug";
}

export interface ReviewGroup {
  id: "drug" | "nondrug";
  label: string;
  sort: string;
  options: string[];
}

export type PopulationMatch = "matches" | "outside" | "not-criterion" | "not-recorded";

export interface RecordCheck {
  kind: "field" | "eligibility";
  label: string;
  evidence: string;
  keys?: string[];
  rules?: { pattern: string; match: PopulationMatch }[];
  claim?: string;
  results?: Record<string, PopulationMatch>;
}

export interface LabelCondition {
  label: string;
  keys: string[];
  result: string;
  rules: { pattern: string; result: string }[];
}

export interface EvidencePanel {
  fda: { status: string; rank: number; text: string | null; detail: string | null; claims: string[] };
  strength: { level: string | null; rank: number; text?: string; claim?: string; trial?: string | null; patients?: number | null; patients_source?: { claim?: string; trial?: string } | null };
  head_to_head: { items: { with: string; claim: string; text: string }[]; text: string | null };
  guideline: string;
  results: ReviewResult[];
  latest: { date: string | null; claim: string | null; text: string | null; none: string | null };
  fit: {
    eligibility: { claim: string; criterion: string; list: string; result: string; why: string }[];
    none: string | null;
    // Conditions in the FDA-labeled indication, quoted from an approval or label claim, checked against the record.
    label?: { claim: string; quote: string; conditions: LabelCondition[] }[];
    label_none?: string | null;
  };
}


export interface Review {
  story: { plan: string; happened: string; stopped: string; next: string };
  record_checks: RecordCheck[];
  limitation: string;
  groups: ReviewGroup[];
  groups_note: string;
  stands_out: StandsOut[];
  today: string;
  today_label: string;
  id: string;
  title: string;
  summary: string;
  evidence_date: string;
  evidence_date_label: string;
  age_at_decision: string;
  question: string;
  facets: string[];
  line_facet: string;
  chosen_drug: string;
  goals: { id: string; label: string; measure: string | null }[];
  // Approved options with no results for this line, listed together behind one collapsed line.
  also_approved?: { text: string; options: string[] } | null;
  excluded: { drug: string; name: string; reason: string; basis: string; approvals: string[]; approved_for_this_use: string[] }[];
  line_key: string;
  story_source: string;
  options: ReviewOption[];
  bullets: string[];
  known_today: { claim: string; why: string; available_from: string }[];
  missing_data: { field: string; group: string; status: string; why: string | null; claim: string | null }[];
  questions: string[];
  framing: string;
}

export interface CourseBaseline {
  id: string;
  // Record details that must all match: site and histology from the diagnosis, stage, and a positive biomarker.
  when: { site?: string; histology?: string; stage?: string; biomarker?: string };
  // "rate": a share alive at a time point (claim item "at", in "at_unit"); "median": a median in months.
  kind: "rate" | "median";
  claim: string;
  value: string;
  at?: string;
  at_unit?: "months" | "years";
  label: string;
  note: string;
}

export interface AppData {
  claims: Record<string, Claim>;
  claimList: Claim[];
  drugs: Record<string, Drug>;
  trials: Record<string, Trial>;
  publications: Record<string, Publication>;
  index: SearchDoc[];
  vocabulary: SearchVocabulary;
  trialDetails: Record<string, Partial<Trial>>;
  feed: { generated_at: string; items: FeedItem[]; trials_total: number };
  sources: SourceInfo[];
  ingestion: { runs: { run_id: string; started_at: string; finished_at: string; duration_s: number; mode: string; status: string; per_source: Record<string, Record<string, number>>; failures: { id: string; url?: string; error: string }[] }[]; documents: { id: string; source: string; url: string; retrieved_at: string; sha256: string; bytes: number; path: string; content_type: string; original_sha256?: string; approval_date?: string }[] };
  quality: Quality;
  conflicts: { conflicts: Conflict[]; context: { group: string; claims: string[]; cutoffs: string[]; decision: string }[] };
  compare: CompareData;
  app: {
    // Class and generation of each drug in scope, for checking trial entry rules against the record.
    drug_classes: Record<string, string>;
    user: User;
    community: Post[];
    communities: Community[];
    support: { name: string; publisher: string; url: string }[];
    learning_aids: Record<string, { term: string; text: string }>;
    built_at: string;
    last_decision: { patient: string; id: string; title: string; drug: string; date_label: string; href: string };
    // Course-of-illness baselines by disease and stage (design 9.3): every number a claim, the population in the note.
    course_baselines: CourseBaseline[];
  };
  // Seed records (the reference case and synthetic test records) and the reviews generated for each, keyed by record id.
  vault: SeedPatient[];
  reviews: Record<string, ReviewSet>;
}

// Files only some pages need; they load when such a page opens (lib/data.tsx).
export type SeedPatient = Vault & { id: string; hasReviews: boolean };
export interface ReviewSet {
  patient: string;
  record: string;
  generated_at: string;
  generator: string;
  decision_points: Review[];
}

export type LazyKey = "sources" | "ingestion" | "conflicts" | "vault" | "reviews" | "trialDetails";
export type CoreData = Omit<AppData, LazyKey>;

export interface User {
  display_name: string;
  handle: string;
  initials: string;
  role: string;
  role_status: string;
  vocabulary: string;
  view: string;
  member_since: string;
  consent: { choice: string; recorded_at: string; policy_version: string };
  history: { q: string; at: string; patient?: string }[];
  following: string[];
}

export interface Comment {
  id: string;
  author: string;
  role: string;
  age: string;
  body: string;
  upvotes: number;
  cites?: string[];
  replies?: Comment[];
}

export interface Community {
  id: string;
  name: string;
  about: string;
  members: number;
  color: "brand" | "rose" | "violet" | "sky" | "amber" | "emerald" | "slate";
  sensitive?: boolean;
}

export interface Post {
  id: string;
  author: string;
  role: string;
  community: string;
  space: string;
  title: string;
  body: string;
  cites: string[];
  upvotes: number;
  comments: number;
  age: string;
  rewards: Record<string, number>;
  sensitive?: boolean;
  unsourced?: boolean;
  moderation?: string;
  comments_list?: Comment[];
}

// Comparisons (STU-05): every treatment with a page and its cell for each row. A cell is a claim id, [claim, arm] or
// [claim, arm, comparator arm], "trial:<NCT>", "none", "not-reported", plain text (derived from the drug's data, with
// an optional claim), or an approval date.
export type CompareCell = string | string[] | { text: string; claim?: string } | { claim: string; date: string; application?: string; product?: string };
export interface CompareRow {
  key: string;
  group: string;
  label: string;
  aid?: string;
  fmt?: string;
  unit?: string;
}
export interface CompareDrug {
  key: string;
  name: string;
  title: string;
  href: string;
  areas: string[];
  conditions: string[];
  setting?: string;
  cells: Record<string, CompareCell>;
  notes?: Record<string, string>;
  // What differs by the label for one condition (minoxidil's scalp solution: over the counter, no boxed warning).
  by_condition?: Record<string, { title?: string; cells: Record<string, CompareCell> }>;
}
export interface CompareData {
  rows: CompareRow[];
  drugs: Record<string, CompareDrug>;
  pairs: { drugs: string[]; comparator_note?: string; fit_scenario?: { title: string; overall: string; subgroup: string; fit: string; sex: string } }[];
}
