---
"near-kit": patch
---

Skip RPC-layer retries for stale or equal `InvalidNonceError` responses (`txNonce <= akNonce`), while preserving retries for strict future nonces (`txNonce > akNonce`) and builder-level nonce cache recovery.
