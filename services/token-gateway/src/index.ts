// index.ts — token-gateway HTTP service. THE BOUNCER: the only public API.
// POST /v1/check, POST /v1/check-code (API key + rate limit + audit),
// GET /health (honest), GET / (signed front page), honeypot maze routes.
// Verification keys: fetched from identity-core (AURA_CORE_URL) when set,
// else the in-process ring for single-process local dev. Revocation is
// checked against identity-core over HTTP in split mode.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createHash } from "node:crypto";
import { KeyRing, getDefaultRing, type PublicKeyRecord } from "../../identity-core/src/keys.ts";
import { isBlocked } from "../../identity-core/src/blocklist.ts";
import { checkAura } from "./check-aura.ts";
import { checkCode } from "./check-code.ts";
import { clientForKey } from "./api-keys.ts";
import { getDefaultRateLimiter } from "./rate-limit.ts";
import { getDefaultAuditLog, logCheck } from "./audit-log.ts";
import { oidcDiscovery } from "./oidc.ts";
import { isHoneypotPath } from "../../decoy-maze/src/honeypot.ts";
import { nextMazePage } from "../../decoy-maze/src/maze.ts";
import { getDefaultBanList } from "../../decoy-maze/src/ban.ts";
import { logIntruder } from "../../decoy-maze/src/intruder-log.ts";
import { rateLimit as mazeRateLimit } from "../../decoy-maze/src/rate-limit.ts";

const PHOENIX_WING = `<svg width="34" height="34" viewBox="0 0 48 48" aria-hidden="true"><path d="M6 40 C14 22 26 10 42 6 C34 12 28 18 24 26 C30 20 36 17 42 16 C33 22 26 30 22 40 C16 34 10 36 6 40 Z" fill="none" stroke="#c9a227" stroke-width="2.4" stroke-linejoin="round"/></svg>`;

