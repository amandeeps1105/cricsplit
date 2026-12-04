// Local stand-in for the Supabase API, for the end-to-end tests only.
//   /rest/v1/*     -> PostgREST (which checks the test JWT)
//   /auth/v1/*     -> logins, from auth.users in the test database (phone code 123456)
//   /storage/v1/*  -> files in a local folder
// Never used in production.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { Pool } = require("pg");

// The test database (connection from the usual PGHOST/PGPORT/PGUSER/PGPASSWORD).
const db = new Pool({ database: process.env.E2E_DB || "cricsplit_e2e", max: 10 });

function claimsOf(req) {
  try {
    const token = (req.headers.authorization || "").replace(/^Bearer /, "");
    const c = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    return c.role === "authenticated" ? c : null;
  } catch {
    return null;
  }
}
const subOf = (req) => claimsOf(req)?.sub ?? null;
async function userById(id) {
  const u = (await db.query(
    `select id, coalesce(phone, '') phone, email, phone_confirmed_at, email_confirmed_at, nullif(email_change, '') email_change,
            nullif(phone_change, '') phone_change, last_sign_in_at
     from auth.users where id = $1`, [id])).rows[0];
  if (!u) return null;
  return {
    id: u.id, aud: "authenticated", role: "authenticated", phone: u.phone, email: u.email ?? undefined,
    phone_confirmed_at: u.phone_confirmed_at, email_confirmed_at: u.email_confirmed_at, new_email: u.email_change ?? undefined,
    new_phone: u.phone_change ?? undefined,
    last_sign_in_at: u.last_sign_in_at, app_metadata: { provider: u.phone ? "phone" : "email" }, user_metadata: {},
    identities: [], created_at: new Date().toISOString(),
  };
}
// Like Supabase: each login is a row in auth.sessions (with the browser's details),
// and its id rides in the token as session_id.
async function sessionFor(id, req) {
  const user = await userById(id);
  const sessionId = (await db.query("insert into auth.sessions (user_id, user_agent) values ($1, $2) returning id",
    [id, (req && req.headers["user-agent"]) || null])).rows[0].id;
  const token = sign({ sub: id, role: "authenticated", phone: user.phone, email: user.email ?? "", session_id: sessionId });
  return { access_token: token, refresh_token: "e2e", token_type: "bearer", expires_in: 31536000, expires_at: 4102444800, user };
}

// Same test-only key as keys.mjs (the stack passes it in).
const SECRET = process.env.E2E_JWT_SECRET || "cricsplit-e2e-only-secret-not-used-anywhere-real";
function sign(claims) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const head = b({ alg: "HS256", typ: "JWT" });
  const body = b({ aud: "authenticated", exp: 4102444800, ...claims });
  return `${head}.${body}.${crypto.createHmac("sha256", SECRET).update(`${head}.${body}`).digest("base64url")}`;
}


// Runs a query the way Supabase Storage does: as the caller's role, with his login's claims.
async function asCaller(req, fn) {
  const claims = claimsOf(req);
  const c = await db.connect();
  try {
    await c.query("begin");
    await c.query(`set local role ${claims ? "authenticated" : "anon"}`);
    await c.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true), set_config('request.jwt.claim.session_id', $3, true)",
      [JSON.stringify(claims || { role: "anon" }), claims?.sub || "", claims?.session_id || ""]);
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

const PORT = Number(process.env.GATEWAY_PORT || 54321);
const REST_PORT = Number(process.env.POSTGREST_PORT || 3001);
const STORAGE = process.env.E2E_STORAGE_DIR || path.join(__dirname, "..", ".run", "storage");

const send = (res, code, obj) => {
  res.writeHead(code, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "*",
  });
  res.end(obj === undefined ? "" : JSON.stringify(obj));
};
const readBody = (req) =>
  new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });

// Emails the app "sent" through Resend, newest last (the tests read links from them).
const emails = [];

