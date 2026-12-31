import type { Metadata } from "next";
import { PageNote, PlainPage } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";
import { Steady } from "@/components/Steady";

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
  { name: "Lenis", what: "smooth scrolling on the front page", licence: "MIT", href: "https://github.com/darkroomengineering/lenis/blob/main/LICENSE" },
  { name: "Urbanist", what: "the main typeface", licence: "SIL Open Font License 1.1", href: "https://github.com/coreyhu/Urbanist/blob/main/OFL.txt" },
  { name: "Saira Condensed", what: "the scoreboard figures on the front page", licence: "SIL Open Font License 1.1", href: "https://github.com/Omnibus-Type/Saira/blob/master/OFL.txt" },
  { name: "Plus Jakarta Sans", what: "the typeface on match PDFs", licence: "SIL Open Font License 1.1", href: "https://github.com/tokotype/PlusJakartaSans/blob/master/OFL.txt" },
];

export default function LicencesPage() {
  return (
    <PlainPage backTo="/" line="Thank you to everyone who makes them" title="Open-Source Licences">
      <p className="mb-4 px-1.5 text-[15px] leading-relaxed text-muted">{APP.name} is built with free, open-source software and typefaces.</p>
      <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`}><Steady>
        {PARTS.map((p) => (
          <li key={p.name} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="font-semibold">{p.name}</p>
              <p className="text-sm text-muted">For {p.what}</p>
            </div>
            <a href={p.href} target="_blank" rel="noopener noreferrer" aria-label={`${p.name}: ${p.licence}`}
              className={`${ui.link} inline-flex min-h-11 max-w-[45%] items-center text-right text-sm !normal-case`}>{p.licence}</a>
          </li>
        ))}
      </Steady></ul>
      <PageNote>
        These in turn use smaller packages under the MIT, ISC, BSD, Apache 2.0, MPL 2.0, 0BSD and Blue Oak licences.
        Each licence lets anyone use the software, provided its copyright notice is kept. The {APP.name} name, logo and
        app itself are not open source.
      </PageNote>
    </PlainPage>
  );
}
