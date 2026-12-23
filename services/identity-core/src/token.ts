// token.ts — mint and inspect Aura tokens.
// This is ALL a token ever contains. No name. No DOB. No ID number.
import { randomBytes } from "node:crypto";
import { getDefaultRing, type KeyRing } from "./keys.ts";
import { addToBlocklist, isBlocked } from "./blocklist.ts";
import { calculateAge, mapRegion, type AuraRegion, type VerificationResult } from "./verify.ts";
import { forget } from "./forget.ts";

export interface AuraTokenClaims {
  sub: string; isHuman: true; over13: boolean; over18: boolean;
  region: AuraRegion; iat: number; exp: number; nonce: string;
}
export const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days, then re-verify

export function claimsFromVerification(
  result: VerificationResult, now: number = Date.now(), ttlMs: number = TOKEN_TTL_MS,
): AuraTokenClaims {
  if (result.decision !== "verified" || !result.verifiedHuman) {
    throw new Error(`cannot mint: verification decision is ${result.decision}`);
  }
  return {
    sub: "usr_" + randomBytes(16).toString("hex"),
    isHuman: true, over13: result.over13, over18: result.over18,
    region: result.region, iat: now, exp: now + ttlMs,
    nonce: randomBytes(16).toString("hex"),
  };
}

export function mintFromVerification(
  result: VerificationResult,
  opts: { ring?: KeyRing; now?: number; ttlMs?: number } = {},
): { token: string; sub: string; claims: AuraTokenClaims } {
  const claims = claimsFromVerification(result, opts.now, opts.ttlMs);
  const token = (opts.ring ?? getDefaultRing()).sign(claims);
  return { token, sub: claims.sub, claims };
}

/**
 * Back-compatible mint from raw inputs. The input object is wiped in place
 * after the booleans are computed: the DOB dies here.
 */
export async function mintToken(input: {
  realDateOfBirth: string; countryCode: string; livenessPassed: boolean;
}, opts: { ring?: KeyRing; now?: number } = {}): Promise<{ token: string; sub: string; claims: AuraTokenClaims }> {
  try {
    if (!input.livenessPassed) throw new Error("Not a live human");
    const age = calculateAge(input.realDateOfBirth, opts.now);
    const result: VerificationResult = {
      decision: "verified", verifiedHuman: true,
      over13: age >= 13, over18: age >= 18,
      region: mapRegion(input.countryCode), reasons: [], simulated: true,
    };
    return mintFromVerification(result, opts);
  } finally {
    forget(input as unknown as { [k: string]: unknown });
  }
}

/** Strict claim-shape check: exactly the eight allowed fields, right types. */
export function assertClaimShape(claims: unknown): asserts claims is AuraTokenClaims {
  const c = claims as Record<string, unknown>;
  const allowed = ["sub", "isHuman", "over13", "over18", "region", "iat", "exp", "nonce"];
  for (const key of Object.keys(c)) {
    if (!allowed.includes(key)) throw new Error(`unexpected claim: ${key}`);
  }
  if (typeof c.sub !== "string" || c.isHuman !== true ||
      typeof c.over13 !== "boolean" || typeof c.over18 !== "boolean" ||
      !["US", "EU", "OTHER"].includes(c.region as string) ||
      typeof c.iat !== "number" || typeof c.exp !== "number" ||
      typeof c.nonce !== "string") {
    throw new Error("claim shape invalid");
  }
}

export async function checkToken(signedToken: string,
  opts: { ring?: KeyRing; now?: number; blocked?: (sub: string) => Promise<boolean> } = {}) {
  let claims: AuraTokenClaims;
  try {
    claims = (opts.ring ?? getDefaultRing()).verify<AuraTokenClaims>(signedToken);
    assertClaimShape(claims);
  } catch {
    return { valid: false as const, reason: "forged" as const };
  }
  if ((opts.now ?? Date.now()) > claims.exp) return { valid: false as const, reason: "expired" as const };
  const blocked = opts.blocked ? await opts.blocked(claims.sub) : await isBlocked(claims.sub);
  if (blocked) return { valid: false as const, reason: "revoked" as const };
  return { valid: true as const, isHuman: claims.isHuman, over13: claims.over13,
    over18: claims.over18, region: claims.region, sub: claims.sub, exp: claims.exp };
}

export async function revokeToken(sub: string,
  opts: { operator?: string; reason?: string; expiresAt?: number } = {}) {
  if (!opts.operator) throw new Error("revocation requires a named human operator");
  await addToBlocklist(sub, opts);
  return { revoked: true };
}
