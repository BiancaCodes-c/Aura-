// verify.ts — ID + liveness -> booleans only. THE ONLY module that ever
// sees identity material, and it keeps nothing.
// SIMULATED: there is no real document-authenticity or liveness vendor
// wired in. SimulatedIdentityVerifier accepts a SYNTHETIC document object
// (test data only) and applies the real decision rules around it: age
// bands, coarse region, and the design signature that the machine never
// decides alone. Borderline input returns needs_human_review for a named
// human; it is never auto-approved and never auto-denied into a token.
// A production verifier (document OCR + liveness provider) implements
// IdentityVerifier and replaces the simulated one. That choice, and its
// cost/privacy terms, is Bianca's decision. Refuses to run as "production"
// unless AURA_ALLOW_SIMULATED_VERIFIER=1 is set explicitly.

export type AuraRegion = "US" | "EU" | "OTHER";
export type VerificationDecision = "verified" | "rejected" | "needs_human_review";

export interface VerificationResult {
  decision: VerificationDecision;
  verifiedHuman: boolean;
  over13: boolean;
  over18: boolean;
  region: AuraRegion;
  reasons: string[];
  simulated: boolean;
}

/** Synthetic document shape for the simulated verifier. Test data only. */
export interface SyntheticDocument {
  dateOfBirth: string; // YYYY-MM-DD, synthetic
  countryCode: string; // ISO 3166 alpha-2
  documentAuthentic: boolean;
  livenessPassed: boolean;
  portraitMatchScore?: number; // 0..1, synthetic
}

export interface IdentityVerifier {
  readonly simulated: boolean;
  verify(doc: SyntheticDocument, now?: number): Promise<VerificationResult>;
}

const EU_COUNTRIES = new Set([
  "AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT",
  "LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE",
]);

export function mapRegion(countryCode: string): AuraRegion {
  const code = countryCode.toUpperCase();
  if (code === "US") return "US";
  if (EU_COUNTRIES.has(code)) return "EU";
  return "OTHER";
}

export function calculateAge(dateOfBirth: string, now: number = Date.now()): number {
  const birth = new Date(`${dateOfBirth}T00:00:00Z`);
  if (Number.isNaN(birth.getTime())) throw new Error("invalid date of birth");
  const at = new Date(now);
  let age = at.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    at.getUTCMonth() < birth.getUTCMonth() ||
    (at.getUTCMonth() === birth.getUTCMonth() && at.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age--;
  return age;
}

export class SimulatedIdentityVerifier implements IdentityVerifier {
  readonly simulated = true;
  async verify(doc: SyntheticDocument, now: number = Date.now()): Promise<VerificationResult> {
    if (process.env.NODE_ENV === "production" && process.env.AURA_ALLOW_SIMULATED_VERIFIER !== "1") {
      throw new Error("simulated verifier refused in production: wire a real identity provider first");
    }
    const reasons: string[] = [];
    const region = mapRegion(doc.countryCode ?? "");
    let age: number;
    try { age = calculateAge(doc.dateOfBirth, now); }
    catch {
      return { decision: "needs_human_review", verifiedHuman: false, over13: false,
        over18: false, region, reasons: ["date of birth unreadable"], simulated: true };
    }
    if (!doc.documentAuthentic) reasons.push("document authenticity not established");
    if (!doc.livenessPassed) reasons.push("liveness not established");
    const score = doc.portraitMatchScore;
    if (score !== undefined && score < 0.8) reasons.push("portrait match below threshold");
    if (reasons.length > 0) {
      // Machine never decides alone on a borderline case: a named human reviews.
      return { decision: "needs_human_review", verifiedHuman: false,
        over13: age >= 13, over18: age >= 18, region, reasons, simulated: true };
    }
    return { decision: "verified", verifiedHuman: true,
      over13: age >= 13, over18: age >= 18, region, reasons: [], simulated: true };
  }
}

const defaultVerifier: IdentityVerifier = new SimulatedIdentityVerifier();

export async function verifyIdentity(
  doc: SyntheticDocument, now: number = Date.now(),
): Promise<VerificationResult> {
  return defaultVerifier.verify(doc, now);
}
