# Aura small deploy runbook

One region. Two containers. No Kubernetes until traffic earns it.
Nothing here deploys itself; a human runs each step and owns the bill.

## Shape

- `identity-core`: internal only. No published port. Holds signing keys,
  blocklist, and the simulated verifier. Raw ID material never touches disk.
- `token-gateway`: the only public surface. Published on 127.0.0.1:4200 in
  compose; put a TLS reverse proxy you control in front before any real use.
- Named volumes hold the keyring, blocklist, and hash-chained audit logs.

## Run it locally

```bash
cp .env.example .env   # fill AURA_INTERNAL_TOKEN and AURA_API_KEYS
docker compose up --build
curl http://127.0.0.1:4200/health
curl http://127.0.0.1:4200/
```

## Honest cost notes

Estimates, not quotes. Verify current pricing before spending anything.

- Local machine: $0 beyond electricity. Correct choice today.
- Smallest managed container hosts and single small VMs commonly run about
  $5 to $25 per month for two tiny services like these, plus domain and TLS
  (often free via a registrar bundle or Let's Encrypt).
- The real cost driver later is not compute. It is the identity provider
  (per-verification fees), support, and compliance review. Budget for those
  before budgeting for scale.
- Kubernetes, multi-region, and Redis are deliberately absent. Add Redis
  when a second gateway replica exists. Add regions when customers in
  another region exist. Not before.

## Before any real user touches this

1. Replace the simulated verifier with a real document and liveness
   provider. The simulated verifier refuses production mode unless
   explicitly overridden, on purpose.
2. TLS in front of the gateway, real API keys per client, key rotation on
   a schedule a named human owns (POST /keys/rotate on identity-core).
3. Back up the keyring volume. Lose it and every live token dies.
4. Decide audit log retention and who reviews honeypot bans.
5. Legal review for age-assurance and privacy law in each market served.
   Aura claims no certification of any kind today.

## Rollback

`docker compose down` stops everything. Volumes keep keys, blocklist, and
audit chain. Deleting volumes deletes the keyring and kills live tokens;
that is a named-human decision, never a cleanup script.

Aura — Nemyra Cyber Defense LLC. Defend. Protect. Predict.
