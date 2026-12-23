// index.ts — the Aura JS client. Proof, not data.
// HONEST STATUS: local package, not published to npm. check() and
// checkCode() call a running token-gateway. button() renders a link-style
// button that sends the user to your verifier page; the verification flow
// itself lives in the verifier app, not in this SDK.
import type { AuraClientOptions, AuraResult } from "./types.ts";
export type { AuraClientOptions, AuraResult, AuraClaims, AuraRegion } from "./types.ts";

export class AuraError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) { super(message); this.name = "AuraError"; this.status = status; }
}

export class Aura {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  constructor(options: AuraClientOptions) {
    if (!options?.apiKey) throw new AuraError("apiKey is required");
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl ?? "http://localhost:4200").replace(/\/$/, "");
    this.fetchImpl = options.fetchImpl ?? fetch;
  }
  private async post(path: string, body: unknown): Promise<AuraResult> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": this.apiKey },
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new AuraError(`cannot reach Aura gateway at ${this.baseUrl}: ${err instanceof Error ? err.message : err}`);
    }
    const data = (await res.json().catch(() => ({}))) as AuraResult & { error?: string };
    if (!res.ok) throw new AuraError(data.error ?? `gateway returned ${res.status}`, res.status);
    return data;
  }
  /** Ask the gateway: is this token valid, and what are its yes/no claims? */
  async check(token: string): Promise<AuraResult> {
    if (!token) throw new AuraError("token is required");
    return this.post("/v1/check", { token });
  }
  /** Redeem a 6-digit code (games, Discord, TV). The code burns on use. */
  async checkCode(code: string): Promise<AuraResult> {
    if (!/^\d{6}$/.test(code)) throw new AuraError("code must be 6 digits");
    return this.post("/v1/check-code", { code });
  }
  /**
   * Browser helper: a "Verify with Aura" button linking to your verifier
   * page. Throws outside a DOM environment instead of failing silently.
   */
  button(opts: { verifyUrl: string; label?: string }): HTMLElement {
    if (typeof document === "undefined") throw new AuraError("button() needs a browser DOM");
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = opts.label ?? "Verify with Aura";
    el.addEventListener("click", () => { window.location.href = opts.verifyUrl; });
    return el;
  }
}
