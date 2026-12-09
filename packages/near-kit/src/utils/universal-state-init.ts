/**
 * NEP-655 Universal StateInit utilities for `0u` universal account IDs.
 *
 * A universal account ID is derived from the exact Borsh encoding of its
 * `UniversalStateInit` payload:
 * `"0u" + lowercase_crockford_base32(sha3_256(borsh(UniversalStateInit)))`
 *
 * @see https://github.com/near/NEPs/pull/655
 */

import { sha3_256 } from "@noble/hashes/sha3.js"
import { base58 } from "@scure/base"
import {
  ED25519_KEY_PREFIX,
  ML_DSA_65_HASH_LENGTH,
  ML_DSA_65_HASH_PREFIX,
  ML_DSA_65_KEY_PREFIX,
  ML_DSA_65_PUBKEY_HASH_DOMAIN,
  ML_DSA_65_PUBLIC_KEY_LENGTH,
  SECP256K1_KEY_PREFIX,
  UNIVERSAL_ACCOUNT_ID_REGEX,
} from "../core/constants.js"
import {
  type Ed25519PublicKey,
  KeyType,
  type PublicKey,
  type Secp256k1PublicKey,
} from "../core/types.js"
import { InvalidAccountIdError, InvalidKeyError } from "../errors/index.js"
import { type MlDsa65PublicKeyHandle, parseMlDsa65Handle } from "./key.js"
import { type ContractCode, parseCodeHash } from "./state-init.js"
import { isValidAccountId } from "./validation.js"

const CROCKFORD_BASE32 = "0123456789abcdefghjkmnpqrstvwxyz"
const UNIVERSAL_ACCOUNT_PREFIX = "0u"
const UNIVERSAL_STATE_INIT_V1_TAG = 0
const ED25519_PUBLIC_KEY_LENGTH = 32
const SECP256K1_PUBLIC_KEY_LENGTH = 64
const MAX_U32 = 0xffff_ffff

const ML_DSA_65_PUBKEY_HASH_DOMAIN_BYTES = new TextEncoder().encode(
  ML_DSA_65_PUBKEY_HASH_DOMAIN,
)

// On-trie PublicKeyHandle Borsh discriminants. Tag 2 is reserved for full
// ML-DSA-65 public keys and is never valid in a handle.
const HANDLE_TAG_ED25519 = 0
const HANDLE_TAG_SECP256K1 = 1
const HANDLE_TAG_ML_DSA_65_HASH = 3

/**
 * Compact on-trie representation of an access key carried in
 * `UniversalStateInit::V1`.
 *
 * Ed25519 (32 bytes) and Secp256k1 (64 bytes) are stored in full; ML-DSA-65 is
 * stored as its 32-byte domain-separated SHA3-256 hash (`ml-dsa-65-hash:`).
 */
export type PublicKeyHandle =
  | Ed25519PublicKey
  | Secp256k1PublicKey
  | MlDsa65PublicKeyHandle

/**
 * Public key or handle accepted by universal account helpers.
 *
 * Accepts prefixed strings (`ed25519:`, `secp256k1:`, `ml-dsa-65:`,
 * `ml-dsa-65-hash:`), full {@link PublicKey} objects, or
 * {@link MlDsa65PublicKeyHandle} objects. Full ML-DSA-65 keys are automatically
 * hashed into their 32-byte on-trie handles.
 */
export type PublicKeyLike = string | PublicKey | MlDsa65PublicKeyHandle

/**
 * Canonical V1 initialization payload for a `0u` universal account.
 */
export interface UniversalStateInit {
  /** Global contract reference, or `null` for a key-only account. */
  code: ContractCode | null
  /** Initial storage entries in canonical bytewise key order. */
  data: Map<Uint8Array, Uint8Array>
  /** Full-access key handles in canonical `(tag, bytes)` order. */
  accessKeys: PublicKeyHandle[]
}

/**
 * Options for building a {@link UniversalStateInit}.
 */
