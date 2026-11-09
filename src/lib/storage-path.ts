/** "https://…/storage/v1/object/public/avatars/<id>/photo.webp" -> "<id>/photo.webp" */
export function storagePath(url: string | null, bucket: string) {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length).split("?")[0]);
}
