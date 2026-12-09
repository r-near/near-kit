# near-kit

## 0.21.0-rc.1

### Minor Changes

- 016d8cd: Support ML-DSA-65 and Secp256k1 keys in NEP-413 message signing and verification:

  - Add `MlDsa65KeyPair.signNep413Message()`, enabling `near.signMessage()` for ML-DSA-65 keys (both 32-byte seeds and 4032-byte raw expanded secret keys).
  - Update `verifyNep413Signature()` to verify Ed25519, Secp256k1, and ML-DSA-65 signatures across base64, curve-prefixed base58 (`ed25519:`, `secp256k1:`, `ml-dsa-65:`), and unprefixed base58 formats, rejecting mismatched curve prefixes and malformed signature lengths cleanly.

- a113d30: Add NEP-655 universal account (`0u`) derivation helpers and `UniversalStateInit` action support:

  - Export `deriveUniversalAccountId`, `verifyUniversalAccountId`, `isUniversalAccountId`, `createUniversalStateInit`, `serializeUniversalStateInit`, `decodeUniversalStateInit`, `toPublicKeyHandle`, and `UniversalAccountIdSchema` (from `near-kit/schemas`).
  - Add `Action::UniversalStateInit` (discriminant `15`) Borsh schema, `actions.universalStateInit()`, `TransactionBuilder.universalStateInit()`, RPC `ActionSchema` support, and automatic `bootstrap_nonce + 1` resolution for self-signed universal account bootstrapping.
  - Allow `ViewStateInit` (`{ universal }`) to accept structured `UniversalStateInit` options in addition to raw Borsh bytes.

## 0.21.0-rc.0

### Minor Changes

- 86cf14a: Add `TransactionBuilder.nonce(n)` to sign a transaction at an explicit, caller-chosen nonce. The value is used as-is for ordinary keys and gas-key slots (`.useGasKey(i).nonce(n)`), bypasses the shared nonce cache, and `send()` surfaces `InvalidNonceError` instead of retrying a caller-owned nonce. This lets applications that coordinate nonces outside the process (shared allocators across servers, relayers recording the nonce before an asynchronous/MPC signature) sign without reaching into the builder's private nonce manager.
- a6d8508: Support nearcore 2.15 (protocol version 89):

  - `Sandbox.start()` defaults to nearcore 2.15.0-rc.1.
  - External contract calls (NEP-667): `near.externalCall()`, `near.viewExternalCall()` (dry run), `near.getExternalCallStatus()` and `near.findExternalCall()`, the wire codec (`encodeExternalCall`, `decodeExternalCall`, `externalCallHash`, `externalCallUniqueId`), and `ExternalCallRefusedError` and `ExternalCallTimeoutError`.
  - Transaction views with `kind`, receipts with `authorization_context` and `creation_protocol_version`, the `external_call_processing` state change cause, and `near.getProtocolConfig()` with the external call limits.
  - New typed errors: `ReservedMethodNameError`, `UninitializedAccountError`, `InvalidStateInitError` and `UnknownTransactionError`. `UNKNOWN_TRANSACTION` and `DOES_NOT_TRACK_SHARD` were `NetworkError`s before; `DOES_NOT_TRACK_SHARD` is now a non-retryable `ShardUnavailableError`.
  - A `stateInit` option on view calls, and `state` and `bootstrap_nonce` on account views of uninitialized universal accounts.
  - A JSON-RPC error sent with a non-2xx status, such as `TIMEOUT_ERROR` with HTTP 408, is now parsed into its typed error instead of a generic `NetworkError`.
  - On nearcore 2.15, `getAccessKeys()` for a missing account throws `AccountDoesNotExistError` instead of returning no keys.

- 58386b2: Add `TransferToUniversalAccountNotAllowedError`, thrown when nearcore rejects a transfer to a universal account (`0u...` id) with `TransferToUniversalAccountNotAllowed` while such transfers are banned (nearcore 2.14). It is recognized from `send_tx` validation errors, from failed contract-created receipts, and from transactions rejected when their chunk is applied, and exposes the target `accountId`.

### Patch Changes

