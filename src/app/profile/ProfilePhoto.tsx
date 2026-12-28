"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/kit";
import { PlusIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";
import { MAX_IMAGE_INPUT_BYTES, photoEnding, storagePath } from "@/lib/image";
import { CropDialog } from "@/components/CropDialog";
import { Pending } from "@/components/forms";
import { PhotoView } from "@/components/PhotoView";
import { toast } from "@/components/Toaster";
import { setMyAvatar } from "./actions";

/** Your photo with a + button. Uploads into your own folder only (database rule). */
export function ProfilePhoto({ playerId, name, avatarUrl }: { playerId: string; name: string; avatarUrl: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState(false);
  const [picked, setPicked] = useState<File | null>(null);
  const [, startTransition] = useTransition();

  const closeCrop = useCallback(() => setPicked(null), []);

  function onFile(file: File | undefined) {
    if (!file) return;
    setViewing(false);
    setError(null);
    if (!file.type.startsWith("image/")) return setError("Choose an image file.");
    if (file.size > MAX_IMAGE_INPUT_BYTES) return setError("That photo is too large. Pick one under 10 MB.");
    setPicked(file);
    if (input.current) input.current.value = "";
  }

  /** Uploads and saves it. Throws when that didn't work: the crop window says so and offers Try Again. */
  async function upload(blob: Blob) {
    const path = `${playerId}/photo-${Date.now()}.${photoEnding(blob)}`;
    const folder = createClient().storage.from("avatars");
    const { error: upErr } = await folder.upload(path, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
    if (upErr) throw upErr;
    const res = await setMyAvatar(folder.getPublicUrl(path).data.publicUrl).catch(() => ({ error: "offline" }));
    if (res.error) {
      void folder.remove([path]);
      throw new Error(res.error);
    }
    // Tidy up the previous file; failure here doesn't matter.
    const old = storagePath(avatarUrl, "avatars");
    if (old) void folder.remove([old]);
    startTransition(() => router.refresh());
  }

  async function onRemove() {
    setBusy(true);
    const res = await setMyAvatar(null);
    setBusy(false);
    setViewing(false);
    if (res.error) return setError(res.error);
    toast("Photo removed.");
    const old = storagePath(avatarUrl, "avatars");
    if (old) void createClient().storage.from("avatars").remove([old]);
    startTransition(() => router.refresh());
  }

  return (
    <>
    {picked && (
      <CropDialog file={picked} title="Crop your photo" outputSize={400}
        what="photo" onCancel={closeCrop} onSave={upload} />
    )}
    {viewing && avatarUrl && (
      <PhotoView src={avatarUrl} name={name} onClose={() => setViewing(false)}>
        <button type="button" onClick={() => void onRemove()} disabled={busy} className="min-h-[3.25rem] rounded-full bg-white/15 font-semibold">{busy ? <Pending>Removing</Pending> : "Remove"}</button>
        {/* The phone's own menu (Photo Library, Take Photo) opens beside this button, over the photo; both stay until one is picked. */}
        <span className="relative grid min-h-[3.25rem] place-items-center rounded-full bg-white font-semibold text-[#0b0f14] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-white">
          <span aria-hidden>Change Photo</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Change Photo" disabled={busy}
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; onFile(file); }}
            className="absolute inset-0 h-full w-full cursor-pointer rounded-full text-[0] opacity-0 file:h-full file:w-full file:cursor-pointer" />
        </span>
      </PhotoView>
    )}
    <div className="mt-[3px] flex shrink-0 flex-col items-center gap-1">
      <div className={`relative ${busy ? "animate-pulse" : ""}`}>
        {/* Tap it: the photo opens large. Without one, it picks a photo, like the +. */}
        {avatarUrl
          ? <button type="button" onClick={() => setViewing(true)} aria-label="View your photo" aria-haspopup="dialog" className="block rounded-full"><Avatar name={name} src={avatarUrl} size={79} /></button>
          : <span className="block cursor-pointer" onClick={() => input.current?.click()}><Avatar name={name} src={null} size={79} /></span>}
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="peer sr-only" id="profile-photo"
          onChange={(e) => onFile(e.target.files?.[0])} disabled={busy} />
        <label htmlFor="profile-photo" aria-label={avatarUrl ? "Change photo" : "Add photo"}
          className="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 cursor-pointer place-items-center rounded-full bg-cta text-cta-ink shadow after:absolute after:-inset-2 active:scale-95 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-turf-bright">
          <PlusIcon size={14} strokeWidth={2.4} />
        </label>
      </div>
      {error && <p className="max-w-[9rem] rounded-xl bg-ball-soft px-2 py-1 text-center text-xs text-owe" role="alert">{error}</p>}
    </div>
    </>
  );
}
