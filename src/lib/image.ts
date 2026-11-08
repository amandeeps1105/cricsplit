"use client";

/** Photos straight off a phone can be big; we shrink them before upload. */
export const MAX_IMAGE_INPUT_BYTES = 10 * 1024 * 1024;

/** "https://…/storage/v1/object/public/avatars/<id>/photo.webp" -> "<id>/photo.webp" */
export function storagePath(url: string | null, bucket: string) {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length).split("?")[0]);
}
