import Link from "next/link";
import { inline, type LegalDoc } from "@shared/legal";
import { Brand } from "@/components/Brand";
import { ui } from "@/components/ui";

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

/** The Privacy notice / Terms page body (the app shows the same text: mobile/src/app/legal/). */
export function LegalText({ doc, also }: { doc: LegalDoc; also?: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <Brand />
      <div className="space-y-1">
        <h1 className={ui.h1}>{doc.title}</h1>
        <p className={ui.hint}>{doc.intro} Last updated {doc.updated}.{also}</p>
      </div>
      {doc.sections.map((s) => (
        <section key={s.title} className="space-y-2 text-[15px] leading-relaxed">
          <h2 className="text-lg font-semibold">{s.title}</h2>
          {s.blocks.map((b, i) => "p" in b ? <p key={i}><Line text={b.p} /></p> : (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {b.ul.map((t, j) => <li key={j}><Line text={t} /></li>)}
            </ul>
          ))}
        </section>
      ))}
    </div>
  );
}
