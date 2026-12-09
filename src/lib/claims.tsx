import { createContext, useContext, useRef, type ReactNode } from "react";
import type { Arm, Claim, Item } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthLabel(date?: string | null): string {
  if (!date) return "unknown date";
  const y = date.slice(0, 4);
  if (date.length >= 7) return `${MONTHS[parseInt(date.slice(5, 7), 10) - 1]} ${y}`;
  return y;
}

export function dayLabel(date?: string | null): string {
  if (!date) return "";
  if (date.length < 10) return monthLabel(date);
  return `${MONTHS[parseInt(date.slice(5, 7), 10) - 1]} ${parseInt(date.slice(8, 10), 10)}, ${date.slice(0, 4)}`;
}

const NOT_REACHED = new Set(["NA", "NE", "NR"]);

export function pick(claim: Claim, selector: string): { value: string; ci: (string | null)[] | null } {
  if (selector === "effect" && claim.effect) {
    return { value: String(claim.effect.value_raw ?? claim.effect.value), ci: (claim.effect.ci_raw ?? claim.effect.ci ?? null) as (string | null)[] | null };
  }
  const arm: Arm | undefined = claim.arms.find((a) => a.label === selector);
  if (arm) return { value: String(arm.value_raw ?? arm.value), ci: (arm.ci_raw ?? arm.ci ?? null) as (string | null)[] | null };
  const item: Item | undefined = claim.items?.find((i) => i.label === selector);
  if (item) return { value: String(item.value_raw ?? item.value), ci: (item.ci_raw ?? null) as (string | null)[] | null };
  return { value: "?", ci: null };
}

// Display only: drop trailing zeros after the first decimal ("21.290" -> "21.29"); the stored value stays verbatim.
export function trimZeros(v: string): string {
  if (!/^-?\d+\.\d*0$/.test(v)) return v;
  const t = v.replace(/0+$/, "");
  return t.endsWith(".") ? `${t}0` : t;
}

export function fmtValue(raw: string, rawCi: (string | null)[] | null, fmt: string): string {
  const value = trimZeros(raw);
  const ci = rawCi ? rawCi.map((x) => (x == null ? x : trimZeros(x))) : rawCi;
  const up = value.toUpperCase();
  switch (fmt) {
    case "pct":
      return `${value}%`;
    case "of100":
      return Number.isFinite(parseFloat(value)) ? String(Math.round(parseFloat(value))) : value;
    case "months":
      return NOT_REACHED.has(up) ? "not reached" : `${value} months`;
    case "years":
      return NOT_REACHED.has(up) ? "not reached" : `${(parseFloat(value) / 12).toFixed(1)} years (${value} months)`;
    case "hr":
      return ci && ci[0] != null ? `${value} (95% CI ${ci[0]} to ${ci[1]})` : value;
    case "ci":
      return ci ? `${ci[0]} to ${ci[1]}` : "";
    case "usd":
      return `$${Math.round(parseFloat(value)).toLocaleString("en-US")}`;
    case "abs":
      return value.replace(/^[-−]/, "");
    case "abspct":
      return `${value.replace(/^[-−]/, "")}%`;
    default:
      return value;
  }
}

export function displayValue(v: string | number | null | undefined, unit?: string | null): string {
  if (v == null) return "—";
  const s = String(v);
  if (NOT_REACHED.has(s.toUpperCase())) return "Not reached";
  if (unit === "%") return `${s}%`;
  if (unit === "months") return `${s} mo`;
  return s;
}

export function ciText(ci?: (string | number | null)[] | null): string {
  if (!ci || ci[0] == null) return "";
  return `${ci[0]}–${ci[1]}`;
}

// ---------------------------------------------------------------------------
// Citation numbering, per page (Design 6.3: every sentence carries a numbered citation)
// ---------------------------------------------------------------------------

interface CiteApi {
  cite: (id: string) => number;
  ids: () => string[];
}

const CiteContext = createContext<CiteApi | null>(null);

export function CitationScope({ children }: { children: ReactNode }) {
  const order = useRef<string[]>([]);
  order.current = [];
  const api: CiteApi = {
    cite: (id) => {
      let i = order.current.indexOf(id);
      if (i < 0) {
        order.current.push(id);
        i = order.current.length - 1;
      }
      return i + 1;
    },
    ids: () => order.current,
  };
  return <CiteContext.Provider value={api}>{children}</CiteContext.Provider>;
}

export function useCite(): CiteApi {
  const ctx = useContext(CiteContext);
  if (ctx) return ctx;
  const local: string[] = [];
  return {
    cite: (id) => {
      if (!local.includes(id)) local.push(id);
      return local.indexOf(id) + 1;
    },
    ids: () => local,
  };
}

export const PLACEHOLDER = /\{([a-z0-9][a-z0-9-]*)\|([^|}]*)\|([a-z0-9]+)\}/g;

export interface TemplatePart {
  kind: "text" | "value" | "cite" | "date" | "quote";
  text: string;
  claimId?: string;
}

export function parseTemplate(template: string, claims: Record<string, Claim>): TemplatePart[] {
  const parts: TemplatePart[] = [];
  let last = 0;
  for (const m of template.matchAll(PLACEHOLDER)) {
    const [whole, id, sel, fmt] = m;
    if (m.index! > last) parts.push({ kind: "text", text: template.slice(last, m.index) });
    const claim = claims[id];
    if (!claim) {
      parts.push({ kind: "text", text: "[missing claim]" });
    } else if (fmt === "cite") {
      parts.push({ kind: "cite", text: "", claimId: id });
    } else if (fmt === "date") {
      parts.push({ kind: "date", text: monthLabel(claim.available_from), claimId: id });
    } else if (fmt === "text") {
      parts.push({ kind: "quote", text: claim.text ?? claim.source.quote, claimId: id });
    } else {
      const { value, ci } = pick(claim, sel);
      parts.push({ kind: "value", text: fmtValue(value, ci, fmt), claimId: id });
    }
    last = m.index! + whole.length;
  }
  if (last < template.length) parts.push({ kind: "text", text: template.slice(last) });
  return parts;
}

export function claimIdsIn(template: string): string[] {
  return [...template.matchAll(PLACEHOLDER)].map((m) => m[1]);
}

export function sourceShort(c: Claim): string {
  const s = c.source;
  if (s.source_id === "pubmed") return s.title?.replace(/\.\s*$/, "") ?? "PubMed";
  return s.title ?? s.source_name;
}
