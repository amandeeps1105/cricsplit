// Local stand-in for the Supabase API, for the end-to-end tests only.
//   /rest/v1/*     -> PostgREST (which checks the test JWT)
//   /auth/v1/user  -> the user in the test JWT (logins are made by the tests)
//   /storage/v1/*  -> files in a local folder
// Never used in production.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

// Same test-only key as keys.mjs (the stack passes it in).
const SECRET = process.env.E2E_JWT_SECRET || "cricsplit-e2e-only-secret-not-used-anywhere-real";
function sign(claims) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const head = b({ alg: "HS256", typ: "JWT" });
  const body = b({ aud: "authenticated", exp: 4102444800, ...claims });
  return `${head}.${body}.${crypto.createHmac("sha256", SECRET).update(`${head}.${body}`).digest("base64url")}`;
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

http
  .createServer(async (req, res) => {
    if (req.method === "OPTIONS") return send(res, 204);

    if (req.url.startsWith("/auth/v1/user") && req.method === "GET") {
      const token = (req.headers.authorization || "").replace(/^Bearer /, "");
      try {
        const c = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
        if (c.role !== "authenticated") throw new Error("not a user");
        return send(res, 200, {
          id: c.sub, aud: "authenticated", role: "authenticated", phone: c.phone || "",
          app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString(),
        });
      } catch {
        return send(res, 401, { msg: "bad token" });
      }
    }
    if (req.url.startsWith("/auth/v1/logout")) return send(res, 204);

    // Phone login: any number gets "sent" a code; the code is always 123456.
    // Verifying finds or creates the login, like Supabase Auth does.
    if (req.url.startsWith("/auth/v1/otp") && req.method === "POST") {
      await readBody(req);
      return send(res, 200, {});
    }
    if (req.url.startsWith("/auth/v1/verify") && req.method === "POST") {
      const body = JSON.parse((await readBody(req)).toString() || "{}");
      const phone = String(body.phone || "").replace(/\D/g, "");
      if (body.token !== "123456" || !/^\d{10,15}$/.test(phone)) {
        return send(res, 403, { code: "otp_expired", error_code: "otp_expired", msg: "Token has expired or is invalid" });
      }
      const db = process.env.E2E_DB || "cricsplit_e2e";
      const psql = (q) => execFileSync("psql", ["-d", db, "-Atq", "-c", q]).toString().trim();
      let id = psql(`select id from auth.users where phone = '${phone}'`);
      if (!id) id = psql(`insert into auth.users (phone, phone_confirmed_at) values ('${phone}', now()) returning id`);
      const token = sign({ sub: id, role: "authenticated", phone });
      const user = { id, aud: "authenticated", role: "authenticated", phone, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
      return send(res, 200, { access_token: token, refresh_token: "e2e", token_type: "bearer", expires_in: 31536000, expires_at: 4102444800, user });
    }
    if (req.url.startsWith("/auth/v1/user") && req.method === "PUT") {
      const body = JSON.parse((await readBody(req)).toString() || "{}");
      return send(res, 200, { id: "g", aud: "authenticated", role: "authenticated", phone: "", new_phone: body.phone, app_metadata: {}, user_metadata: {} });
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
