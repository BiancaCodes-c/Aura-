// check-code.ts — POST /v1/check-code: a 6-digit code becomes an AuraResult.
// Codes burn on use (code-service). Revocation is re-checked at redeem time.
import type { AuraResult } from "./check-aura.ts";
import { getDefaultCodeStore } from "../../code-service/src/store.ts";
import { isBlocked } from "../../identity-core/src/blocklist.ts";
import { logCheck } from "./audit-log.ts";
export async function checkCode(code: string,
  deps: { clientName?: string; blocked?: (sub: string) => Promise<boolean> } = {}): Promise<AuraResult> {
  const redeemed = getDefaultCodeStore().redeem(code);
  const clientName = deps.clientName ?? "unknown";
  if (!redeemed) {
    logCheck({ at: new Date().toISOString(), clientName, outcome: "forged", detail: "code redeem failed" });
    return { valid: false, reason: "forged" };
  }
  const blocked = deps.blocked ? await deps.blocked(redeemed.sub) : await isBlocked(redeemed.sub);
  if (blocked) {
    logCheck({ at: new Date().toISOString(), clientName, outcome: "revoked", detail: "code for revoked sub" });
    return { valid: false, reason: "revoked" };
  }
  logCheck({ at: new Date().toISOString(), clientName, outcome: "valid", detail: "code redeem" });
  return { valid: true, isHuman: redeemed.isHuman, over13: redeemed.over13,
    over18: redeemed.over18, region: redeemed.region };
}
