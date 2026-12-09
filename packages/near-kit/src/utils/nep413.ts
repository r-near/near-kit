/**
 * NEP-413: Message signing utilities
 *
 * NEP-413 enables off-chain message signing for authentication and ownership verification
 * without gas fees or blockchain transactions.
 *
 * @see https://github.com/near/NEPs/blob/master/neps/nep-0413.md
 */

import { ed25519 } from "@noble/curves/ed25519.js"
import { secp256k1 } from "@noble/curves/secp256k1.js"
import { sha256 } from "@noble/hashes/sha2.js"
import { randomBytes } from "@noble/hashes/utils.js"
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js"
import { base58, base64 } from "@scure/base"
import { b } from "@zorsh/zorsh"
import {
  ED25519_KEY_PREFIX,
  ML_DSA_65_KEY_PREFIX,
  ML_DSA_65_PUBLIC_KEY_LENGTH,
  ML_DSA_65_SIGNATURE_LENGTH,
  SECP256K1_KEY_PREFIX,
} from "../core/constants.js"
import type { Near } from "../core/near.js"
import {
  KeyType,
  type PublicKey,
  type SignedMessage,
  type SignMessageParams,
} from "../core/types.js"
import { parsePublicKey } from "./key.js"

const ED25519_PUBLIC_KEY_LENGTH = 32
const ED25519_SIGNATURE_LENGTH = 64
const ED25519_MAX_BASE58_SIGNATURE_LENGTH = 88
const SECP256K1_PUBLIC_KEY_LENGTH = 64
const SECP256K1_SIGNATURE_LENGTH = 65
const SECP256K1_MAX_BASE58_SIGNATURE_LENGTH = 89
const ML_DSA_65_MAX_BASE58_SIGNATURE_LENGTH = 4519

/**
 * NEP-413 tag prefix: 2^31 + 413 = 2147484061
 *
 * This prefix ensures that signed messages cannot be confused with valid transactions.
 * The tag makes the message too long to be a valid signer account ID.
 */
export const NEP413_TAG = 2147484061

/**
 * NEP-413 message payload schema
 *
 * Fields are serialized in this order:
 * 1. message: string - The message to sign
 * 2. nonce: [u8; 32] - 32-byte nonce for replay protection
 * 3. recipient: string - Recipient identifier (e.g., "alice.near" or "myapp.com")
 * 4. callbackUrl: Option<string> - Optional callback URL for web wallets
 */
export const Nep413PayloadSchema = b.struct({
  message: b.string(),
  nonce: b.array(b.u8(), 32),
  recipient: b.string(),
  callbackUrl: b.option(b.string()),
})

/**
 * Serialize NEP-413 message parameters for signing
 *
 * Serialization steps:
 * 1. Serialize the tag (2147484061) as u32
 * 2. Serialize the payload (message, nonce, recipient, callbackUrl)
 * 3. Concatenate: tag_bytes + payload_bytes
 * 4. Hash with SHA256
 *
 * @param params - Message signing parameters
 * @returns Serialized and hashed message ready for signing
 *
 * @example
 * ```typescript
 * const nonce = generateNonce()
 * const hash = serializeNep413Message({
 *   message: "Login to MyApp",
 *   recipient: "myapp.near",
 *   nonce,
 * })
 * ```
 */
export function serializeNep413Message(params: SignMessageParams): Uint8Array {
  if (params.nonce.length !== 32) {
    throw new Error("Nonce must be exactly 32 bytes")
  }

  // Serialize tag as u32
  const tagBytes = b.u32().serialize(NEP413_TAG)

  // Serialize payload
  const payloadBytes = Nep413PayloadSchema.serialize({
    message: params.message,
    nonce: Array.from(params.nonce),
    recipient: params.recipient,
    callbackUrl: params.callbackUrl ?? null,
  })

  // Concatenate tag + payload
  const combined = new Uint8Array(tagBytes.length + payloadBytes.length)
  combined.set(tagBytes, 0)
  combined.set(payloadBytes, tagBytes.length)

  // Hash the combined bytes
  return sha256(combined)
}

/**
 * Options for NEP-413 signature verification
 */
export interface VerifyNep413Options {
  /**
   * Maximum age in milliseconds for the signature to be considered valid.
   *
   * Only applies when `nonceValidation` is `"timestamp"` (the default), which
   * assumes the nonce embeds a timestamp in its first 8 bytes as produced by
   * `generateNonce()`. Ignored when `nonceValidation` is `"none"`.
   *
   * Passing `Infinity` is a legacy escape hatch that skips timestamp
   * validation entirely, including the future-timestamp rejection — the same
   * effect as `nonceValidation: "none"`, which is the preferred way to opt
   * out. Invalid values (non-numbers, `NaN`, negatives) fall back to the
   * default.
   *
   * @default 300000 (5 minutes)
   */
  maxAge?: number