- 86cf14a: Reject the transaction builder's `.nonce()` setting in `delegate()` and `delegateV2()` before RPC calls, signing, or wallet prompts. Use the existing delegate `{ nonce }` options for local signing; relayers can still set an independent outer transaction nonce when wrapping a signed delegate action.
- 204c22f: Deprecate the DelegateV2 builders: `delegateV2()`, `signedDelegateActionV2()`, `signedDelegateV2()`, `DelegateActionV2`, `serializeDelegateActionV2()` and the V2 payload codecs. nearcore rejects `Action::DelegateV2` from protocol version 87 (NEAR 2.14), and near-kit now throws that rejection as `RemovedProtocolFeatureError` instead of a generic `InvalidTransactionError`. DelegateV2 actions in existing transactions still decode.
- 58386b2: Export `InvalidNonceError`, `InvalidTransactionError`, and `TimeoutError` from the package entry point. The README and docs already import them from `near-kit`, but they weren't exported, so `instanceof` checks against them couldn't be written.
- 6831f3b: Update sandbox to nearcore 2.14.0

## 0.20.2

### Patch Changes

- ae2a7eb: Update sandbox to nearcore 2.13.4
- fe556b5: Fix secp256k1 signing so nearcore accepts it: sign the 32-byte transaction / delegate / NEP-413 hash directly (no extra SHA-256) and emit `[r][s][v]` instead of `[v][r][s]`. `Secp256k1KeyPair` now also accepts 32-byte secret keys (near-cli / near-crypto format).

## 0.20.1

### Patch Changes

- 316e8ed: Fix NEP-616 deterministic account IDs for state-init data with more than one entry. `deriveAccountId` and the `DeterministicStateInit` action now encode `data` in canonical borsh `BTreeMap` order (sorted bytewise by key), matching nearcore, so multi-entry maps produce the account ID the node expects regardless of insertion order. Two keys with identical bytes now throw instead of yielding an ID the node rejects. Requires `@zorsh/zorsh` 0.5.1, which fixes the underlying map ordering.

## 0.20.0

### Minor Changes

- 1bfb46e: Add ML-DSA-65 key derivation from BIP-39 seed phrases. `parseSeedPhrase` now accepts an options object with a `keyType` of `"ed25519"` (default) or `"ml-dsa-65"`, deriving post-quantum keys via the SLIP-0010 construction from satoshilabs/slips#1968 (master node `HMAC-SHA512(key = "ML-DSA-65 seed", data = BIP-39 seed)`, hardened-only children, node secret used as the FIPS 204 seed ξ). Validated against the slips#1968 test vectors.
- 1ddce4b: `generateSeedPhrase` accepts an options object with `keyType`: for `"ml-dsa-65"` it generates 24 words by default and rejects fewer than 18, per NEP-649

### Patch Changes

- d2fed66: Support publishing and using global contracts through NEAR Connect, and recognize global references when checking whether an account has a contract. Honor requested transaction confirmation levels for wallet-backed calls and transfers, querying the submitted transaction when further confirmation is needed.

## 0.19.0

### Minor Changes

- 8e008b9: Add global contract code queries: `near.getGlobalContract()` and `near.globalContractExists()` accept the same `{ codeHash } | { accountId }` reference as `deployFromPublished` and return the published WASM with its current SHA-256 hash. Also adds `near.getContractCode()` (the previously missing `view_code` wrapper for regular accounts), low-level `rpc.viewCode()` / `rpc.viewGlobalContractCode()`, and a typed `GlobalContractNotFoundError` (with compatibility for the pre-2.12 error identifier shape).

### Patch Changes

- 3815d21: Fix sandbox binary download on Linux ARM: map Node's `arm64` arch to the `Linux-aarch64` S3 path (previously produced a `Linux-arm64` URL that returned 403)
- 7073aff: Update sandbox to nearcore 2.13.1

## 0.18.0

### Minor Changes

- 8c0172d: Stop dropping receipt data from `getTransactionStatus` (`EXPERIMENTAL_tx_status`) at early wait levels. The `NONE`, `INCLUDED`, and `INCLUDED_FINAL` branches of the response schema now declare optional `status`, `transaction_outcome`, and `receipts_outcome`, so partial per-receipt data survives parsing. The RPC server returns these even at `wait_until=NONE` (wait_until only controls how long the node blocks, not what it returns); previously Zod stripped them. The `send_tx` path is unaffected — those fields remain optional, so its minimal early-level responses still validate.

  `getTransactionStatus` now also gates its failure check on the presence of a `Failure` status rather than the wait-level label, so a terminal failure surfaced at an early level still throws `InvalidTransactionError` as documented.

