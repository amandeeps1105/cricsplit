# App fonts

Loaded by `src/app/fonts.ts` with `next/font/local` (preloaded, served from the app itself).

| File | What | From |
|---|---|---|
| `urbanist-latin-wght.woff2` | Urbanist, variable weight 100–900, Latin only (27 KB) | `@fontsource-variable/urbanist@5.3.0` |
| `rupee.woff2` | Only the ₹ sign, cut from Plus Jakarta Sans (1 KB). Urbanist has no ₹. | `pyftsubset plus-jakarta-sans-latin-ext-wght-normal.woff2 --unicodes=U+20B9 --flavor=woff2` |
| `saira-condensed-semibold.woff2` | Saira Condensed 600, Latin only (18 KB): the money on the public front page, like a scoreboard. Loaded only there (`src/components/front/font.ts`) | `@fontsource/saira-condensed@5.3.1` |

All are under the SIL Open Font License (the `OFL-*.txt` files).
The match PDFs use the same Urbanist and ₹ as TTF files: `src/lib/statement-font-files/` (from `@expo-google-fonts/urbanist`).
