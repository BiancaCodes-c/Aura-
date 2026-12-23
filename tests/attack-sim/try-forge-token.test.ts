// try-forge-token.test.ts — attacker signs claims with their own key,
// and also tampers a real payload. Gateway must reject both.
import { test } from "node:test";
import assert from "node:assert/strict";
import { KeyRing } from "../../services/identity-core/src/keys.ts";
import { mintFromVerification } from "../../services/identity-core/src/token.ts";
import { checkAura } from "../../services/token-gateway/src/check-aura.ts";
import type { VerificationResult } from "../../services/identity-core/src/verify.ts";
const verified: VerificationResult = { decision: "verified", verifiedHuman: true,
  over13: true, over18: false, region: "US", reasons: [], simulated: true };

test("forged token signed by attacker key is rejected", async () => {
  const realRing = KeyRing.withFreshKey();
  const attackerRing = KeyRing.withFreshKey();
  const { token: forged } = mintFromVerification(
    { ...verified, over18: true }, { ring: attackerRing });
  assert.deepEqual(await checkAura(forged, { ring: realRing, audit: false }),
    { valid: false, reason: "forged" });
});

test("tampered payload (over18 flipped) is rejected", async () => {
  const ring = KeyRing.withFreshKey();
  const { token } = mintFromVerification(verified, { ring });
  const [header, payload, sig] = token.split(".");
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  claims.over18 = true;
  const tampered = `${header}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${sig}`;
  assert.deepEqual(await checkAura(tampered, { ring, audit: false }),
    { valid: false, reason: "forged" });
  assert.equal((await checkAura(token, { ring, audit: false })).over18, false);
});
