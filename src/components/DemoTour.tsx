import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Play, X } from "lucide-react";
import { usePrefs } from "../lib/prefs";
import { cx } from "./ui";

export const TOUR_QUERY = "ALK+ NSCLC stage IV 63F Chinese progressed on alectinib, brain mets";

const STEPS: { route: string; title: string; body: string; reqs: string }[] = [
  {
    route: "/",
    title: "Irene's home page",
    body: "Irene is signed in as a caregiver. Trending is built from real source activity on her saved topics (new trial updates, publications, FDA actions), each with a reason it appears. Mom's virtual patient sits in her private vault.",
    reqs: "FEED-01, FEED-03, FEED-07, FEED-09, VP-01",
  },
  {
    route: `/search?q=${encodeURIComponent(TOUR_QUERY)}`,
    title: "Search the way people talk",
    body: "The query is translated into editable chips. 'Chinese' becomes East Asian ancestry (trials report race, not nationality); '63F' becomes woman, age 60-69. Every result shows a Match % with a per-facet breakdown, computed with the weighted facet method in the design.",
    reqs: "SRCH-02, SRCH-05, SRCH-07, SRCH-08, SRCH-16",
  },
  {
    route: `/search?q=${encodeURIComponent(TOUR_QUERY)}`,
    title: "Why some results are capped at 40%",
    body: "Alectinib is capped because it was not studied after progression on alectinib, and the trastuzumab deruxtecan lung trial excluded ALK fusions. Remove the 'After alectinib' chip and watch alectinib rise. Click any number to see the verbatim source.",
    reqs: "SRCH-18, SRCH-04, DQ-04",
  },
  {
    route: "/drug/lorlatinib",
    title: "A treatment page, in plain words or full statistics",
    body: "Pick a goal (live longer, disease control, shrink the tumor, feel better, cure). Switch View to Clinical in the header to see hazard ratios, confidence intervals, data cut-offs, and assessors. Every sentence carries a numbered citation.",
    reqs: "AI-03, AI-04, AI-09, AI-10, AI-12",
  },
  {
    route: "/drug/trastuzumab-deruxtecan",
    title: "Who was studied, compared with Mom",
    body: "The boxed warning, side effects from the lung trial, and the trial population. The registry shows the main lung trial excluded people with a known ALK fusion and required prior platinum chemotherapy.",
    reqs: "AI-09, VP-07, CMP-06",
  },
  {
    route: "/patients/mom",
    title: "Mom's record, in the protected vault",
    body: "No direct identifiers: a nickname, birth year, and month-and-year dates. Every test has an explicit status, so 'not recorded' is never treated as negative, and missing data that would change the review is flagged.",
    reqs: "VP-02, VP-03, VLT-01, VLT-11, VLT-15",
  },
  {
    route: "/patients/mom/review/DP3",
    title: "A time-anchored review of the third decision",
    body: "Evidence is frozen at January 2025, using the FDA label version that was in force then. Trial eligibility is checked criterion by criterion. Toggle 'What is known today' to see what was published later. The wording is compassionate and never says 'should have'.",
    reqs: "VP-04, VP-05, VP-06, UI-06, GAP-17",
  },
  {
    route: "/compare/alk-inhibitors",
    title: "Drug-class comparison with learning aids",
    body: "Alectinib and lorlatinib side by side, each from its own head-to-head trial against crizotinib, with a 'not directly comparable' notice and tap-for-definition learning aids.",
    reqs: "STU-03, STU-05, AI-05",
  },
  {
    route: "/data",
    title: "How the data was gathered and checked",
    body: "Every document is archived with a SHA-256 hash. The verifier re-checks every claim against the archive. Claims that agree across sources are corroborated; real disagreements, like the ALEX hazard ratio in the FDA label versus ClinicalTrials.gov, go to a reviewer queue.",
    reqs: "ING-04, ING-06, ING-09, DQ-01, DQ-02, DQ-05, DQ-07, DQ-10",
  },
  {
    route: "/about",
    title: "What this proof of concept demonstrates",
    body: "A requirement-by-requirement map of what is real, what is simulated in the browser, and what is planned for phase 2.",
    reqs: "Section 18 phasing",
  },
];

export function DemoTour() {
  const p = usePrefs();
  const nav = useNavigate();
  const [step, setStep] = useState<number | null>(null);

  const go = (i: number) => {
    setStep(i);
    nav(STEPS[i].route);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (step === null) {
    return (
      <button onClick={() => go(0)} className="fixed bottom-20 right-4 z-40 flex items-center gap-2 rounded-full bg-gradient-to-r from-brand-600 to-ai-600 px-4 py-2.5 text-sm font-semibold text-white shadow-pop transition hover:scale-[1.02] md:bottom-6">
        <Play className="h-4 w-4" /> {p.tourDone ? "Replay guided demo" : "Start guided demo"}
      </button>
    );
  }
  const s = STEPS[step];
  return (
    <div className="animate-in fixed inset-x-3 bottom-20 z-40 md:inset-x-auto md:bottom-6 md:right-6 md:w-[380px]">
      <div className="rounded-2xl border border-ai-100 bg-white p-4 shadow-pop dark:border-ai-700/40 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="label !text-ai-600">
              Guided demo · step {step + 1} of {STEPS.length}
            </div>
            <div className="mt-1 font-semibold text-slate-900 dark:text-white">{s.title}</div>
          </div>
          <button
            onClick={() => {
              setStep(null);
              p.set("tourDone", true);
            }}
            className="btn-ghost !p-1"
            aria-label="Close demo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">{s.body}</p>
        <div className="mt-2 text-[11px] font-medium text-ai-600 dark:text-ai-100">Requirements: {s.reqs}</div>
        <div className="mt-3 flex items-center justify-between">
          <div className="flex gap-1">
            {STEPS.map((_, i) => (
              <button key={i} onClick={() => go(i)} aria-label={`Step ${i + 1}`} className={cx("h-1.5 rounded-full transition-all", i === step ? "w-5 bg-ai-500" : "w-1.5 bg-slate-300 dark:bg-slate-700")} />
            ))}
          </div>
          <div className="flex gap-1.5">
            <button disabled={step === 0} onClick={() => go(step - 1)} className="btn-outline !px-2 !py-1.5 disabled:opacity-40" aria-label="Previous">
              <ChevronLeft className="h-4 w-4" />
            </button>
            {step < STEPS.length - 1 ? (
              <button onClick={() => go(step + 1)} className="btn-primary !py-1.5">
                Next <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                onClick={() => {
                  setStep(null);
                  p.set("tourDone", true);
                }}
                className="btn-primary !py-1.5"
              >
                Finish
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
