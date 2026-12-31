"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { APP } from "@/config/app";
import { applySavedMode } from "./mode";
import "./front.css";

/** How long a scene lasts, in hundredths of a screen of scrolling. */
const len = (n: number) => ({ "--len": n }) as CSSProperties;

/**
 * The public front page: one match told as you scroll, over a live 3D ground (owner, 31 Dec 2026).
 * This is only the words; `engine.js` moves them, and brings the 3D and the smooth scrolling once the words are showing.
 */
export function FrontPage() {
  const root = useRef<HTMLDivElement>(null);
  // A layout effect: it stops the moment the page is left, before its elements are gone.
  useLayoutEffect(() => {
    let stop = () => {}, left = false;
    applySavedMode();
    import("./engine").then(({ start }) => { if (!left && root.current) stop = start(root.current); }).catch(() => {});
    return () => { left = true; stop(); };
  }, []);
  return (
    <div className="fp" ref={root}>
      <div id="sky" aria-hidden="true"><div id="ground" /><div id="shade" /></div>

      <header id="nav">
        <a className="brand" href="#start" aria-label="CricSplit, back to the top">
          <svg viewBox="96 96 320 320" aria-hidden="true"><path className="ha" d="M362.1 149.9A150 150 0 0 0 149.9 362.1Z"/><path className="hb" d="M149.9 362.1A150 150 0 0 0 362.1 149.9Z"/></svg>
          <span>CricSplit</span></a>
        <nav><button id="mode" type="button" aria-label="Night mode" aria-pressed="false" title="Switch to night"><svg viewBox="0 0 24 24" aria-hidden="true"><path className="moon" d="M20 14.2A8.2 8.2 0 1 1 9.8 4a6.6 6.6 0 0 0 10.2 10.2z"/><g className="sun"><circle cx="12" cy="12" r="4.1"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.5 1.5M17.1 17.1l1.5 1.5M18.6 5.4l-1.5 1.5M6.9 17.1l-1.5 1.5"/></g></svg></button><button id="snd" type="button" aria-label="Sound" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.4L12 18.5v-13L7.4 9.5z"/><path className="w" d="M15.5 9.2a4 4 0 010 5.6M18 6.8a7.4 7.4 0 010 10.4"/><path className="x" d="M16 9.5l5 5M21 9.5l-5 5"/></svg><span>Sound</span></button><Link className="quiet" href="/login">Log in</Link><Link className="cta small" href="/teams/new" prefetch={false}>Start a team</Link></nav>
      </header>

      <main>
      <section id="start" className="scene" style={len(330)}>
        <div className="stage">
          <div className="hero" id="hero">
            <h1><span id="h1a">Match costs,</span> <span id="h1b">settled.</span></h1>
            <p>CricSplit works out who owes what after every game, sends each player his share, and helps the captain collect it.</p>
            <div className="row"><Link className="cta" href="/teams/new" prefetch={false}><span className="ball" aria-hidden="true"><i /><i /></span>Start a team</Link><a className="quiet" href="#split">Try it on the field</a></div>
          </div>
          <div className="after" id="after">
            <p className="big" id="six">The match ends at six.</p>
            <p className="big" id="week">Asking for the money goes on all week.</p>
          </div>
        </div>
      </section>

      <section id="bill" className="scene" style={len(330)} aria-label="One bill becomes eleven shares">
        <div className="stage">
          <ul className="adds" id="adds"><li>Ground <b>₹4,400</b></li><li>Umpire <b>₹1,100</b></li><li>Two balls <b>₹1,100</b></li></ul>
          <p className="total" id="total" aria-label="₹6,600"><small>₹</small><span id="totaln">0</span></p>
          <p className="under" id="under">Eleven played. ₹600 each.</p>
        </div>
      </section>

      <section id="split" className="scene" style={len(260)}>
        <div className="stage">
          <div className="panel" id="panel">
            <h2>You're the captain. Split it.</h2>
            <p className="hint">Tap a fielder to waive his fee. Tap again if he didn't play.</p>
            <div className="fp-ticket">
              <div className="tmain">
                <p className="vs">Office XI <span>vs</span> Home XI</p>
                <ul id="costs" />
                <div className="chips" id="chips" role="group" aria-label="Add a cost" />
              </div>
              <div className="tstub"><span id="eachl">Each pays</span><b id="each">₹600</b><span id="paying">11 paying</span></div>
            </div>
            <p className="say" id="say" role="status">Every cost is split among the players who pay.</p>
            <button className="link" id="reset" hidden>Start over</button>
          </div>
        </div>
      </section>

      <section id="lights" className="scene" style={len(440)}>
        <div className="stage">
          <div className="dues" id="dues">
            <h2 id="lh">Now tell the team.</h2>
            <p id="lp">Slide once, or just keep scrolling. Every player gets his own share on WhatsApp, with a QR code to pay it.</p>
            <div className="slide" id="slide">
              <span className="slabel">Slide to share dues</span>
              <button aria-label="Share dues with the team"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
            </div>
            <p className="sample">A demo with made-up players. Nothing is sent.</p>
          </div>
          <ol className="msgs" id="msgs" aria-live="polite" />
        </div>
      </section>
      <section id="pay" className="scene" style={len(330)}>
        <div className="stage"><div className="side" id="payt">
          <h2>Now you're the player.</h2>
          <p>The QR already has your amount in it. The money goes straight to your captain, never through CricSplit.</p>
          <p className="turn" id="turn">Go on, pay on the phone.</p>
        </div></div>
      </section>

      <section id="collect" className="scene" style={len(300)}>
        <div className="stage"><div className="coll" id="collt">
          <div className="sum"><h2>Captain again. Is it in?</h2>
            <p className="inn"><b id="inn">₹0</b> <span id="of" /></p><div className="bar"><i id="bar" /></div></div>
          <div className="cards"><div id="deck" /><div id="acts" /><p id="csay" role="status" /></div>
        </div></div>
      </section>

      <section id="form" className="scene" style={len(290)}>
        <div className="stage"><div className="fp-board" id="board">
          <div className="fp-face"><h2>Form, but for paying.</h2>
            <div className="row2"><div id="flap" aria-hidden="true" /><p role="status"><b id="gw" /><span id="gh" /></p></div>
            <p className="how">How long you took to pay for your last five matches, newest on the right. Tap one to pay later.</p>
            <div id="balls" />
            <div id="presets" role="group" aria-label="Examples"><button data-d="1,1,1,1,1">Always quick</button><button data-d="1,1,5,1,1">Late once</button><button data-d="5,10,20,20,40">Always chased</button></div>
          </div><i className="leg" /><i className="leg" />
        </div></div>
      </section>

      <section id="why" aria-labelledby="whyh">
        <h2 id="whyh">&ldquo;I have paid it.&rdquo;</h2>
        <div className="story">
          <p>I love cricket, and I run a team. Playing was the easy part. Collecting the money afterwards wasn't.</p>
          <p>A player would forget to pay for last week's match. The next week he'd pay for the new one. When I asked about the old one, he'd say, &ldquo;I have paid it.&rdquo;</p>
          <p>He wasn't lying. He had paid, just not for that match. And I had nothing to show him, because there was no record. So I paid from my own pocket.</p>
        </div>
        <div className="know">
          <h3>If you run a team, you know the rest.</h3>
          <ul><li>You scroll through WhatsApp to find who said &ldquo;done&rdquo;.</li><li>You feel bad asking a friend for the same ₹600 again.</li><li>The ground wants its money today, and the team pays whenever it remembers.</li><li>Someone asks where the money went, and you work it out from memory.</li></ul>
        </div>
        <div className="so">
          <div><p className="lead">So I built CricSplit.</p>
            <p>Now every rupee has a name, a match and a date. When someone pays, his oldest match is cleared first, and we can both see what's left.</p>
            <p className="by"><b>Amandeep Singh</b>Captain &amp; Team Manager. Developer of CricSplit.</p></div>
          <figure><div className="fp-ticket"><div className="tmain"><span>Arjun paid today</span><b>₹600</b>
              <dl><div className="ok"><dt>Last week's match</dt><dd>Paid</dd></div><div><dt>This week's match</dt><dd>₹600 left</dd></div></dl></div>
            <div className="tstub"><span>UPI</span><b>Sat</b><span>10:42 am</span></div></div><figcaption>The same payment, with a record. Made-up player.</figcaption></figure>
        </div>
      </section>

      <section id="all" className="fp-sheet">
        <div className="head"><h2>What else it does.</h2></div>
        <ul id="ten" />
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

      <section id="settled" className="scene" style={len(300)}>
        <div className="stage"><div className="end" id="end">
          <p className="left"><b id="zero">₹6,600</b><span>left to collect</span></p>
          <div id="endc"><h2>Settled. Go and play.</h2>
            <Link className="cta" href="/teams/new" prefetch={false}><span className="ball" aria-hidden="true"><i /><i /></span>Start a team</Link>
            <p>We're letting teams in a few at a time. Send a short request and we'll message you.</p></div>
        </div></div>
      </section>
      </main>

      <div id="phone"><div className="bezel"><div id="screen" /><i id="finger" aria-hidden="true" /></div></div>

      <footer>
        <nav className="flinks" aria-label="More"><Link className="quiet" href="/login">Log in</Link><Link className="quiet" href="/help">Help</Link><Link className="quiet" href="/privacy">Privacy</Link><Link className="quiet" href="/terms">Terms</Link><a className="quiet" href={`mailto:${APP.supportEmail}`}>{APP.supportEmail}</a></nav>
        <div className="foot">
          <p className="apps"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594zM1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924zm12.207 10.065l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973zm0 2.067l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z"/></svg><span>iOS and Android apps coming soon</span></p>
          <p>Developed by Amandeep Singh</p>
        </div>
      </footer>

      <div id="field" aria-label="The eleven players" />
    </div>
  );
}
