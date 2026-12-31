import type { MetadataRoute } from "next";
import { APP } from "@/config/app";

/** The pages anyone can read, for search engines (Beta tells them to stay away in robots.ts). */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/help", "/privacy", "/terms"].map((path) => ({ url: `${APP.url}${path || "/"}` }));
}
