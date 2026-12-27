"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/kit";
import { PlusIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";
import { MAX_IMAGE_INPUT_BYTES, photoEnding, storagePath } from "@/lib/image";
import { CropDialog } from "@/components/CropDialog";
import { setMyAvatar } from "./actions";

/** Your photo with a + button. Uploads into your own folder only (database rule). */
export function ProfilePhoto({ playerId, name, avatarUrl }: { playerId: string; name: string; avatarUrl: string | null }) {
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
    if (file.size > MAX_IMAGE_INPUT_BYTES) return setError("That photo is too large. Pick one under 10 MB.");
    setPicked(file);
    if (input.current) input.current.value = "";
  }

  async function upload(blob: Blob) {
    setPicked(null);
    setError(null);
    setBusy(true);
    try {
      const path = `${playerId}/photo-${Date.now()}.${photoEnding(blob)}`;
      const supabase = createClient();
      const { error: upErr } = await supabase.storage.from("avatars").upload(path, blob, {
        contentType: blob.type,
        cacheControl: "31536000",
        upsert: false,
      });
      if (upErr) throw upErr;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      const res = await setMyAvatar(data.publicUrl);
      if (res.error) throw new Error(res.error);
      const old = storagePath(avatarUrl, "avatars");
      if (old) void supabase.storage.from("avatars").remove([old]);
      startTransition(() => router.refresh());
    } catch {
      setError("The photo couldn't be uploaded. Try another one.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function onRemove() {
    setBusy(true);
    const res = await setMyAvatar(null);
    setBusy(false);
    if (res.error) return setError(res.error);
    const old = storagePath(avatarUrl, "avatars");
    if (old) void createClient().storage.from("avatars").remove([old]);
    startTransition(() => router.refresh());
  }

  return (
    <>
    {picked && (
      <CropDialog file={picked} title="Crop your photo" outputSize={400}
        onCancel={() => setPicked(null)} onDone={(blob) => void upload(blob)} />
    )}
    <div className="mt-[3px] flex shrink-0 flex-col items-center gap-1">
      <div className={`relative ${busy ? "animate-pulse" : ""}`}>
        <Avatar name={name} src={avatarUrl} size={79} />
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="peer sr-only" id="profile-photo"
          onChange={(e) => onFile(e.target.files?.[0])} disabled={busy} />
        <label htmlFor="profile-photo" aria-label={avatarUrl ? "Change photo" : "Add photo"}
          className="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 cursor-pointer place-items-center rounded-full bg-cta text-cta-ink shadow after:absolute after:-inset-2 active:scale-95 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-turf-bright">
          <PlusIcon size={14} strokeWidth={2.4} />
        </label>
      </div>
      {avatarUrl && !busy && (
        <button type="button" onClick={onRemove} className="text-xs font-semibold capitalize text-ink/85 underline underline-offset-2 hover:text-owe">Remove</button>
      )}
      {error && <p className="max-w-[9rem] rounded-xl bg-ball-soft px-2 py-1 text-center text-xs text-owe" role="alert">{error}</p>}
    </div>
    </>
  );
}
