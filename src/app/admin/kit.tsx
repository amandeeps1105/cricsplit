import Link from "next/link";
import { ChevronIcon, CloseIcon, SearchIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { ShowPicked } from "./ShowPicked";
import { Steady } from "@/components/Steady";

/** Shared pieces for the admin screens. */

/** Builds a link to the same admin page with some filters changed (empty value removes it). */
export function withParams(path: string, current: Record<string, string | undefined>, change: Record<string, string | undefined>) {
  const next = { ...current, ...change };
  const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
  return `${path}${qs.size ? `?${qs}` : ""}`;
}

/** A number that opens its list. */
export function Tile({ label, value, sub, href }: { label: string; value: string; sub?: React.ReactNode; href: string }) {
  return (
    <Link href={href} className={`${ui.card} flex min-h-24 flex-col justify-between gap-2 p-3.5 text-sm leading-tight transition active:scale-[0.98]`}>
      <span className="numerals text-3xl font-light leading-none tracking-[-0.04em]">{value}</span>
      <span>
        <span className="block font-medium">{label}</span>
        {sub && <span className="mt-0.5 block text-[13px] text-muted">{sub}</span>}
      </span>
    </Link>
  );
}

/** A small label over a figure, side by side in a card. */
export function Fig({ label, value, sub, tone, small = false }: {
  label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "owe" | "gold"; small?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className={`numerals break-words font-medium ${small ? "text-[17px]" : "text-[19px]"} ${tone === "owe" ? "text-owe" : tone === "gold" ? "text-gold-ink" : ""}`}>{value}</dd>
      {sub && <dd className="text-[13px] leading-tight text-muted">{sub}</dd>}
    </div>
  );
}

/** A line that opens another screen. */
export function LinkRow({ href, title, hint }: { href: string; title: string; hint: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex min-h-[4.25rem] items-center gap-3 py-3 transition active:opacity-70">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{title}</span>
          <span className="block break-words text-sm text-muted">{hint}</span>
        </span>
        <ChevronIcon size={18} className="shrink-0 text-muted" />
      </Link>
    </li>
  );
}

/** A row of filter pills; the selected one is filled. */
export function FilterPills({ label, options, active, hrefFor }: {
  label: string;
  options: { value: string; label: string }[];
  active: string;
  hrefFor: (value: string) => string;
}) {
  return (
    <div role="group" aria-label={label} className="relative -mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ShowPicked picked={active} />
      <div className="flex w-max gap-2"><Steady>
        {options.map((o) => (
          <Link key={o.value} href={hrefFor(o.value)} aria-current={o.value === active ? "true" : undefined} className="pill text-[15px]">{o.label}</Link>
        ))}
      </Steady></div>
    </div>
  );
}

/** "Only this team ×": tap to see every team again. */
export function OnlyTeam({ name, href }: { name: string; href: string }) {
  return (
    <Link href={href} aria-label={`Show every team, not just ${name}`}
      className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full bg-gold-soft px-4 text-[15px] font-semibold text-gold-ink">
      <span className="truncate">{name}</span>
      <CloseIcon size={15} />
    </Link>
  );
}

/** Search box that keeps the other filters. Search on the phone's keyboard, or the magnifier, starts it. */
export function SearchBox({ action, name = "q", value, placeholder, keep }: {
  action: string; name?: string; value?: string; placeholder: string; keep: Record<string, string | undefined>;
}) {
  return (
    <form action={action} className="relative" role="search"><Steady>
      {Object.entries(keep).filter(([k, v]) => v && k !== name && k !== "page").map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button aria-label="Search" className="absolute left-1 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full text-muted">
        <SearchIcon size={20} />
      </button>
      <input name={name} defaultValue={value} placeholder={placeholder} aria-label={placeholder} type="search" enterKeyHint="search"
        className={`${ui.input} !rounded-full !pl-[3.125rem]`} />
    </Steady></form>
  );
}

/** "Showing 1–30 of 120" with previous / next links. */
export function Pager({ total, page, perPage, hrefFor }: { total: number; page: number; perPage: number; hrefFor: (page: number) => string }) {
  if (total <= perPage && page === 1) return total ? <p className="mt-3 text-center text-sm text-muted">{total} in total</p> : null;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3 text-sm">
      {page > 1 ? <Link href={hrefFor(page - 1)} className={ui.buttonSmall}>Previous</Link> : <span />}
      <span className="numerals text-muted">{from}–{to} of {total}</span>
      {to < total ? <Link href={hrefFor(page + 1)} className={ui.buttonSmall}>Next</Link> : <span />}
    </nav>
  );
}

export { ago, PER_PAGE } from "@shared/admin";
export const pageOf = (p?: string) => Math.max(1, Number.parseInt(p ?? "1", 10) || 1);
