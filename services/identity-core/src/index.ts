// index.ts — identity-core HTTP service. THE VAULT.
// Internal only: binds 127.0.0.1 by default, never published to the host in
// compose. Routes: GET /health, GET /public-keys, POST /verify (simulated
// verifier until a real provider is wired), POST /revoke (named human),
// POST /blocklist/check, POST /keys/rotate (named human).
// If AURA_INTERNAL_TOKEN is set, every route except /health requires it.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { getDefaultRing, rotateKeys } from "./keys.ts";
import { verifyIdentity, type SyntheticDocument } from "./verify.ts";
import { mintFromVerification } from "./token.ts";
import { forget } from "./forget.ts";
import { getDefaultBlocklist, addToBlocklist, isBlocked } from "./blocklist.ts";
import { getDefaultTempStore } from "../../vault/src/temp-store.ts";
import { logCheck } from "../../token-gateway/src/audit-log.ts";

export function health() {
  return {
    service: "aura-identity-core", status: "ok",
    verifier: "simulated (no real ID/liveness provider wired)",
    signingKid: getDefaultRing().currentKid,
    keysPersisted: Boolean(process.env.AURA_KEYRING_PATH),
    blocklistSize: getDefaultBlocklist().size,
    tempStoreSize: getDefaultTempStore().size,
    rawIdRetentionSecondsMax: 60,
  };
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
function authorized(req: IncomingMessage): boolean {
  const token = process.env.AURA_INTERNAL_TOKEN;
  if (!token) return process.env.AURA_DEV_MODE === "1";
  return req.headers["x-aura-internal-token"] === token;
}

export function createIdentityCoreServer() {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (req.method === "GET" && url.pathname === "/health") return send(res, 200, health());
      if (!authorized(req)) return send(res, 401, { error: "internal token required" });

      if (req.method === "GET" && url.pathname === "/public-keys") {
        return send(res, 200, { keys: getDefaultRing().publicKeys() });
      }
      if (req.method === "POST" && url.pathname === "/verify") {
        const body = await readJson(req) as unknown as SyntheticDocument & Record<string, unknown>;
        const tempKey = `verify-${randomUUID()}`;
        const store = getDefaultTempStore();
        store.put(tempKey, JSON.stringify(body)); // encrypted, 60s TTL ceiling
        try {
          const result = await verifyIdentity(body);
          if (result.decision !== "verified") {
            return send(res, 200, { decision: result.decision, reasons: result.reasons, simulated: true });
          }
          const minted = mintFromVerification(result);
          return send(res, 200, { decision: "verified", token: minted.token, sub: minted.sub,
            claims: { isHuman: true, over13: minted.claims.over13, over18: minted.claims.over18,
              region: minted.claims.region, exp: minted.claims.exp }, simulated: true });
        } finally {
          // Forget: drop temp-store entry at mint, wipe the request object,
          // and receipt the deletion in the hash-chained audit log.
          store.drop(tempKey);
          forget(body as { [k: string]: unknown });
          logCheck({ at: new Date().toISOString(), clientName: "identity-core",
            outcome: "deletion_receipt", detail: "raw ID material dropped at mint" });
        }
      }
      if (req.method === "POST" && url.pathname === "/revoke") {
        const body = await readJson(req);
        if (!body.sub || !body.operator) return send(res, 400, { error: "sub and named operator required" });
        await addToBlocklist(String(body.sub), { operator: String(body.operator),
          reason: String(body.reason ?? "revoked"),
          expiresAt: typeof body.expiresAt === "number" ? body.expiresAt : undefined });
        logCheck({ at: new Date().toISOString(), clientName: "identity-core", outcome: "revocation",
          detail: `operator ${String(body.operator)}` });
        return send(res, 200, { revoked: true });
      }
      if (req.method === "POST" && url.pathname === "/blocklist/check") {
        const body = await readJson(req);
        return send(res, 200, { blocked: await isBlocked(String(body.sub ?? "")) });
      }
      if (req.method === "POST" && url.pathname === "/keys/rotate") {
        const body = await readJson(req);
        if (!body.operator) return send(res, 400, { error: "named operator required" });
        const kid = await rotateKeys();
        logCheck({ at: new Date().toISOString(), clientName: "identity-core", outcome: "key_rotation",
          detail: `operator ${String(body.operator)} new kid ${kid}` });
        return send(res, 200, { rotated: true, kid });
      }
      return send(res, 404, { error: "not found" });
    } catch (err) {
      return send(res, 500, { error: err instanceof Error ? err.message : "internal error" });
    }
  });
}

export function start(port: number = Number(process.env.IDENTITY_CORE_PORT ?? 4100),
                      host: string = process.env.IDENTITY_CORE_HOST ?? "127.0.0.1") {
  const server = createIdentityCoreServer();
  server.listen(port, host, () => console.log(`identity-core listening on ${host}:${port} (internal only)`));
  return server;
}
if (import.meta.url === `file://${process.argv[1]}`) start();
