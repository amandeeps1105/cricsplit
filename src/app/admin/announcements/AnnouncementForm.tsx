"use client";

import { useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { AnnouncementBox } from "@/components/Announcement";
import { SubmitButton } from "@/components/forms";
import { GlassTabs } from "@/components/GlassTabs";
import { CloseIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { adminPostAnnouncement } from "@/lib/actions/admin";
import type { ActionResult } from "@/lib/actions/result";
import { LIMITS } from "@shared/text-rules";

const PLACES = [
  { id: "both", label: "Both", hint: "The landing page and players' Home.", preview: "Preview" },
  { id: "landing", label: "Landing Page", hint: "People who aren't logged in.", preview: "Preview on the landing page" },
  { id: "home", label: "Players' Home", hint: "Logged-in players only.", preview: "Preview on Home" },
];

/** Write an announcement, with a live preview above it (owner, 24 Dec 2026): the same gold box players get. */
export function AnnouncementForm({ today }: { today: string }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [place, setPlace] = useState("both");
  const [until, setUntil] = useState("");
  const at = PLACES.find((p) => p.id === place) ?? PLACES[0];

  async function post(prev: ActionResult, form: FormData) {
    const result = await adminPostAnnouncement(prev, form);
    if (result.ok) { setTitle(""); setBody(""); setPlace("both"); setUntil(""); }
    return result;
  }

  return (
    <ActionForm action={post} className="space-y-5" success="Posted. It shows straight away." keep>
      <section aria-label="Preview" data-testid="announcement-preview">
        <p className="mb-2 px-1.5 text-sm text-muted">{at.preview}</p>
        <AnnouncementBox title={title.trim() || "Your title"} body={body.trim() || "Your message"}>
          <span aria-hidden className="absolute right-2 top-2 grid h-10 w-10 place-items-center"><CloseIcon size={17} /></span>
        </AnnouncementBox>
      </section>
      <div>
        <label htmlFor="ann-title" className={ui.label}>Title</label>
        <input id="ann-title" name="title" required minLength={3} maxLength={LIMITS.announcementTitle} className={ui.input}
          placeholder="Ground change on Sunday" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div>
        <label htmlFor="ann-body" className={ui.label}>Message</label>
        <textarea id="ann-body" name="body" required minLength={3} maxLength={LIMITS.announcementBody} rows={4} className={ui.input}
          placeholder="Plain text, no links" value={body} onChange={(e) => setBody(e.target.value)} />
        <p className="mt-1.5 px-1 text-sm text-muted">It replaces the one showing now. Players can close it with ✕; a new announcement shows again.</p>
      </div>
      <div>
        <p className={ui.label}>Where It Shows</p>
        <input type="hidden" name="place" value={place} />
        <GlassTabs kind="radio" label="Where it shows" options={PLACES} value={place} onPick={setPlace} />
        <p className="mt-1.5 px-1 text-sm text-muted">{at.hint}</p>
      </div>
      <div>
        <label htmlFor="ann-until" className={ui.label}>Show Until <span className="font-normal normal-case text-muted">(optional)</span></label>
        <input id="ann-until" name="until" type="date" min={today} className={ui.input} value={until} onChange={(e) => setUntil(e.target.value)} />
        <p className="mt-1.5 px-1 text-sm text-muted">To the end of that day.</p>
      </div>
      <SubmitButton pending="Posting…">Post announcement</SubmitButton>
    </ActionForm>
  );
}
