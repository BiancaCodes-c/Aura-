// api-keys.ts — who is calling: a platform, a game, a TV app.
// Keys identify the CALLER, never the user. Keys come from the environment
// (AURA_API_KEYS as JSON: {"key": {"clientName": "...", "tier": "standard"}}),
// never from committed code. In explicit dev mode only (AURA_DEV_MODE=1) a
// single well-known local key works, and /health says so out loud.
import { createHash, timingSafeEqual } from "node:crypto";
export interface ApiClient { clientName: string; tier: "standard" | "partner"; }
function digest(s: string): Buffer { return createHash("sha256").update(s).digest(); }
export function loadApiClients(env: NodeJS.ProcessEnv = process.env): Map<string, ApiClient> {
  const map = new Map<string, ApiClient>();
  if (env.AURA_API_KEYS) {
    const parsed = JSON.parse(env.AURA_API_KEYS) as Record<string, ApiClient>;
    for (const [key, client] of Object.entries(parsed)) map.set(key, client);
  }
  if (env.AURA_DEV_MODE === "1") map.set("dev-local-key", { clientName: "local-dev", tier: "standard" });
  return map;
}
export async function clientForKey(apiKey: string,
  clients: Map<string, ApiClient> = loadApiClients()): Promise<ApiClient | null> {
  if (!apiKey) return null;
  const given = digest(apiKey);
  for (const [key, client] of clients) {
    if (timingSafeEqual(given, digest(key))) return client;
  }
  return null;
}
