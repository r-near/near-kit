---
"near-kit": minor
---

Add NEP-655 universal account (`0u`) derivation helpers and `UniversalStateInit` action support:

- Export `deriveUniversalAccountId`, `verifyUniversalAccountId`, `isUniversalAccountId`, `createUniversalStateInit`, `serializeUniversalStateInit`, `decodeUniversalStateInit`, `toPublicKeyHandle`, and `UniversalAccountIdSchema` (from `near-kit/schemas`).
- Add `Action::UniversalStateInit` (discriminant `15`) Borsh schema, `actions.universalStateInit()`, `TransactionBuilder.universalStateInit()`, RPC `ActionSchema` support, and automatic `bootstrap_nonce + 1` resolution for self-signed universal account bootstrapping.
- Allow `ViewStateInit` (`{ universal }`) to accept structured `UniversalStateInit` options in addition to raw Borsh bytes.
