// check-region.ts — ONLY a coarse region. No city, ever.
import { checkAura, type CheckDeps } from "./check-aura.ts";
export async function checkRegion(token: string, deps: CheckDeps = {}): Promise<{ valid: boolean; region: string | null }> {
  const r = await checkAura(token, deps);
  return { valid: r.valid, region: r.valid ? (r.region ?? null) : null };
}
