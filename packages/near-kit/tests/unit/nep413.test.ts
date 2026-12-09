/**
 * Tests for NEP-413 message signing functionality
 */

import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js"
import { base58, base64 } from "@scure/base"
import { describe, expect, test } from "vitest"
import type { SignMessageParams } from "../../src/core/types.js"
import {
  Ed25519KeyPair,
  generateNonce,
  MlDsa65KeyPair,
  NEP413_TAG,
  Secp256k1KeyPair,
  serializeNep413Message,
  verifyNep413Signature,
} from "../../src/utils/index.js"

describe("NEP-413 Message Signing", () => {
  test("should generate a 32-byte nonce", () => {
    const nonce = generateNonce()
    expect(nonce).toBeInstanceOf(Uint8Array)
    expect(nonce.length).toBe(32)
  })

  test("should serialize message with correct tag", () => {
    const nonce = new Uint8Array(32).fill(1)
    const params: SignMessageParams = {
      message: "Hello, NEAR!",
      recipient: "test.near",
      nonce,
    }

    const serialized = serializeNep413Message(params)

    // Should be a 32-byte hash (SHA256)
    expect(serialized).toBeInstanceOf(Uint8Array)
    expect(serialized.length).toBe(32)
  })

  test("should throw error for invalid nonce length", () => {
    const invalidNonce = new Uint8Array(16) // Wrong size

    expect(() => {
      serializeNep413Message({
        message: "test",
        recipient: "test.near",
        nonce: invalidNonce,
      })
    }).toThrow("Nonce must be exactly 32 bytes")
  })

  test("should sign and verify message correctly", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    // Sign the message
    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Verify the structure
    expect(signedMessage.accountId).toBe(accountId)
    expect(signedMessage.publicKey).toBe(keyPair.publicKey.toString())
    expect(typeof signedMessage.signature).toBe("string")

    // Verify the signature
    const isValid = await verifyNep413Signature(signedMessage, params)
    expect(isValid).toBe(true)
  })

  test("should fail verification with wrong message", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Try to verify with different message
    const differentParams: SignMessageParams = {
      message: "Different message",
      recipient: "myapp.near",
      nonce,
    }

    const isValid = await verifyNep413Signature(signedMessage, differentParams)
    expect(isValid).toBe(false)
  })

  test("should fail verification with wrong nonce", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Try to verify with different nonce
    const differentNonce = generateNonce()
    const differentParams: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce: differentNonce,
    }

    const isValid = await verifyNep413Signature(signedMessage, differentParams)
    expect(isValid).toBe(false)
  })

  test("should fail verification with wrong recipient", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Try to verify with different recipient
    const differentParams: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "different.near",
      nonce,
    }

    const isValid = await verifyNep413Signature(signedMessage, differentParams)
    expect(isValid).toBe(false)
  })

  test("should have correct NEP-413 tag value", () => {
    // 2^31 + 413 = 2147484061
    expect(NEP413_TAG).toBe(2147484061)
  })

  test("should produce deterministic signatures for same input", () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = new Uint8Array(32).fill(42)

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    // Sign the same message twice
    const signature1 = keyPair.signNep413Message(accountId, params)
    const signature2 = keyPair.signNep413Message(accountId, params)

    // Should produce identical signatures
    expect(signature1.signature).toBe(signature2.signature)
  })

  test("should handle empty message", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "",
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)
    const isValid = await verifyNep413Signature(signedMessage, params)
    expect(isValid).toBe(true)
  })

  test("should handle long message", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "A".repeat(10000), // Very long message
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)
    const isValid = await verifyNep413Signature(signedMessage, params)
    expect(isValid).toBe(true)
  })

  test("should handle unicode characters in message", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "こんにちは世界 🌍 Привет мир",
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)
    const isValid = await verifyNep413Signature(signedMessage, params)
    expect(isValid).toBe(true)
  })

  test("should sign and verify secp256k1 messages", async () => {
    const keyPair = Secp256k1KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    const isValid = await verifyNep413Signature(signedMessage, params)
    expect(isValid).toBe(true)
  })

  test("should produce base64-encoded signature per NEP-413 spec", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)
    // NEP-413 spec requires base64 encoding (not base58 with prefix)
    expect(signedMessage.signature).toMatch(/^[A-Za-z0-9+/]+=*$/)

    const isValid = await verifyNep413Signature(signedMessage, params)
    expect(isValid).toBe(true)
  })

  test("should support legacy base58 signatures with ed25519 prefix", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    // Current format: base64 (NEP-413 spec)
    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Convert to legacy base58 with ed25519: prefix for backward compatibility test
    const signatureBytes = base64.decode(signedMessage.signature)
    const base58Signature = `ed25519:${base58.encode(signatureBytes)}`

    const legacySignedMessage: typeof signedMessage = {
      accountId,
      publicKey: signedMessage.publicKey,
      signature: base58Signature,
    }

    const isValid = await verifyNep413Signature(legacySignedMessage, params)
    expect(isValid).toBe(true)
  })

  test("should support base58 signatures without prefix", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)
    const signatureBytes = base64.decode(signedMessage.signature)
    const unprefixedSignature = base58.encode(signatureBytes)

    const unprefixedSignedMessage: typeof signedMessage = {
      accountId,
      publicKey: signedMessage.publicKey,
      signature: unprefixedSignature,
    }

    const isValid = await verifyNep413Signature(unprefixedSignedMessage, params)
    expect(isValid).toBe(true)
  })

  test("should return false when both base64 and base58 decoding fail", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    // Create a valid signed message
    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Create an invalid signature that cannot be decoded as base64 or base58
    const invalidSignedMessage: typeof signedMessage = {
      accountId,
      publicKey: signedMessage.publicKey,
      signature: "!!!invalid!!!signature!!!that!!!cannot!!!be!!!decoded!!!",
    }

    // Verification should return false
    const isValid = await verifyNep413Signature(invalidSignedMessage, params)
    expect(isValid).toBe(false)
  })

  test("should return false when public key parsing fails", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    // Create a valid signed message
    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Create an invalid signed message with bad public key format
    const invalidSignedMessage: typeof signedMessage = {
      accountId,
      publicKey: "invalid:publickey:format",
      signature: signedMessage.signature,
    }

    // Verification should return false
    const isValid = await verifyNep413Signature(invalidSignedMessage, params)
    expect(isValid).toBe(false)
  })

  test("should return false when signature verification fails", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    // Create a valid signed message
    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Tamper with the signature bytes
    const signatureBytes = base64.decode(signedMessage.signature)
    // Flip the first byte
    if (signatureBytes[0] !== undefined) {
      signatureBytes[0] = signatureBytes[0] ^ 0xff
    }
    const tamperedSignature = base64.encode(signatureBytes)

    // Create signed message with tampered signature
    const tamperedSignedMessage: typeof signedMessage = {
      accountId,
      publicKey: signedMessage.publicKey,
      signature: tamperedSignature,
    }

    // Verification should fail due to tampered signature
    const isValid = await verifyNep413Signature(tamperedSignedMessage, params)
    expect(isValid).toBe(false)
  })
})