## 0.17.0

### Minor Changes

- 9bd0a81: Add `RpcClient.getGasKeyNonces` to read a gas key's per-lane nonces via the `view_gas_key_nonces` query (NEAR 2.13)

  - Returns a typed `GasKeyNoncesResponse` (`{ nonces, block_height, block_hash }`), mirroring `getAccessKey`; `nonces` is the gas key's parallel per-lane `u64` nonces indexed by lane.
  - Maps the node's `UNKNOWN_GAS_KEY` error to `AccessKeyDoesNotExistError`, re-keyed with the queried account, so reading a non-gas key throws the same typed error as the access-key path.

### Patch Changes

- 7009693: Default the sandbox to nearcore 2.13.0 (stable mainnet release) instead of the 2.13.0-rc.2 release candidate.

## 0.16.0

### Minor Changes

- e795c10: Add `nonceValidation` option to `verifyNep413Signature` for custom nonce schemes

  NEP-413 defines the nonce as an opaque 32-byte value; embedding a timestamp in the first 8 bytes is a near-kit convention used by `generateNonce()`. Previously, verification always interpreted the first 8 bytes as a timestamp and enforced `maxAge`, which rejected valid signatures from apps using their own nonce schemes (e.g. intents.near).

  - `nonceValidation: "timestamp"` (default) - existing behavior, unchanged
  - `nonceValidation: "none"` - treat the nonce as opaque bytes per the spec; no timestamp/expiry check (`maxAge` is ignored), caller is responsible for nonce validation and replay protection

## 0.15.0

### Minor Changes

- 36aab93: Add DelegateV2 meta-transactions (NEAR 2.13 / protocol v85)

  - `Action::DelegateV2` (borsh discriminant 14) with `VersionedDelegateActionPayload` / `DelegateActionV2`, whose nonce is a `TransactionNonce` so it can target a gas key's nonce slot.
  - Signed under a DISTINCT NEP-461 domain tag (NEP-611, `2^30 + 611`), so a V1 delegate signature is never valid for a V2 action.
  - Builder `.delegateV2({ nonceIndex? })` to sign a V2 delegate action and `.signedDelegateActionV2()` for relayers, plus `encodeSignedDelegateActionV2` / `decodeSignedDelegateActionV2` for transport.
  - RPC view schema for the `DelegateV2` action, so a relay transaction's default `.send()` path parses the echoed response.

- 259a1ad: Type ExecutionMetadata V4 per-action `contracts` (nearcore 2.13)

  `ExecutionMetadataSchema` is now a union discriminated on `version`. V4 metadata exposes a typed `contracts` array — one entry per action recording the contract attached to the receiver account before that action ran (`{ local } | { global_hash } | { global_account_id } | null`). V1-V3 parsing is unchanged, and unknown future versions still parse via a fallback.

- 581b961: Add gas-key actions and permissions (NEAR 2.13 / protocol v85)

  - `TransferToGasKey` (borsh discriminant 12) and `WithdrawFromGasKey` (13) actions, with `.transferToGasKey()` / `.withdrawFromGasKey()` builder methods.
  - `GasKeyFullAccess` and `GasKeyFunctionCall` access-key permissions (discriminants 3 and 2) plus `GasKeyInfo`, usable via `.addKey(pk, { type: "gasKeyFullAccess", numNonces })` and `{ type: "gasKeyFunctionCall", numNonces, receiverId, methodNames }`.

  Together with the gas-key RPC view schemas, the default `.send()` path parses a successful 2.13 response (and `getAccessKey` accepts gas keys) without errors.

- db06bac: Parse gas-key variants in RPC view responses (nearcore 2.13)

  The RPC response schemas now accept the gas-key shapes, so reading a gas key or a transaction that touched one no longer throws:

  - `AccessKeyPermission` view accepts `GasKeyFunctionCall` and `GasKeyFullAccess` (each with `balance` + `num_nonces`), so `getAccessKey`/`getAccessKeys` work on gas keys.
  - The RPC action view accepts `TransferToGasKey` and `WithdrawFromGasKey`, so status-bearing transaction reads that echo those actions parse.

