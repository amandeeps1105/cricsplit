"use client";

import { useState } from "react";
import { SearchIcon } from "@/components/icons";

/** Search over the team cards, by name and, for teams sharing a name, the captain (`also`) (shown once someone is in more than 5 teams). */
export function TeamFilter({ items }: { items: { id: string; name: string; also?: string; card: React.ReactNode }[] }) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const shown = query ? items.filter((t) => `${t.name} ${t.also ?? ""}`.toLowerCase().includes(query)) : items;
  return (
    <div>
      <label className="relative mb-3 block">
        <span className="sr-only">Search teams</span>
        <SearchIcon size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search teams"
          className="w-full rounded-full border border-line bg-card py-3 pl-11 pr-4 text-base outline-none transition placeholder:text-muted/70 focus:border-ink focus:ring-4 focus:ring-ink/10" />
      </label>
      {shown.length === 0 ? (
        <p className="px-1 py-6 text-center text-sm text-muted">No team called &ldquo;{q.trim()}&rdquo;.</p>
      ) : (
        <ul className="space-y-2.5">{shown.map((t) => <li key={t.id}>{t.card}</li>)}</ul>
      )}
    </div>
  );
}