describe("NEP-413 Nonce Validation", () => {
  // A custom nonce that does NOT follow the near-kit timestamp convention.
  // Deterministic bytes whose first 8 bytes decode to 1 (ms since epoch,
  // i.e. 1970), so the default timestamp validation rejects it as expired.
  const customNonce = new Uint8Array(32).fill(7)
  customNonce.set([0, 0, 0, 0, 0, 0, 0, 1])

  test("should reject custom (non-timestamp) nonce with default validation", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce: customNonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Default validation interprets the first 8 bytes as a timestamp,
    // which is ancient here, so the signature is rejected
    const isValid = await verifyNep413Signature(signedMessage, params)
    expect(isValid).toBe(false)
  })

  test("should reject non-32-byte nonces in any mode", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce: customNonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // A short nonce skips the timestamp check but is rejected during
    // serialization, so verification still fails in both modes
    const shortNonceParams: SignMessageParams = {
      ...params,
      nonce: new Uint8Array(16),
    }

    expect(await verifyNep413Signature(signedMessage, shortNonceParams)).toBe(
      false,
    )
    expect(
      await verifyNep413Signature(signedMessage, shortNonceParams, {
        nonceValidation: "none",
      }),
    ).toBe(false)
  })

  test("should not disable expiry check when maxAge is NaN", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"

    // Nonce with an expired timestamp (1 hour old)
    const expiredNonce = new Uint8Array(32)
    const view = new DataView(expiredNonce.buffer)
    view.setBigUint64(0, BigInt(Date.now() - 60 * 60 * 1000), false)

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce: expiredNonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // NaN comparisons are always false; the default maxAge must apply
    // instead of silently accepting the expired signature
    const isValid = await verifyNep413Signature(signedMessage, params, {
      maxAge: Number.NaN,
    })
    expect(isValid).toBe(false)

    // Same for non-number values from untyped callers, which would
    // otherwise coerce to NaN in the age comparison
    const isValidWithString = await verifyNep413Signature(
      signedMessage,
      params,
      {
        // @ts-expect-error - deliberately passing an invalid value
        maxAge: "not a number",
      },
    )
    expect(isValidWithString).toBe(false)
  })

  test("should keep timestamp validation for unexpected nonceValidation values", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce: customNonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Fail closed: an invalid option value (possible from plain JS callers)
    // must not silently disable the timestamp/expiry protection
    const isValid = await verifyNep413Signature(signedMessage, params, {
      // @ts-expect-error - deliberately passing an invalid value
      nonceValidation: "off",
    })
    expect(isValid).toBe(false)
  })

  test("should verify custom nonce with nonceValidation: none", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce: customNonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // With nonceValidation: "none" the nonce is treated as opaque bytes
    const isValid = await verifyNep413Signature(signedMessage, params, {
      nonceValidation: "none",
    })
    expect(isValid).toBe(true)
  })

  test("should ignore maxAge when nonceValidation is none", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"

    // Nonce with an expired timestamp (1 hour old)
    const expiredNonce = new Uint8Array(32)
    const view = new DataView(expiredNonce.buffer)
    view.setBigUint64(0, BigInt(Date.now() - 60 * 60 * 1000), false)

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce: expiredNonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Rejected by the default timestamp validation (older than maxAge)
    expect(await verifyNep413Signature(signedMessage, params)).toBe(false)

    // Accepted when the timestamp check is skipped, even with a tiny maxAge
    const isValid = await verifyNep413Signature(signedMessage, params, {
      nonceValidation: "none",
      maxAge: 1,
    })
    expect(isValid).toBe(true)
  })

  test("should still reject invalid signatures with nonceValidation: none", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce: customNonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Verify against different params: the signature check must still fail
    const differentParams: SignMessageParams = {
      message: "Different message",
      recipient: "myapp.near",
      nonce: customNonce,
    }

    const isValid = await verifyNep413Signature(
      signedMessage,
      differentParams,
      { nonceValidation: "none" },
    )
    expect(isValid).toBe(false)
  })

  test("should verify timestamp nonce with explicit nonceValidation: timestamp", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    const isValid = await verifyNep413Signature(signedMessage, params, {
      nonceValidation: "timestamp",
    })
    expect(isValid).toBe(true)
  })

  test("should reject future timestamps with default validation", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"

    // Nonce with a timestamp 1 hour in the future (clock skew or tampering)
    const futureNonce = new Uint8Array(32)
    const view = new DataView(futureNonce.buffer)
    view.setBigUint64(0, BigInt(Date.now() + 60 * 60 * 1000), false)

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce: futureNonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    const isValid = await verifyNep413Signature(signedMessage, params)
    expect(isValid).toBe(false)
  })
})

