"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { APP } from "@/config/app";
import { saira } from "./font";
import alone from "./img/alone.webp";
import low from "./img/low.webp";
import tall from "./img/tall.webp";
import "./front.css";

/** How long a scene lasts, in hundredths of a screen of scrolling. */
const len = (n: number) => ({ "--len": n }) as CSSProperties;

/**
 * The public front page: one match and its money, told as you scroll, on a ground like the owner's own (31 Dec 2026).
 * This is only the words; `engine.js` moves them, and brings the pictures and the smooth scrolling once the words are showing.
 */
export function FrontPage() {
  const root = useRef<HTMLDivElement>(null);
  // A layout effect: it stops the moment the page is left, before its elements are gone.
  useLayoutEffect(() => {
    let stop = () => {}, left = false;
    import("./engine").then(({ start }) => { if (!left && root.current) stop = start(root.current); }).catch(() => {});
    return () => { left = true; stop(); };
  }, []);
  return (
    <div className={`fp ${saira.variable}`} ref={root}>
      <link rel="preload" as="image" href={low.src} media="(min-aspect-ratio:1/1)" />
      <link rel="preload" as="image" href={tall.src} media="(max-aspect-ratio:1/1)" />
      <div id="sky" aria-hidden="true"><canvas id="view"></canvas><div id="shR" /><div id="shL" /><div id="shade" /></div>

      <header id="nav">
        <a className="brand" href="#start" aria-label="CricSplit, back to the top">
          <svg viewBox="96 96 320 320" aria-hidden="true"><path className="ha" d="M362.1 149.9A150 150 0 0 0 149.9 362.1Z"/><path className="hb" d="M149.9 362.1A150 150 0 0 0 362.1 149.9Z"/></svg>
          CricSplit</a>
        <nav><button id="snd" type="button" aria-label="Sound" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.4L12 18.5v-13L7.4 9.5z"/><path className="w" d="M15.5 9.2a4 4 0 010 5.6M18 6.8a7.4 7.4 0 010 10.4"/><path className="x" d="M16 9.5l5 5M21 9.5l-5 5"/></svg><span>Sound</span></button><Link className="quiet" href="/login">Log in</Link><Link className="cta small" href="/teams/new" prefetch={false}>Request a team</Link></nav>
      </header>

      <main>
      <section id="start" className="scene" style={len(150)}>
        <div className="stage">
          <h1><span className="l1">Won by 4 runs.</span> <span className="l2">Now collect <em id="hbill">₹4,400</em> from <em id="hmen">11</em> players.</span></h1>
          <div className="ask">
            <div className="fp-bill">
              <div className="bmain">
                <div className="bq"><label htmlFor="cost">Ground cost</label><div className="bstep"><button type="button" data-f="cost" data-d="-200" aria-label="₹200 less">−</button><span className="bin"><i>₹</i><input id="cost" inputMode="numeric" autoComplete="off" defaultValue="4,400" maxLength={6} /></span><button type="button" data-f="cost" data-d="200" aria-label="₹200 more">+</button></div></div>
                <div className="bq"><label htmlFor="count">Players</label><div className="bstep"><button type="button" data-f="count" data-d="-1" aria-label="One player fewer">−</button><span className="bin"><input id="count" inputMode="numeric" autoComplete="off" defaultValue="11" maxLength={2} /></span><button type="button" data-f="count" data-d="1" aria-label="One player more">+</button></div></div>
              </div>
              <div className="bstub" aria-live="polite"><span data-eachl>Each owes</span><b data-each>₹400</b></div>
            </div>
            <div className="arow"><Link className="cta" href="/teams/new" prefetch={false}>Request a team</Link><p>We&rsquo;re letting teams in a few at a time. Send a short request.</p></div>
          </div>
        </div>
      </section>

      <section id="why" aria-labelledby="whyh">
        <h2 id="whyh">&ldquo;I have paid it.&rdquo;</h2>
        <div className="story">
          <p className="by"><b>Amandeep Singh</b>Captain &amp; Team Manager. Developer of CricSplit.</p>
          <div className="told">
            <p>I love cricket, and I run a team. Playing was the easy part. Collecting the money afterwards wasn&rsquo;t.</p>
            <p>A player would forget to pay for last week&rsquo;s match. The next week he&rsquo;d pay for the new one. When I asked about the old one, he&rsquo;d say, &ldquo;I have paid it.&rdquo;</p>
            <p>He wasn&rsquo;t lying. He had paid, just not for that match. And I had nothing to show him, because there was no record. So I paid from my own pocket.</p>
          </div>
        </div>
        <figure className="alone" id="alone"><div className="frame">{/* eslint-disable-next-line @next/next/no-img-element -- the engine paints the kit onto this very picture */}
          <img src={alone.src} alt="A captain on his own at the crease in the evening. One or two cars are left behind the nets, and the scoreboard still shows the match." width={2200} height={1238} loading="lazy" decoding="async" /></div></figure>
        <div className="so">
          <figure><div className="fp-bill"><div className="bmain"><p>Arjun paid today <b>₹600</b></p>
              <dl><div className="ok"><dt>Last week&rsquo;s match</dt><dd>Paid</dd></div><div><dt>This week&rsquo;s match</dt><dd>₹600 left</dd></div></dl></div>
            <div className="bstub"><span>Paid at</span><b>10:42</b><span>by UPI</span></div></div><figcaption>The same payment, with a record. Made-up player.</figcaption></figure>
          <div><h3>So I built CricSplit.</h3>
            <p>Now every rupee has a name, a match and a date. When someone pays, his oldest match is cleared first, and we can both see what&rsquo;s left.</p></div>
        </div>
        <div className="know">
          <h3>If you run a team, you know the rest.</h3>
          <ul><li>You scroll through WhatsApp to find who said &ldquo;done&rdquo;.</li><li>You feel bad asking a friend for the same ₹600 again.</li><li>The ground wants its money today, and the team pays whenever it remembers.</li><li>Someone asks where the money went, and you work it out from memory.</li></ul>
        </div>
      </section>

      <section id="split" className="scene" style={len(260)}>
        <div className="stage">
          <div className="panel" id="panel">
            <h2>Split it before you leave the ground.</h2>
            <div className="fp-bill">
              <div className="bmain"><ul id="costs" /></div>
              <div className="bstub"><span data-eachl>Each owes</span><b id="each" data-each>₹600</b></div>
            </div>
            <div id="bench" hidden><p>On the bench, sharing the bill</p><div id="subs" /></div>
            <p id="say" role="status">Tap a fielder to waive his fee. Tap again if he didn&rsquo;t play.</p>
            <button className="link" id="reset" type="button" hidden>Start over</button>
          </div>
        </div>
      </section>

      <section id="week" className="scene" style={len(600)} aria-label="How the money comes in, step by step">
        <div className="stage"><div className="days">
          <div className="day" id="d0"><h2>Share the dues. Everyone gets their own.</h2><p className="lead">One slide sends each player their share on WhatsApp, with a QR code to pay it. The money comes straight to you.</p>
            <div className="slide" id="slide"><span className="slabel">Slide to share dues</span><button type="button" aria-label="Share dues with the team"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>
            <p className="wa" id="wa0" role="status" /><p className="tinyn">A demo with made-up players. Nothing is sent.</p></div>
          <div className="day" id="d1"><h2>Now you&rsquo;re the player. Pay it.</h2><p className="lead">The QR already has your amount in it. The money goes straight to your captain, never through CricSplit.</p><p className="turn" id="turn">Go on, pay on the phone.</p></div>
          <div className="day" id="d2"><h2>Seen it in your bank? Approve it.</h2><div id="deck" /><div id="acts" /><p id="csay" role="status" /></div>
          <div className="day" id="d3"><h2>Someone hasn&rsquo;t paid? CricSplit asks.</h2><p className="lead" id="p3" /><p className="wa" id="wa3" /></div>
          <div className="day" id="d4"><h2>Still nothing? It asks again.</h2><p className="lead" id="p4" /><p className="wa" id="wa4" /></div>
          <div className="day" id="d5"><h2>All in. That&rsquo;s your second win.</h2><p className="lead" id="p5" /></div>
        </div>
          <div id="over" role="group" aria-label="The six steps"><button type="button"><i aria-hidden="true" /><span>Share</span></button><button type="button"><i aria-hidden="true" /><span>Pay</span></button><button type="button"><i aria-hidden="true" /><span>Approve</span></button><button type="button"><i aria-hidden="true" /><span>Remind</span></button><button type="button"><i aria-hidden="true" /><span>Again</span></button><button type="button"><i aria-hidden="true" /><span>All in</span></button></div></div>
      </section>

      <section id="form" className="scene" style={len(170)}>
        <div className="stage"><div className="fp-board" id="board">
          <div className="fp-face"><h2>Form, but for paying.</h2>
            <div className="row2"><div id="flap" aria-hidden="true" /><p role="status"><b id="gw" /><span id="gh" /></p></div>
            <p className="how">How long you took to pay for your last five matches, newest on the right. Tap one to pay later.</p>
            <div id="balls" />
            <div id="presets" role="group" aria-label="Examples"><button data-d="1,1,1,1,1">Always quick</button><button data-d="1,1,5,1,1">Late once</button><button data-d="5,10,20,20,40">Always chased</button></div>
          </div><i className="leg" /><i className="leg" />
        </div></div>
      </section>

      <section id="all" className="fp-sheet">
        <div className="head"><h2>What else it does.</h2></div>
        <div id="ten" />
        <button className="cta more" id="more" aria-expanded="false" aria-controls="full" />
        <div id="full" hidden>
          <div className="find"><div><label htmlFor="q">Search the features</label><input id="q" type="search" placeholder="Try cash, refund or lunch" autoComplete="off" /></div>
            <div id="who" role="group" aria-label="Show features for"><button data-w="all" aria-pressed="true">Everyone</button><button data-w="c" aria-pressed="false">Captains</button><button data-w="p" aria-pressed="false">Players</button></div></div>
          <p id="n" role="status" />
          <div id="list" />
          <p id="none" hidden>We couldn't find that. <button className="link" id="clear">Show everything</button></p>
          <button className="ghostd" id="less">Show fewer</button>
        </div>
      </section>

      <section id="settled" className="scene" style={len(170)}>
        <div className="stage"><div className="end" id="end"><h2><span>Nothing left to collect.</span> <span>Go and play.</span></h2>
          <Link className="cta" href="/teams/new" prefetch={false}>Request a team</Link>
          <p>We&rsquo;re letting teams in a few at a time. Send a short request and we&rsquo;ll message you.</p></div></div>
      </section>
      </main>

      <div id="phone"><div className="bezel"><div id="screen" /><i id="finger" aria-hidden="true" /></div></div>

      <footer>
        <nav className="flinks" aria-label="More"><Link className="quiet" href="/login">Log in</Link><Link className="quiet" href="/help">Help</Link><Link className="quiet" href="/privacy">Privacy</Link><Link className="quiet" href="/terms">Terms</Link><a className="quiet" href={`mailto:${APP.supportEmail}`}>{APP.supportEmail}</a><a className="quiet totop" href="#start">Back to top</a></nav>
        <div className="foot">
          <p className="apps"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594zM1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924zm12.207 10.065l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973zm0 2.067l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z"/></svg><span>iOS and Android apps coming soon</span></p>
          <p>Developed by Amandeep Singh</p>
        </div>
      </footer>

      <div id="field" role="group" aria-label="Who played" />

      <aside id="score" aria-label="The collection so far">
        <div className="cell"><span>Collected</span><b className="plates" id="got" /></div>
        <div className="cell target"><span>Target</span><b className="plates" id="bill" /></div>
        <div id="chase"><div className="cell"><span>Need</span><b className="plates" id="need" /></div><div className="cell from"><span>from</span><b className="plates" id="togo" /><span id="pl">players</span></div><b id="won">Chased down.</b></div>
      </aside>
    </div>
  );
}
