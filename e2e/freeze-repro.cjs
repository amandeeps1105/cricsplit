const { chromium, devices } = require("playwright");
const { execSync } = require("child_process");
const fs = require("fs");
const BASE = "http://localhost:3100";
const tok = fs.readFileSync("token.txt", "utf8");
const id = "ae623ac9-5b10-43ba-8ccc-2bd93325c59b";
const sql = (q) => execSync(`psql -h /var/tmp/pgtest -p 54329 -U postgres -d cricsplit_e2e -Atqc "${q}"`).toString().trim();
const N = Number(process.argv[2] || 8), mode = process.argv[3] || "reopen";
(async () => {
  const b = await chromium.launch();
  let fails = 0;
  for (let i = 0; i < N; i++) {
    sql(`update matches set status='${mode === "reopen" ? "finalized" : "draft"}', finalized_at=${mode === "reopen" ? "first_finalized_at" : "null"} where id='${id}'`);
    const ctx = await b.newContext({ ...devices["Pixel 7"] });
    await ctx.addInitScript(() => sessionStorage.setItem("cs-splash-seen", "1"));
    await ctx.addCookies([{ name: "sb-localhost-auth-token", value: "base64-" + Buffer.from(JSON.stringify({ access_token: tok, refresh_token: "r", token_type: "bearer", expires_in: 31536000, expires_at: 4102444800, user: { id: "x", aud: "authenticated", role: "authenticated" } })).toString("base64url"), domain: "localhost", path: "/" }]);
    const p = await ctx.newPage();
    const log = [];
    p.on("console", (m) => { if (!m.text().includes("Download the React")) log.push("console " + m.text().slice(0, 300)); });
    p.on("pageerror", (e) => log.push("pageerror " + e.message));
    let tp = 0;
    p.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/matches/")) tp = Date.now(); else if (tp && !r.url().includes("_next/static")) log.push(`req+${Date.now() - tp} ${r.method()} ${r.url().slice(21, 90)}`); });
    p.on("requestfinished", (r) => { if (r.method() === "POST" && r.url().includes("/matches/")) log.push(`POSTDONE ${Date.now() - tp}`); });
    p.on("requestfailed", (r) => log.push(`FAIL ${r.url().slice(21, 90)} ${r.failure()?.errorText}`));
    p.on("response", (r) => { if (r.request().method() === "POST" && r.url().includes("/matches/")) log.push("POST " + r.status()); });
    await p.goto(`${BASE}/matches/${id}`, { waitUntil: "networkidle" });
    const cdp = await ctx.newCDPSession(p); await cdp.send("Network.enable");
    cdp.on("Network.requestWillBeSent", (e) => { if (tp && (e.type === "Document" || e.request.url.includes("_rsc"))) { const st = e.initiator.stack; const fr = []; let s2 = st; while (s2 && fr.length < 14) { for (const c of s2.callFrames) fr.push(`${c.functionName}@${c.url.split("/").pop()}:${c.lineNumber}:${c.columnNumber}`); s2 = s2.parent; } log.push(`INIT ${e.type} ${e.request.url.slice(21,80)} ${e.initiator.type} ${fr.slice(0,14).join(" < ")}`); } });
    const ids = new Map();
    cdp.on("Network.requestWillBeSent", (e) => { if (tp && e.request.url.includes("_rsc=")) { ids.set(e.requestId, Date.now()); fs.writeFileSync(`hdr-${i}.txt`, decodeURIComponent(e.request.headers["Next-Router-State-Tree"] || e.request.headers["next-router-state-tree"] || "none")); } });
    cdp.on("Network.responseReceived", (e) => { if (ids.has(e.requestId)) log.push(`RR +${Date.now() - ids.get(e.requestId)} ${e.response.status}`); });
    cdp.on("Network.dataReceived", (e) => { if (ids.has(e.requestId)) log.push(`DR +${Date.now() - ids.get(e.requestId)} ${e.dataLength}`); });
    cdp.on("Network.loadingFinished", async (e) => { if (ids.has(e.requestId)) { log.push(`LFIN +${Date.now() - ids.get(e.requestId)}`); try { const b = await cdp.send("Network.getResponseBody", { requestId: e.requestId }); fs.writeFileSync(`body-${i}.txt`, b.body); } catch (x) { log.push("nobody " + x.message); } } });
    cdp.on("Network.loadingFailed", (e) => { if (tp) log.push(`LF ${e.type} ${e.errorText} canceled=${e.canceled} ${e.blockedReason||""} ${e.corsErrorStatus?JSON.stringify(e.corsErrorStatus):""}`); });
    await p.waitForTimeout(Number(process.argv[4] || 0));
    const [label, confirm, done] = mode === "reopen"
      ? ["Reopen to make changes", "Reopen", () => p.getByRole("link", { name: /Add cost/i })]
      : [/Finalize and share/, "Finalize", () => p.getByRole("button", { name: "Reopen to make changes" })];
    await p.getByRole("button", { name: label }).click();
    await p.getByRole("button", { name: confirm, exact: true }).click();
    const t0 = Date.now();
    const ok = await done().waitFor({ timeout: 8000 }).then(() => true, () => false);
    if (!ok) fails++;
    if (!ok) console.log("ROOT", await p.evaluate(() => { const c = document.documentElement; const k = Object.keys(document).find(x => x.startsWith("__reactContainer")); let root = null; for (const el of [document, document.documentElement, document.body]) { const kk = Object.keys(el).find(x => x.startsWith("__reactContainer")); if (kk) { root = el[kk].stateNode; break; } } if (!root) { const kk = Object.keys(document.documentElement).find(x => x.startsWith("__reactFiber")); let f = document.documentElement[kk]; while (f && f.return) f = f.return; root = f && f.stateNode; } if (!root) return "no root"; return JSON.stringify({ pending: root.pendingLanes.toString(2), suspended: root.suspendedLanes.toString(2), pinged: root.pingedLanes.toString(2), expired: root.expiredLanes.toString(2), entangled: root.entangledLanes.toString(2), cancelPendingCommit: !!root.cancelPendingCommit, timeoutHandle: root.timeoutHandle, callbackNode: !!root.callbackNode, finished: !!root.finishedWork }); }));
    if (!ok) log.push("buttons: " + (await p.locator("main button, [class*=fixed] button").allInnerTexts()).join(","));
    console.log(i, ok ? "ok" : "STUCK", "prefetchFails:", log.filter((l) => l.startsWith("FAIL") && l.includes("CEl0")).length, "postIdx:", log.findIndex((l) => l.startsWith("POST")), "firstFail:", log.findIndex((l) => l.startsWith("FAIL")));
    await ctx.close();
  }
  console.log(`fails ${fails}/${N}`);
  await b.close();
})();