export interface UniversalStateInitOptions {
  /**
   * Optional global contract reference (by code hash or publisher account ID).
   * Omit for a key-only universal account.
   */
  code?: { codeHash: Uint8Array | string } | { accountId: string }
  /**
   * Optional initial storage key-value pairs (raw bytes).
   * Sorted bytewise in canonical Borsh order; duplicate byte keys are rejected.
   */
  data?:
    | Map<Uint8Array, Uint8Array>
    | Iterable<readonly [Uint8Array, Uint8Array]>
  /**
   * Optional full-access keys or handles.
   * Full ML-DSA-65 keys are automatically hashed to their 32-byte on-trie
   * handles. Sorted and deduplicated in canonical Borsh order.
   */
  accessKeys?: Iterable<PublicKeyLike>
}

/**
 * Inputs accepted by {@link deriveUniversalAccountId} and
 * {@link verifyUniversalAccountId}.
 */
export type UniversalStateInitInput =
  | PublicKeyLike
  | UniversalStateInit
  | UniversalStateInitOptions
  | Uint8Array

// ==================== Internal Helpers ====================

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const length = Math.min(a.length, b.length)
  for (let i = 0; i < length; i++) {
    const diff = (a[i] as number) - (b[i] as number)
    if (diff !== 0) return diff
  }
  return a.length - b.length
}

function handleTagAndBytes(handle: PublicKeyHandle): {
  tag: number
  bytes: Uint8Array
} {
  if ("hash" in handle) {
    return { tag: HANDLE_TAG_ML_DSA_65_HASH, bytes: handle.hash }
  }
  if (handle.keyType === KeyType.ED25519) {
    return { tag: HANDLE_TAG_ED25519, bytes: handle.data }
  }
  return { tag: HANDLE_TAG_SECP256K1, bytes: handle.data }
}

function compareHandles(a: PublicKeyHandle, b: PublicKeyHandle): number {
  const lhs = handleTagAndBytes(a)
  const rhs = handleTagAndBytes(b)
  if (lhs.tag !== rhs.tag) return lhs.tag - rhs.tag
  return compareBytes(lhs.bytes, rhs.bytes)
}

function makeEd25519Handle(bytes: Uint8Array): Ed25519PublicKey {
  if (bytes.length !== ED25519_PUBLIC_KEY_LENGTH) {
    throw new InvalidKeyError(
      `Ed25519 public key must be ${ED25519_PUBLIC_KEY_LENGTH} bytes, got ${bytes.length}`,
    )
  }
  const copy = bytes.slice()
  return {
    keyType: KeyType.ED25519,
    data: copy,
    toString: () => ED25519_KEY_PREFIX + base58.encode(copy),
  }
}

function makeSecp256k1Handle(bytes: Uint8Array): Secp256k1PublicKey {
  if (bytes.length !== SECP256K1_PUBLIC_KEY_LENGTH) {
    throw new InvalidKeyError(
      `Secp256k1 public key must be ${SECP256K1_PUBLIC_KEY_LENGTH} bytes, got ${bytes.length}`,
    )
  }
  const copy = bytes.slice()
  return {
    keyType: KeyType.SECP256K1,
    data: copy,
    toString: () => SECP256K1_KEY_PREFIX + base58.encode(copy),
  }
}

function makeMlDsa65HashHandle(hash: Uint8Array): MlDsa65PublicKeyHandle {
  if (hash.length !== ML_DSA_65_HASH_LENGTH) {
    throw new InvalidKeyError(
      `ML-DSA-65 handle must be ${ML_DSA_65_HASH_LENGTH} bytes, got ${hash.length}`,
    )
  }
  const copy = hash.slice()
  return {
    keyType: KeyType.ML_DSA_65,
    hash: copy,
    toString: () => ML_DSA_65_HASH_PREFIX + base58.encode(copy),
  }
}

function hashMlDsa65PublicKeyBytes(
  publicKeyBytes: Uint8Array,
): MlDsa65PublicKeyHandle {
  if (publicKeyBytes.length !== ML_DSA_65_PUBLIC_KEY_LENGTH) {
    throw new InvalidKeyError(
      `ML-DSA-65 public key must be ${ML_DSA_65_PUBLIC_KEY_LENGTH} bytes, got ${publicKeyBytes.length}`,
    )
  }
  const input = new Uint8Array(
    ML_DSA_65_PUBKEY_HASH_DOMAIN_BYTES.length + publicKeyBytes.length,
  )
  input.set(ML_DSA_65_PUBKEY_HASH_DOMAIN_BYTES, 0)
  input.set(publicKeyBytes, ML_DSA_65_PUBKEY_HASH_DOMAIN_BYTES.length)
  return makeMlDsa65HashHandle(sha3_256(input))
}