describe("NEP-413 Near Client Validation", () => {
  test("should return false when key does not belong to account", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Create a mock Near client that returns null for getAccessKey (key doesn't exist)
    const mockNear = {
      async getAccessKey(
        _accountId: string,
        _publicKey: string,
      ): Promise<null> {
        return null
      },
    } as unknown as import("../../src/core/near.js").Near

    const isValid = await verifyNep413Signature(signedMessage, params, {
      near: mockNear,
    })
    expect(isValid).toBe(false)
  })

  test("should pass validation when full access key exists for account", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Create a mock Near client that returns a full access key
    const mockNear = {
      async getAccessKey(_accountId: string, _publicKey: string) {
        return {
          nonce: 0,
          permission: "FullAccess" as const,
          block_height: 1,
          block_hash: "test",
        }
      },
    } as unknown as import("../../src/core/near.js").Near

    const isValid = await verifyNep413Signature(signedMessage, params, {
      near: mockNear,
    })
    expect(isValid).toBe(true)
  })

  test("should return false when key is a function call key (not full access)", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    const accountId = "test.near"
    const nonce = generateNonce()

    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce,
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)

    // Create a mock Near client that returns a function call key
    // (simulating a function call key that exists but isn't full access)
    const mockNear = {
      async getAccessKey(_accountId: string, _publicKey: string) {
        return {
          nonce: 0,
          permission: {
            FunctionCall: {
              receiver_id: "contract.near",
              method_names: ["some_method"],
              allowance: null,
            },
          },
          block_height: 1,
          block_hash: "test",
        }
      },
    } as unknown as import("../../src/core/near.js").Near

    const isValid = await verifyNep413Signature(signedMessage, params, {
      near: mockNear,
    })
    expect(isValid).toBe(false)
  })

  test("should not query RPC when signature verification fails", async () => {
    const keyPair = MlDsa65KeyPair.fromRandom()
    const accountId = "test.near"
    const params: SignMessageParams = {
      message: "Login to MyApp",
      recipient: "myapp.near",
      nonce: generateNonce(),
    }

    const signedMessage = keyPair.signNep413Message(accountId, params)
    let calls = 0
    const mockNear = {
      async getAccessKey() {
        calls++
        return {
          nonce: 0,
          permission: "FullAccess" as const,
          block_height: 1,
          block_hash: "test",
        }
      },
    } as unknown as import("../../src/core/near.js").Near

    const isValid = await verifyNep413Signature(
      signedMessage,
      { ...params, message: "Tampered message" },
      { near: mockNear },
    )
    expect(isValid).toBe(false)
    expect(calls).toBe(0)
  })
})

