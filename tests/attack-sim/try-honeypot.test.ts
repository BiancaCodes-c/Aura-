// try-honeypot.test.ts — walk into /v1/ids like a bot: maze pages, then
// a temporary ban at hit 5, liftable by a named human.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isHoneypotPath } from "../../services/decoy-maze/src/honeypot.ts";
import { nextMazePage } from "../../services/decoy-maze/src/maze.ts";
import { BanList } from "../../services/decoy-maze/src/ban.ts";
import { IntruderLog } from "../../services/decoy-maze/src/intruder-log.ts";

test("honeypot paths recognized, real paths are not", () => {
  assert.equal(isHoneypotPath("/v1/ids"), true);
  assert.equal(isHoneypotPath("/v1/admin/users"), true);
  assert.equal(isHoneypotPath("/v1/check"), false);
});

test("maze never ends and never serves real data", () => {
  let page = 0;
  for (let i = 0; i < 20; i++) {
    const result = nextMazePage(page);
    assert.equal(result.totalPages, 9999);
    assert.ok(result.data.every((row) =>
      (row as { status: string }).status === "queued"));
    page = result.page;
  }
});

test("bot banned at hit 5, human can lift", () => {
  const bans = new BanList();
  const log = new IntruderLog();
  let banned = false;
  for (let hit = 1; hit <= 5; hit++) {
    log.log({ at: new Date().toISOString(), ip: "203.0.113.9",
      fingerprint: "bot-fp", path: "/v1/ids", tried: "GET" });
    banned = bans.recordHit("bot-fp").banned;
  }
  assert.equal(banned, true);
  assert.equal(log.length, 5);
  assert.equal(bans.unban("bot-fp", "Bianca").lifted, true);
  assert.equal(bans.isBanned("bot-fp"), false);
});
