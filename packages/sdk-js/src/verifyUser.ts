// verifyUser.ts — the ONE function platforms drop in.
// verifyUser(aura, token) -> { valid, isHuman, over13, over18 }
import type { Aura } from "./index.ts";
export interface VerifyUserResult { valid: boolean; isHuman: boolean; over13: boolean; over18: boolean; }
export async function verifyUser(aura: Aura, token: string): Promise<VerifyUserResult> {
  const r = await aura.check(token);
  return { valid: r.valid, isHuman: r.valid ? !!r.isHuman : false,
    over13: r.valid ? !!r.over13 : false, over18: r.valid ? !!r.over18 : false };
}