- c714e62: Add gas-key transacting and strict nonce mode (NEAR 2.13 / protocol v85)

  - Versioned transaction (V1) borsh encoding: `TransactionNonce` (`Nonce` / `GasKeyNonce`), `NonceMode` (`Monotonic` / `Strict`), and the custom `[0x01]`-tag scheme. V0 transactions stay tag-less and remain the default, so existing transactions are unchanged.
  - `.useGasKey(nonceIndex)` on the transaction builder signs with a gas key, carrying a `GasKeyNonce` and fetching the per-slot nonce via `EXPERIMENTAL_view_gas_key_nonces`.
  - `.strictNonceMode()` opts into strict (`ak_nonce + 1`) nonce validation.

- 0f736d5: Add ML-DSA-65 (FIPS 204) post-quantum signing support (nearcore 2.13 / protocol v85)

  - New `KeyType.ML_DSA_65` and `MlDsa65KeyPair` (deterministic keygen from a 32-byte seed via `@noble/post-quantum`, sign, `ml-dsa-65:` parse/format).
  - `parseKey`/`parsePublicKey` and `signWith`/`addKey`/transaction signing accept `ml-dsa-65:` keys; Borsh `PublicKey` and `Signature` gain the `[2]` variant (1952-byte key, 3309-byte signature).
  - View handles: `ml-dsa-65-hash:` (the 32-byte on-trie form returned by `view_access_key_list`) validates and parses via the read-only `parseMlDsa65Handle` helper, and is rejected as a signing key.

- 6cd17be: Expose `nonce_mode` on transaction views (new in nearcore 2.12)
- 4b5ef41: Add `receiptToTx()` to the RPC client for the new `EXPERIMENTAL_receipt_to_tx` endpoint (nearcore 2.12), accessible via `near.rpc.receiptToTx()`. The configured low-level RPC client is now exposed through the `near.rpc` getter for advanced calls not wrapped by `Near`.
- f8e8254: Add `view_state` with pagination and wrappers for RPC methods stabilized in nearcore 2.13

  - `near.viewState(accountId, { prefix, afterKey, limit, includeProof, ... })` reads a page of contract state; `near.viewStateAll(accountId, { prefix, limit })` is an async iterator that follows the `last_key` cursor across pages. Both are also on the low-level `near.rpc` client. `prefix` and `afterKey` are base64-encoded strings (sent as `prefix_base64`/`after_key_base64`); the returned `last_key` cursor is already base64, so pass it straight back as `afterKey`.
  - `near.rpc.blockEffects()`, `near.rpc.genesisConfig()`, and `near.rpc.maintenanceWindows(accountId)` wrap the stabilized methods, falling back to the `EXPERIMENTAL_*` aliases on pre-2.13 nodes.

### Patch Changes

- e9480f3: Make RPC error-handling and view-method integration tests deterministic by running them against the local sandbox instead of live public RPC.
- 7a96bd8: Harden flaky tests: make RPC-init unit tests assert configured URL without live network, raise tight 10s integration-test timeouts to the 60s global, and make the CI codecov upload non-fatal and conditional.
- adaa4a3: Update sandbox to nearcore 2.12.0
- 3c5e28a: Update sandbox default to nearcore 2.13.0-rc.2

## 0.14.0

### Minor Changes

- 7b6857b: Add `near-kit/schemas` subpath export for Zod validation schemas

  Export `AccountIdSchema`, `AmountSchema`, `GasSchema`, `PublicKeySchema`, `PrivateKeySchema` and their inferred types via `import { ... } from 'near-kit/schemas'`. Useful for composing your own validation logic without duplicating NEAR's validation rules.

- 23dc90a: Fix NearConnectWallet / NearConnectConnector types to match @hot-labs/near-connect reality

  - `manifest` is now required (was optional) — all wallets always provide it
  - `signDelegateActions` is now required on NearConnectWallet (was optional) — all wallets since v0.10.0 implement it
  - `getAccounts` return type `publicKey` is now optional (`string | undefined`) — hardware wallets and some wallet types don't always return it
  - Fixed `signDelegateAction` → `signDelegateActions` typo in manifest features — the feature gate check was dead code because the property name didn't match @hot-labs/near-connect's `WalletFeatures.signDelegateActions`
  - `NearConnectSignDelegateActionsResponse` now returns `string[]` (base64-encoded) matching near-connect's actual `SignDelegateActionsResponse` type — the adapter decodes these using `decodeSignedDelegateAction`
  - Adapter runtime guard now only checks `manifest.features.signDelegateActions` flag

  These changes eliminate the need for `as any` casts when passing `@hot-labs/near-connect` connectors to `fromNearConnect()`.

  Bumped `@hot-labs/near-connect` peer dependency from `>=0.9.0` to `>=0.11.0` — types now align with v0.11.0+ which changed `WalletFeatures.signDelegateAction` → `signDelegateActions` and `SignDelegateActionsResponse` from structured objects to `string[]`.