function decodeBase58Key(encoded: string, label: string): Uint8Array {
  try {
    return base58.decode(encoded)
  } catch {
    throw new InvalidKeyError(`Invalid base58 in ${label}: ${encoded}`)
  }
}

function normalizeContractCode(
  code:
    | ContractCode
    | { codeHash: Uint8Array | string }
    | { accountId: string }
    | null
    | undefined,
): ContractCode | null {
  if (code == null) return null
  if ("type" in code) {
    if (code.type === "accountId") {
      if (!isValidAccountId(code.accountId)) {
        throw new InvalidAccountIdError(code.accountId)
      }
      return { type: "accountId", accountId: code.accountId }
    }
    return { type: "codeHash", hash: parseCodeHash(code.hash).slice() }
  }
  if ("accountId" in code) {
    if (!isValidAccountId(code.accountId)) {
      throw new InvalidAccountIdError(code.accountId)
    }
    return { type: "accountId", accountId: code.accountId }
  }
  return { type: "codeHash", hash: parseCodeHash(code.codeHash).slice() }
}

function canonicalizeData(
  data?:
    | Map<Uint8Array, Uint8Array>
    | Iterable<readonly [Uint8Array, Uint8Array]>,
): Map<Uint8Array, Uint8Array> {
  if (!data) return new Map()
  const entries = Array.from(data).map(
    ([key, value]) => [key, value] as readonly [Uint8Array, Uint8Array],
  )
  entries.sort(([a], [b]) => compareBytes(a, b))
  for (let i = 1; i < entries.length; i++) {
    const prev = entries[i - 1]
    const curr = entries[i]
    if (prev && curr && compareBytes(prev[0], curr[0]) === 0) {
      throw new Error(
        "UniversalStateInit data contains keys that compare equal; Borsh requires strictly ascending keys",
      )
    }
  }
  return new Map(entries)
}

function canonicalizeAccessKeys(
  accessKeys?: Iterable<PublicKeyLike>,
): PublicKeyHandle[] {
  if (!accessKeys) return []
  const handles = Array.from(accessKeys, (key) => toPublicKeyHandle(key))
  handles.sort(compareHandles)
  const deduped: PublicKeyHandle[] = []
  for (const handle of handles) {
    const prev = deduped[deduped.length - 1]
    if (!prev || compareHandles(prev, handle) !== 0) {
      deduped.push(handle)
    }
  }
  return deduped
}

