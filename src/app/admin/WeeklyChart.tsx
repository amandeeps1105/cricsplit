import { formatRupees } from "@/lib/money/split";

export type WeekRow = { week: string; collected_paise: number; dues_paise: number };

const W = 320, H = 120, PAD_T = 26, PAD_B = 4;
const short = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));

/** A smooth line through the points (Catmull-Rom turned into cubic curves), drawn to scale. */
function smooth(pts: [number, number][]) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    // Keep the curve inside the chart (no dips below zero between two flat weeks).
    const clamp = (y: number) => Math.min(H - PAD_B, Math.max(PAD_T, y));
    d += ` C${c1[0].toFixed(1)} ${clamp(c1[1]).toFixed(1)} ${c2[0].toFixed(1)} ${clamp(c2[1]).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

/**
 * Money collected each week (solid line, with an area under it) against new dues (dashed),
 * on the dark card. The latest week is marked with its amount. Both lines share one scale.
 */
export function WeeklyChart({ rows }: { rows: WeekRow[] }) {
  if (rows.length < 2) return null;
  const max = Math.max(1, ...rows.map((r) => Math.max(r.collected_paise, r.dues_paise)));
  const x = (i: number) => (i / (rows.length - 1)) * W;
  const y = (v: number) => H - PAD_B - (v / max) * (H - PAD_T - PAD_B);
  const col = rows.map((r, i) => [x(i), y(r.collected_paise)] as [number, number]);
  const due = rows.map((r, i) => [x(i), y(r.dues_paise)] as [number, number]);
  const last = col[col.length - 1];
  const lastRow = rows[rows.length - 1];
  const tipLeft = Math.min(84, Math.max(16, (last[0] / W) * 100));
  return (
    <figure className="mt-4">
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-[120px] w-full overflow-visible" preserveAspectRatio="none"
          role="img" aria-label={`Collected each week for the last ${rows.length} weeks; this week ${formatRupees(lastRow.collected_paise)}`}>
          <defs>
            <linearGradient id="wk-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".22" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`M0 ${y(max / 2)}H${W}M0 ${y(max)}H${W}`} stroke="rgb(255 255 255 / 0.08)" strokeWidth="1" vectorEffect="non-scaling-stroke" fill="none" />
          <path d={`${smooth(col)} L${W} ${H} L0 ${H}Z`} fill="url(#wk-area)" />
          <path d={smooth(due)} stroke="rgb(255 255 255 / 0.4)" strokeWidth="1.4" strokeDasharray="3 4" fill="none" vectorEffect="non-scaling-stroke" />
          <path d={smooth(col)} stroke="#fff" strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        <span aria-hidden className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_6px_rgb(255_255_255/0.18)]"
          style={{ left: `${(last[0] / W) * 100}%`, top: `${(last[1] / H) * 100}%` }} />
        <span className="absolute -top-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-xs font-bold text-[#0b0f14]"
          style={{ left: `${tipLeft}%` }}>
          {formatRupees(lastRow.collected_paise)}
        </span>
      </div>
      <div className="label-mono mt-2 flex justify-between text-[10px] text-muted">
        <span>{short(rows[0].week)}</span>
        <span>{short(rows[Math.floor(rows.length / 2)].week)}</span>
        <span className="text-ink">This week</span>
      </div>
      <figcaption className="mt-2.5 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-0.5 w-4 rounded bg-white" /> Collected</span>
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-0 w-4 border-t border-dashed border-white/50" /> New dues</span>
      </figcaption>
    </figure>
  );
}
