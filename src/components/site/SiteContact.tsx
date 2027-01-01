import { CONTACT } from "@shared/guide";
import { Steady } from "@/components/Steady";
import { Line } from "./SiteLegal";

/** Contact, under Help's topics (/help#contact; owner, 1 Jan 2027: no page of its own). */
export function SiteContact() {
  return (
    <section className="contact" id="contact" aria-labelledby="contact-title">
      <div>
        <h2 id="contact-title">Contact</h2>
        <div className="ways"><Steady>
          {CONTACT.map((c) => <div key={c.when}><h3>{c.when}</h3><p><Line text={c.what} /></p></div>)}
        </Steady></div>
      </div>
    </section>
  );
}
