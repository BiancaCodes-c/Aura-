// revoke.ts — kill a token via the blocklist. No identity needed, none kept.
// A named human operator is required: the machine never decides alone.
import { addToBlocklist, isBlocked } from "./blocklist.ts";
export async function revokeToken(sub: string,
  opts: { operator: string; reason?: string; expiresAt?: number }): Promise<void> {
  if (!opts?.operator) throw new Error("revocation requires a named human operator");
  await addToBlocklist(sub, opts);
}
export async function isRevoked(sub: string): Promise<boolean> { return isBlocked(sub); }
