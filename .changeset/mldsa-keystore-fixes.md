---
"near-kit": patch
---

Fix ML-DSA-65 credential discovery in `FileKeyStore` and Windows Credential Manager storage in `NativeKeyStore`:

- Match `ml-dsa-65-hash_*.json`, `ml-dsa-65_*.json`, `ed25519_*.json`, and `secp256k1_*.json` in `FileKeyStore` multi-key directories, preferring ML-DSA-65 keys when multiple keys exist for an account.
- Make `public_key` optional in `NearCliCredentialSchema` and omit the full ~2.6 KB ML-DSA-65 `public_key` when writing entries to `NativeKeyStore` so credentials fit within Windows Credential Manager's 2,560-byte UTF-16LE blob limit, deriving the public key from `private_key` on read.
