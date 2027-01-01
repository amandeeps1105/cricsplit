"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { APP } from "@/config/app";
import { CAPTAIN_GUIDE, FAQS, guidePicture, PLAYER_GUIDE } from "@shared/guide";
import { titleCase } from "@/lib/title-case";
import { FAQ_GROUPS } from "./faq-groups";

type Kind = "players" | "captains" | "faqs";
interface Topic { id: string; kind: Kind; title: string; steps?: string[]; answer?: string; picture?: string }

const anchor = (q: string) => q.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
const guide = (kind: Kind, topics: typeof PLAYER_GUIDE): Topic[] => topics.map((t) => ({ id: t.id, kind, title: titleCase(t.title), steps: t.steps, picture: t.id }));

const KINDS: { id: Kind; name: string; groups: [name: string, topics: Topic[]][] }[] = [
  { id: "players", name: "Players", groups: [["", guide("players", PLAYER_GUIDE)]] },
  { id: "captains", name: "Captains", groups: [["", guide("captains", CAPTAIN_GUIDE)]] },
  { id: "faqs", name: "FAQs", groups: FAQ_GROUPS.map(([name, questions]) => [name, questions.flatMap((q) => {
    const f = FAQS.find((x) => x.q === q);
    return f ? [{ id: f.id ?? anchor(f.q), kind: "faqs" as const, title: titleCase(f.q), answer: f.a, picture: f.picture }] : [];
  })]) },
];
const inKind = (kind: Kind) => KINDS.find((k) => k.id === kind)!.groups.flatMap(([, topics]) => topics);
const ALL = KINDS.flatMap((k) => inKind(k.id));

/** Topics holding every word he typed, in the title or the text. */
function search(typed: string): [name: string, topics: Topic[]][] {
  const words = typed.toLowerCase().split(/\s+/);
  const has = (t: Topic) => { const text = `${t.title} ${t.answer ?? t.steps!.join(" ")}`.toLowerCase(); return words.every((w) => text.includes(w)); };
  return KINDS.map((k): [string, Topic[]] => [k.name, inKind(k.id).filter(has)]).filter(([, topics]) => topics.length > 0);
}

/** A long answer in short paragraphs, broken only between sentences. */
export function paragraphs(answer: string): string[] {
  const sentences = answer.match(/[^.?!]+[.?!]+(?=\s|$)\)?\s*/g) ?? [];
  if (sentences.join("") !== answer) return [answer];
  const out = [""];
  for (const s of sentences) {
    if (out[out.length - 1].length > 190) out.push("");
    out[out.length - 1] += s;
  }
  if (out.length > 1 && out[out.length - 1].length < 60) out[out.length - 2] += out.pop();
  return out.map((p) => p.trim());
}

/** Help on the website: topics and search on the left, the open one beside them, with its phone picture. Each has its own #address. */
export function SiteHelp() {
  const [now, setNow] = useState<Topic>(ALL[0]);
  const [typed, setTyped] = useState("");
  const body = useRef<HTMLElement>(null), box = useRef<HTMLInputElement>(null);

  // The address says which topic is open (links to a topic, Back and Forward).
  useEffect(() => {
    const read = () => { const t = ALL.find((x) => x.id === window.location.hash.slice(1)); if (t) setNow(t); return t; };
    read();
    const moved = () => {
      if (!read() || !body.current) return;
      if (body.current.getBoundingClientRect().top < 76) window.scrollBy(0, body.current.closest("main")!.getBoundingClientRect().top - 60);
      body.current.focus({ preventScroll: true });
    };
    window.addEventListener("hashchange", moved);
    return () => window.removeEventListener("hashchange", moved);
  }, []);

  const open = (t: Topic) => { setNow(t); window.history.replaceState(null, "", `#${t.id}`); };
  const looking = typed.trim();
  const found = useMemo(() => (looking ? search(looking) : null), [looking]);
  const count = found?.reduce((n, [, topics]) => n + topics.length, 0) ?? 0;
  const groups = found ?? KINDS.find((k) => k.id === now.kind)!.groups;
  const same = inKind(now.kind), next = same[same.findIndex((t) => t.id === now.id) + 1];

  function type(value: string) {
    setTyped(value);
    const q = value.trim();
    const hits = q ? search(q).flatMap(([, topics]) => topics) : [];
    if (hits.length === 0 || hits.some((t) => t.id === now.id)) return;
    // Open the best match: one with the words in its title, else the first.
    open(hits.find((t) => q.toLowerCase().split(/\s+/).every((w) => t.title.toLowerCase().includes(w))) ?? hits[0]);
  }

  const more = (
    <>
      {next && <a className="next" href={`#${next.id}`}>Next: {next.title}</a>}
      <p className="stuck">Still stuck? Email <a href={`mailto:${APP.supportEmail}`}>{APP.supportEmail}</a></p>
    </>
  );
  return (
    <main className="wrap help">
      <aside>
        <label htmlFor="help-search">Search help</label>
        <input id="help-search" className="find" type="search" placeholder="Try cash, UTR or refund" autoComplete="off" ref={box} value={typed} onChange={(e) => type(e.target.value)} />
        <div className="kinds" role="group" aria-label="Help sections">
          {KINDS.map((k) => (
            <button key={k.id} type="button" aria-pressed={!looking && k.id === now.kind} onClick={() => { setTyped(""); open(inKind(k.id)[0]); }}>{k.name}</button>
          ))}
        </div>
        <p className="found" role="status">
          {looking && (count > 0 ? `${count} ${count === 1 ? "answer" : "answers"}`
            : <>We couldn&rsquo;t find that. <button type="button" onClick={() => { setTyped(""); box.current?.focus(); }}>Show Everything</button></>)}
        </p>
        <nav className="list" aria-label="Topics">
          {groups.map(([name, topics]) => (
            <div key={name}>
              {name && <h3>{name}</h3>}
              {topics.map((t) => <a key={t.id} href={`#${t.id}`} aria-current={t.id === now.id ? "true" : undefined}>{t.title}</a>)}
            </div>
          ))}
        </nav>
      </aside>
      <article className="open" tabIndex={-1} ref={body}>
        {now.steps ? (
          <div className="topic">
            <div>
              <h2>{now.title}</h2>
              <ol className="steps">{now.steps.map((s, i) => <li key={s}><b>{i + 1}</b><span>{s}</span></li>)}</ol>
              {more}
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- the pictures are made ready at this size (npm run guide:shots) */}
            <figure><img key={now.id} width={760} height={1240} src={guidePicture(now.id, false)} alt={`The app: ${now.title}`} /></figure>
          </div>
        ) : (
          <div className="answer">
            <h2>{now.title}</h2>
            {paragraphs(now.answer!).map((p) => <p key={p}>{p}</p>)}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {now.picture && <img src={guidePicture(now.picture, false)} alt="The split as a table, with made-up players" />}
            {next ? <div>{more}</div> : more}
          </div>
        )}
      </article>
    </main>
  );
}
