# Membership entitlement foundation setup

This change provides the server-side entitlement source of truth. It does not activate payments, add a public membership purchase flow, or display paid-only feature gates.

## Database

For an existing public Cloudflare D1 database named `marimoblog`, apply `worker/membership-entitlements-migration.sql` from the Cloudflare dashboard only after the matching Worker code has been reviewed and approved for rollout. The migration is additive and repeatable.

Fresh databases include the table through `worker/schema.sql`.

## Entitlement model

The Worker stores independent claims per Supabase user ID:

- `premium`: paid or otherwise explicitly granted Premium access.
- `creator_tools`: creator privileges; this also implies Premium access in the read endpoint.
- `verified_badge`: identity verification only; it never implies Premium or Creator.

Each claim has active/revoked status, a source, a start time, an optional expiry and an update time. Expired or not-yet-started claims are ignored.

## API

Authenticated readers may call `GET /api/entitlements`. The Worker validates the Supabase bearer token against the Auth user endpoint and returns only the current reader's derived state:

```json
{
  "plan": "free",
  "premium": false,
  "creator": false,
  "verified": false
}
```

The browser cannot submit or override entitlement claims. Guests receive HTTP 401.

## Private Studio bridge

The signed `POST /api/studio/bridge` accepts an internal `set_entitlement` action. This action is protected by the existing timestamp, nonce and HMAC signature checks. Supported entitlements are `premium`, `creator_tools` and `verified_badge`; supported sources are `manual`, `complimentary`, `payment`, `creator_approval` and `identity_review`.

A grant/revoke action must be sent through the private Studio bridge, never directly from browser JavaScript. This PR adds the Worker action but does not yet add a Studio administration screen or payment webhook.

## Important rollout limits

- No D1 migration has been applied.
- No Worker deployment has been performed.
- No Premium UI gate is enabled.
- No payment provider, checkout, webhook, complimentary celebrity programme or identity-verification workflow is enabled.
- Do not expose the Studio bridge secret or any Supabase service-role key.
- Apply the migration and deploy the Worker only after explicit rollout approval.
