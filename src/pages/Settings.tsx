import { Award, BadgeCheck, CircleCheck, Download, Gem, Heart, Palette, Trash2 } from "lucide-react";
import { useData } from "../lib/data";
import { usePrefs, type Vocabulary } from "../lib/prefs";
import { dayLabel } from "../lib/claims";
import { VOCAB_LABEL } from "../lib/vocab";
import { Page } from "../components/Layout";
import { Badge, Notice, SectionTitle, Segmented, useToast } from "../components/ui";

const STORE = [
  { name: "Support heart", type: "Reward emoji", cost: 10, icon: Heart },
  { name: "Helpful medal", type: "Medal", cost: 50, icon: Award },
  { name: "Caregiver ribbon", type: "Profile badge", cost: 120, icon: BadgeCheck },
  { name: "Teal dawn", type: "Profile skin", cost: 200, icon: Palette },
  { name: "Gratitude gem", type: "Medal", cost: 100, icon: Gem },
];

export function SettingsPage() {
  const { app } = useData();
  const p = usePrefs();
  const toast = useToast();
  const u = app.user;
  const balance = u.credits.balance - p.creditsSpent;

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ account: { name: u.display_name, role: u.role }, preferences: p }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "pharmasight-export.json";
    a.click();
    toast("Export downloaded (AUTH-08)");
  };

  return (
    <Page className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Profile, privacy, and rewards</h1>
        <p className="mt-1 text-sm text-slate-500">Demo account. Changes are saved in this browser only.</p>
      </div>

      <section className="card p-5">
        <SectionTitle>Profile</SectionTitle>
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-ai-500 text-lg font-bold text-white">{u.initials}</span>
          <div>
            <div className="font-semibold">{u.display_name}</div>
            <div className="text-sm text-slate-500">
              {u.role} <Badge className="ml-1 !py-0 !text-[10px]">{u.role_status}, unverified</Badge>
            </div>
            <div className="text-xs text-slate-400">Pseudonymous display names are allowed (AUTH-07). Clinician and student roles require verification before tenants (AUTH-05).</div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-4">
          <Segmented<Vocabulary> label="Default words" value={p.vocabulary} onChange={(v) => p.set("vocabulary", v)} options={(["consumer", "clinical", "research"] as Vocabulary[]).map((v) => ({ id: v, label: VOCAB_LABEL[v] }))} />
          <Segmented label="Default view" value={p.view} onChange={(v) => p.set("view", v)} options={[{ id: "plain", label: "Plain" }, { id: "clinical", label: "Clinical" }]} />
          <Segmented label="Learning aids" value={p.learningAids ? "on" : "off"} onChange={(v) => p.set("learningAids", v === "on")} options={[{ id: "on", label: "On" }, { id: "off", label: "Off" }]} />
          <Segmented label="Dark mode" value={p.dark ? "on" : "off"} onChange={(v) => p.set("dark", v === "on")} options={[{ id: "off", label: "Off" }, { id: "on", label: "On" }]} />
          <Segmented label="Large text" value={p.largeText ? "on" : "off"} onChange={(v) => p.set("largeText", v === "on")} options={[{ id: "off", label: "Off" }, { id: "on", label: "On" }]} />
        </div>
      </section>

      <section className="card p-5">
        <SectionTitle sub="Affirmative choice, recorded with a timestamp and policy version (CNS-01 to CNS-06).">Data-use consent</SectionTitle>
        <div className="grid gap-3 md:grid-cols-2">
          {(["opted_in", "opted_out"] as const).map((c) => (
            <button key={c} onClick={() => { p.set("consent", c); toast(c === "opted_in" ? "Opted in. Thank you." : "Opted out. Your credits are kept."); }} className={`rounded-xl border-2 p-4 text-left text-[13.5px] transition ${p.consent === c ? "border-brand-500 bg-brand-50/60 dark:bg-brand-900/20" : "border-slate-200 dark:border-slate-700"}`}>
              <div className="font-semibold">{c === "opted_in" ? "Yes, help improve search" : "No, use my activity only for my own features"}</div>
              <div className="mt-1 text-xs text-slate-500">{c === "opted_in" ? "Searches, clicks, and views are used de-identified and in aggregate to tune search for everyone." : "Your own Trending still uses your history; nothing is used for everyone else."}</div>
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Never covered by consent: vault data, selling data, or sharing anything that identifies you. Recorded {dayLabel(u.consent.recorded_at.slice(0, 10))}, policy {u.consent.policy_version}. Financial-incentive notice: the opt-in store credit is worth $5 of items, not cash; our good-faith estimate of the data's value is shown before you choose (CNS-05).
        </p>
      </section>

      <section className="card p-5">
        <SectionTitle sub="Credits are not cash and never affect Match % or ranking (RWD-03, RWD-05).">Rewards store</SectionTitle>
        <div className="grid gap-4 md:grid-cols-[1fr_1.2fr]">
          <div className="rounded-xl bg-slate-50 p-4 text-[13px] dark:bg-slate-800/40">
            <div className="text-2xl font-bold">{balance} credits</div>
            <div className="text-xs text-slate-500">Promotional {u.credits.promotional.amount} (expires after 12 months) · purchased {u.credits.purchased.amount} (paid packs arrive in P2)</div>
            <div className="label mt-3">Opt-in credit verification (FRD-01 to FRD-04)</div>
            <ul className="mt-1 space-y-1">
              {u.credits.promotional.checks.map(([c]) => (
                <li key={c} className="flex items-center gap-1.5 text-xs">
                  <CircleCheck className="h-3.5 w-3.5 text-emerald-600" /> {c}
                </li>
              ))}
            </ul>
            <div className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">Released {dayLabel(u.credits.promotional.released_at)}</div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {STORE.map((s) => (
              <div key={s.name} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <s.icon className="h-6 w-6 text-amber-500" />
                <div className="flex-1 text-[13px]">
                  <div className="font-semibold">{s.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {s.type} · {s.cost} credits
                  </div>
                </div>
              </div>
            ))}
            <p className="text-[11px] text-slate-500 sm:col-span-2">Purchased badges and skins look different from verification badges and cannot imply credentials (RWD-06).</p>
          </div>
        </div>
      </section>

      <section id="history" className="card p-5">
        <SectionTitle sub="Pause, delete single entries, or clear everything (SRCH-15). Searches run for Mom are logged in her vault, not here.">Search history</SectionTitle>
        <div className="mb-3 flex flex-wrap gap-2">
          <button onClick={() => p.set("historyPaused", !p.historyPaused)} className="btn-outline !py-1.5 text-xs">
            {p.historyPaused ? "Resume history" : "Pause history"}
          </button>
          <button onClick={() => { p.clearHistory(); toast("History cleared"); }} className="btn-outline !py-1.5 text-xs">
            Clear all
          </button>
        </div>
        <ul className="divide-y divide-slate-100 text-[13px] dark:divide-slate-800">
          {p.history.map((h) => (
            <li key={h.at} className="flex items-center justify-between py-2">
              <span>
                {h.q} <span className="text-[11px] text-slate-400">{h.at.slice(0, 10)}</span>
              </span>
              <button onClick={() => p.removeHistory(h.at)} className="btn-ghost !p-1" aria-label="Delete entry">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
          {p.history.length === 0 && <li className="py-2 text-slate-500">No history.</li>}
        </ul>
      </section>

      <section className="card p-5">
        <SectionTitle>Account</SectionTitle>
        <div className="flex flex-wrap gap-2">
          <button onClick={exportData} className="btn-outline !py-1.5 text-xs">
            <Download className="h-3.5 w-3.5" /> Export my data
          </button>
          <button onClick={() => { if (confirm("Reset this demo account in this browser?")) { p.reset(); toast("Demo account reset"); } }} className="btn-outline !py-1.5 text-xs text-rose-600">
            <Trash2 className="h-3.5 w-3.5" /> Delete account (demo reset)
          </button>
        </div>
        <div className="mt-3">
          <Notice tone="sky" title="Accounts are for adults (AUTH-09)">Sign-in in the product uses a passkey or one-time code, with MFA required for vault access in clinical tenants (AUTH-06).</Notice>
        </div>
      </section>
    </Page>
  );
}
