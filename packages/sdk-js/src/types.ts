// types.ts — shared SDK types. A token's claims are the ONLY shape that exists.
export type AuraRegion = "US" | "EU" | "OTHER";
export interface AuraClaims {
  sub: string; isHuman: true; over13: boolean; over18: boolean;
  region: AuraRegion; iat: number; exp: number; nonce: string;
}
export interface AuraResult {
  valid: boolean;
  reason?: "expired" | "revoked" | "forged";
  isHuman?: boolean; over13?: boolean; over18?: boolean; region?: AuraRegion;
}
export interface AuraClientOptions {
  apiKey: string;
  /** Gateway base URL. Default http://localhost:4200 for local dev. */
  baseUrl?: string;
  /** Injectable fetch for tests and non-browser runtimes. */
  fetchImpl?: typeof fetch;
}
