// full-flow.test.ts — the whole story: verify -> mint -> forget ->
// gateway check -> revoke (named human) -> check fails. Plus HTTP servers.
import { test } from "node:test";
import assert from "node:assert/strict";
process.env.AURA_DEV_MODE = "1";
const { verifyIdentity } = await import("../../services/identity-core/src/verify.ts");
const { mintFromVerification } = await import("../../services/identity-core/src/token.ts");
const { checkAura } = await import("../../services/token-gateway/src/check-aura.ts");
const { checkAge } = await import("../../services/token-gateway/src/check-age.ts");
const { checkHuman } = await import("../../services/token-gateway/src/check-human.ts");
const { checkRegion } = await import("../../services/token-gateway/src/check-region.ts");
const { revokeToken } = await import("../../services/identity-core/src/revoke.ts");
const { getDefaultTempStore } = await import("../../services/vault/src/temp-store.ts");
const { getDefaultAuditLog } = await import("../../services/token-gateway/src/audit-log.ts");

test("verify -> mint -> check -> revoke -> check fails", async () => {
  const doc = { dateOfBirth: "1990-06-15", countryCode: "DE",
    documentAuthentic: true, livenessPassed: true, portraitMatchScore: 0.95 };
  const store = getDefaultTempStore();
  store.put("flow-temp", JSON.stringify(doc));
  const result = await verifyIdentity(doc);
  assert.equal(result.decision, "verified");
  assert.equal(result.simulated, true);
  const { token, sub } = mintFromVerification(result);
  store.drop("flow-temp"); // dropped at mint, long before 60s TTL
  assert.equal(store.has("flow-temp"), false);

  const checked = await checkAura(token, { clientName: "test" });
  assert.deepEqual(checked, { valid: true, isHuman: true, over13: true, over18: true, region: "EU" });
  assert.deepEqual(await checkAge(token), { valid: true, over13: true, over18: true });
  assert.deepEqual(await checkHuman(token), { valid: true, verifiedHuman: true });
  assert.deepEqual(await checkRegion(token), { valid: true, region: "EU" });

  await assert.rejects(() => revokeToken(sub, { operator: "" }), /named human/);
  await revokeToken(sub, { operator: "Bianca", reason: "test revocation" });
  assert.deepEqual(await checkAura(token), { valid: false, reason: "revoked" });
  assert.equal(getDefaultAuditLog().verify(), true);
});

test("borderline verification goes to a human, never auto-mints", async () => {
  const result = await verifyIdentity({ dateOfBirth: "2015-01-01", countryCode: "US",
    documentAuthentic: true, livenessPassed: false });
  assert.equal(result.decision, "needs_human_review");
  assert.throws(() => mintFromVerification(result), /cannot mint/);
});

test("under-18 claims are honest booleans", async () => {
  const result = await verifyIdentity({ dateOfBirth: "2012-01-01", countryCode: "US",
    documentAuthentic: true, livenessPassed: true });
  const { token } = mintFromVerification(result);
  const checked = await checkAura(token);
  assert.equal(checked.valid, true);
  assert.equal(checked.over18, false);
});

test("HTTP: core verify -> gateway check -> honeypot maze -> health", async () => {
  const { createIdentityCoreServer } = await import("../../services/identity-core/src/index.ts");
  const { createGatewayServer, frontPage } = await import("../../services/token-gateway/src/index.ts");
  const core = createIdentityCoreServer();
  const gateway = createGatewayServer();
  await Promise.all([
    new Promise<void>((r) => core.listen(0, "127.0.0.1", r)),
    new Promise<void>((r) => gateway.listen(0, "127.0.0.1", r)),
  ]);
  try {
    const corePort = (core.address() as { port: number }).port;
    const gwPort = (gateway.address() as { port: number }).port;
    const verifyRes = await fetch(`http://127.0.0.1:${corePort}/verify`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ dateOfBirth: "1985-03-03", countryCode: "US",
        documentAuthentic: true, livenessPassed: true }),
    });
    const verified = await verifyRes.json() as { decision: string; token: string; simulated: boolean };
    assert.equal(verified.decision, "verified");
    assert.equal(verified.simulated, true);

    const noKey = await fetch(`http://127.0.0.1:${gwPort}/v1/check`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: verified.token }) });
    assert.equal(noKey.status, 401);

    const checkRes = await fetch(`http://127.0.0.1:${gwPort}/v1/check`, {
      method: "POST", headers: { "content-type": "application/json", "x-api-key": "dev-local-key" },
      body: JSON.stringify({ token: verified.token }) });
    assert.deepEqual(await checkRes.json(),
      { valid: true, isHuman: true, over13: true, over18: true, region: "US" });

    const maze = await fetch(`http://127.0.0.1:${gwPort}/v1/ids?page=0`);
    assert.equal(maze.status, 200);
    assert.equal((await maze.json() as { totalPages: number }).totalPages, 9999);

    const health = await (await fetch(`http://127.0.0.1:${gwPort}/health`)).json() as
      { auditChainValid: boolean; verifier: string };
    assert.equal(health.auditChainValid, true);
    assert.match(health.verifier, /simulated/);

    assert.match(frontPage(), /Aura — Nemyra Cyber Defense LLC/);
    assert.match(frontPage(), /Defend\. Protect\. Predict\./);
  } finally {
    core.close(); gateway.close();
  }
});
