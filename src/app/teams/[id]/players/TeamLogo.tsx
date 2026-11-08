"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { TeamBadge } from "@/components/kit";
import { createClient } from "@/lib/supabase/client";
import { setTeamLogo } from "@/lib/actions/teams";
import { MAX_IMAGE_INPUT_BYTES, storagePath } from "@/lib/image";
import { CropDialog } from "@/components/CropDialog";

export function TeamLogo({ teamId, teamName, logoUrl, canEdit }: { teamId: string; teamName: string; logoUrl: string | null; canEdit: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<File | null>(null);
  const [, startTransition] = useTransition();

  function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) return setError("Choose an image file.");
    if (file.size > MAX_IMAGE_INPUT_BYTES) return setError("That image is too large. Pick one under 10 MB.");
    setPicked(file);
    if (input.current) input.current.value = "";
  }

  async function upload(blob: Blob) {
    setPicked(null);
    setError(null);
    setBusy(true);
    try {
      const path = `${teamId}/logo-${Date.now()}.webp`;
      const supabase = createClient();
      const { error: upErr } = await supabase.storage.from("team-logos").upload(path, blob, {
        contentType: "image/webp",
        cacheControl: "31536000",
        upsert: false,
      });
      if (upErr) throw upErr;
      const { data } = supabase.storage.from("team-logos").getPublicUrl(path);
      const res = await setTeamLogo(teamId, data.publicUrl);
      if (res.error) throw new Error(res.error);
      // Tidy up the previous file; failure here doesn't matter to the user.
      const old = storagePath(logoUrl, "team-logos");
      if (old) void supabase.storage.from("team-logos").remove([old]);
      startTransition(() => router.refresh());
    } catch {
      setError("The logo couldn't be uploaded. Try another image.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function onRemove() {
    setBusy(true);
    const res = await setTeamLogo(teamId, null);
    setBusy(false);
    if (res.error) return setError(res.error);
    const old = storagePath(logoUrl, "team-logos");
    if (old) void createClient().storage.from("team-logos").remove([old]);
    startTransition(() => router.refresh());
  }

  return (
    <>
    {picked && (
      <CropDialog file={picked} title="Crop team logo" outputSize={320}
        onCancel={() => setPicked(null)} onDone={(blob) => void upload(blob)} />
    )}
    <div className="mt-2 flex flex-col items-center gap-3 text-center">
      <div className={`rounded-full p-1 shadow-[0_10px_30px_-14px_rgb(15_61_40/0.6)] ${busy ? "animate-pulse" : ""}`}>
        <TeamBadge name={teamName} logoUrl={logoUrl} size={96} />
      </div>
      {canEdit && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-center gap-3">
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="peer sr-only" id="team-logo"
              onChange={(e) => onFile(e.target.files?.[0])} disabled={busy} />
            <label htmlFor="team-logo"
              className="inline-flex cursor-pointer items-center rounded-full bg-turf-deep px-4 py-2 text-sm font-bold text-white active:scale-95 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-turf-bright">
              {busy ? "Uploading…" : logoUrl ? "Change logo" : "Add team logo"}
            </label>
            {logoUrl && !busy && (
              <button type="button" onClick={onRemove} className="text-sm font-semibold capitalize text-muted hover:text-owe">Remove</button>
            )}
          </div>
          <p className="text-xs text-muted">Square images look best. Everyone can see the logo.</p>
          {error && <p className="text-xs text-owe" role="alert">{error}</p>}
        </div>
      )}
    </div>
    </>
  );
}
