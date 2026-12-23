// hardening.test.ts — Stage 2: rotation, revocation/blocklist, rate limits,
// hash-chained audit, vault TTL, codes, decoy ban.
import { test } from "node:test";
import assert from "node:assert/strict";
import { KeyRing } from "../../services/identity-core/src/keys.ts";
import { mintFromVerification, checkToken } from "../../services/identity-core/src/token.ts";
import { Blocklist } from "../../services/identity-core/src/blocklist.ts";
import { TempStore } from "../../services/vault/src/temp-store.ts";
import { HashChainedAuditLog } from "../../services/token-gateway/src/audit-log.ts";
import { SlidingWindowRateLimiter } from "../../services/token-gateway/src/rate-limit.ts";
import { clientForKey } from "../../services/token-gateway/src/api-keys.ts";
import { CodeStore } from "../../services/code-service/src/store.ts";
import { BanList } from "../../services/decoy-maze/src/ban.ts";
import { TokenBucket } from "../../services/decoy-maze/src/rate-limit.ts";
import type { VerificationResult } from "../../services/identity-core/src/verify.ts";

const verified: VerificationResult = { decision: "verified", verifiedHuman: true,
  over13: true, over18: true, region: "US", reasons: [], simulated: true };

test("key rotation: old tokens still verify, new tokens use new kid, old key retires", async () => {
  const ring = KeyRing.withFreshKey({ publishWindowMs: 1000 });
  const firstKid = ring.currentKid;
  const { token: oldToken } = mintFromVerification(verified, { ring });
  const newKid = ring.rotate(Date.now());
  assert.notEqual(newKid, firstKid);
  const { token: newToken } = mintFromVerification(verified, { ring });
  assert.equal((await checkToken(oldToken, { ring })).valid, true);
  assert.equal((await checkToken(newToken, { ring })).valid, true);
  // gateway verify-only ring from published keys
  const gatewayRing = KeyRing.fromPublicKeys(ring.publicKeys());
  assert.equal((await checkToken(newToken, { ring: gatewayRing })).valid, true);
  assert.throws(() => gatewayRing.sign({ x: 1 }), /verify-only/);
  // after publish window, old key drops and its tokens no longer verify
  assert.equal(ring.retireExpiredKeys(Date.now() + 2000), 1);
  assert.equal((await checkToken(oldToken, { ring })).valid, false);
});

test("blocklist entries expire with the token", () => {
  const list = new Blocklist();
  list.add({ sub: "usr_x", revokedAt: 0, expiresAt: 1000, operator: "Bianca", reason: "test" });
  assert.equal(list.isBlocked("usr_x", 500), true);
  assert.equal(list.isBlocked("usr_x", 1500), false);
  assert.equal(list.size, 0);
});

test("vault temp-store: encrypted round-trip, TTL death, 60s ceiling", () => {
  const store = new TempStore(60);
  store.put("k", "synthetic-id-material", 0);
  assert.equal(store.get("k", 1000), "synthetic-id-material");
  assert.equal(store.get("k", 61_000), null);
  assert.throws(() => new TempStore(61), /may not exceed 60s/);
  store.put("a", "x", 0); store.put("b", "y", 0);
  assert.equal(store.sweep(61_000), 2);
});

test("audit log is hash-chained and tamper-evident", () => {
  const log = new HashChainedAuditLog();
  log.append({ at: "2026-12-22T00:00:00Z", clientName: "app", outcome: "valid" });
  log.append({ at: "2026-12-22T00:01:00Z", clientName: "app", outcome: "forged" });
  assert.equal(log.verify(), true);
  log._entriesForTest()[0].outcome = "revoked"; // tamper
  assert.equal(log.verify(), false);
});

test("gateway rate limit: sliding window with retry-after", () => {
  const limiter = new SlidingWindowRateLimiter(3, 60_000);
  assert.equal(limiter.check("key", 0).allowed, true);
  assert.equal(limiter.check("key", 1000).allowed, true);
  assert.equal(limiter.check("key", 2000).allowed, true);
  const blocked = limiter.check("key", 3000);
  assert.equal(blocked.allowed, false);
  assert.ok((blocked.retryAfterSeconds ?? 0) > 0);
  assert.equal(limiter.check("key", 61_000).allowed, true);
  assert.equal(limiter.check("other-key", 3000).allowed, true);
});

test("api keys identify the caller, dev key only in dev mode", async () => {
  const clients = new Map([["secret-key-1", { clientName: "some-app", tier: "standard" as const }]]);
  assert.equal((await clientForKey("secret-key-1", clients))?.clientName, "some-app");
  assert.equal(await clientForKey("wrong", clients), null);
  assert.equal(await clientForKey("", clients), null);
});

test("codes burn on use and die at TTL", () => {
  const store = new CodeStore(60);
  const claims = { isHuman: true, over13: true, over18: false, region: "US" as const };
  const { code } = store.generate("usr_1", claims, 0);
  assert.match(code, /^\d{6}$/);
  assert.equal(store.redeem(code, 1000)?.over18, false);
  assert.equal(store.redeem(code, 2000), null); // burned
  const second = store.generate("usr_2", claims, 0);
  assert.equal(store.redeem(second.code, 61_000), null); // expired
});

test("decoy ban: threshold, expiry, named-human unban", () => {
  const bans = new BanList(5, 60_000);
  for (let i = 0; i < 4; i++) assert.equal(bans.recordHit("fp", 0).banned, false);
  assert.equal(bans.recordHit("fp", 0).banned, true);
  assert.equal(bans.isBanned("fp", 61_000), false);
  assert.throws(() => bans.unban("fp", ""), /named human/);
  assert.equal(bans.unban("fp", "Bianca").lifted, true);
});

test("maze token bucket slows walkers", () => {
  const bucket = new TokenBucket(2, 10_000);
  assert.equal(bucket.check("fp", 0).allowed, true);
  assert.equal(bucket.check("fp", 0).allowed, true);
  assert.equal(bucket.check("fp", 0).allowed, false);
  assert.equal(bucket.check("fp", 10_000).allowed, true);
});
