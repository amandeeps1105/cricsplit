import Link from "next/link";
import { inline, type LegalDoc } from "@shared/legal";
import { PlainPage } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { Steady } from "./Steady";

/** A sentence from shared/legal.ts with its **bold** and [links]. */
function Line({ text }: { text: string }) {
  return (
    <>
      {inline(text).map((x, i) =>
        x.bold ? <strong key={i}>{x.text}</strong>
          : x.href?.startsWith("/") ? <Link key={i} href={x.href} className={`${ui.link} normal-case`}>{x.text}</Link>
            : x.href ? <a key={i} href={x.href} className={`${ui.link} normal-case`}>{x.text}</a>
              : x.text)}
    </>
  );
}

/** The Privacy notice / Terms page (the app shows the same text: mobile/src/app/legal/). One card per section. */
export function LegalText({ doc, also }: { doc: LegalDoc; also?: React.ReactNode }) {
  return (
    <PlainPage backTo="/" line={`Last updated ${doc.updated}`} title={doc.title.replace(/\b[a-z]{4,}/g, (w) => w[0].toUpperCase() + w.slice(1))}>
      <p className="mb-4 px-1.5 text-[15px] leading-relaxed text-muted">{doc.intro}{also}</p>
      <div className="space-y-3"><Steady>
        {doc.sections.map((s) => (
          <section key={s.title} className={`${ui.card} space-y-2.5 p-[1.125rem] text-[15px] leading-relaxed`}><Steady>
            <h2 className="text-lg font-[550] leading-snug tracking-[-0.02em]">{s.title}</h2>
            {s.blocks.map((b, i) => "p" in b ? <p key={i}><Line text={b.p} /></p> : (
              <ul key={i} className="list-disc space-y-1.5 pl-5"><Steady>
                {b.ul.map((t, j) => <li key={j}><Line text={t} /></li>)}
              </Steady></ul>
            ))}
          </Steady></section>
        ))}
      </Steady></div>
    </PlainPage>
  );
}