### Patch Changes

- bc4ca03: build(deps): bump the production-dependencies group with 2 updates

## 0.13.1

### Patch Changes

- fe383e3: Bump @noble/curves, @noble/hashes, @scure/base, @scure/bip32, @scure/bip39, tar, and @zorsh/zorsh production dependencies. Switch DeployContract, FunctionCall, and DeployGlobalContract Borsh schemas from `vec(u8)` to `bytes()` so inferred field types remain `Uint8Array` after the @zorsh/zorsh 0.5.0 type changes (wire format unchanged).

## 0.13.0

### Minor Changes

- ad3bba1: Rename `fromHotConnect` to `fromNearConnect` and deprecate old name. Deprecate `fromWalletSelector` (NEAR Wallet Selector is deprecated). Internal `HotConnect*` types renamed to `NearConnect*` with deprecated aliases.
- 8311ffc: Update Gas.MAX from "300 Tgas" to "1 Pgas" ("1000 Tgas") to match nearcore 2.11 protocol change

### Patch Changes

- c084f7f: Update sandbox to nearcore 2.11.0
- d1dfd2d: Update sandbox to nearcore 2.11.1
- e25c855: build(deps): bump tar from 7.5.9 to 7.5.11 in the production-dependencies group

## 0.12.0

### Minor Changes

- e75be6e: Add sandbox state manipulation methods: patchState, fastForward, dumpState, restoreState, saveSnapshot, loadSnapshot, and restart with snapshot support. Fix race conditions in dumpState and patchState, and fix restart DbVersion crash caused by stale process handles.

### Patch Changes

- 5987f39: build(deps): bump tar from 7.5.6 to 7.5.7 in the production-dependencies group
- 1f33644: build(deps): bump tar from 7.5.7 to 7.5.9 in the production-dependencies group
- d6c541e: Update sandbox to nearcore 2.10.7
- 5987f39: build(deps): bump tar from 7.5.6 to 7.5.7 in the production-dependencies group

## 0.11.0

### Minor Changes

- 9005294: Add wallet-based delegate action signing (meta-transactions via HOT Connect)

## 0.10.0

### Minor Changes

- 7039bbf: Add `getAccount()` method and fix `getBalance()` to return available balance

  - **`getBalance()`** now returns the **available** (spendable) balance, accounting for storage costs. Previously it returned the raw `amount` field which didn't account for tokens reserved for storage.

  - **`getAccount()`** is a new method that returns complete account state including:

    - `balance` - liquid balance (amount field)
    - `available` - actually spendable balance
    - `staked` - locked/staked balance
    - `storageUsage` - NEAR reserved for storage
    - `storageBytes` - raw storage in bytes
    - `hasContract` - whether a contract is deployed
    - `codeHash` - code hash of deployed contract

  - **`STORAGE_AMOUNT_PER_BYTE`** constant is now exported for custom calculations

  The available balance calculation follows the NEAR protocol rule that staked tokens count towards storage requirements:

  - If staked ≥ storage cost → all liquid balance is available
  - If staked < storage cost → some liquid balance is reserved for storage

## 0.9.0

### Minor Changes

- a42b460: Release v0.9.0

  - Move near-kit from peerDependencies to dependencies in @near-kit/react
  - This enables proper lockstep versioning with changesets

### Patch Changes

- a58fd6c: build(deps): bump the production-dependencies group across 1 directory with 2 updates

## 0.8.3

### Patch Changes

- ef3d67f: Add getAccessKeys() method to list all access keys for an account
- 78b65fd: Fix SLIP-0010 seed phrase derivation and global contract RPC schema

  - Fix `parseSeedPhrase()` to use SLIP-0010 standard ('ed25519 seed' HMAC key) instead of BIP32 ('Bitcoin seed')
  - Fix global contract action names in RPC schema: `DeployGlobalContract` and `UseGlobalContract` for code hash mode

- c387dad: Update sandbox to nearcore 2.10.5
