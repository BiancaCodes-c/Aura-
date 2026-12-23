// try-replay-token.test.ts — captured token replayed after expiry and
// after revocation. Both must fail. (A valid token may be checked more
// than once while valid; that is the design, expiry + revocation bound it.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { KeyRing } from "../../services/identity-core/src/keys.ts";
import { mintFromVerification } from "../../services/identity-core/src/token.ts";
import { Blocklist } from "../../services/identity-core/src/blocklist.ts";
import { checkAura } from "../../services/token-gateway/src/check-aura.ts";
import type { VerificationResult } from "../../services/identity-core/src/verify.ts";
const verified: VerificationResult = { decision: "verified", verifiedHuman: true,
  over13: true, over18: true, region: "US", reasons: [], simulated: true };

test("replay after expiry fails", async () => {
  const ring = KeyRing.withFreshKey();
  const now = Date.now();
  const { token } = mintFromVerification(verified, { ring, now, ttlMs: 1000 });
  assert.equal((await checkAura(token, { ring, now, audit: false })).valid, true);
  assert.deepEqual(await checkAura(token, { ring, now: now + 2000, audit: false }),
    { valid: false, reason: "expired" });
});

test("replay after revocation fails", async () => {
  const ring = KeyRing.withFreshKey();
  const list = new Blocklist();
  const { token, sub } = mintFromVerification(verified, { ring });
  const blocked = async (s: string) => list.isBlocked(s);
  assert.equal((await checkAura(token, { ring, blocked, audit: false })).valid, true);
  list.add({ sub, revokedAt: Date.now(), expiresAt: Date.now() + 60_000,
    operator: "Bianca", reason: "captured token" });
  assert.deepEqual(await checkAura(token, { ring, blocked, audit: false }),
    { valid: false, reason: "revoked" });
});
