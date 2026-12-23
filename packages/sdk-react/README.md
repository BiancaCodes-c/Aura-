# @aura/sdk-react (local, not published)

```tsx
import { AuraButton } from "@aura/sdk-react";

<AuraButton
  onVerify={async () => {
    // Your server calls aura.check(token) with your API key.
    // Never put the API key in browser code.
    const res = await fetch("/api/aura-check", { method: "POST" });
    return res.json();
  }}
  onVerified={(result) => {
    if (result.over18) enter();
  }}
  onError={(err) => showKindError(err)}
/>
```

The button shows working, verified, and try-again states. It collects no
ID material. Verification in identity-core is currently simulated; no real
identity provider is wired yet.

Aura — Nemyra Cyber Defense LLC. Defend. Protect. Predict.