  /**
   * How to validate the nonce.
   *
   * NEP-413 defines the nonce as an arbitrary 32-byte value with no inherent
   * structure. Embedding a timestamp in the first 8 bytes is a near-kit
   * convention (used by `generateNonce()`) for automatic expiration checking,
   * not part of the spec.
   *
   * - `"timestamp"` (default) - Interpret the first 8 bytes of the nonce as a
   *   big-endian millisecond timestamp and reject signatures older than
   *   `maxAge` or with future timestamps (both checks are skipped when
   *   `maxAge` is `Infinity`). Use this for nonces created with
   *   `generateNonce()`.
   * - `"none"` - Treat the nonce as opaque bytes per the NEP-413 spec. No
   *   timestamp or expiry check is performed and `maxAge` is ignored. Use this
   *   for messages signed with a custom nonce scheme. You are then responsible
   *   for validating the nonce and preventing replay attacks yourself.
   *
   * @default "timestamp"
   */
  nonceValidation?: "timestamp" | "none"

  /**
   * Near client instance for verifying that the public key belongs to the account ID
   * and has full access permission.
   *
   * When provided, the function will verify that:
   * 1. The public key in the signed message actually belongs to the claimed account ID
   * 2. The key has full access permission (not a function call key)
   *
   * This provides an additional layer of security by ensuring the signer has
   * a valid full access key on the NEAR blockchain. Function call keys are rejected
   * because NEP-413 signatures should only be created with full access keys.
   *
   * @example
   * ```typescript
   * const near = new Near({ network: "mainnet" })
   * const isValid = await verifyNep413Signature(signedMessage, params, { near })
   * ```
   */
  near?: Near
}

/**
 * Verify a NEP-413 signed message
 *
 * By default, assumes the nonce follows the near-kit convention used by
 * `generateNonce()` (first 8 bytes are a big-endian ms timestamp) and checks
 * timestamp expiration (default: 5 minutes). NEP-413 itself treats the nonce
 * as arbitrary 32 bytes, so for messages signed with a custom nonce scheme
 * pass `nonceValidation: "none"` and validate the nonce yourself.
 * You must still track used nonces to prevent replay attacks.
 *
 * When `options.near` is provided, this function also verifies that the public key
 * in the signed message belongs to the claimed account ID by querying the NEAR
 * blockchain. This provides protection against attackers who might try
 * to claim ownership of an account using a different key.
 *
 * @param signedMessage - The signed message to verify
 * @param params - Original message parameters (must match what was signed)
 * @param options - Verification options including optional Near client for access key validation
 * @returns Promise resolving to true if signature is valid, not expired, and (if Near client provided) the key belongs to the account
 *
 * @example
 * ```typescript
 * // Basic signature verification (no blockchain verification)
 * const isValid = await verifyNep413Signature(signedMessage, {
 *   message: "Login to MyApp",
 *   recipient: "myapp.com",
 *   nonce: Buffer.from(req.body.nonce),
 * })
 *
 * // With blockchain verification to ensure key belongs to account
 * const near = new Near({ network: "mainnet" })
 * const isValid = await verifyNep413Signature(signedMessage, params, { near })
 *
 * // Custom nonce scheme (e.g. app-defined structure) - skip the timestamp check
 * const isValid = await verifyNep413Signature(signedMessage, params, {
 *   nonceValidation: "none", // caller is responsible for nonce/replay checks
 * })
 * ```
 */
export async function verifyNep413Signature(
  signedMessage: SignedMessage,
  params: SignMessageParams,
  options: VerifyNep413Options = {},
): Promise<boolean> {
  try {
    const {
      maxAge: rawMaxAge = 5 * 60 * 1000,
      nonceValidation = "timestamp",
      near,
    } = options // Default: 5 minutes

    // Invalid runtime values (non-numbers, NaN, negatives — possible from
    // plain JS callers) would silently disable or distort the expiry check;
    // fail closed by falling back to the default. Infinity remains a valid
    // opt-out.
    const maxAge =
      typeof rawMaxAge === "number" &&
      !Number.isNaN(rawMaxAge) &&
      rawMaxAge >= 0
        ? rawMaxAge
        : 5 * 60 * 1000

    // Check timestamp expiration if the nonce follows the near-kit timestamp
    // convention and maxAge is finite. Fail closed: only an explicit "none"
    // opts out, so unexpected values keep the default replay/expiry protection.
    // Non-32-byte nonces skip this check but never verify: they are rejected
    // by serializeNep413Message below.
    if (
      nonceValidation !== "none" &&
      maxAge !== Infinity &&
      params.nonce.length === 32
    ) {
      // Extract timestamp from first 8 bytes (big-endian uint64)
      const view = new DataView(
        params.nonce.buffer,
        params.nonce.byteOffset,
        params.nonce.byteLength,
      )
      const timestamp = Number(view.getBigUint64(0, false)) // false = big-endian

      // Check if expired
      const age = Date.now() - timestamp
      if (age > maxAge || age < 0) {
        // age < 0 means timestamp is in the future (clock skew or tampering)
        return false
      }
    }

    const publicKey = parsePublicKey(signedMessage.publicKey)
    const hash = serializeNep413Message(params)
    const signatureBytes = decodeSignature(
      signedMessage.signature,
      publicKey.keyType,
    )
    if (!signatureBytes) return false

    if (!verifySignatureBytes(publicKey, hash, signatureBytes)) {
      return false
    }

    if (near) {
      const accessKey = await near.getAccessKey(
        signedMessage.accountId,
        signedMessage.publicKey,
      )
      if (accessKey?.permission !== "FullAccess") {
        return false
      }
    }

    return true
  } catch {
    return false
  }
}

