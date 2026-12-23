// oidc.ts — OIDC discovery document. HONEST STATUS: discovery only.
// The authorize/token/userinfo endpoints are NOT implemented; this object
// states the intended shape so integrators can plan. Do not advertise
// Aura as an OIDC provider until those endpoints exist and are tested.
export function oidcDiscovery(baseUrl: string) {
  return {
    issuer: baseUrl,
    authorization_endpoint: `${baseUrl}/oidc/authorize`, // not implemented
    token_endpoint: `${baseUrl}/oidc/token`, // not implemented
    userinfo_endpoint: `${baseUrl}/oidc/userinfo`, // not implemented
    jwks_uri: `${baseUrl}/.well-known/jwks.json`,
    claims_supported: ["isHuman", "over13", "over18", "region"],
    response_types_supported: ["code"],
    subject_types_supported: ["pairwise"],
    id_token_signing_alg_values_supported: ["EdDSA"],
    aura_status: "discovery document only; OIDC flow not implemented",
  };
}
