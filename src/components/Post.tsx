import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { cx } from "./ui";

export function Avatar({ label, tone = "brand" }: { label: string; tone?: "brand" | "sky" | "violet" | "amber" | "rose" | "slate" | "emerald" }) {
  const t = { brand: "bg-brand-600", sky: "bg-sky-600", violet: "bg-violet-600", amber: "bg-amber-500", rose: "bg-rose-500", slate: "bg-slate-500", emerald: "bg-emerald-600" }[tone];
  return <span className={cx("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white", t)}>{label}</span>;
}

// tools sit at the right end of the tag row, which keeps compact cards one row shorter than a separate action bar.
export function PostCard({ avatar, meta, title, href, external, flairs, children, actions, aside, dim, tools }: { avatar: ReactNode; meta: ReactNode; title: ReactNode; href?: string; external?: boolean; flairs?: ReactNode; children?: ReactNode; actions?: ReactNode; aside?: ReactNode; dim?: boolean; tools?: ReactNode }) {
  const t = href ? (
    external ? (
      <a href={href} target="_blank" rel="noreferrer" className="hover:underline">
        {title}
        <ExternalLink className="ml-1 inline h-3.5 w-3.5 text-slate-400" />
      </a>
    ) : (
      <Link to={href} className="hover:underline">
        {title}
      </Link>
    )
  ) : (
    title
  );
  return (
    <article className={cx("border-b border-line py-1 dark:border-slate-800", dim && "opacity-80")}>
      <div className="rounded-xl px-3 py-2.5 transition hover:bg-soft dark:hover:bg-slate-900">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          {avatar}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5">{meta}</div>
          {aside}
        </div>
        <h3 className="mt-1.5 text-lg font-semibold leading-snug text-slate-900 dark:text-white">{t}</h3>
        {(flairs || tools) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {flairs}
            {tools && <div className="ml-auto flex items-center gap-0.5 text-slate-500">{tools}</div>}
          </div>
        )}
        {children && <div className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{children}</div>}
        {actions && <div className="mt-2.5 flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </article>
  );
}

export const Dot = () => <span aria-hidden>•</span>;
