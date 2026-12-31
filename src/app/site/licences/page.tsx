import type { Metadata } from "next";
import { PARTS } from "@/app/licences/parts";
import { Strip } from "@/components/site/SiteShell";
import { Steady } from "@/components/Steady";
import { APP } from "@/config/app";

export const metadata: Metadata = { title: "Open-source licences" };

export default function SiteLicencesPage() {
  return (
    <>
      <Strip look="b" title="Open-Source Licences" />
      <main className="wrap"><div className="lic">
        <p className="intro">{APP.name} is built with free, open-source software and typefaces.<span className="updated">Thank you to everyone who makes them</span></p>
        <table>
          <thead><tr><th scope="col">Name</th><th scope="col">What it&rsquo;s for</th><th scope="col">Licence</th></tr></thead>
          <tbody><Steady>
            {PARTS.map((p) => (
              <tr key={p.name}>
                <th scope="row">{p.name}</th>
                <td>{p.what[0].toUpperCase() + p.what.slice(1)}</td>
                <td><a href={p.href} target="_blank" rel="noopener noreferrer" aria-label={`${p.name}: ${p.licence}`}>{p.licence}</a></td>
              </tr>
            ))}
          </Steady></tbody>
        </table>
        <p className="under">
          These in turn use smaller packages under the MIT, ISC, BSD, Apache 2.0, MPL 2.0, 0BSD and Blue Oak licences.
          Each licence lets anyone use the software, provided its copyright notice is kept. The {APP.name} name, logo and
          app itself are not open source.
        </p>
      </div></main>
    </>
  );
}
