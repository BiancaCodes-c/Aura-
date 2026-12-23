// check-human.ts — ONLY: verified human? true / false.
import { checkAura, type CheckDeps } from "./check-aura.ts";
export async function checkHuman(token: string, deps: CheckDeps = {}): Promise<{ valid: boolean; verifiedHuman: boolean }> {
  const r = await checkAura(token, deps);
  return { valid: r.valid, verifiedHuman: r.valid ? !!r.isHuman : false };
}
