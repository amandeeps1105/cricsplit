"use client";

import { useState } from "react";
import { formatRupees } from "@/lib/money/split";
import { ui } from "@/components/ui";

export type WeekRow = { week: string; collected_paise: number; dues_paise: number };

const W = 318, H = 150, L = 46, B = 18;
const short = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));

/** The top of the scale: 1, 2 or 4 × 10ⁿ rupees, and so on, so the line half way up is a round amount too. */
function roundUp(paise: number) {
  const rupees = Math.max(2, paise / 100);
  const ten = 10 ** Math.floor(Math.log10(rupees));
  return ([1, 1.2, 1.6, 2, 3, 4, 6, 8, 10].find((m) => m * ten >= rupees) ?? 10) * ten * 100;
}

/**
 * Money collected each week against new dues: two lines on one scale. Touch or point at a week for its amounts; the
 * same numbers are in the table underneath.
 */
export function WeeklyChart({ rows }: { rows: WeekRow[] }) {
  const [at, setAt] = useState<number | null>(null);
  if (rows.length < 2) return null;
  const max = roundUp(Math.max(...rows.map((r) => Math.max(r.collected_paise, r.dues_paise))));
  const last = rows.length - 1;
  const x = (i: number) => L + (i * (W - L - 8)) / last;
  const y = (v: number) => H - B - (v / max) * (H - B - 12);
  const line = (key: "collected_paise" | "dues_paise") => rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(r[key]).toFixed(1)}`).join("");
  const name = (i: number) => (i === last ? "This week" : `Week of ${short(rows[i].week)}`);
  const point = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(last, Math.round((((e.clientX - box.left) / box.width) * W - L) / ((W - L - 8) / last)))));
  };
  return (
    <figure className="week-chart">
      <p className="mb-1.5 flex gap-4 text-sm text-muted">
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-[3px] w-4 rounded bg-[var(--line-1)]" />Collected</span>
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-[3px] w-4 rounded bg-[var(--line-2)]" />New Dues</span>
      </p>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full touch-pan-y" role="img"
          aria-label={`Collected and new dues each week, for the last ${rows.length} weeks. This week: ${formatRupees(rows[last].collected_paise)} collected, ${formatRupees(rows[last].dues_paise)} in new dues.`}
          onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)}>
          {[0, max / 2, max].map((v) => (
            <g key={v}>
              <path d={`M${L} ${y(v)}H${W}`} className="stroke-line" strokeWidth="1" />
              {v > 0 && <text x="0" y={y(v) + 4} className="fill-muted text-[11px]">{formatRupees(v)}</text>}
            </g>
          ))}
          <path d={line("dues_paise")} fill="none" stroke="var(--line-2)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          <path d={line("collected_paise")} fill="none" stroke="var(--line-1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {at !== null && <path d={`M${x(at)} 8V${H - B}`} className="stroke-muted" strokeWidth="1" strokeDasharray="3 3" />}
          <circle cx={x(at ?? last)} cy={y(rows[at ?? last].dues_paise)} r="4.5" fill="var(--line-2)" className="stroke-card" strokeWidth="2" />
          <circle cx={x(at ?? last)} cy={y(rows[at ?? last].collected_paise)} r="4.5" fill="var(--line-1)" className="stroke-card" strokeWidth="2" />
          <text x={L} y={H - 3} className="fill-muted text-[11px]">{short(rows[0].week)}</text>
          <text x={W} y={H - 3} textAnchor="end" className="fill-muted text-[11px]">This week</text>
        </svg>
        {at !== null && (
          <div aria-hidden className="pointer-events-none absolute top-0 whitespace-nowrap rounded-xl border border-line bg-card px-3 py-2 text-[13px] leading-snug shadow-[0_12px_30px_-12px_rgb(16_24_40/0.45)]"
            style={{ left: `${(x(at) / W) * 100}%`, transform: at > last / 2 ? "translateX(calc(-100% - 10px))" : "translateX(10px)" }}>
            <b className="block font-semibold">{name(at)}</b>
            <span className="numerals block">Collected {formatRupees(rows[at].collected_paise)}</span>
            <span className="numerals block">New dues {formatRupees(rows[at].dues_paise)}</span>
          </div>
        )}
      </div>
      <details className="mt-1">
        <summary className={`${ui.link} inline-flex min-h-11 cursor-pointer list-none items-center text-[15px] !normal-case !text-muted [&::-webkit-details-marker]:hidden`}>See as a Table</summary>
        <table className="mb-1 w-full text-sm">
          <thead><tr className="text-left text-muted"><th className="py-1 font-medium">Week</th><th className="py-1 text-right font-medium">Collected</th><th className="py-1 text-right font-medium">New dues</th></tr></thead>
          <tbody className="divide-y divide-line border-t border-line">
            {rows.map((r, i) => (
              <tr key={r.week}>
                <td className="py-1.5">{i === last ? "This week" : short(r.week)}</td>
                <td className="numerals py-1.5 text-right">{formatRupees(r.collected_paise)}</td>
                <td className="numerals py-1.5 text-right">{formatRupees(r.dues_paise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
