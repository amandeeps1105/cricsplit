"use client";

export { storagePath } from "./storage-path";

/** Photos straight off a phone can be big; we shrink them before upload. */
export const MAX_IMAGE_INPUT_BYTES = 10 * 1024 * 1024;


const encode = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));

function seeThrough(canvas: HTMLCanvasElement) {
  const px = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 250) return true;
  return false;
}

/**
 * A cropped photo or logo as a small file. Safari (every iPhone) can't make WebP: asked for one, it quietly gives a PNG, up to 8 times
 * bigger (found on Live, 27 Dec 2026). Then it's a JPG instead, unless parts are see-through (a logo): JPG would paint those black.
 */
export async function photoFile(canvas: HTMLCanvasElement): Promise<Blob> {
  let blob = await encode(canvas, "image/webp", 0.86);
  if (blob && blob.type !== "image/webp" && !seeThrough(canvas)) blob = await encode(canvas, "image/jpeg", 0.86);
  if (!blob) throw new Error("encode failed");
  return blob;
}

/** The ending that matches what the file really is. */
export const photoEnding = (blob: Blob) => (blob.type === "image/webp" ? "webp" : blob.type === "image/jpeg" ? "jpg" : "png");
