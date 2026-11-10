// Test-only signing key for the local stack (never used anywhere real).
import crypto from "node:crypto";

export const JWT_SECRET = "cricsplit-e2e-only-secret-not-used-anywhere-real";

export function sign(claims) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const head = b({ alg: "HS256", typ: "JWT" });
  const body = b({ aud: "authenticated", exp: 4102444800, ...claims });
  const sig = crypto.createHmac("sha256", JWT_SECRET).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}

export const ANON_KEY = sign({ role: "anon" });

// `node keys.mjs` prints shell exports for the app build.
if (process.argv[1] && process.argv[1].endsWith("keys.mjs")) {
  console.log(`export E2E_JWT_SECRET='${JWT_SECRET}'`);
  console.log(`export E2E_ANON_KEY='${ANON_KEY}'`);
}