function encodeU32(value: number): Uint8Array {
  if (value > MAX_U32) {
    throw new Error(`Length exceeds u32 maximum: ${value}`)
  }
  const out = new Uint8Array(4)
  new DataView(out.buffer).setUint32(0, value, true)
  return out
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0
  for (const part of parts) {
    total += part.length
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function encodeUniversalAccountIdFromHash(hash: Uint8Array): string {
  let out = UNIVERSAL_ACCOUNT_PREFIX
  let acc = 0
  let bits = 0
  for (const byte of hash) {
    acc = (acc << 8) | byte
    bits += 8
    while (bits >= 5) {
      bits -= 5
      out += CROCKFORD_BASE32[(acc >>> bits) & 0x1f]
    }
    acc &= (1 << bits) - 1
  }
  // 256 bits = 51 * 5 + 1 bit; pad the trailing bit with 4 zero bits.
  out += CROCKFORD_BASE32[(acc << (5 - bits)) & 0x1f]
  return out
}

function isPublicKeyLike(
  input: UniversalStateInitInput,
): input is PublicKeyLike {
  if (typeof input === "string") return true
  if (input instanceof Uint8Array) return false
  return "keyType" in input
}

// ==================== Public API ====================

/**
 * Convert a public key or handle into its compact on-trie {@link PublicKeyHandle}.
 *
 * - `ed25519:` / {@link KeyType.ED25519} -> 32-byte Ed25519 key (tag `0`).
 * - `secp256k1:` / {@link KeyType.SECP256K1} -> 64-byte Secp256k1 key (tag `1`).
 * - `ml-dsa-65:` / full {@link KeyType.ML_DSA_65} -> 32-byte handle
 *   `SHA3-256("near:ml-dsa-65-pubkey-hash:v1" || publicKey)` (tag `3`).
 * - `ml-dsa-65-hash:` / {@link MlDsa65PublicKeyHandle} -> 32-byte handle (tag `3`).
 *
 * @throws {InvalidKeyError} If the key prefix, base58 encoding, or byte length is invalid.
 */
export function toPublicKeyHandle(key: PublicKeyLike): PublicKeyHandle {
  if (typeof key === "string") {
    if (key.startsWith(ML_DSA_65_HASH_PREFIX)) {
      return makeMlDsa65HashHandle(parseMlDsa65Handle(key).hash)
    }
    if (key.startsWith(ML_DSA_65_KEY_PREFIX)) {
      const decoded = decodeBase58Key(
        key.slice(ML_DSA_65_KEY_PREFIX.length),
        "ML-DSA-65 public key",
      )
      return hashMlDsa65PublicKeyBytes(decoded)
    }
    if (key.startsWith(ED25519_KEY_PREFIX)) {
      const decoded = decodeBase58Key(
        key.slice(ED25519_KEY_PREFIX.length),
        "Ed25519 public key",
      )
      return makeEd25519Handle(decoded)
    }
    if (key.startsWith(SECP256K1_KEY_PREFIX)) {
      const decoded = decodeBase58Key(
        key.slice(SECP256K1_KEY_PREFIX.length),
        "Secp256k1 public key",
      )
      return makeSecp256k1Handle(decoded)
    }
    throw new InvalidKeyError(`Unsupported public key or handle: ${key}`)
  }

  if ("hash" in key) {
    if (key.keyType !== KeyType.ML_DSA_65) {
      throw new InvalidKeyError(
        `Unsupported key handle type: ${String((key as { keyType?: unknown }).keyType)}`,
      )
    }
    return makeMlDsa65HashHandle(key.hash)
  }

  switch (key.keyType) {
    case KeyType.ED25519:
      return makeEd25519Handle(key.data)
    case KeyType.SECP256K1:
      return makeSecp256k1Handle(key.data)
    case KeyType.ML_DSA_65:
      return hashMlDsa65PublicKeyBytes(key.data)
    default:
      throw new InvalidKeyError(
        `Unsupported public key type: ${String((key as { keyType?: unknown }).keyType)}`,
      )
  }
}

/**
 * Create a canonical {@link UniversalStateInit} from options.
 *
 * Storage keys are sorted bytewise (duplicate byte keys are rejected) and
 * access-key handles are converted, sorted by `(tag, bytes)`, and deduplicated.
 */
export function createUniversalStateInit(
  options: UniversalStateInitOptions | UniversalStateInit = {},
): UniversalStateInit {
  return {
    code: normalizeContractCode(options.code),
    data: canonicalizeData(options.data),
    accessKeys: canonicalizeAccessKeys(options.accessKeys),
  }
}

/**
 * Serialize a {@link UniversalStateInit} (or options) to canonical Borsh bytes
 * (`UniversalStateInit::V1`).
 *
 * Re-sorts storage entries and access-key handles on every call so the emitted
 * bytes are always canonical even if the input was mutated after creation.
 */
export function serializeUniversalStateInit(
  stateInit: UniversalStateInit | UniversalStateInitOptions,
): Uint8Array {
  const canonical = createUniversalStateInit(stateInit)
  const parts: Uint8Array[] = [Uint8Array.of(UNIVERSAL_STATE_INIT_V1_TAG)]

  if (canonical.code === null) {
    parts.push(Uint8Array.of(0))
  } else if (canonical.code.type === "codeHash") {
    parts.push(Uint8Array.of(1, 0), canonical.code.hash)
  } else {
    const accountBytes = new TextEncoder().encode(canonical.code.accountId)
    parts.push(
      Uint8Array.of(1, 1),
      encodeU32(accountBytes.length),
      accountBytes,
    )
  }

  parts.push(encodeU32(canonical.data.size))
  for (const [key, value] of canonical.data) {
    parts.push(encodeU32(key.length), key, encodeU32(value.length), value)
  }

  parts.push(encodeU32(canonical.accessKeys.length))
  for (const handle of canonical.accessKeys) {
    const { tag, bytes } = handleTagAndBytes(handle)
    parts.push(Uint8Array.of(tag), bytes)
  }

  return concatBytes(parts)
}

/**
 * Decode Borsh-encoded `UniversalStateInit` bytes.
 *
 * By default (`strict: true`), rejects non-canonical encodings (unsorted or
 * duplicate storage keys or access-key handles), matching nearcore's
 * `from_raw_strict` and `RawStateInit::validate_canonical`. Pass
 * `{ strict: false }` for lenient inspection (matching `from_raw_lenient`),
 * which still rejects malformed, truncated, unknown-version, or trailing bytes.
 */
export function decodeUniversalStateInit(
  bytes: Uint8Array,
  options?: { strict?: boolean },
): UniversalStateInit {
  const strict = options?.strict ?? true
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0

  const take = (length: number): Uint8Array => {
    if (length < 0 || offset + length > bytes.length) {
      throw new Error("Malformed UniversalStateInit: unexpected end of input")
    }
    const slice = bytes.slice(offset, offset + length)
    offset += length
    return slice
  }

  const takeU8 = (): number => {
    if (offset + 1 > bytes.length) {
      throw new Error("Malformed UniversalStateInit: unexpected end of input")
    }
    const value = view.getUint8(offset)
    offset += 1
    return value
  }

  const takeU32 = (): number => {
    if (offset + 4 > bytes.length) {
      throw new Error("Malformed UniversalStateInit: unexpected end of input")
    }
    const value = view.getUint32(offset, true)
    offset += 4
    return value
  }

  const version = takeU8()
  if (version !== UNIVERSAL_STATE_INIT_V1_TAG) {
    throw new Error(
      `Malformed UniversalStateInit: unsupported version ${version}`,
    )
  }

  const codeOptionTag = takeU8()
  let code: ContractCode | null = null
  if (codeOptionTag === 1) {
    const codeTag = takeU8()
    if (codeTag === 0) {
      code = { type: "codeHash", hash: take(32) }
    } else if (codeTag === 1) {
      const accountLen = takeU32()
      const accountBytes = take(accountLen)
      let accountId: string
      try {
        accountId = new TextDecoder("utf-8", {
          fatal: true,
          ignoreBOM: true,
        }).decode(accountBytes)
      } catch {
        throw new Error(
          "Malformed UniversalStateInit: invalid UTF-8 in code account ID",
        )
      }
      if (!isValidAccountId(accountId)) {
        throw new Error(
          `Malformed UniversalStateInit: invalid code account ID '${accountId}'`,
        )
      }
      code = { type: "accountId", accountId }
    } else {
      throw new Error(
        `Malformed UniversalStateInit: invalid GlobalContractIdentifier tag ${codeTag}`,
      )
    }
  } else if (codeOptionTag !== 0) {
    throw new Error(
      `Malformed UniversalStateInit: invalid code option tag ${codeOptionTag}`,
    )
  }

  const dataCount = takeU32()
  // Each map entry takes at least 8 bytes (two u32 lengths), so check upfront
  // to avoid allocating or looping on oversized declared counts.
  if (dataCount > (bytes.length - offset) / 8) {
    throw new Error(
      "Malformed UniversalStateInit: declared data entry count exceeds remaining bytes",
    )
  }
  const rawEntries: Array<[Uint8Array, Uint8Array]> = []
  let prevKey: Uint8Array | undefined
  for (let i = 0; i < dataCount; i++) {
    const keyLen = takeU32()
    const key = take(keyLen)
    const valLen = takeU32()
    const value = take(valLen)
    if (strict && prevKey !== undefined && compareBytes(prevKey, key) >= 0) {
      throw new Error(
        "Non-canonical UniversalStateInit: data keys are not strictly ascending",
      )
    }
    prevKey = key
    rawEntries.push([key, value])
  }

  const keyCount = takeU32()
  // Shortest PublicKeyHandle is 33 bytes (1-byte tag + 32-byte key/hash).
  if (keyCount > (bytes.length - offset) / 33) {
    throw new Error(
      "Malformed UniversalStateInit: declared access key count exceeds remaining bytes",
    )
  }
  const rawHandles: PublicKeyHandle[] = []
  let prevHandle: PublicKeyHandle | undefined
  for (let i = 0; i < keyCount; i++) {
    const tag = takeU8()
    let handle: PublicKeyHandle
    if (tag === HANDLE_TAG_ED25519) {
      handle = makeEd25519Handle(take(ED25519_PUBLIC_KEY_LENGTH))
    } else if (tag === HANDLE_TAG_SECP256K1) {
      handle = makeSecp256k1Handle(take(SECP256K1_PUBLIC_KEY_LENGTH))
    } else if (tag === HANDLE_TAG_ML_DSA_65_HASH) {
      handle = makeMlDsa65HashHandle(take(ML_DSA_65_HASH_LENGTH))
    } else {
      throw new Error(
        `Malformed UniversalStateInit: invalid PublicKeyHandle tag ${tag}`,
      )
    }
    if (
      strict &&
      prevHandle !== undefined &&
      compareHandles(prevHandle, handle) >= 0
    ) {
      throw new Error(
        "Non-canonical UniversalStateInit: access keys are not strictly ascending",
      )
    }
    prevHandle = handle
    rawHandles.push(handle)
  }

  if (offset !== bytes.length) {
    throw new Error(
      `Malformed UniversalStateInit: ${bytes.length - offset} unexpected trailing bytes`,
    )
  }

  if (strict) {
    return {
      code,
      data: new Map(rawEntries),
      accessKeys: rawHandles,
    }
  }

  // Lenient decode mirrors BTreeMap::insert (later duplicate overwrites earlier)
  // and BTreeSet::insert (sorted and deduplicated).
  const indexedEntries = rawEntries.map((entry, index) => ({ entry, index }))
  indexedEntries.sort(
    (a, b) => compareBytes(a.entry[0], b.entry[0]) || a.index - b.index,
  )
  const dedupedData: Array<[Uint8Array, Uint8Array]> = []
  for (const { entry } of indexedEntries) {
    const prev = dedupedData[dedupedData.length - 1]
    if (prev && compareBytes(prev[0], entry[0]) === 0) {
      dedupedData[dedupedData.length - 1] = entry
    } else {
      dedupedData.push(entry)
    }
  }

  return {
    code,
    data: new Map(dedupedData),
    accessKeys: canonicalizeAccessKeys(rawHandles),
  }
}

/**
 * Derive a `0u` universal account ID (NEP-655).
 *
 * Computes `"0u" + lowercase_crockford_base32(sha3_256(borsh(UniversalStateInit)))`.
 *
 * Accepts:
 * - A public key or handle (`"ed25519:..."`, `"secp256k1:..."`, `"ml-dsa-65:..."`,
 *   `"ml-dsa-65-hash:..."`, {@link PublicKey}, or {@link MlDsa65PublicKeyHandle})
 *   for a key-only universal account (`code: None, data: {}, access_keys: [handle]`).
 * - A general {@link UniversalStateInit} or {@link UniversalStateInitOptions}
 *   (`{ code?, data?, accessKeys? }`).
 * - Raw Borsh `UniversalStateInit` bytes (`Uint8Array`), hashed verbatim without
 *   re-encoding (validates nothing; call {@link decodeUniversalStateInit} first
 *   when checking untrusted bytes before presenting a funding address).
 */
export function deriveUniversalAccountId(
  input: UniversalStateInitInput,
): string {
  let rawBytes: Uint8Array
  if (input instanceof Uint8Array) {
    rawBytes = input
  } else if (isPublicKeyLike(input)) {
    rawBytes = serializeUniversalStateInit({ accessKeys: [input] })
  } else {
    rawBytes = serializeUniversalStateInit(input)
  }
  return encodeUniversalAccountIdFromHash(sha3_256(rawBytes))
}

/**
 * Verify that an account ID matches the expected universal (`0u`) derivation.
 */
export function verifyUniversalAccountId(
  accountId: string,
  input: UniversalStateInitInput,
): boolean {
  return accountId === deriveUniversalAccountId(input)
}

/**
 * Check whether an account ID is a syntactically valid `0u` universal account ID.
 *
 * Matches nearcore's `AccountType::UniversalAccount`: `"0u"` followed by 52
 * lowercase Crockford Base32 symbols (`0-9`, `a-z` excluding `i`, `l`, `o`, `u`)
 * whose final symbol leaves the 4 padding bits clear (`'0'` or `'g'`).
 */
export function isUniversalAccountId(accountId: string): boolean {
  return UNIVERSAL_ACCOUNT_ID_REGEX.test(accountId)
}
