// keys.ts — Ed25519 signing keys with real rotation.
// REAL: Ed25519 via node:crypto. Tokens are compact JWS-style
// header.payload.signature (base64url). identity-core signs; the gateway
// verifies with published public keys only.
// Rotation: rotate() mints a fresh active key. The previous public key
// stays published until every token it signed has expired (retireAt), then
// retireExpiredKeys() drops it. Private keys are never committed: memory,
// or a local file (mode 0600) only if AURA_KEYRING_PATH is set.
import {
  generateKeyPairSync, sign as cryptoSign, verify as cryptoVerify,
  createPublicKey, createPrivateKey, randomUUID, type KeyObject,
} from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export interface PublicKeyRecord {
  kid: string; alg: "EdDSA"; publicKeyJwk: Record<string, unknown>;
  createdAt: number; retireAt: number | null;
}
interface KeyRecord extends PublicKeyRecord {
  privateKey: KeyObject | null; publicKey: KeyObject;
}
const b64u = (buf: Buffer | string): string => Buffer.from(buf).toString("base64url");
const unb64u = (s: string): Buffer => Buffer.from(s, "base64url");

export class KeyRing {
  private keys: KeyRecord[] = [];
  private activeKid: string | null = null;
  readonly publishWindowMs: number;
  constructor(opts: { publishWindowMs?: number } = {}) {
    this.publishWindowMs = opts.publishWindowMs ?? 30 * 24 * 60 * 60 * 1000;
  }
  static withFreshKey(opts: { publishWindowMs?: number } = {}): KeyRing {
    const ring = new KeyRing(opts); ring.rotate(Date.now()); return ring;
  }
  static fromPublicKeys(records: PublicKeyRecord[]): KeyRing {
    const ring = new KeyRing();
    for (const r of records) {
      ring.keys.push({ ...r, privateKey: null,
        publicKey: createPublicKey({ key: r.publicKeyJwk as never, format: "jwk" }) });
    }
    return ring;
  }
  get currentKid(): string | null { return this.activeKid; }
  rotate(now: number = Date.now()): string {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const kid = `aura-${randomUUID()}`;
    for (const k of this.keys) {
      if (k.kid === this.activeKid && k.retireAt === null) k.retireAt = now + this.publishWindowMs;
    }
    this.keys.push({ kid, alg: "EdDSA",
      publicKeyJwk: publicKey.export({ format: "jwk" }) as Record<string, unknown>,
      createdAt: now, retireAt: null, privateKey, publicKey });
    this.activeKid = kid; return kid;
  }
  retireExpiredKeys(now: number = Date.now()): number {
    const before = this.keys.length;
    this.keys = this.keys.filter((k) =>
      k.kid === this.activeKid || k.retireAt === null || k.retireAt > now);
    return before - this.keys.length;
  }
  publicKeys(): PublicKeyRecord[] {
    return this.keys.map(({ kid, alg, publicKeyJwk, createdAt, retireAt }) =>
      ({ kid, alg, publicKeyJwk, createdAt, retireAt }));
  }
  sign(payload: object): string {
    const active = this.keys.find((k) => k.kid === this.activeKid);
    if (!active || !active.privateKey) throw new Error("no active signing key (verify-only ring cannot sign)");
    const header = b64u(JSON.stringify({ alg: "EdDSA", typ: "AURA", kid: active.kid }));
    const body = b64u(JSON.stringify(payload));
    const input = `${header}.${body}`;
    return `${input}.${b64u(cryptoSign(null, Buffer.from(input), active.privateKey))}`;
  }
  verify<T = Record<string, unknown>>(token: string): T {
    const parts = token.split(".");
    if (parts.length !== 3) throw new Error("malformed token");
    const [headerB64, bodyB64, sigB64] = parts;
    let header: { alg?: string; kid?: string };
    try { header = JSON.parse(unb64u(headerB64).toString("utf8")); }
    catch { throw new Error("malformed token header"); }
    if (header.alg !== "EdDSA" || !header.kid) throw new Error("unsupported token header");
    const key = this.keys.find((k) => k.kid === header.kid);
    if (!key) throw new Error("unknown signing key");
    const ok = cryptoVerify(null, Buffer.from(`${headerB64}.${bodyB64}`), key.publicKey, unb64u(sigB64));
    if (!ok) throw new Error("bad signature");
    return JSON.parse(unb64u(bodyB64).toString("utf8")) as T;
  }
  saveToFile(path: string): void {
    const data = { activeKid: this.activeKid, keys: this.keys.map((k) => ({
      kid: k.kid, createdAt: k.createdAt, retireAt: k.retireAt, publicKeyJwk: k.publicKeyJwk,
      privateKeyJwk: k.privateKey ? (k.privateKey.export({ format: "jwk" }) as Record<string, unknown>) : null,
    })) };
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(data), { mode: 0o600 });
  }
  static loadFromFile(path: string, opts: { publishWindowMs?: number } = {}): KeyRing {
    const data = JSON.parse(readFileSync(path, "utf8"));
    const ring = new KeyRing(opts);
    for (const k of data.keys) {
      ring.keys.push({ kid: k.kid, alg: "EdDSA", publicKeyJwk: k.publicKeyJwk,
        createdAt: k.createdAt, retireAt: k.retireAt,
        publicKey: createPublicKey({ key: k.publicKeyJwk, format: "jwk" }),
        privateKey: k.privateKeyJwk ? createPrivateKey({ key: k.privateKeyJwk, format: "jwk" }) : null });
    }
    ring.activeKid = data.activeKid; return ring;
  }
}

let defaultRing: KeyRing | null = null;
export function getDefaultRing(): KeyRing {
  if (defaultRing) return defaultRing;
  const path = process.env.AURA_KEYRING_PATH;
  if (path) {
    try { defaultRing = KeyRing.loadFromFile(path); return defaultRing; }
    catch { defaultRing = KeyRing.withFreshKey(); defaultRing.saveToFile(path); return defaultRing; }
  }
  defaultRing = KeyRing.withFreshKey(); return defaultRing;
}
export async function sign(payload: object): Promise<string> { return getDefaultRing().sign(payload); }
export async function verify<T = Record<string, unknown>>(signedToken: string): Promise<T> {
  return getDefaultRing().verify<T>(signedToken);
}
export async function rotateKeys(): Promise<string> {
  const ring = getDefaultRing();
  const kid = ring.rotate(); ring.retireExpiredKeys();
  const path = process.env.AURA_KEYRING_PATH;
  if (path) ring.saveToFile(path);
  return kid;
}
