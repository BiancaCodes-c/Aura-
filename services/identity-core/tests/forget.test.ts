// forget.test.ts — proves the DOB is gone after mint.
// If this test ever fails, the whole promise fails. It must never fail.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mintToken } from "../src/token.ts";
import { forget } from "../src/forget.ts";

test("minted token contains no DOB, no name, no ID number", async () => {
  const input = { realDateOfBirth: "1990-01-01", countryCode: "US", livenessPassed: true };
  const { token, claims } = await mintToken(input);
  const payload = Buffer.from(token.split(".")[1], "base64url").toString("utf8");
  assert.ok(!payload.includes("1990"));
  assert.ok(!payload.includes("realDateOfBirth"));
  assert.deepEqual(Object.keys(claims).sort(),
    ["exp", "iat", "isHuman", "nonce", "over13", "over18", "region", "sub"]);
  // input object wiped in place
  assert.deepEqual(input, {});
});

test("forget wipes nested identity material and receipts fields", () => {
  const target: Record<string, unknown> = {
    name: "Synthetic Person", doc: { number: "X123", dob: "1990-01-01" }, selfie: "bytes",
  };
  const receipt = forget(target);
  assert.deepEqual(target, {});
  assert.deepEqual(receipt.fieldsWiped.sort(), ["doc", "name", "selfie"]);
});
