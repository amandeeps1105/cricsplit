# App fonts

Loaded by `src/app/fonts.ts` with `next/font/local` (preloaded, served from the app itself).

| File | What | From |
|---|---|---|
| `urbanist-latin-wght.woff2` | Urbanist, variable weight 100–900, Latin only (27 KB) | `@fontsource-variable/urbanist@5.3.0` |
| `ibm-plex-mono-latin-500.woff2` | IBM Plex Mono Medium, Latin only (15 KB): small labels, dates, UTRs | `@fontsource/ibm-plex-mono@5.3.0` |
| `rupee.woff2` | Only the ₹ sign, cut from Plus Jakarta Sans (1 KB). Urbanist has no ₹. | `pyftsubset plus-jakarta-sans-latin-ext-wght-normal.woff2 --unicodes=U+20B9 --flavor=woff2` |

All three are under the SIL Open Font License (the `OFL-*.txt` files).
The match PDFs still use Plus Jakarta Sans from `@fontsource/plus-jakarta-sans`.
