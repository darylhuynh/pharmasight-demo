import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Play, X } from "lucide-react";
import { usePrefs } from "../lib/prefs";
import { cx } from "./ui";

export const TOUR_QUERY = "ALK+ NSCLC stage IV 63F Chinese progressed on alectinib, brain mets";

// cite opens that claim's source drawer (?cite=); focus scrolls to an element id after the page loads.
interface Step {
  route: string;
  title: string;
  body: string;
  focus?: string;
  cite?: boolean;
}

const SEARCH = `/search?q=${encodeURIComponent(TOUR_QUERY)}`;

const STEPS: Step[] = [
  { route: SEARCH, title: "Search the way you'd ask", body: "Irene types Mom's situation in her own words, and it becomes filters she can edit. The summary covers treatments, trials, papers, and FDA updates." },
  { route: SEARCH, title: "Edit a filter", body: "Remove “After alectinib” and alectinib moves from the “Not a match” list to the top." },
  { route: "/drug/lorlatinib?cite=crown-5y", cite: true, title: "Every number has a source", body: "Each [number] opens the quoted passage, the source document, and its date. Every number is re-checked against a saved copy of the source on every build." },
  { route: "/drug/alectinib?tab=results&cite=alex-label-pfs-irc-hr", cite: true, title: "Sources that disagree are flagged", body: "The FDA label and ClinicalTrials.gov report different hazard ratios for the same ALEX analysis. The label value is shown, flagged, while a reviewer checks." },
  { route: "/how-we-check", title: "How every fact is checked", body: "The five checks every number passes on each build, the conflicts caught so far, and every source used." },
  { route: "/drug/lorlatinib?tab=people", title: "Who was studied", body: "How many women, which races, and what ages each trial enrolled, compared with Mom." },
  { route: "/patients/mom/edit", title: "Set up a virtual patient", body: "Enter or change Mom's details. Only a nickname, birth year, and month-and-year dates are stored." },
  { route: "/patients/mom/review/DP3", title: "Review a past decision", body: "What happened, why it stopped, and what the published evidence said about every option at the time, including comfort care." },
  { route: "/patients/mom/review/DP3?view=today", focus: "known-today", title: "Evidence changes after a decision", body: "The review counts only what was public on the decision date. “Known today” adds later results, such as DESTINY-Lung02's final response rate, each with its own date." },
  { route: "/community?view=browse", title: "Communities", body: "Join the communities that fit, then read and reply to posts. Facts in posts link to the same cited evidence." },
  { route: "/", title: "Irene's home feed", body: "Follow a topic or save a search, and new trials, papers, and FDA updates that match appear in For you." },
];

export function DemoTour() {
  const p = usePrefs();
  const nav = useNavigate();
  const [step, setStep] = useState<number | null>(null);
  const go = (i: number) => {
    setStep(i);
    nav(STEPS[i].route);
    window.scrollTo({ top: 0 });
    const focus = STEPS[i].focus;
    if (focus) setTimeout(() => document.getElementById(focus)?.scrollIntoView({ behavior: "smooth", block: "start" }), 500);
  };
  const close = () => {
    setStep(null);
    p.set("tourDone", true);
  };

  if (step === null) {
    return (
      <button onClick={() => go(0)} className="fixed bottom-16 right-3 z-40 flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-pop hover:bg-slate-800 lg:bottom-4 lg:right-4 dark:bg-white dark:text-slate-900">
        <Play className="h-3.5 w-3.5" /> Guided demo
      </button>
    );
  }
  const s = STEPS[step];
  return (
    <div className={cx("animate-in fixed bottom-16 w-[300px] rounded-xl border border-line bg-white p-3 shadow-pop lg:bottom-4 dark:border-slate-700 dark:bg-slate-900", s.cite ? "left-3 z-[60] lg:left-4" : "right-3 z-40 lg:right-4")}>
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs text-slate-500">
          {step + 1} of {STEPS.length}
        </div>
        <button onClick={close} className="-m-1 rounded p-1 text-slate-400 hover:text-slate-700" aria-label="Close demo">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="text-sm font-semibold text-slate-900 dark:text-white">{s.title}</div>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{s.body}</p>
      <div className="mt-2 flex items-center justify-between">
        <div className="flex gap-1">
          {STEPS.map((_, i) => (
            <button key={i} onClick={() => go(i)} aria-label={`Step ${i + 1}`} className={cx("h-1.5 rounded-full", i === step ? "w-4 bg-brand-600" : "w-1.5 bg-slate-300 dark:bg-slate-700")} />
          ))}
        </div>
        <div className="flex gap-1">
          <button disabled={step === 0} onClick={() => go(step - 1)} className="rounded-full p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800" aria-label="Previous">
            <ChevronLeft className="h-4 w-4" />
          </button>
          {step < STEPS.length - 1 ? (
            <button onClick={() => go(step + 1)} className="flex items-center rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-semibold text-white">
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button onClick={close} className="rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-semibold text-white">
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
