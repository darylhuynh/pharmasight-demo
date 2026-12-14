import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Download, Trash2 } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs, type Vocabulary } from "../lib/prefs";
import { isArchived, usePatients } from "../lib/patients";
import { dayLabel } from "../lib/claims";
import { VOCAB_LABEL } from "../lib/vocab";
import { Main, TabBar } from "../components/Shell";
import { Badge, cx, Segmented, useToast } from "../components/ui";

type TabId = "profile" | "display" | "privacy" | "account";

function Row({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
      <div className="min-w-0 max-w-md">
        <div className="text-sm font-medium text-slate-900 dark:text-white">{title}</div>
        {sub && <div className="text-xs text-slate-500">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cx("relative h-6 w-10 rounded-full transition", on ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-600")}>
      <span className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition", on ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}

export function SettingsPage() {
  const { app } = useData();
  const p = usePrefs();
  const toast = useToast();
  const { patients } = usePatients();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as TabId) || "profile";
  const u = app.user;

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ account: { name: u.display_name, role: u.role }, preferences: p }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "pharmasight-export.json";
    a.click();
    toast("Export downloaded");
  };

  return (
    <Main narrow>
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Settings</h1>
      <TabBar<TabId>
        value={tab}
        onChange={(t) => setParams({ tab: t })}
        tabs={[
          { id: "profile", label: "Profile" },
          { id: "display", label: "Reading preferences" },
          { id: "privacy", label: "Privacy" },
          { id: "account", label: "Account" },
        ]}
      />
      <div className="mt-2 divide-y divide-line dark:divide-slate-800">
        {tab === "profile" && (
          <>
            <div className="flex items-center gap-4 py-4">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-ai-500 text-lg font-bold text-white">{u.initials}</span>
              <div>
                <div className="font-semibold">{u.display_name}</div>
                <div className="text-sm text-slate-500">
                  {u.role} <Badge className="ml-1 !py-0 !text-[10px]">{u.role_status}</Badge>
                </div>
              </div>
            </div>
            <Row title="Display name" sub="Shown on community posts. A nickname is fine.">
              <span className="text-sm">{u.display_name}</span>
            </Row>
            <Row title="I am a" sub="Clinician and student roles are verified before they can be used.">
              <span className="text-sm">{u.role}</span>
            </Row>
            <Row title="My patients" sub={patients.length ? patients.map((p) => `${p.patient.nickname}${isArchived(p) ? " (archived)" : ""}`).join(", ") : "Private profiles used for matching and reviews."}>
              <span className="flex gap-2">
                <Link to="/patients/new" className="btn-ghost">
                  Add
                </Link>
                <Link to="/patients" className="btn-outline">
                  Manage patients
                </Link>
              </span>
            </Row>
          </>
        )}

        {tab === "display" && (
          <>
            <Row title="Words" sub="How medical terms are written. Consumer uses everyday words, Research uses full technical terms.">
              <Segmented<Vocabulary> value={p.vocabulary} onChange={(v) => p.set("vocabulary", v)} options={(["consumer", "clinical", "research"] as Vocabulary[]).map((v) => ({ id: v, label: VOCAB_LABEL[v] }))} />
            </Row>
            <Row title="Level of detail" sub="Clinical adds confidence intervals, who assessed each result, and data cut-off dates.">
              <Segmented value={p.view} onChange={(v) => p.set("view", v)} options={[{ id: "plain", label: "Plain" }, { id: "clinical", label: "Clinical" }]} />
            </Row>
            <Row title="Learning aids" sub="Dotted underlines explain terms like hazard ratio when you hover or tap.">
              <Toggle label="Learning aids" on={p.learningAids} onChange={(v) => p.set("learningAids", v)} />
            </Row>
            <Row title="Dark mode">
              <Toggle label="Dark mode" on={p.dark} onChange={(v) => p.set("dark", v)} />
            </Row>
            <Row title="Larger text">
              <Toggle label="Larger text" on={p.largeText} onChange={(v) => p.set("largeText", v)} />
            </Row>
          </>
        )}

        {tab === "privacy" && (
          <>
            <Row title="Help improve search" sub={`Use my searches and clicks, de-identified and in aggregate, to improve results for everyone. Never includes patient profiles. Recorded ${dayLabel(u.consent.recorded_at.slice(0, 10))}.`}>
              <Toggle
                label="Help improve search"
                on={p.consent === "opted_in"}
                onChange={(v) => {
                  p.set("consent", v ? "opted_in" : "opted_out");
                  toast(v ? "Thank you for helping" : "Turned off");
                }}
              />
            </Row>
            <Row title="Save search history" sub="Searches run for a patient are logged in that patient's record, not here.">
              <Toggle label="Save search history" on={!p.historyPaused} onChange={(v) => p.set("historyPaused", !v)} />
            </Row>
            <div className="py-3.5">
              <div className="flex items-center justify-between">
                <div className="text-sm font-medium">Search history</div>
                <button
                  onClick={() => {
                    p.clearHistory();
                    toast("History cleared");
                  }}
                  className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300"
                >
                  Clear all
                </button>
              </div>
              <ul className="mt-2 text-sm">
                {p.history.map((h) => (
                  <li key={h.at} className="flex items-center justify-between py-1.5">
                    <span>
                      {h.q} <span className="text-[11px] text-slate-400">{h.at.slice(0, 10)}</span>
                    </span>
                    <button onClick={() => p.removeHistory(h.at)} className="btn-ghost !p-1" aria-label="Delete entry">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
                {p.history.length === 0 && <li className="py-1.5 text-slate-500">No history.</li>}
              </ul>
            </div>
          </>
        )}

        {tab === "account" && (
          <>
            <Row title="Export my data" sub="Download your preferences and history.">
              <button onClick={exportData} className="btn-outline">
                <Download className="h-4 w-4" /> Export
              </button>
            </Row>
            <Row title="Delete account" sub="In this demo, this resets everything saved in your browser.">
              <button
                onClick={() => {
                  if (confirm("Reset this demo account in this browser?")) {
                    p.reset();
                    toast("Demo account reset");
                  }
                }}
                className="btn-outline !border-rose-200 !text-rose-700"
              >
                <Trash2 className="h-4 w-4" /> Delete
              </button>
            </Row>
          </>
        )}
      </div>
    </Main>
  );
}
