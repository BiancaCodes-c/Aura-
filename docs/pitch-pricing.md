# Aura: proof without data

One page pitch and pricing sheet. Draft for Bianca. Nothing sent.
Date: December 22, 2026.

## The problem

Age and human checks force platforms to collect identity documents.
That creates breach risk, storage cost, and user distrust. Most sites
only need a yes or no answer. They are forced to hold the evidence anyway.

## The offer

Aura verifies a person once, then answers yes or no questions for your app:

- Verified human: true or false
- Over 13: true or false
- Over 18: true or false
- Coarse region: US, EU, or OTHER

No name. No birthdate. No document image. No profile to breach.
Raw identity material is dropped at mint, with a 60 second ceiling.
Tokens are signed, expire in 30 days, and can be revoked without
knowing who the person is. Bots that probe for user data land in a
decoy maze instead of your database.

## Who it fits first

- Communities and games that must gate by age band
- Marketplaces and social apps fighting bot accounts
- Any platform facing age assurance rules that does not want ID storage

## Pricing model to test

Per check pricing, billed monthly. Draft numbers for Bianca to set,
not a public price list:

- Starter: $0.05 per check, first 1,000 checks free each month
- Growth: $0.03 per check above 50,000 checks per month
- Partner: custom, with rate limits and support terms in writing

Verification events (the one time ID check) price separately once a
real identity provider is chosen, because that provider sets the floor.

## What is built today, honestly

Built and tested locally on December 22, 2026: signed tokens, gateway
yes/no checks, revocation, key rotation, rate limits, hash chained
audit log, decoy maze with temporary bans, 6 digit code flow, JS and
React SDKs, small deploy config. Test suite: 27 passing, 0 failing.

Not built yet: real document and liveness verification (simulated
today, and it refuses production mode), hosted service, billing,
OIDC flow, published SDK packages, customer support operation.

No customers yet. No revenue yet. No security or compliance
certification of any kind is claimed. Aura is a working local system
with an honest gap list, ready for a design partner conversation
once real verification is wired.

## The ask

One design partner who needs age or human checks and hates holding ID
data. Pilot on their traffic, priced per check, with the gap list
above on the table from day one.

Aura. Nemyra Cyber Defense LLC. Defend. Protect. Predict.
