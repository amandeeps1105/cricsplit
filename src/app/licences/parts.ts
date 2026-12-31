/** What the app is built with and ships to phones, with each licence. Update when a package is added. */
export const PARTS: { name: string; what: string; licence: string; href: string }[] = [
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
