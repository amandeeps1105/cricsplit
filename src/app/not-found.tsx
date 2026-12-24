import Link from "next/link";
import { PhotoPage } from "@/components/PhotoPage";
import { ui } from "@/components/ui";

/** A link that leads nowhere (an old match, a mistyped address). */
export default function NotFound() {
  return (
    <PhotoPage photo="stumps" label="Error 404" title="This Page Isn't Here">
      <p className="mb-5 mt-1 text-balance px-3.5 text-center text-base leading-relaxed text-muted">
        The link may be old, or the match or team was removed. Your dues and payments are safe.
      </p>
      <Link href="/dashboard" className={ui.button}>Go to Home</Link>
    </PhotoPage>
  );
}
