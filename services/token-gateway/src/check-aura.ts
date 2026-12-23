// check-aura.ts — POST /v1/check logic: token in, yes/no claims out.
// Verifies signature against published public keys, expiry, claim shape,
// and revocation. Nothing else crosses this line. Every check is written
// to the hash-chained audit log with outcome only, no user data.
import { KeyRing, getDefaultRing } from "../../identity-core/src/keys.ts";
import { assertClaimShape, type AuraTokenClaims } from "../../identity-core/src/token.ts";
import { isBlocked } from "../../identity-core/src/blocklist.ts";
import { logCheck } from "./audit-log.ts";

export interface AuraResult {
  valid: boolean;
  reason?: "expired" | "revoked" | "forged";
  isHuman?: boolean; over13?: boolean; over18?: boolean;
  region?: "US" | "EU" | "OTHER";
}
export interface CheckDeps {
  ring?: KeyRing;
  blocked?: (sub: string) => Promise<boolean>;
  now?: number;
  clientName?: string;
  audit?: boolean;
}
export async function checkAura(token: string, deps: CheckDeps = {}): Promise<AuraResult> {
  const clientName = deps.clientName ?? "unknown";
  const finish = (result: AuraResult): AuraResult => {
    if (deps.audit !== false) {
      logCheck({ at: new Date(deps.now ?? Date.now()).toISOString(), clientName,
        outcome: result.valid ? "valid" : (result.reason ?? "forged") });
    }
    return result;
  };
  let claims: AuraTokenClaims;
  try {
    claims = (deps.ring ?? getDefaultRing()).verify<AuraTokenClaims>(token);
    assertClaimShape(claims);
  } catch { return finish({ valid: false, reason: "forged" }); }
  if ((deps.now ?? Date.now()) > claims.exp) return finish({ valid: false, reason: "expired" });
  const blocked = deps.blocked ? await deps.blocked(claims.sub) : await isBlocked(claims.sub);
  if (blocked) return finish({ valid: false, reason: "revoked" });
  return finish({ valid: true, isHuman: claims.isHuman, over13: claims.over13,
    over18: claims.over18, region: claims.region });
}