function signatureSpecForKeyType(
  keyType: KeyType,
): { prefix: string; length: number; maxBase58Length: number } | null {
  switch (keyType) {
    case KeyType.ED25519:
      return {
        prefix: ED25519_KEY_PREFIX,
        length: ED25519_SIGNATURE_LENGTH,
        maxBase58Length: ED25519_MAX_BASE58_SIGNATURE_LENGTH,
      }
    case KeyType.SECP256K1:
      return {
        prefix: SECP256K1_KEY_PREFIX,
        length: SECP256K1_SIGNATURE_LENGTH,
        maxBase58Length: SECP256K1_MAX_BASE58_SIGNATURE_LENGTH,
      }
    case KeyType.ML_DSA_65:
      return {
        prefix: ML_DSA_65_KEY_PREFIX,
        length: ML_DSA_65_SIGNATURE_LENGTH,
        maxBase58Length: ML_DSA_65_MAX_BASE58_SIGNATURE_LENGTH,
      }
    default:
      return null
  }
}

function verifySignatureBytes(
  publicKey: PublicKey,
  hash: Uint8Array,
  signature: Uint8Array,
): boolean {
  switch (publicKey.keyType) {
    case KeyType.ED25519:
      if (
        publicKey.data.length !== ED25519_PUBLIC_KEY_LENGTH ||
        signature.length !== ED25519_SIGNATURE_LENGTH
      ) {
        return false
      }
      return ed25519.verify(signature, hash, publicKey.data)

    case KeyType.SECP256K1: {
      if (
        publicKey.data.length !== SECP256K1_PUBLIC_KEY_LENGTH ||
        signature.length !== SECP256K1_SIGNATURE_LENGTH
      ) {
        return false
      }
      const recoveryId = signature[64]
      if (recoveryId === undefined || recoveryId > 3) {
        return false
      }
      const uncompressed = new Uint8Array(65)
      uncompressed[0] = 0x04
      uncompressed.set(publicKey.data, 1)
      return secp256k1.verify(signature.subarray(0, 64), hash, uncompressed, {
        prehash: false,
        lowS: true,
      })
    }

    case KeyType.ML_DSA_65:
      if (
        publicKey.data.length !== ML_DSA_65_PUBLIC_KEY_LENGTH ||
        signature.length !== ML_DSA_65_SIGNATURE_LENGTH
      ) {
        return false
      }
      return ml_dsa65.verify(signature, hash, publicKey.data)

    default:
      return false
  }
}

function decodeSignature(
  signature: string,
  keyType: KeyType,
): Uint8Array | null {
  const spec = signatureSpecForKeyType(keyType)
  if (!spec || signature.length === 0) return null

  if (signature.includes(":")) {
    if (!signature.startsWith(spec.prefix)) return null
    const encoded = signature.slice(spec.prefix.length)
    if (encoded.length === 0 || encoded.length > spec.maxBase58Length) {
      return null
    }
    try {
      const decoded = base58.decode(encoded)
      return decoded.length === spec.length ? decoded : null
    } catch {
      return null
    }
  }

  // NEP-413 specifies base64; fall back to unprefixed base58 when base64 fails
  // or yields a different byte length (e.g., an 88-char base58 signature).
  try {
    const decoded = base64.decode(signature)
    if (decoded.length === spec.length) return decoded
  } catch {
    // fall through to unprefixed base58
  }

  if (signature.length <= spec.maxBase58Length) {
    try {
      const decoded = base58.decode(signature)
      return decoded.length === spec.length ? decoded : null
    } catch {
      return null
    }
  }

  return null
}

/**
 * Generate a nonce for NEP-413 message signing
 *
 * NEP-413 nonces are arbitrary 32-byte values; embedding a timestamp in the
 * first 8 bytes is a near-kit convention that lets `verifyNep413Signature`
 * check expiration automatically. Apps are free to use their own nonce scheme
 * instead - verify those with `nonceValidation: "none"`.
 *
 * @returns 32-byte nonce (8 bytes big-endian ms timestamp + 24 bytes random)
 *
 * @example
 * ```typescript
 * const nonce = generateNonce()
 * const signedMessage = await near.signMessage({
 *   message: "Login to MyApp",
 *   recipient: "myapp.com",
 *   nonce,
 * })
 * ```
 */
export function generateNonce(): Uint8Array {
  const nonce = new Uint8Array(32)

  // First 8 bytes: timestamp (ms since epoch) as big-endian uint64
  const timestamp = Date.now()
  const view = new DataView(nonce.buffer)
  view.setBigUint64(0, BigInt(timestamp), false) // false = big-endian

  // Remaining 24 bytes: random data
  const randomPart = randomBytes(24)
  nonce.set(randomPart, 8)

  return nonce
}
