// generate-code.ts — a 6-digit code, expires in 60 seconds.
import { getDefaultCodeStore, type CodeClaims } from "./store.ts";
export async function generateCode(sub: string, claims: CodeClaims):
  Promise<{ code: string; expiresInSeconds: number }> {
  return getDefaultCodeStore().generate(sub, claims);
}