http
  .createServer(async (req, res) => {
    if (req.method === "OPTIONS") return send(res, 204);

    if (req.url.startsWith("/resend/emails")) {
      if (req.method === "POST") {
        const body = JSON.parse((await readBody(req)).toString() || "{}");
        emails.push(body);
        return send(res, 200, { id: crypto.randomUUID() });
      }
      const to = new URL(req.url, "http://x").searchParams.get("to");
      return send(res, 200, emails.filter((e) => !to || (e.to || []).includes(to)));
    }

    // Who is logged in: read from the database, like Supabase Auth does.
    if (req.url.startsWith("/auth/v1/user") && req.method === "GET") {
      const c = claimsOf(req);
      const id = c?.sub ?? null;
      // A login ended elsewhere (tests flag it, or its session row is gone), as Supabase answers after its session is deleted.
      if (id && ((await db.query("select 1 from auth.users where id = $1 and raw_app_meta_data ->> 'e2e_ended' = 'true'", [id])).rowCount
        || (c.session_id && !(await db.query("select 1 from auth.sessions where id = $1", [c.session_id])).rowCount))) {
        return send(res, 403, { code: "session_not_found", error_code: "session_not_found", msg: "Session from session_id claim in JWT does not exist" });
      }
      const user = id && (await userById(id));
      return user ? send(res, 200, user) : send(res, 401, { msg: "bad token" });
    }
    if (req.url.startsWith("/auth/v1/logout")) {
      // scope=local (default here): this login only; global: every login of the account.
      const c = claimsOf(req);
      const scope = new URL(req.url, "http://x").searchParams.get("scope") || "global";
      // A login that no longer exists can't be signed out (the real service errors too, and the
      // client then keeps its cookies): the website must clear them itself (27 Nov 2026 fix).
      if (c?.session_id && !(await db.query("select 1 from auth.sessions where id = $1", [c.session_id])).rowCount) {
        return send(res, 500, { code: "unexpected_failure", msg: "Session not found" });
      }
      if (c?.session_id && scope === "local") await db.query("delete from auth.sessions where id = $1", [c.session_id]);
      else if (c?.sub && scope === "global") await db.query("delete from auth.sessions where user_id = $1", [c.sub]);
      return send(res, 204);
    }

    // Phone login: any number gets "sent" a code; the code is always 123456.
    // Like Supabase Auth, asking for a code creates the (unconfirmed) login for a
    // new number, so the database can refuse it (sign-ups paused) before any code.
    if (req.url.startsWith("/auth/v1/otp") && req.method === "POST") {
      const body = JSON.parse((await readBody(req)).toString() || "{}");
      const phone = String(body.phone || "").replace(/\D/g, "");
      if (/^\d{10,15}$/.test(phone) && body.create_user !== false) {
        try {
          await db.query("insert into auth.users (phone) select $1 where not exists (select 1 from auth.users where phone = $1)", [phone]);
        } catch {
          return send(res, 500, { code: "unexpected_failure", error_code: "unexpected_failure", msg: "Database error saving new user" });
        }
      }
      return send(res, 200, {});
    }
    if (req.url.startsWith("/auth/v1/verify") && req.method === "POST") {
      const body = JSON.parse((await readBody(req)).toString() || "{}");
      // Email confirmation link (test links carry "e2e-<user id>").
      if (body.token_hash) {
        const m = String(body.token_hash).match(/^e2e-([0-9a-f-]{36})$/);
        // Like Supabase's "Secure email change": replacing an email that's already confirmed needs
        // a link from each address. The first one is accepted with a message and no session.
        const first = m && (await db.query(
          `update auth.users set email_change_confirm_status = 1
           where id = $1 and email_change is not null and email is not null and email_confirmed_at is not null
             and email_change_confirm_status = 0 returning id`, [m[1]])).rows[0]?.id;
        if (first) return send(res, 200, { msg: "Confirmation link accepted. Please proceed to confirm link sent to the other email", code: 200 });
        const id = m && (await db.query(
          `update auth.users set email = email_change, email_confirmed_at = now(), email_change = null, email_change_confirm_status = 0, last_sign_in_at = now()
           where id = $1 and email_change is not null returning id`, [m[1]])).rows[0]?.id;
        if (!id) return send(res, 403, { code: "otp_expired", error_code: "otp_expired", msg: "Email link is invalid or has expired" });
        return send(res, 200, await sessionFor(id, req));
      }
      const phone = String(body.phone || "").replace(/\D/g, "");
      // Changing to a new number: the code went to the new number (like Supabase, the
      // database's own rules can still refuse it).
      if (body.type === "phone_change") {
        if (body.token !== "123456") return send(res, 403, { code: "otp_expired", error_code: "otp_expired", msg: "Token has expired or is invalid" });
        try {
          const id = (await db.query(
            `update auth.users set phone = phone_change, phone_change = '', phone_confirmed_at = now(), last_sign_in_at = now()
             where phone_change = $1 returning id`, [phone])).rows[0]?.id;
          if (!id) return send(res, 403, { code: "otp_expired", error_code: "otp_expired", msg: "Token has expired or is invalid" });
          return send(res, 200, await sessionFor(id, req));
        } catch {
          return send(res, 500, { code: "unexpected_failure", error_code: "unexpected_failure", msg: "Database error updating user" });
        }
      }
      if (body.token !== "123456" || !/^\d{10,15}$/.test(phone)) {
        return send(res, 403, { code: "otp_expired", error_code: "otp_expired", msg: "Token has expired or is invalid" });
      }
      let id = (await db.query("select id from auth.users where phone = $1", [phone])).rows[0]?.id;
      if (id) await db.query("update auth.users set last_sign_in_at = now(), phone_confirmed_at = coalesce(phone_confirmed_at, now()) where id = $1", [id]);
      else id = (await db.query("insert into auth.users (phone, phone_confirmed_at) values ($1, now()) returning id", [phone])).rows[0].id;
      return send(res, 200, await sessionFor(id, req));
    }
    // Change login details: an email change waits for its confirmation link.
    if (req.url.startsWith("/auth/v1/user") && req.method === "PUT") {
      const body = JSON.parse((await readBody(req)).toString() || "{}");
      const id = subOf(req);
      if (!id) return send(res, 401, { msg: "bad token" });
      if (body.email) {
        const email = String(body.email).toLowerCase();
        const taken = (await db.query("select 1 from auth.users where lower(email) = $1 and id <> $2", [email, id])).rowCount;
        if (taken) return send(res, 422, { code: "email_exists", error_code: "email_exists", msg: "A user with this email address has already been registered" });
        try {
          await db.query("update auth.users set email_change = $1, email_change_confirm_status = 0 where id = $2", [email, id]);
        } catch {
          return send(res, 500, { code: "unexpected_failure", error_code: "unexpected_failure", msg: "Error updating user" });
        }
      }
      if (body.phone) {
        // Asking for a code to a new number. (The real WhatsApp code sender's check is
        // unit-tested; here the database's own rule refuses it the same way.)
        try {
          await db.query("update auth.users set phone_change = $1 where id = $2", [String(body.phone).replace(/\D/g, ""), id]);
        } catch {
          return send(res, 500, { code: "unexpected_failure", error_code: "unexpected_failure", msg: "Error sending phone change otp" });
        }
        return send(res, 200, await userById(id));
      }
      return send(res, 200, await userById(id));
    }
    if (req.url.startsWith("/auth/v1/resend") && req.method === "POST") {
      await readBody(req);
      return send(res, 200, {});
    }

    if (req.url.startsWith("/rest/v1/")) {
      const opts = {
        host: "127.0.0.1", port: REST_PORT, path: req.url.replace("/rest/v1", ""), method: req.method,
        headers: { ...req.headers, host: `127.0.0.1:${REST_PORT}` },
      };
      const p = http.request(opts, (pr) => {
        res.writeHead(pr.statusCode, { ...pr.headers, "access-control-allow-origin": "*" });
        pr.pipe(res);
      });
      p.on("error", (e) => send(res, 502, { message: e.message }));
      return req.pipe(p);
    }

    // Private bucket payment-proofs (section T): like Supabase, every upload, signed link and delete
    // runs under the caller's role and login, so the storage policies decide.
    const PRIVATE = "payment-proofs";
    const signGet = req.url.match(/^\/storage\/v1\/object\/sign\/([^?]+)\?token=([^&]+)/);
    if (signGet && req.method === "GET") {
      const key = decodeURIComponent(signGet[1]);
      const [exp, mac] = decodeURIComponent(signGet[2]).split(".");
      const good = crypto.createHmac("sha256", SECRET).update(`${key}|${exp}`).digest("base64url");
      const f = path.join(STORAGE, key);
      if (mac !== good || Number(exp) < Date.now() / 1000 || !fs.existsSync(f)) return send(res, 400, { message: "invalid signature" });
      res.writeHead(200, { "content-type": "image/jpeg", "access-control-allow-origin": "*" });
      return fs.createReadStream(f).pipe(res);
    }
    const signPost = req.url.match(/^\/storage\/v1\/object\/sign\/([^/?]+)(?:\/([^?]+))?/);
    if (signPost && req.method === "POST" && signPost[1] === PRIVATE) {
      const body = JSON.parse((await readBody(req)).toString() || "{}");
      const names = signPost[2] ? [decodeURIComponent(signPost[2])] : body.paths || [];
      const exp = Math.floor(Date.now() / 1000) + Number(body.expiresIn || 60);
      const visible = await asCaller(req, (c) => c.query("select name from storage.objects where bucket_id = $1 and name = any($2)", [PRIVATE, names]));
      const ok = new Set(visible.rows.map((r) => r.name));
      const signed = names.map((n) => {
        if (!ok.has(n)) return { path: n, signedURL: null, error: "Object not found" };
        const mac = crypto.createHmac("sha256", SECRET).update(`${PRIVATE}/${n}|${exp}`).digest("base64url");
        return { path: n, signedURL: `/object/sign/${PRIVATE}/${n}?token=${exp}.${mac}`, error: null };
      });
      if (signPost[2]) return signed[0].signedURL ? send(res, 200, { signedURL: signed[0].signedURL }) : send(res, 400, { statusCode: "404", error: "not_found", message: "Object not found" });
      return send(res, 200, signed);
    }
    const privUp = req.url.match(/^\/storage\/v1\/object\/payment-proofs\/([^?]+)/);
    if (privUp && (req.method === "POST" || req.method === "PUT")) {
      const name = decodeURIComponent(privUp[1]);
      let body = await readBody(req);
      try {
        await asCaller(req, (c) => c.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [PRIVATE, name]));
      } catch (e) {
        return send(res, 400, { statusCode: "403", error: "Unauthorized", message: e.message });
      }
      const m = (req.headers["content-type"] || "").match(/boundary=(.+)$/);
      if (m) {
        const parts = body.toString("latin1").split("--" + m[1]);
        const filePart = parts.find((x) => /filename=/.test(x)) || parts[1];
        body = Buffer.from(filePart.slice(filePart.indexOf("\r\n\r\n") + 4, -2), "latin1");
      }
      const f = path.join(STORAGE, PRIVATE, name);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, body);
      return send(res, 200, { Key: `${PRIVATE}/${name}` });
    }
    if (req.url.startsWith(`/storage/v1/object/${PRIVATE}`) && req.method === "DELETE") {
      const { prefixes = [] } = JSON.parse((await readBody(req)).toString() || "{}");
      const gone = await asCaller(req, (c) =>
        c.query("delete from storage.objects where bucket_id = $1 and name = any($2) returning name", [PRIVATE, prefixes]));
      for (const r of gone.rows) {
        const f = path.join(STORAGE, PRIVATE, r.name);
        if (fs.existsSync(f)) fs.unlinkSync(f);
      }
      return send(res, 200, gone.rows.map((r) => ({ name: r.name })));
    }

    // Storage: public reads, uploads, deletes. (Who may write is tested in the database tests.)
    const pub = req.url.match(/^\/storage\/v1\/object\/public\/([^?]+)/);
    if (pub && req.method === "GET") {
      const f = path.join(STORAGE, decodeURIComponent(pub[1]));
      if (!fs.existsSync(f)) return send(res, 404, { message: "not found" });
      res.writeHead(200, { "content-type": "image/webp", "access-control-allow-origin": "*" });
      return fs.createReadStream(f).pipe(res);
    }
    const up = req.url.match(/^\/storage\/v1\/object\/([^?]+)/);
    if (up && (req.method === "POST" || req.method === "PUT")) {
      const key = decodeURIComponent(up[1]);
      const f = path.join(STORAGE, key);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      let body = await readBody(req);
      const m = (req.headers["content-type"] || "").match(/boundary=(.+)$/);
      if (m) {
        const parts = body.toString("latin1").split("--" + m[1]);
        const filePart = parts.find((x) => /filename=/.test(x)) || parts[1];
        body = Buffer.from(filePart.slice(filePart.indexOf("\r\n\r\n") + 4, -2), "latin1");
      }
      fs.writeFileSync(f, body);
      return send(res, 200, { Key: key });
    }
    const del = req.url.match(/^\/storage\/v1\/object\/([^/?]+)$/);
    if (del && req.method === "DELETE") {
      const { prefixes = [] } = JSON.parse((await readBody(req)).toString() || "{}");
      for (const k of prefixes) {
        const f = path.join(STORAGE, del[1], k);
        if (fs.existsSync(f)) fs.unlinkSync(f);
      }
      return send(res, 200, prefixes.map((name) => ({ name })));
    }
    send(res, 404, { message: "not found" });
  })
  .listen(PORT, () => console.log(`gateway on ${PORT}`));
