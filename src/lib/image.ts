"use client";

/** Photos straight off a phone can be big; we shrink them before upload. */
export const MAX_IMAGE_INPUT_BYTES = 10 * 1024 * 1024;

/**
 * Crop to a centred square and shrink to a small WebP in the browser.
 * Re-drawing on a canvas also drops photo metadata such as GPS location.
 */
export async function toSquareWebp(file: File, size = 320): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob) throw new Error("encode failed");
  return blob;
}

/** "https://…/storage/v1/object/public/avatars/<id>/photo.webp" -> "<id>/photo.webp" */
export function storagePath(url: string | null, bucket: string) {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length).split("?")[0]);
}
