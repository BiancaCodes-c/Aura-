import { test } from "node:test";
import assert from "node:assert/strict";
import { Aura, AuraError } from "../src/index.ts";
import { verifyUser } from "../src/verifyUser.ts";

function fakeFetch(response: unknown, status = 200, capture?: { url?: string; init?: RequestInit }) {
  return (async (url: string, init: RequestInit) => {
    if (capture) { capture.url = url; capture.init = init; }
    return { ok: status < 300, status, json: async () => response } as Response;
  }) as typeof fetch;
}

test("check posts token with api key header and returns claims", async () => {
  const capture: { url?: string; init?: RequestInit } = {};
  const aura = new Aura({ apiKey: "k1", baseUrl: "http://gw:4200/",
    fetchImpl: fakeFetch({ valid: true, isHuman: true, over13: true, over18: true, region: "US" }, 200, capture) });
  const result = await aura.check("tok");
  assert.equal(result.valid, true);
  assert.equal(capture.url, "http://gw:4200/v1/check");
  assert.equal((capture.init?.headers as Record<string, string>)["x-api-key"], "k1");
});

test("verifyUser surfaces only booleans", async () => {
  const aura = new Aura({ apiKey: "k1",
    fetchImpl: fakeFetch({ valid: true, isHuman: true, over13: true, over18: false, region: "EU" }) });
  assert.deepEqual(await verifyUser(aura, "tok"),
    { valid: true, isHuman: true, over13: true, over18: false });
});

test("gateway errors throw AuraError with status; bad code rejected locally", async () => {
  const aura = new Aura({ apiKey: "bad", fetchImpl: fakeFetch({ error: "valid API key required" }, 401) });
  await assert.rejects(() => aura.check("tok"),
    (err: unknown) => err instanceof AuraError && err.status === 401);
  await assert.rejects(() => aura.checkCode("12"), /6 digits/);
  assert.throws(() => new Aura({ apiKey: "" }), /apiKey is required/);
  assert.throws(() => aura.button({ verifyUrl: "/verify" }), /browser DOM/);
});
