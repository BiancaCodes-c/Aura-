# Aura — idlayer

**Aura doesn't hold your data. It holds your proof.**

Aura verifies a real ID **once**, mints a signed token, and then *forgets the ID*.
Apps never see identities. They ask yes/no questions and get yes/no answers:

- `isHuman` — a verified human? true / false
- `over13` / `over18` — age band? true / false
- `region` — US / EU / OTHER. No city. No name. No document. Ever.

## Status (Dec 22, 2026) — real vs simulated

Built and tested locally (27 tests passing, `npm test`):

- Ed25519 signed tokens, strict claim shape, 30-day expiry
- Gateway yes/no checks, API keys, sliding-window rate limits
- Key rotation with published-key overlap and retirement
- Revocation blocklist (named human operator required)
- Hash-chained append-only audit log, tamper-evident
- Vault temp-store: AES-256-GCM in memory, 60-second TTL ceiling, dropped at mint
- Decoy maze honeypots, intruder log, temporary bans a human can lift
- 6-digit code flow (burns on use), JS + React SDKs
- Small deploy: `docker-compose.yml`, identity-core never published

Simulated or stubbed, honestly:

- **Identity verification is simulated.** No document/liveness provider is
  wired. The simulated verifier refuses production mode unless explicitly
  overridden. Borderline cases return `needs_human_review`; the machine
  never decides alone.
- In-process stores (blocklist, codes, rate limits, bans). Redis is the
  production swap when a second replica exists.
- OIDC is a discovery document only. Verifier/dashboard apps are shells.
- Nothing is deployed, published, or sold. No certification is claimed.

## Run locally

```bash
npm test
AURA_DEV_MODE=1 npm run start:core      # 127.0.0.1:4100, internal
AURA_DEV_MODE=1 npm run start:gateway   # 127.0.0.1:4200, public surface
```

Dev mode enables the well-known `dev-local-key` API key and says so in
`/health`. Real keys come from `AURA_API_KEYS` (see `.env.example`).
Small deploy runbook: `docs/deploy-small.md`. Pitch: `docs/pitch-pricing.md`.

## The promise

- We never sell data.
- We never store raw ID. Raw documents are deleted **60 seconds** after a token is minted (see `services/vault/policies/retention.md`).
- Revoking a token needs no personal data — because we don't keep any.

## Layout

- `apps/` — verifier-app (verify ONCE) and dashboard shells (not wired)
- `services/` — identity-core (the vault, internal), token-gateway (the bouncer), code-service, vault, decoy-maze
- `packages/` — SDKs; JS + React polished, others untouched stubs
- `infra/` — docker small deploy; k8s/terraform kept for later scale
- `docs/` — architecture, threat model, privacy promise, API, deploy, pitch
- `tests/` — unit, integration (full flow + HTTP), attack simulations

Aura — Nemyra Cyber Defense LLC
Defend. Protect. Predict.
