import type { MetadataRoute } from "next";
import { APP, IS_BETA } from "@/config/app";

/** Live: open to search engines except private pages. Beta: closed. */
export default function robots(): MetadataRoute.Robots {
  if (IS_BETA) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: ["/", "/privacy", "/terms", "/licences", "/help"], disallow: ["/admin", "/teams", "/matches", "/profile", "/dashboard", "/payments"] },
    sitemap: `${APP.url}/sitemap.xml`,
    host: APP.url,
  };
}
