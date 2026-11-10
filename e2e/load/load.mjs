// Load test: many players opening the app and paying at the same moment.
// Runs against the local test copy (npm run e2e:up). Usage:
//   node e2e/load/load.mjs [teams=35] [levels=25,50,100,200]
// Each "player" does what a real one does after the match is shared:
// open Home, open the Pay screen, submit a payment, see the Pay screen again.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sign } from "../stack/keys.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const pgEnv = path.join(here, "..", ".run", "pg.env");
if (existsSync(pgEnv)) for (const l of readFileSync(pgEnv, "utf8").split("\n")) { const [k, ...v] = l.split("="); if (k && v.join("=") && !process.env[k]) process.env[k] = v.join("="); }

const APP = process.env.E2E_BASE_URL ?? "http://localhost:3100";
const API = "http://localhost:54321";
const TEAMS = Number(process.argv[2] ?? 35);
const LEVELS = (process.argv[3] ?? "25,50,100,200").split(",").map(Number);
const psql = (q) => execFileSync("psql", ["-d", process.env.E2E_DB ?? "cricsplit_e2e", "-Atq", "-F", "\t", "-c", q],
  { env: { ...process.env, PGOPTIONS: "-c client_min_messages=warning" }, maxBuffer: 64 << 20 }).toString().trim();

// --- Set up: TEAMS teams of 12, each with a finalized ₹6,600 ground fee (₹550 each). ---
console.log(`Setting up ${TEAMS} teams x 12 players...`);
const run = Date.now().toString(36);
psql(`
create or replace function pg_temp.as_user(u uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', u::text, false) $$;
do $$
declare t uuid; m uuid; cap uuid; ids uuid[]; phones text[]; pids uuid[]; i int; j int; ph text;
begin
  for i in 1..${TEAMS} loop
    ids := '{}'; phones := '{}';
    for j in 1..12 loop
      ph := '9170' || lpad(((extract(epoch from now())::bigint % 100000) * 1000 + i * 20 + j)::text, 8, '0');
      insert into auth.users (phone, phone_confirmed_at, raw_user_meta_data)
        values (ph, now(), jsonb_build_object('full_name', 'Load ${run} ' || i || '-' || j)) returning id into cap;
      ids := ids || cap; phones := phones || ph;
    end loop;
    perform pg_temp.as_user(ids[1]);
    set local role authenticated;
    perform public.accept_history_visibility();
    t := public.create_team('Load ${run} ' || i);
    for j in 2..12 loop
      perform public.add_player(t, 'Load ${run} ' || i || '-' || j, phones[j]);
    end loop;
    pids := array(select player_id from public.team_members where team_id = t);
    m := public.create_match(t, current_date, 'Load FC', null, pids);
    perform public.save_expense(null, m, 660000, 'ground', null, public.me(), 'all', '[]');
    perform public.finalize_match(m);
    reset role;
  end loop;
end $$;
update public.profiles set history_consent_at = now() where full_name like 'Load ${run} %';`);

// Players (not captains) with their team.
const players = psql(`select u.id, u.phone, tm.team_id from auth.users u join profiles p on p.auth_user_id = u.id
  join team_members tm on tm.player_id = p.id join teams t on t.id = tm.team_id
  where t.name like 'Load ${run} %' and t.captain_id <> p.id`).split("\n").map((r) => { const [auth, phone, team] = r.split("\t"); return { auth, phone, team }; });
console.log(`${players.length} players ready.\n`);

const cookieFor = (p) => {
  const token = sign({ sub: p.auth, role: "authenticated", phone: p.phone });
  const session = { access_token: token, refresh_token: "e2e", token_type: "bearer", expires_in: 31536000, expires_at: 4102444800, user: { id: p.auth } };
  return { token, cookie: "sb-localhost-auth-token=base64-" + Buffer.from(JSON.stringify(session)).toString("base64url") };
};

async function timed(step, fn) {
  const t0 = performance.now();
  try { const ok = await fn(); return { step, ms: performance.now() - t0, ok }; } catch { return { step, ms: performance.now() - t0, ok: false }; }
}
const page = (url, cookie) => fetch(APP + url, { headers: { cookie }, redirect: "manual" }).then(async (r) => { await r.arrayBuffer(); return r.status === 200; });

async function onePlayer(p) {
  const { token, cookie } = cookieFor(p);
  const steps = [];
  steps.push(await timed("page", () => page("/dashboard", cookie)));
  steps.push(await timed("page", () => page(`/teams/${p.team}/pay`, cookie)));
  steps.push(await timed("payment", () => fetch(`${API}/rest/v1/rpc/claim_payment`, {
    method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}`, apikey: token },
    body: JSON.stringify({ p_team: p.team, p_amount_paise: 55000, p_method: "cash", p_app: null, p_utr: null }),
  }).then(async (r) => { await r.text(); return r.ok; })));
  steps.push(await timed("page", () => page(`/teams/${p.team}/pay`, cookie)));
  return steps;
}

const pct = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0; };
const rows = [];
let used = 0;
for (const n of LEVELS) {
  if (used + n > players.length) { console.log(`(skipping ${n}: only ${players.length - used} unused players left)`); continue; }
  const group = players.slice(used, used + n);
  used += n;
  const t0 = performance.now();
  const results = (await Promise.all(group.map(onePlayer))).flat();
  const wall = (performance.now() - t0) / 1000;
  const ms = results.map((r) => r.ms);
  const failed = results.filter((r) => !r.ok).length;
  const of = (step) => results.filter((r) => r.step === step).map((r) => r.ms);
  rows.push({ "players at once": n, requests: results.length, "failed": failed, "typical (ms)": Math.round(pct(ms, 0.5)), "slowest 5% (ms)": Math.round(pct(ms, 0.95)),
    "page typical (ms)": Math.round(pct(of("page"), 0.5)), "payment save typical (ms)": Math.round(pct(of("payment"), 0.5)), "all done in (s)": wall.toFixed(1) });
}
console.table(rows);
