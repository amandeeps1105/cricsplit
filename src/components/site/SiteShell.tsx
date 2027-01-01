import Link from "next/link";
import { Foot } from "@/components/front/Foot";
import { Steady } from "@/components/Steady";
import { APP } from "@/config/app";
import { BackToTop, SiteNav } from "./SiteNav";
import "./site.css";

/** Every website page: the front page's menu above it and its footer below. */
export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="site">
      <SiteNav />
      <Steady>{children}</Steady>
      <footer>
        <nav className="flinks" aria-label="More">
          <Link className="quiet" href="/login">Log In</Link><Link className="quiet" href="/help">Help</Link>
          <Link className="quiet" href="/help#contact">Contact</Link>
          <Link className="quiet" href="/privacy">Privacy</Link><Link className="quiet" href="/terms">Terms</Link>
          <Link className="quiet" href="/licences">Licences</Link>
          <a className="quiet" href={`mailto:${APP.supportEmail}`}>{APP.supportEmail}</a><BackToTop />
        </nav>
        <Foot href="/" label="CricSplit, front page" />
      </footer>
    </div>
  );
}

/** The slim strip of the ground with the page's name on it. */
export function Strip({ look, title }: { look: "a" | "b"; title: string }) {
  return <div className={`strip ${look}`}><h1>{title}</h1></div>;
}

/** The page on the left, the ground on the right: Log in, a team's join link, the PDF check. */
export function Split({ kind, children }: { kind: "login" | "join" | "check"; children: React.ReactNode }) {
  return (
    <main className={`split ${kind}`}>
      <div className="half"><div><Steady>{children}</Steady></div></div>
      <div className="side" aria-hidden="true" />
    </main>
  );
}

const MARKS = {
  tick: <svg viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true"><path d="M12 1.5a10.5 10.5 0 1 0 0 21 10.5 10.5 0 0 0 0-21ZM10.3 17.1l-4.7-4.7 1.8-1.8 2.9 2.9 6.3-6.3 1.8 1.8z" /></svg>,
  warn: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17h.01" /></svg>,
};

/** How something turned out, beside its mark (PDF check). */
export function SiteVerdict({ tone, title, children }: { tone: "good" | "careful" | "bad"; title: string; children: React.ReactNode }) {
  return (
    <div className={`verdict ${tone}`} role={tone === "bad" ? "alert" : "status"}>
      {MARKS[tone === "good" ? "tick" : "warn"]}
      <div><p className="lead"><b>{title}</b></p><p className="lead">{children}</p></div>
    </div>
  );
}

/** A short message in the middle: an email or a number confirmed, a link that has expired. */
export function Message({ title, ok, children, actions, foot }: {
  title: string; /** Undefined: it's a question, with no mark. */ ok?: boolean; children: React.ReactNode; actions: React.ReactNode; foot?: React.ReactNode;
}) {
  return (
    <div className="msg">
      <Strip look="a" title={title} />
      <main>
        <p className={`lead ${ok ? "good" : "bad"}`} role={ok === undefined ? undefined : ok ? "status" : "alert"}>{ok !== undefined && MARKS[ok ? "tick" : "warn"]}{children}</p>
        <div className="row"><Steady>{actions}</Steady></div>
        {foot && <p className="under">{foot}</p>}
      </main>
    </div>
  );
}
