// redeem-code.ts — code -> claims, then the code BURNS. One use, ever.
import { getDefaultCodeStore } from "./store.ts";
export async function redeemCode(code: string) {
  const redeemed = getDefaultCodeStore().redeem(code);
  if (!redeemed) return { valid: false as const };
  const { sub: _sub, ...claims } = redeemed;
  return { valid: true as const, ...claims };
}
