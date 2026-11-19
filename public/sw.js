// CricSplit's background helper. Two jobs:
//  1. Opening from the Home Screen starts at /start.html, an outline of Home
//     (grey shapes only, no names or amounts). It's answered from the phone at
//     once, so there's no blank screen while the server wakes up, then the real
//     Home loads. A fresh copy is fetched in the background for next time.
//  2. When a page can't load because there's no internet, it shows a small
//     "You're offline" page.
// It never stores personal pages, data or anything about the player.
const OFFLINE = "/offline.html";
const START = "/start.html";
const CACHE = "cs-shell-v3";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll([new Request(OFFLINE, { cache: "reload" }), new Request(START, { cache: "reload" })]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return; // everything else goes straight to the network
  const url = new URL(event.request.url);
  if (url.origin === location.origin && url.pathname === START) {
    // From the phone straight away; refresh the saved copy for next time.
    const fresh = fetch(new Request(START, { cache: "no-cache" }))
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(START, copy));
        }
        return res;
      });
    event.respondWith(caches.match(START).then((saved) => saved || fresh).catch(() => fresh));
    event.waitUntil(fresh.catch(() => {}));
    return;
  }
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE)));
});
