// check-age.ts — ONLY booleans. No birthdate ever leaves identity-core.
import { checkAura, type CheckDeps } from "./check-aura.ts";
export interface AgeCheck { valid: boolean; over13: boolean; over18: boolean; }
export async function checkAge(token: string, deps: CheckDeps = {}): Promise<AgeCheck> {
  const r = await checkAura(token, deps);
  return { valid: r.valid, over13: r.valid ? !!r.over13 : false, over18: r.valid ? !!r.over18 : false };
}
