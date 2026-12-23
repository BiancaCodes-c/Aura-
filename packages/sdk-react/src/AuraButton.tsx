// AuraButton.tsx — <AuraButton onVerified={...} />
// Drop it in; the user verifies once; you get proof, not data.
// HONEST STATUS: local package, not published. The button runs the
// onVerify handler you supply (for example: open your verifier page, or
// call your server which calls aura.check(token)). It does not collect
// ID material itself, and neither should your page.
import * as React from "react";
import type { AuraResult } from "../../sdk-js/src/types";
import { labelFor, stateForResult, type ButtonState } from "./button-logic";

export interface AuraButtonProps {
  /** Run your verification step; resolve with the gateway AuraResult. */
  onVerify: () => Promise<AuraResult>;
  onVerified?: (result: AuraResult) => void;
  onError?: (error: unknown) => void;
  label?: string;
  disabled?: boolean;
}

export function AuraButton(props: AuraButtonProps) {
  const [state, setState] = React.useState<ButtonState>("idle");
  async function handleClick() {
    setState("working");
    try {
      const result = await props.onVerify();
      setState(stateForResult(result));
      if (result.valid) props.onVerified?.(result);
    } catch (err) {
      setState("failed");
      props.onError?.(err);
    }
  }
  return (
    <span>
      <button type="button" onClick={handleClick}
        disabled={props.disabled || state === "working" || state === "verified"}>
        {labelFor(state, props.label)}
      </button>
      <small style={{ display: "block", marginTop: 6, opacity: 0.75 }}>
        Aura — Nemyra Cyber Defense LLC · Defend. Protect. Predict.
      </small>
    </span>
  );
}
export default AuraButton;
