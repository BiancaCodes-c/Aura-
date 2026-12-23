# @aura/sdk (local, not published)

Proof, not data. Your app asks yes or no. Aura answers yes or no.
You never touch an ID, a birthdate, or a photo.

## Honest status

Local package inside the Aura scaffold. Not on npm. It talks to a running
Aura token-gateway. Verification itself (ID check plus liveness) is
currently simulated in identity-core; no real identity provider is wired
yet. Do not use this with real users until that changes.

## Use

```ts
import { Aura } from "@aura/sdk";
import { verifyUser } from "@aura/sdk/verifyUser";

const aura = new Aura({
  apiKey: process.env.AURA_API_KEY,       // identifies your app, never the user
  baseUrl: "http://localhost:4200",       // your token-gateway
});

const result = await aura.check(tokenFromUser);
// { valid: true, isHuman: true, over13: true, over18: true, region: "US" }
// or { valid: false, reason: "expired" | "revoked" | "forged" }

const gate = await verifyUser(aura, tokenFromUser);
if (!gate.valid || !gate.over18) {
  // keep them out, kindly
}

// No browser (games, Discord, TV): 6-digit code, burns on use.
const byCode = await aura.checkCode("123456");
```

Errors throw `AuraError` with the gateway status when there is one.
A `valid: false` answer is not an error; it is the answer.

## Browser button

`aura.button({ verifyUrl })` returns a button element that sends the user
to your verifier page. For React, use `@aura/sdk-react` instead.

Aura — Nemyra Cyber Defense LLC. Defend. Protect. Predict.