describe("NEP-413 Multi-Curve Support", () => {
  const SECP256K1_ORDER =
    0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n

  const curves = [
    {
      name: "Ed25519",
      prefix: "ed25519:",
      sigLength: 64,
      createKey: () => Ed25519KeyPair.fromRandom(),
    },
    {
      name: "Secp256k1",
      prefix: "secp256k1:",
      sigLength: 65,
      createKey: () => Secp256k1KeyPair.fromRandom(),
    },
    {
      name: "ML-DSA-65 (seed)",
      prefix: "ml-dsa-65:",
      sigLength: 3309,
      createKey: () => MlDsa65KeyPair.fromRandom(),
    },
    {
      name: "ML-DSA-65 (expanded secret key)",
      prefix: "ml-dsa-65:",
      sigLength: 3309,
      createKey: () => {
        const seed = new Uint8Array(32)
        crypto.getRandomValues(seed)
        const { secretKey } = ml_dsa65.keygen(seed)
        return new MlDsa65KeyPair(secretKey)
      },
    },
  ] as const

  for (const curve of curves) {
    describe(curve.name, () => {
      test("signs and verifies base64, prefixed base58, and unprefixed base58 signatures", async () => {
        const keyPair = curve.createKey()
        const params: SignMessageParams = {
          message: "Login to MyApp",
          recipient: "myapp.near",
          nonce: generateNonce(),
          callbackUrl: "https://myapp.near/callback",
        }

        const signed = keyPair.signNep413Message("alice.near", params)
        expect(signed.accountId).toBe("alice.near")
        expect(signed.publicKey).toBe(keyPair.publicKey.toString())
        expect(signed.publicKey.startsWith(curve.prefix)).toBe(true)

        const rawSig = base64.decode(signed.signature)
        expect(rawSig.length).toBe(curve.sigLength)

        expect(await verifyNep413Signature(signed, params)).toBe(true)

        const prefixedBase58 = `${curve.prefix}${base58.encode(rawSig)}`
        expect(
          await verifyNep413Signature(
            { ...signed, signature: prefixedBase58 },
            params,
          ),
        ).toBe(true)

        const unprefixedBase58 = base58.encode(rawSig)
        expect(
          await verifyNep413Signature(
            { ...signed, signature: unprefixedBase58 },
            params,
          ),
        ).toBe(true)
      })

      test("verifies opaque nonces with nonceValidation: none", async () => {
        const keyPair = curve.createKey()
        const opaqueNonce = new Uint8Array(32).fill(0xab)
        const params: SignMessageParams = {
          message: "Opaque nonce login",
          recipient: "intents.near",
          nonce: opaqueNonce,
        }

        const signed = keyPair.signNep413Message("alice.near", params)
        expect(await verifyNep413Signature(signed, params)).toBe(false)
        expect(
          await verifyNep413Signature(signed, params, {
            nonceValidation: "none",
          }),
        ).toBe(true)
      })

      test("rejects tampered message, nonce, recipient, callbackUrl, signature, and wrong key", async () => {
        const keyPair = curve.createKey()
        const otherKey = curve.createKey()
        const params: SignMessageParams = {
          message: "Login to MyApp",
          recipient: "myapp.near",
          nonce: generateNonce(),
          callbackUrl: "https://myapp.near/cb",
        }

        const signed = keyPair.signNep413Message("alice.near", params)

        expect(
          await verifyNep413Signature(signed, { ...params, message: "Other" }),
        ).toBe(false)
        expect(
          await verifyNep413Signature(signed, {
            ...params,
            recipient: "other.near",
          }),
        ).toBe(false)
        expect(
          await verifyNep413Signature(signed, {
            ...params,
            nonce: generateNonce(),
          }),
        ).toBe(false)
        expect(
          await verifyNep413Signature(signed, {
            ...params,
            callbackUrl: "https://evil.near/cb",
          }),
        ).toBe(false)
        expect(
          await verifyNep413Signature(signed, {
            message: params.message,
            recipient: params.recipient,
            nonce: params.nonce,
          }),
        ).toBe(false)
        expect(
          await verifyNep413Signature(
            { ...signed, publicKey: otherKey.publicKey.toString() },
            params,
          ),
        ).toBe(false)

        const tamperedBytes = base64.decode(signed.signature)
        tamperedBytes[0] = (tamperedBytes[0] ?? 0) ^ 0xff
        expect(
          await verifyNep413Signature(
            { ...signed, signature: base64.encode(tamperedBytes) },
            params,
          ),
        ).toBe(false)
      })

      test("validates FullAccess key via Near client", async () => {
        const keyPair = curve.createKey()
        const params: SignMessageParams = {
          message: "Login to MyApp",
          recipient: "myapp.near",
          nonce: generateNonce(),
        }
        const signed = keyPair.signNep413Message("alice.near", params)

        const fullAccessNear = {
          async getAccessKey(accountId: string, publicKey: string) {
            expect(accountId).toBe("alice.near")
            expect(publicKey).toBe(signed.publicKey)
            return {
              nonce: 0,
              permission: "FullAccess" as const,
              block_height: 1,
              block_hash: "test",
            }
          },
        } as unknown as import("../../src/core/near.js").Near

        const missingKeyNear = {
          async getAccessKey() {
            return null
          },
        } as unknown as import("../../src/core/near.js").Near

        const functionCallNear = {
          async getAccessKey() {
            return {
              nonce: 0,
              permission: {
                FunctionCall: {
                  receiver_id: "contract.near",
                  method_names: [],
                  allowance: null,
                },
              },
              block_height: 1,
              block_hash: "test",
            }
          },
        } as unknown as import("../../src/core/near.js").Near

        expect(
          await verifyNep413Signature(signed, params, { near: fullAccessNear }),
        ).toBe(true)
        expect(
          await verifyNep413Signature(signed, params, { near: missingKeyNear }),
        ).toBe(false)
        expect(
          await verifyNep413Signature(signed, params, {
            near: functionCallNear,
          }),
        ).toBe(false)
      })
    })
  }

  test("verifies unprefixed 88-character base58 Ed25519 signature (multiple of 4 length)", async () => {
    const keyPair = Ed25519KeyPair.fromRandom()
    let params: SignMessageParams | null = null
    let b58Sig = ""

    for (let i = 0; i < 64; i++) {
      const candidateParams: SignMessageParams = {
        message: `msg-${i}`,
        recipient: "myapp.near",
        nonce: generateNonce(),
      }
      const signed = keyPair.signNep413Message("alice.near", candidateParams)
      const encoded = base58.encode(base64.decode(signed.signature))
      if (encoded.length === 88) {
        params = candidateParams
        b58Sig = encoded
        break
      }
    }

    expect(params).not.toBeNull()
    expect(b58Sig.length).toBe(88)
    expect(
      await verifyNep413Signature(
        {
          accountId: "alice.near",
          publicKey: keyPair.publicKey.toString(),
          signature: b58Sig,
        },
        params as SignMessageParams,
      ),
    ).toBe(true)
  })

  test("rejects curve prefix mismatches and cross-curve signatures cleanly", async () => {
    const edKey = Ed25519KeyPair.fromRandom()
    const secpKey = Secp256k1KeyPair.fromRandom()
    const mlKey = MlDsa65KeyPair.fromRandom()
    const params: SignMessageParams = {
      message: "Cross-curve test",
      recipient: "intents.near",
      nonce: generateNonce(),
    }

    const edSigned = edKey.signNep413Message("alice.near", params)
    const secpSigned = secpKey.signNep413Message("alice.near", params)
    const mlSigned = mlKey.signNep413Message("alice.near", params)

    const edSigB58 = base58.encode(base64.decode(edSigned.signature))
    const secpSigB58 = base58.encode(base64.decode(secpSigned.signature))
    const mlSigB58 = base58.encode(base64.decode(mlSigned.signature))

    // Wrong curve prefix on otherwise valid signature bytes
    expect(
      await verifyNep413Signature(
        { ...mlSigned, signature: `ed25519:${mlSigB58}` },
        params,
      ),
    ).toBe(false)
    expect(
      await verifyNep413Signature(
        { ...mlSigned, signature: `secp256k1:${mlSigB58}` },
        params,
      ),
    ).toBe(false)
    expect(
      await verifyNep413Signature(
        { ...edSigned, signature: `ml-dsa-65:${edSigB58}` },
        params,
      ),
    ).toBe(false)
    expect(
      await verifyNep413Signature(
        { ...edSigned, signature: `secp256k1:${edSigB58}` },
        params,
      ),
    ).toBe(false)
    expect(
      await verifyNep413Signature(
        { ...secpSigned, signature: `ed25519:${secpSigB58}` },
        params,
      ),
    ).toBe(false)

    // Cross-curve base64 signatures (wrong byte length for the declared key)
    expect(
      await verifyNep413Signature(
        { ...edSigned, signature: mlSigned.signature },
        params,
      ),
    ).toBe(false)
    expect(
      await verifyNep413Signature(
        { ...mlSigned, signature: edSigned.signature },
        params,
      ),
    ).toBe(false)
    expect(
      await verifyNep413Signature(
        { ...edSigned, signature: secpSigned.signature },
        params,
      ),
    ).toBe(false)
    expect(
      await verifyNep413Signature(
        { ...secpSigned, signature: edSigned.signature },
        params,
      ),
    ).toBe(false)

    // Wrong curve prefixed signature paired with mismatched public key
    expect(
      await verifyNep413Signature(
        { ...edSigned, signature: `ml-dsa-65:${mlSigB58}` },
        params,
      ),
    ).toBe(false)
  })

  test("rejects malformed keys, view handles, and invalid secp256k1 signatures", async () => {
    const secpKey = Secp256k1KeyPair.fromRandom()
    const params: SignMessageParams = {
      message: "Edge cases",
      recipient: "myapp.near",
      nonce: generateNonce(),
    }
    const secpSigned = secpKey.signNep413Message("alice.near", params)
    const secpSigBytes = base64.decode(secpSigned.signature)

    // Truncated 64-byte secp256k1 signature (missing recovery byte)
    expect(
      await verifyNep413Signature(
        {
          ...secpSigned,
          signature: base64.encode(secpSigBytes.subarray(0, 64)),
        },
        params,
      ),
    ).toBe(false)

    // Out-of-range recovery ID (must be 0..=3)
    const badRecovery = secpSigBytes.slice()
    badRecovery[64] = 4
    expect(
      await verifyNep413Signature(
        { ...secpSigned, signature: base64.encode(badRecovery) },
        params,
      ),
    ).toBe(false)

    // High-S malleable secp256k1 signature
    const highS = secpSigBytes.slice()
    let s = 0n
    for (let i = 32; i < 64; i++) {
      s = (s << 8n) | BigInt(highS[i] ?? 0)
    }
    let flippedS = SECP256K1_ORDER - s
    for (let i = 63; i >= 32; i--) {
      highS[i] = Number(flippedS & 0xffn)
      flippedS >>= 8n
    }
    highS[64] = (highS[64] ?? 0) ^ 1
    expect(
      await verifyNep413Signature(
        { ...secpSigned, signature: base64.encode(highS) },
        params,
      ),
    ).toBe(false)

    // Off-curve secp256k1 public key
    expect(
      await verifyNep413Signature(
        {
          ...secpSigned,
          publicKey:
            "secp256k1:qMoRgcoXai4mBPsdbHi1wfyxF9TdbPCF4qSDQTRP3TfescSRoUdSx6nmeQoN3aiwGzwMyGXAb1gUjBTv5AY8DXj",
        },
        params,
      ),
    ).toBe(false)

    // ml-dsa-65-hash: view handle cannot verify signatures
    const handle = `ml-dsa-65-hash:${base58.encode(new Uint8Array(32).fill(5))}`
    expect(
      await verifyNep413Signature(
        {
          accountId: "alice.near",
          publicKey: handle,
          signature: base64.encode(new Uint8Array(3309)),
        },
        params,
      ),
    ).toBe(false)

    // Empty key payloads and empty/malformed signatures
    expect(
      await verifyNep413Signature(
        {
          accountId: "alice.near",
          publicKey: "ed25519:",
          signature: base64.encode(new Uint8Array(64)),
        },
        params,
      ),
    ).toBe(false)
    expect(
      await verifyNep413Signature(
        {
          accountId: "alice.near",
          publicKey: "secp256k1:",
          signature: secpSigned.signature,
        },
        params,
      ),
    ).toBe(false)
    expect(
      await verifyNep413Signature({ ...secpSigned, signature: "" }, params),
    ).toBe(false)
    expect(
      await verifyNep413Signature(
        { ...secpSigned, signature: "secp256k1:" },
        params,
      ),
    ).toBe(false)
    expect(
      await verifyNep413Signature(
        { ...secpSigned, signature: "rsa:1234" },
        params,
      ),
    ).toBe(false)
    expect(
      await verifyNep413Signature(
        { ...secpSigned, signature: "1".repeat(5000) },
        params,
      ),
    ).toBe(false)
  })

  test("verifies cross-SDK NEP-413 signatures generated by near-kit-rs (Ed25519, Secp256k1, ML-DSA-65)", async () => {
    const params: SignMessageParams = {
      message: "Login to example.app",
      recipient: "example.app",
      nonce: new Uint8Array(32).fill(1),
    }

    const vectors = [
      {
        accountId: "0ur4hp47xzeqz730v3a6mnkwrccrq5j8012ekb7635js7fct47kpd0",
        publicKey: "ed25519:GmaDrppBC7P5ARKV8g3djiwP89vz1jLK23V2GBjuAEGB",
        prefix: "ed25519:",
        signatureBase64:
          "235zC0aqoRDg46Q6Xsi9vNeP2EVMd9+ImycsjS5I8TSk8CO3MZkTIIdEEv3YZMsB9dqkQg8cNg0KSU2iFlVZAg==",
      },
      {
        accountId: "0uajd34rqkw2efcn9ed3vtastszehgsmaregkj31gptr5s81c0zzhg",
        publicKey:
          "secp256k1:2YdcgqLXbdEdVzEYz6FicZAf6AU518yPsEFNmURxr8JCsoRMHZVqA2T7QNip7xt3PZp5StJUHyWSRB8pneo2fBNf",
        prefix: "secp256k1:",
        signatureBase64:
          "hxOD7Qh7D1flWmBkHhiHRhjGIwq/ly+wnGHp6EQ10WVYp5oWWhCraWwwk+9DdgO9HjwIvLkoF4ASFWpHHqDx9gA=",
      },
      {
        accountId: "0un44g3fnxasczqwezj0papzaw4a5sze891yvggp8shm4acx1f03r0",
        publicKey: new MlDsa65KeyPair(
          new Uint8Array(32).fill(3),
        ).publicKey.toString(),
        prefix: "ml-dsa-65:",
        signatureBase64:
          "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",
      },
    ]

    for (const v of vectors) {
      const rawSig = base64.decode(v.signatureBase64)
      for (const sig of [
        v.signatureBase64,
        `${v.prefix}${base58.encode(rawSig)}`,
        base58.encode(rawSig),
      ]) {
        expect(
          await verifyNep413Signature(
            { accountId: v.accountId, publicKey: v.publicKey, signature: sig },
            params,
            { nonceValidation: "none" },
          ),
        ).toBe(true)
      }
    }
  })
})
