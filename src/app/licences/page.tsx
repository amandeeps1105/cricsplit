import type { Metadata } from "next";
import { PageNote, PlainPage } from "@/components/PlainPage";
import { ui } from "@/components/ui";
import { APP } from "@/config/app";
import { Steady } from "@/components/Steady";
import { PARTS } from "./parts";

export const metadata: Metadata = { title: "Open-source licences" };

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
