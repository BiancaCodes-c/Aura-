import { test } from "node:test";
import assert from "node:assert/strict";
import { labelFor, stateForResult } from "../src/button-logic.ts";
test("button labels and result states", () => {
  assert.equal(labelFor("idle"), "Verify with Aura");
  assert.equal(labelFor("working"), "Verifying...");
  assert.equal(labelFor("verified"), "Verified with Aura");
  assert.equal(labelFor("failed"), "Try again");
  assert.equal(labelFor("idle", "Custom"), "Custom");
  assert.equal(stateForResult({ valid: true }), "verified");
  assert.equal(stateForResult({ valid: false, reason: "expired" }), "failed");
});
