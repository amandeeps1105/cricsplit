import Link from "next/link";
import { inline, type LegalDoc } from "@shared/legal";
import { Steady } from "@/components/Steady";
import { titleCase } from "@/lib/title-case";
import { SiteContents } from "./SiteContents";
import { Strip } from "./SiteShell";

export function Line({ text }: { text: string }) {
  return (
    <>
      {inline(text).map((x, i) => x.bold ? <strong key={i}>{x.text}</strong>
        : x.href?.startsWith("/") ? <Link key={i} href={x.href}>{titleCase(x.text)}</Link>
          : x.href ? <a key={i} href={x.href}>{titleCase(x.text)}</a> : x.text)}
    </>
  );
}

const anchor = (title: string) => title.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Terms and Privacy on the website: one document, with its contents beside it. The words are shared/legal.ts, as in the app. */
export function SiteLegal({ doc, look, also }: { doc: LegalDoc; look: "a" | "b"; also?: React.ReactNode }) {
  const sections = doc.sections.map((s) => ({ ...s, id: anchor(s.title), title: titleCase(s.title) }));
  return (
    <>
      <Strip look={look} title={doc.title.replace(/\b[a-z]{4,}/g, (w) => w[0].toUpperCase() + w.slice(1))} />
      <main className="wrap terms">
        <SiteContents items={sections.map(({ id, title }) => ({ id, title }))} />
        <div className="doc"><Steady>
          <p className="intro">{doc.intro}<span className="updated">Last updated {doc.updated}{also}</span></p>
          {sections.map((s) => (
            <section key={s.id} id={s.id}>
              <h2>{s.title}</h2>
              <div className="t"><Steady>
                {s.blocks.map((b, i) => "p" in b ? <p key={i}><Line text={b.p} /></p>
                  : <ul key={i}><Steady>{b.ul.map((t, j) => <li key={j}><Line text={t} /></li>)}</Steady></ul>)}
              </Steady></div>
            </section>
          ))}
        </Steady></div>
      </main>
    </>
  );
}
