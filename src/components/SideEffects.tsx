import { Link } from "react-router-dom";
import { TriangleAlert } from "lucide-react";
import { LEVEL_LABEL, type SideEffectLevel, type SideEffectStatus } from "../lib/sideEffects";
import { TemplateText } from "./evidence";
import { Badge, cx } from "./ui";

const TONE: Record<SideEffectLevel, "emerald" | "brand" | "amber" | "slate"> = { known: "emerald", reported: "brand", pending: "amber", unknown: "slate", na: "slate" };

export function SideEffectsBadge({ status }: { status: SideEffectStatus }) {
  return (
    <Badge tone={TONE[status.level]} title={status.label}>
      Side effects: {status.level === "na" ? "n/a" : LEVEL_LABEL[status.level].toLowerCase()}
    </Badge>
  );
}

export function SideEffectsPanel({ status, className }: { status: SideEffectStatus; className?: string }) {
  return (
    <section className={cx("side-card", className)}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
          <TriangleAlert className="h-4 w-4" /> Side effects
        </h2>
        <Badge tone={TONE[status.level]}>{status.label}</Badge>
      </div>
      <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <TemplateText t={status.detail} citeOnce />
      </p>
      {status.link && (
        <Link to={status.link.to} className="mt-2 inline-block text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
          {status.link.text} →
        </Link>
      )}
    </section>
  );
}
