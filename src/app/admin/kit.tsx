import Link from "next/link";

/** Shared pieces for the admin screens. */

/** Builds a link to the same admin page with some filters changed (empty value removes it). */
export function withParams(path: string, current: Record<string, string | undefined>, change: Record<string, string | undefined>) {
  const next = { ...current, ...change };
  const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
  return `${path}${qs.size ? `?${qs}` : ""}`;
}

export function StatCard({ label, value, sub, tone = "default", href }: {
  label: string; value: string; sub?: React.ReactNode; tone?: "default" | "owe" | "gold"; href?: string;
}) {
  const body = (
    <>
      <p className="label-mono text-[10px] text-muted">{label}</p>
      <p className={`amount-hero mt-2 truncate text-[2rem] ${tone === "owe" ? "text-owe" : tone === "gold" ? "text-gold-ink" : ""}`}>
        {value}
      </p>
      {sub && <p className="mt-1.5 text-xs text-muted">{sub}</p>}
    </>
  );
  const cls = "block rounded-3xl border border-line bg-card px-4 py-4 shadow-[0_10px_24px_-20px_rgb(16_24_40/0.35)]";
  return href ? <Link href={href} className={`${cls} transition hover:bg-wash`}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** A row of filter pills; the selected one is filled. */
export function FilterPills({ label, options, active, hrefFor }: {
  label: string;
  options: { value: string; label: string; count?: number }[];
  active: string;
  hrefFor: (value: string) => string;
}) {
  return (
    <div role="group" aria-label={label} className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <div className="flex w-max gap-1.5">
        {options.map((o) => {
          const on = o.value === active;
          return (
            <Link key={o.value} href={hrefFor(o.value)} aria-current={on ? "true" : undefined}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold capitalize transition ${
                on ? "border-cta bg-cta text-cta-ink" : "border-line bg-card text-ink hover:bg-wash"
              }`}>
              {o.label}
              {o.count !== undefined && <span className={`numerals ml-1.5 ${on ? "opacity-75" : "text-muted"}`}>{o.count}</span>}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/** Search box that keeps the other filters. */
export function SearchBox({ action, name = "q", value, placeholder, keep }: {
  action: string; name?: string; value?: string; placeholder: string; keep: Record<string, string | undefined>;
}) {
  return (
    <form action={action} className="flex gap-2" role="search">
      {Object.entries(keep).filter(([k, v]) => v && k !== name && k !== "page").map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input name={name} defaultValue={value} placeholder={placeholder} aria-label={placeholder} type="search"
        className="w-full rounded-2xl border border-line bg-card px-3.5 py-2.5 text-base outline-none transition placeholder:text-muted/60 focus:border-outfield focus:ring-4 focus:ring-turf" />
      <button className="shrink-0 rounded-full bg-cta px-5 text-sm font-semibold capitalize text-cta-ink transition hover:opacity-90">Search</button>
    </form>
  );
}

/** "Showing 1–30 of 120" with previous / next links. */
export function Pager({ total, page, perPage, hrefFor }: { total: number; page: number; perPage: number; hrefFor: (page: number) => string }) {
  if (total <= perPage && page === 1) return total ? <p className="mt-3 text-center text-xs text-muted">{total} in total</p> : null;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3 text-sm">
      {page > 1 ? <Link href={hrefFor(page - 1)} className="inline-flex min-h-10 items-center rounded-full border border-line bg-card px-4 py-1.5 font-semibold capitalize hover:bg-turf">Previous</Link> : <span />}
      <span className="numerals text-muted">{from}–{to} of {total}</span>
      {to < total ? <Link href={hrefFor(page + 1)} className="inline-flex min-h-10 items-center rounded-full border border-line bg-card px-4 py-1.5 font-semibold capitalize hover:bg-turf">Next</Link> : <span />}
    </nav>
  );
}

/** "3 days ago", "just now"… for last-active and activity times. */
export function ago(iso: string | null) {
  if (!iso) return "Never";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return "Just now";
  const m = s / 60;
  if (m < 60) return `${Math.round(m)} min ago`;
  const h = m / 60;
  if (h < 24) return `${Math.round(h)} h ago`;
  const d = h / 24;
  if (d < 30) return `${Math.round(d)} day${Math.round(d) === 1 ? "" : "s"} ago`;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

export const PER_PAGE = 30;
export const pageOf = (p?: string) => Math.max(1, Number.parseInt(p ?? "1", 10) || 1);
