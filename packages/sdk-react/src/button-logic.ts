// button-logic.ts — pure state logic for AuraButton, testable without React.
import type { AuraResult } from "../../sdk-js/src/types.ts";
export type ButtonState = "idle" | "working" | "verified" | "failed";
export function labelFor(state: ButtonState, label?: string): string {
  if (label) return label;
  switch (state) {
    case "working": return "Verifying...";
    case "verified": return "Verified with Aura";
    case "failed": return "Try again";
    default: return "Verify with Aura";
  }
}
export function stateForResult(result: AuraResult): ButtonState {
  return result.valid ? "verified" : "failed";
}