export function frontPage(): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Aura — Nemyra Cyber Defense LLC</title>
<style>body{background:#0b0b0f;color:#f2ead8;font-family:Georgia,serif;margin:0;display:grid;place-items:center;min-height:100vh}
main{max-width:560px;padding:48px 24px;text-align:center}h1{font-weight:normal;letter-spacing:.08em}
p{color:#cfc4a8;line-height:1.6}footer{margin-top:56px;color:#c9a227;font-size:14px;letter-spacing:.06em}
code{color:#f2ead8}</style></head><body><main>
${PHOENIX_WING}
<h1>Aura</h1>
<p>Proof, not data. Aura verifies once, then answers yes or no:
human, over 13, over 18, coarse region. Nothing else exists to expose.</p>
<p>API: <code>POST /v1/check</code> · <code>POST /v1/check-code</code> · <code>GET /health</code></p>
<footer>Aura — Nemyra Cyber Defense LLC<br>${PHOENIX_WING}<br>Defend. Protect. Predict.</footer>
</main></body></html>`;
}

export function health() {
  const audit = getDefaultAuditLog();
  return {
    service: "aura-token-gateway", status: "ok",
    mode: process.env.AURA_CORE_URL ? "split (keys from identity-core)" : "single-process local",
    devMode: process.env.AURA_DEV_MODE === "1",
    rateLimitPerMinute: getDefaultRateLimiter().limit,
    auditEntries: audit.length, auditChainValid: audit.verify(),
    verifier: "simulated (no real ID/liveness provider wired)",
  };
}

let cachedRing: { ring: KeyRing; fetchedAt: number } | null = null;
async function verificationRing(forceRefresh: boolean = false): Promise<KeyRing> {
  const coreUrl = process.env.AURA_CORE_URL;
  if (!coreUrl) return getDefaultRing();
  if (!forceRefresh && cachedRing && Date.now() - cachedRing.fetchedAt < 60_000) return cachedRing.ring;
  const res = await fetch(`${coreUrl}/public-keys`, {
    headers: { "x-aura-internal-token": process.env.AURA_INTERNAL_TOKEN ?? "" },
  });
  if (!res.ok) throw new Error(`identity-core public-keys fetch failed: ${res.status}`);
  const body = (await res.json()) as { keys: PublicKeyRecord[] };
  cachedRing = { ring: KeyRing.fromPublicKeys(body.keys), fetchedAt: Date.now() };
  return cachedRing.ring;
}
async function blockedCheck(sub: string): Promise<boolean> {
  const coreUrl = process.env.AURA_CORE_URL;
  if (!coreUrl) return isBlocked(sub);
  const res = await fetch(`${coreUrl}/blocklist/check`, {
    method: "POST", headers: { "content-type": "application/json",
      "x-aura-internal-token": process.env.AURA_INTERNAL_TOKEN ?? "" },
    body: JSON.stringify({ sub }),
  });
  if (!res.ok) throw new Error(`identity-core blocklist check failed: ${res.status}`);
  return Boolean(((await res.json()) as { blocked: boolean }).blocked);
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}
async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

export function createGatewayServer() {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const ip = req.socket.remoteAddress ?? "unknown";
      const fingerprint = createHash("sha256")
        .update(`${ip}|${req.headers["user-agent"] ?? ""}`).digest("hex").slice(0, 16);

      if (req.method === "GET" && url.pathname === "/") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return res.end(frontPage());
      }
      if (req.method === "GET" && url.pathname === "/health") return send(res, 200, health());
      if (req.method === "GET" && url.pathname === "/.well-known/openid-configuration") {
        return send(res, 200, oidcDiscovery(process.env.AURA_PUBLIC_URL ?? "http://localhost:4200"));
      }
      if (req.method === "GET" && url.pathname === "/.well-known/jwks.json") {
        const ring = await verificationRing();
        return send(res, 200, { keys: ring.publicKeys().map((k) => ({ ...k.publicKeyJwk, kid: k.kid, alg: k.alg, use: "sig" })) });
      }

      // Honeypots: maze + intruder log + temporary ban. Report, don't act forever.
      if (isHoneypotPath(url.pathname)) {
        const banList = getDefaultBanList();
        if (banList.isBanned(fingerprint)) return send(res, 403, { error: "temporarily banned; a human can lift this" });
        const mazeLimit = mazeRateLimit(fingerprint);
        logIntruder({ at: new Date().toISOString(), ip, fingerprint, path: url.pathname, tried: req.method ?? "GET" });
        const hit = banList.recordHit(fingerprint);
        logCheck({ at: new Date().toISOString(), clientName: "decoy-maze",
          outcome: hit.banned ? "ban" : "honeypot", detail: url.pathname });
        if (hit.banned) return send(res, 403, { error: "temporarily banned; a human can lift this" });
        if (!mazeLimit.allowed) {
          res.setHeader("retry-after", String(mazeLimit.retryAfterSeconds ?? 10));
          return send(res, 429, { error: "slow down" });
        }
        return send(res, 200, nextMazePage(Number(url.searchParams.get("page") ?? 0)));
      }

      if (req.method === "POST" && (url.pathname === "/v1/check" || url.pathname === "/v1/check-code")) {
        const apiKey = String(req.headers["x-api-key"] ?? "");
        const client = await clientForKey(apiKey);
        if (!client) return send(res, 401, { error: "valid API key required" });
        const limit = getDefaultRateLimiter().check(apiKey);
        if (!limit.allowed) {
          logCheck({ at: new Date().toISOString(), clientName: client.clientName, outcome: "rate_limited" });
          res.setHeader("retry-after", String(limit.retryAfterSeconds ?? 60));
          return send(res, 429, { error: "rate limited", retryAfterSeconds: limit.retryAfterSeconds });
        }
        const body = await readJson(req);
        if (url.pathname === "/v1/check") {
          if (!body.token) return send(res, 400, { error: "token required" });
          let result = await checkAura(String(body.token), {
            ring: await verificationRing(), blocked: blockedCheck, clientName: client.clientName });
          if (!result.valid && result.reason === "forged" && process.env.AURA_CORE_URL) {
            // Key may have rotated since cache: refetch published keys once.
            result = await checkAura(String(body.token), {
              ring: await verificationRing(true), blocked: blockedCheck, clientName: client.clientName, audit: false });
          }
          return send(res, 200, result);
        }
        if (!body.code) return send(res, 400, { error: "code required" });
        const result = await checkCode(String(body.code), { clientName: client.clientName, blocked: blockedCheck });
        return send(res, 200, result);
      }
      return send(res, 404, { error: "not found" });
    } catch (err) {
      return send(res, 500, { error: err instanceof Error ? err.message : "internal error" });
    }
  });
}

export function start(port: number = Number(process.env.TOKEN_GATEWAY_PORT ?? 4200),
                      host: string = process.env.TOKEN_GATEWAY_HOST ?? "127.0.0.1") {
  const server = createGatewayServer();
  server.listen(port, host, () => console.log(`token-gateway listening on ${host}:${port}`));
  return server;
}
if (import.meta.url === `file://${process.argv[1]}`) start();
