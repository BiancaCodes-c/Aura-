// honeypot.ts — fake endpoints: /v1/admin, /v1/users, /v1/ids.
// They look like the crown jewels. They hold nothing real, only maze pages.
// Anything that touches them is, by definition, not a real client.
export const HONEYPOT_PATHS = ["/v1/admin", "/v1/users", "/v1/ids"];
export function isHoneypotPath(path: string): boolean {
  return HONEYPOT_PATHS.some((p) => path === p || path.startsWith(p + "/"));
}
export function registerHoneypots(): string[] { return HONEYPOT_PATHS; }
