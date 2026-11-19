import type { Metadata } from "next";
import { Brand } from "@/components/Brand";
import { TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";

export const metadata: Metadata = { title: "Open-source licences" };

/** What the app is built with and ships to phones, with each licence. Update when a package is added. */
const PARTS: { name: string; what: string; licence: string; href: string }[] = [
  { name: "Next.js", what: "the app framework", licence: "MIT", href: "https://github.com/vercel/next.js/blob/canary/license.md" },
  { name: "React and React DOM", what: "the screens", licence: "MIT", href: "https://github.com/facebook/react/blob/main/LICENSE" },
  { name: "Supabase JS and Supabase SSR", what: "talking to the database and logins", licence: "MIT", href: "https://github.com/supabase/supabase-js/blob/master/LICENSE" },
  { name: "Sentry for Next.js", what: "error reports", licence: "MIT", href: "https://github.com/getsentry/sentry-javascript/blob/develop/LICENSE.md" },
  { name: "react-easy-crop", what: "cropping photos and logos", licence: "MIT", href: "https://github.com/ValentinH/react-easy-crop/blob/main/LICENSE" },
  { name: "pdf-lib and @pdf-lib/fontkit", what: "match PDFs", licence: "MIT", href: "https://github.com/Hopding/pdf-lib/blob/master/LICENSE.md" },
  { name: "node-qrcode", what: "QR codes on match PDFs", licence: "MIT", href: "https://github.com/soldair/node-qrcode/blob/master/license" },
  { name: "Urbanist", what: "the main typeface", licence: "SIL Open Font License 1.1", href: "https://github.com/coreyhu/Urbanist/blob/main/OFL.txt" },
  { name: "IBM Plex Mono", what: "small labels, dates and UTRs", licence: "SIL Open Font License 1.1", href: "https://github.com/IBM/plex/blob/master/LICENSE.txt" },
  { name: "Plus Jakarta Sans", what: "the typeface on match PDFs", licence: "SIL Open Font License 1.1", href: "https://github.com/tokotype/PlusJakartaSans/blob/master/OFL.txt" },
];

export default function LicencesPage() {
  return (
    <>
    <TopBar backTo="/" title="Open-source licences" />
    <main className={ui.page}>
      <div className="space-y-6">
        <Brand />
        <div className="space-y-1">
          <h1 className={ui.h1}>Open-source licences</h1>
          <p className={ui.hint}>
            {APP.name} is built with free, open-source software and typefaces. Thank you to everyone who makes them.
          </p>
        </div>
        <ul className={`${ui.card} divide-y divide-line`}>
          {PARTS.map((p) => (
            <li key={p.name} className="px-4 py-3">
              <p className="font-semibold">{p.name}</p>
              <p className="text-sm text-muted">
                For {p.what}.{" "}
                <a href={p.href} target="_blank" rel="noopener noreferrer" className={`${ui.link} normal-case`}>{p.licence}</a>
              </p>
            </li>
          ))}
        </ul>
        <p className="text-sm leading-relaxed text-muted">
          These in turn use smaller packages under the MIT, ISC, BSD, Apache 2.0, MPL 2.0, 0BSD and Blue Oak licences.
          Each licence lets anyone use the software, provided its copyright notice is kept. The {APP.name} name, logo and
          app itself are not open source.
        </p>
      </div>
    </main>
    </>
  );
}
