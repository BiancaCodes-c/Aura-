// try-steal-id.test.ts — breach after minting. Expected: nothing stored.
// Token payload, audit log, and temp-store are searched for ID material.
import { test } from "node:test";
import assert from "node:assert/strict";
process.env.AURA_DEV_MODE = "1";
const { verifyIdentity } = await import("../../services/identity-core/src/verify.ts");
const { mintFromVerification } = await import("../../services/identity-core/src/token.ts");
const { TempStore } = await import("../../services/vault/src/temp-store.ts");
const { HashChainedAuditLog } = await import("../../services/token-gateway/src/audit-log.ts");
const { checkAura } = await import("../../services/token-gateway/src/check-aura.ts");

test("after mint, no ID material exists in token, audit, or temp-store", async () => {
  const doc = { dateOfBirth: "1990-06-15", countryCode: "US",
    documentAuthentic: true, livenessPassed: true };
  const store = new TempStore(60);
  store.put("verify-1", JSON.stringify(doc));
  const result = await verifyIdentity(doc);
  const { token } = mintFromVerification(result);
  store.drop("verify-1");
  const audit = new HashChainedAuditLog();
  audit.append({ at: new Date().toISOString(), clientName: "identity-core", outcome: "deletion_receipt" });
  await checkAura(token, { clientName: "app" });

  const haystacks = [
    Buffer.from(token.split(".")[1], "base64url").toString("utf8"),
    JSON.stringify(audit.all()),
    JSON.stringify({ size: store.size, has: store.has("verify-1") }),
  ].join("\n");
  for (const needle of ["1990", "06-15", "dateOfBirth", "documentAuthentic"]) {
    assert.ok(!haystacks.includes(needle), `found ${needle} after mint`);
  }
  assert.equal(store.size, 0);
});
