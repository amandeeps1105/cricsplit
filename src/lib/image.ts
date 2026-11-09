"use client";

export { storagePath } from "./storage-path";

/** Photos straight off a phone can be big; we shrink them before upload. */
export const MAX_IMAGE_INPUT_BYTES = 10 * 1024 * 1024;

