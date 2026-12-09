---
"near-kit": minor
---

Support ML-DSA-65 and Secp256k1 keys in NEP-413 message signing and verification:

- Add `MlDsa65KeyPair.signNep413Message()`, enabling `near.signMessage()` for ML-DSA-65 keys (both 32-byte seeds and 4032-byte raw expanded secret keys).
- Update `verifyNep413Signature()` to verify Ed25519, Secp256k1, and ML-DSA-65 signatures across base64, curve-prefixed base58 (`ed25519:`, `secp256k1:`, `ml-dsa-65:`), and unprefixed base58 formats, rejecting mismatched curve prefixes and malformed signature lengths cleanly.
