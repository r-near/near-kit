/**
 * Unit tests for NEP-655 universal accounts (`0u`) and UniversalStateInit.
 *
 * Cross-checks Borsh wire encoding, PublicKeyHandle tags, canonical ordering,
 * Crockford Base32 derivation, and Action::UniversalStateInit (discriminant 15)
 * against nearcore 2.14/2.15, near-global-contracts 0.3.6, and near-kit-rs 0.35.0.
 */

import { base58, base64, hex } from "@scure/base"
import { describe, expect, test, vi } from "vitest"
import {
  DelegateAction,
  DelegateActionV2,
  universalStateInit,
} from "../../src/core/actions.js"
import { encodeViewStateInit, RpcClient } from "../../src/core/rpc/rpc.js"
import {
  ActionSchema as RpcActionSchema,
  TransactionSchema as RpcTransactionSchema,
} from "../../src/core/rpc/rpc-schemas.js"
import {
  ActionSchema,
  SignedTransactionSchema,
  serializeDelegateAction,
  serializeDelegateActionV2,
  serializeTransaction,
  serializeTransactionV1,
  UniversalStateInitSchema,
} from "../../src/core/schema.js"
import { TransactionBuilder } from "../../src/core/transaction.js"
import { KeyType } from "../../src/core/types.js"
import {
  AccessKeyDoesNotExistError,
  InvalidAccountIdError,
  InvalidKeyError,
  InvalidNonceError,
  NearError,
  UninitializedAccountError,
} from "../../src/errors/index.js"
import { InMemoryKeyStore } from "../../src/keys/index.js"
import { UniversalAccountIdSchema } from "../../src/schemas/index.js"
import {
  Ed25519KeyPair,
  MlDsa65KeyPair,
  parseMlDsa65Handle,
  parsePublicKey,
  Secp256k1KeyPair,
} from "../../src/utils/key.js"
import {
  createUniversalStateInit,
  decodeUniversalStateInit,
  deriveUniversalAccountId,
  isUniversalAccountId,
  serializeUniversalStateInit,
  toPublicKeyHandle,
  verifyUniversalAccountId,
} from "../../src/utils/universal-state-init.js"

const encoder = new TextEncoder()

// Deterministic test keys matching near-kit-rs / near-global-contracts reference vectors.
const ED25519_PK_1 = "ed25519:GmaDrppBC7P5ARKV8g3djiwP89vz1jLK23V2GBjuAEGB"
const ED25519_PK_2 = "ed25519:J2xccRtuG43drESLYznHhLhQkLTdfepcKYbiQ9BsJVaf"
const SECP256K1_PK =
  "secp256k1:2YdcgqLXbdEdVzEYz6FicZAf6AU518yPsEFNmURxr8JCsoRMHZVqA2T7QNip7xt3PZp5StJUHyWSRB8pneo2fBNf"
const ML_DSA_SEED = new Uint8Array(32).fill(3)
const ML_DSA_KEYPAIR = new MlDsa65KeyPair(ML_DSA_SEED)
const ML_DSA_HANDLE =
  "ml-dsa-65-hash:6n71rb79cVYLRLZP1EPw6XrU9zTXknEJgurpH54pNhba"
const CODE_HASH_0X22 = new Uint8Array(32).fill(0x22)
const CODE_HASH_0X22_B58 = "3JF3sEqM796hk5WFqA6EtmEwJQ9quALszsfJyvXNQKy3"

describe("toPublicKeyHandle", () => {
  test("hashes 1952 zero-byte ML-DSA-65 public key to canonical handle", () => {
    const zeroPk = {
      keyType: KeyType.ML_DSA_65 as const,
      data: new Uint8Array(1952),
      toString: () => `ml-dsa-65:${base58.encode(new Uint8Array(1952))}`,
    }

    const handle = toPublicKeyHandle(zeroPk)
    expect(handle.toString()).toBe(
      "ml-dsa-65-hash:GsDTSpXDhiutJazktZEpKNQZit7U91LskL2Fq541u8PJ",
    )
    expect(toPublicKeyHandle(zeroPk.toString()).toString()).toBe(
      handle.toString(),
    )
  })

  test("hashes seed-3 ML-DSA-65 public key identically to near-kit-rs", () => {
    const fromObj = toPublicKeyHandle(ML_DSA_KEYPAIR.publicKey)
    const fromStr = toPublicKeyHandle(ML_DSA_KEYPAIR.publicKey.toString())
    const fromHandleStr = toPublicKeyHandle(ML_DSA_HANDLE)
    const fromHandleObj = toPublicKeyHandle(parseMlDsa65Handle(ML_DSA_HANDLE))

    expect(fromObj.toString()).toBe(ML_DSA_HANDLE)
    expect(fromStr.toString()).toBe(ML_DSA_HANDLE)
    expect(fromHandleStr.toString()).toBe(ML_DSA_HANDLE)
    expect(fromHandleObj.toString()).toBe(ML_DSA_HANDLE)
  })

  test("preserves Ed25519 and Secp256k1 keys as handles", () => {
    const ed = toPublicKeyHandle(ED25519_PK_1)
    expect(ed.keyType).toBe(KeyType.ED25519)
    expect(ed.toString()).toBe(ED25519_PK_1)

    const secp = toPublicKeyHandle(SECP256K1_PK)
    expect(secp.keyType).toBe(KeyType.SECP256K1)
    expect(secp.toString()).toBe(SECP256K1_PK)

    expect(toPublicKeyHandle(parsePublicKey(ED25519_PK_1)).toString()).toBe(
      ED25519_PK_1,
    )
    expect(toPublicKeyHandle(parsePublicKey(SECP256K1_PK)).toString()).toBe(
      SECP256K1_PK,
    )
  })

  test("rejects invalid prefixes, base58, and byte lengths", () => {
    expect(() => toPublicKeyHandle("unknown:1111")).toThrow(InvalidKeyError)
    expect(() => toPublicKeyHandle("ed25519:!!!")).toThrow(InvalidKeyError)
    expect(() => toPublicKeyHandle("ed25519:1111")).toThrow(InvalidKeyError)
    expect(() => toPublicKeyHandle("secp256k1:1111")).toThrow(InvalidKeyError)
    expect(() => toPublicKeyHandle("ml-dsa-65:1111")).toThrow(InvalidKeyError)
    expect(() => toPublicKeyHandle("ml-dsa-65-hash:1111")).toThrow(
      InvalidKeyError,
    )
    expect(() =>
      toPublicKeyHandle({
        keyType: KeyType.ED25519,
        data: new Uint8Array(31),
        toString: () => "ed25519:short",
      }),
    ).toThrow(InvalidKeyError)
    expect(() =>
      toPublicKeyHandle({
        keyType: KeyType.SECP256K1,
        data: new Uint8Array(63),
        toString: () => "secp256k1:short",
      }),
    ).toThrow(InvalidKeyError)
    expect(() =>
      toPublicKeyHandle({
        keyType: KeyType.ML_DSA_65,
        data: new Uint8Array(32),
        toString: () => "ml-dsa-65:short",
      }),
    ).toThrow(InvalidKeyError)
    expect(() =>
      toPublicKeyHandle({
        keyType: KeyType.ML_DSA_65,
        hash: new Uint8Array(31),
        toString: () => "ml-dsa-65-hash:short",
      }),
    ).toThrow(InvalidKeyError)
  })
})

describe("near-global-contracts 0.3.6 / NEP-655 canonicality vectors", () => {
  const VALID: Array<[string, string, string]> = [
    [
      "empty",
      "00000000000000000000",
      "0u1kajgpx8a97y8ap8y03pvt8kbm2p2cn9k5h17bgw1wa21j88865g",
    ],
    [
      "code by account id",
      "00010109000000636f64652e6e6561720000000000000000",
      "0uartat3agnh029e3nqsqzxtz5pd3130stv6a2eafszq4vgg56kaag",
    ],
    [
      "code by hash",
      "00010022222222222222222222222222222222222222222222222222222222222222220000000000000000",
      "0uk6fe1b5tnfxn87yhtc36czcehzd4ngf25crhj17871kax56nhxx0",
    ],
    [
      "lexicographic storage keys and opaque values",
      "0000040000000000000002000000ff00020000006161170000006e6f742061206e657374656420737461746520696e697401000000620000000001000000ff010000000000000000",
      "0uf40jrgvp9rttcztes53rc41yrsagjqy8e10ep87vat8k577c5kn0",
    ],
    [
      "all handle tags and bytes",
      "0000000000000400000000000000000000000000000000000000000000000000000000000000000000000000ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff0100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000030000000000000000000000000000000000000000000000000000000000000000",
      "0uje8f9e2zg9xn68xbrema9bn86d8e3b670rk9znyqk1km8gxwpczg",
    ],
    [
      "key-only known answer",
      "00000000000001000000031111111111111111111111111111111111111111111111111111111111111111",
      "0ux8te7g99f9kqzdtp9h4qnwt9aczpgayymmtbdc50w199rcw3at1g",
    ],
  ]

  const NON_CANONICAL: Array<[string, string]> = [
    [
      "unsorted storage keys",
      "0000020000000100000062000000000200000061610000000000000000",
    ],
    [
      "duplicate storage key equal values",
      "000002000000010000006101000000310100000061010000003100000000",
    ],
    [
      "duplicate storage key different values",
      "000002000000010000006101000000310100000061010000003200000000",
    ],
    [
      "unsorted same-tag handles",
      "0000000000000200000000ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff000000000000000000000000000000000000000000000000000000000000000000",
    ],
    [
      "unsorted mixed-tag handles",
      "000000000000020000000300000000000000000000000000000000000000000000000000000000000000000100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000",
    ],
    [
      "duplicate handles",
      "00000000000002000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000",
    ],
  ]

  const MALFORMED: Array<[string, string]> = [
    ["empty input", ""],
    ["truncated state", "00"],
    ["unknown version", "01000000000000000000"],
    ["trailing bytes", "0000000000000000000000"],
    ["invalid option tag", "00020000000000000000"],
    ["invalid code tag", "0001020000000000000000"],
    ["invalid account id", "00010101000000210000000000000000"],
    [
      "UTF-8 BOM-prefixed code account id",
      "0001010c000000efbbbf636f64652e6e6561720000000000000000",
    ],
    ["truncated account id", "00010109000000636f6465"],
    [
      "invalid full ML-DSA key tag",
      "00000000000001000000020000000000000000000000000000000000000000000000000000000000000000",
    ],
    [
      "truncated handle",
      "000000000000010000000300000000000000000000000000000000000000000000000000000000000000",
    ],
    ["truncated data length", "0000010000"],
    ["oversized declared data count", "0000ffffffff"],
    ["oversized declared key length", "000001000000ffffffff"],
  ]

  test.each(
    VALID,
  )("decodes, re-encodes, and derives '%s'", (_name, rawHex, expectedId) => {
    const raw = hex.decode(rawHex)
    const decoded = decodeUniversalStateInit(raw)
    expect(hex.encode(serializeUniversalStateInit(decoded))).toBe(rawHex)
    expect(deriveUniversalAccountId(raw)).toBe(expectedId)
    expect(deriveUniversalAccountId(decoded)).toBe(expectedId)
    expect(verifyUniversalAccountId(expectedId, raw)).toBe(true)
    expect(verifyUniversalAccountId(expectedId, decoded)).toBe(true)
    expect(isUniversalAccountId(expectedId)).toBe(true)
  })

  test.each(
    NON_CANONICAL,
  )("strict decode rejects non-canonical '%s', lenient accepts", (_name, rawHex) => {
    const raw = hex.decode(rawHex)
    expect(() => decodeUniversalStateInit(raw)).toThrow(/Non-canonical/)
    const lenient = decodeUniversalStateInit(raw, { strict: false })
    const reencoded = serializeUniversalStateInit(lenient)
    expect(hex.encode(reencoded)).not.toBe(rawHex)
    const roundTripped = decodeUniversalStateInit(reencoded)
    expect(roundTripped.code).toEqual(lenient.code)
    expect(roundTripped.data).toEqual(lenient.data)
    expect(roundTripped.accessKeys.map((k) => k.toString())).toEqual(
      lenient.accessKeys.map((k) => k.toString()),
    )
  })

  test.each(
    MALFORMED,
  )("both strict and lenient decode reject malformed '%s'", (_name, rawHex) => {
    const raw = hex.decode(rawHex)
    expect(() => decodeUniversalStateInit(raw)).toThrow(/Malformed/)
    expect(() => decodeUniversalStateInit(raw, { strict: false })).toThrow(
      /Malformed/,
    )
  })

  test("lenient decode overwrites duplicate storage keys with later value (BTreeMap semantics)", () => {
    const raw = hex.decode(
      "000002000000010000006101000000310100000061010000003200000000",
    )
    const decoded = decodeUniversalStateInit(raw, { strict: false })
    expect(decoded.data.size).toBe(1)
    const entry = [...decoded.data.entries()][0]
    expect(entry).toBeDefined()
    if (entry) {
      expect(new TextDecoder().decode(entry[0])).toBe("a")
      expect(new TextDecoder().decode(entry[1])).toBe("2")
    }
  })

  test("lenient decode sorts and collapses multiple unsorted and repeated storage keys", () => {
    const encodeU32 = (n: number) => {
      const buf = new Uint8Array(4)
      new DataView(buf.buffer).setUint32(0, n, true)
      return buf
    }
    const entries: Array<[string, string]> = [
      ["z", "1"],
      ["a", "1"],
      ["m", "1"],
      ["a", "2"],
      ["z", "2"],
      ["a", "3"],
    ]
    const chunks: Uint8Array[] = [
      new Uint8Array([0x00, 0x00]),
      encodeU32(entries.length),
    ]
    for (const [k, v] of entries) {
      const kb = encoder.encode(k)
      const vb = encoder.encode(v)
      chunks.push(encodeU32(kb.length), kb, encodeU32(vb.length), vb)
    }
    chunks.push(encodeU32(0))
    const total = chunks.reduce((sum, c) => sum + c.length, 0)
    const raw = new Uint8Array(total)
    let offset = 0
    for (const c of chunks) {
      raw.set(c, offset)
      offset += c.length
    }

    expect(() => decodeUniversalStateInit(raw)).toThrow(/Non-canonical/)
    const decoded = decodeUniversalStateInit(raw, { strict: false })
    const textDecoder = new TextDecoder()
    expect(
      [...decoded.data.entries()].map(([k, v]) => [
        textDecoder.decode(k),
        textDecoder.decode(v),
      ]),
    ).toEqual([
      ["a", "3"],
      ["m", "1"],
      ["z", "2"],
    ])
  })
})

describe("cross-SDK parity with near-kit-rs 0.35.0", () => {
  test("key-only Ed25519 universal account", () => {
    const expectedId = "0ur4hp47xzeqz730v3a6mnkwrccrq5j8012ekb7635js7fct47kpd0"
    const expectedRawHex =
      "0000000000000100000000ea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c"
    const expectedActionHex =
      "0f2b0000000000000000000100000000ea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c0000a0dec5adc9353600000000000000"

    expect(deriveUniversalAccountId(ED25519_PK_1)).toBe(expectedId)
    expect(deriveUniversalAccountId(parsePublicKey(ED25519_PK_1))).toBe(
      expectedId,
    )
    expect(deriveUniversalAccountId({ accessKeys: [ED25519_PK_1] })).toBe(
      expectedId,
    )
    expect(
      hex.encode(serializeUniversalStateInit({ accessKeys: [ED25519_PK_1] })),
    ).toBe(expectedRawHex)

    const action = universalStateInit({
      accessKeys: [ED25519_PK_1],
      deposit: 1000000000000000000000n,
    })
    expect(hex.encode(ActionSchema.serialize(action))).toBe(expectedActionHex)
  })

  test("key-only Secp256k1 universal account", () => {
    const expectedId = "0uajd34rqkw2efcn9ed3vtastszehgsmaregkj31gptr5s81c0zzhg"
    const expectedRawHex =
      "00000000000001000000014d4b6cd1361032ca9bd2aeb9d900aa4d45d9ead80ac9423374c451a7254d07662a3eada2d0fe208b6d257ceb0f064284662e857f57b66b54c198bd310ded36d0"
    const expectedActionHex =
      "0f4b00000000000000000001000000014d4b6cd1361032ca9bd2aeb9d900aa4d45d9ead80ac9423374c451a7254d07662a3eada2d0fe208b6d257ceb0f064284662e857f57b66b54c198bd310ded36d00000a0dec5adc9353600000000000000"

    expect(deriveUniversalAccountId(SECP256K1_PK)).toBe(expectedId)
    expect(deriveUniversalAccountId(parsePublicKey(SECP256K1_PK))).toBe(
      expectedId,
    )
    expect(
      hex.encode(serializeUniversalStateInit({ accessKeys: [SECP256K1_PK] })),
    ).toBe(expectedRawHex)

    const action = universalStateInit({
      accessKeys: [SECP256K1_PK],
      deposit: 1000000000000000000000n,
    })
    expect(hex.encode(ActionSchema.serialize(action))).toBe(expectedActionHex)
  })

  test("key-only ML-DSA-65 universal account from full key or handle", () => {
    const expectedId = "0un44g3fnxasczqwezj0papzaw4a5sze891yvggp8shm4acx1f03r0"
    const expectedRawHex =
      "000000000000010000000355d85f36c126a2e049ce57f6570c4c7e08a0f0477a0c99ae13e73a859044838d"
    const expectedActionHex =
      "0f2b000000000000000000010000000355d85f36c126a2e049ce57f6570c4c7e08a0f0477a0c99ae13e73a859044838d00000000000000000000000000000000"

    expect(deriveUniversalAccountId(ML_DSA_KEYPAIR.publicKey)).toBe(expectedId)
    expect(deriveUniversalAccountId(ML_DSA_KEYPAIR.publicKey.toString())).toBe(
      expectedId,
    )
    expect(deriveUniversalAccountId(ML_DSA_HANDLE)).toBe(expectedId)
    expect(deriveUniversalAccountId(parseMlDsa65Handle(ML_DSA_HANDLE))).toBe(
      expectedId,
    )
    // Passing both the full ML-DSA-65 key and its handle deduplicates to one handle.
    expect(
      hex.encode(
        serializeUniversalStateInit({
          accessKeys: [ML_DSA_KEYPAIR.publicKey, ML_DSA_HANDLE],
        }),
      ),
    ).toBe(expectedRawHex)

    const action = universalStateInit({
      accessKeys: [ML_DSA_KEYPAIR.publicKey],
      deposit: 0n,
    })
    expect(hex.encode(ActionSchema.serialize(action))).toBe(expectedActionHex)
  })

  test("codeHash + out-of-order data + out-of-order multi-curve access keys", () => {
    const expectedId = "0ur7hf95bgzmmn80692zp4rjverxt2q46j0jrt00mscg1t7n1rfms0"
    const expectedRawHex =
      "0001002222222222222222222222222222222222222222222222222222222222222222040000000100000000010000000105000000616c70686101000000310400000062657461010000003201000000ff02000000feed0400000000ea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c00fd1724385aa0c75b64fb78cd602fa1d991fdebf76b13c58ed702eac835e9f618014d4b6cd1361032ca9bd2aeb9d900aa4d45d9ead80ac9423374c451a7254d07662a3eada2d0fe208b6d257ceb0f064284662e857f57b66b54c198bd310ded36d00355d85f36c126a2e049ce57f6570c4c7e08a0f0477a0c99ae13e73a859044838d"
    const expectedActionHex =
      "0fff0000000001002222222222222222222222222222222222222222222222222222222222222222040000000100000000010000000105000000616c70686101000000310400000062657461010000003201000000ff02000000feed0400000000ea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c00fd1724385aa0c75b64fb78cd602fa1d991fdebf76b13c58ed702eac835e9f618014d4b6cd1361032ca9bd2aeb9d900aa4d45d9ead80ac9423374c451a7254d07662a3eada2d0fe208b6d257ceb0f064284662e857f57b66b54c198bd310ded36d00355d85f36c126a2e049ce57f6570c4c7e08a0f0477a0c99ae13e73a859044838d000080d07666e70de169000000000000"

    // Intentionally insert data and keys out of canonical order (with duplicates).
    const data = new Map<Uint8Array, Uint8Array>([
      [new Uint8Array([0xff]), new Uint8Array([0xfe, 0xed])],
      [encoder.encode("beta"), encoder.encode("2")],
      [new Uint8Array([0x00]), new Uint8Array([0x01])],
      [encoder.encode("alpha"), encoder.encode("1")],
    ])
    const accessKeys = [
      ML_DSA_KEYPAIR.publicKey,
      SECP256K1_PK,
      ED25519_PK_2,
      ML_DSA_HANDLE,
      ED25519_PK_1,
      ED25519_PK_2,
    ]

    const raw = serializeUniversalStateInit({
      code: { codeHash: CODE_HASH_0X22_B58 },
      data,
      accessKeys,
    })
    expect(hex.encode(raw)).toBe(expectedRawHex)
    expect(deriveUniversalAccountId(raw)).toBe(expectedId)
    expect(
      deriveUniversalAccountId({
        code: { codeHash: CODE_HASH_0X22 },
        data,
        accessKeys,
      }),
    ).toBe(expectedId)

    const action = universalStateInit({
      code: { codeHash: CODE_HASH_0X22 },
      data,
      accessKeys,
      deposit: 500000000000000000000000n,
    })
    expect(hex.encode(ActionSchema.serialize(action))).toBe(expectedActionHex)
  })

  test("code by accountId + data + ML-DSA-65 handle", () => {
    const expectedId = "0umksqb868pcpwk7wyx5bs8s39r5n1dfvndv1vh2p27h7z0mwxfvg0"
    const expectedRawHex =
      "0001010d000000636f6e74726163742e6e65617202000000020000000001020000000203050000006f776e65720a000000616c6963652e6e656172010000000355d85f36c126a2e049ce57f6570c4c7e08a0f0477a0c99ae13e73a859044838d"
    const expectedActionHex =
      "0f600000000001010d000000636f6e74726163742e6e65617202000000020000000001020000000203050000006f776e65720a000000616c6963652e6e656172010000000355d85f36c126a2e049ce57f6570c4c7e08a0f0477a0c99ae13e73a859044838d15cd5b07000000000000000000000000"

    const options = {
      code: { accountId: "contract.near" },
      data: [
        [encoder.encode("owner"), encoder.encode("alice.near")],
        [new Uint8Array([0x00, 0x01]), new Uint8Array([0x02, 0x03])],
      ] as Array<[Uint8Array, Uint8Array]>,
      accessKeys: [ML_DSA_KEYPAIR.publicKey],
    }

    expect(hex.encode(serializeUniversalStateInit(options))).toBe(
      expectedRawHex,
    )
    expect(deriveUniversalAccountId(options)).toBe(expectedId)

    const action = universalStateInit({ ...options, deposit: 123456789n })
    expect(hex.encode(ActionSchema.serialize(action))).toBe(expectedActionHex)
  })

  test("empty UniversalStateInit::V1", () => {
    const expectedId = "0u1kajgpx8a97y8ap8y03pvt8kbm2p2cn9k5h17bgw1wa21j88865g"
    const expectedActionHex =
      "0f0a0000000000000000000000000000000000000000000000000000000000"

    expect(deriveUniversalAccountId({})).toBe(expectedId)
    expect(hex.encode(serializeUniversalStateInit({}))).toBe(
      "00000000000000000000",
    )
    expect(hex.encode(ActionSchema.serialize(universalStateInit()))).toBe(
      expectedActionHex,
    )
  })

  test("non-canonical raw bytes retain their own derived ID when forwarded verbatim", () => {
    const unsortedData = hex.decode(
      "00000200000001000000620000000001000000610000000000000000",
    )
    expect(deriveUniversalAccountId(unsortedData)).toBe(
      "0u5v0d8z8y0fpzhtczvbw31a8tpxsxap2f9xkzygek2ht3t7pt34ag",
    )
    const canonical = decodeUniversalStateInit(unsortedData, { strict: false })
    expect(deriveUniversalAccountId(canonical)).toBe(
      "0uxxf505cvpqd83cqj71wpya6mbmfh0tmjbqnjk6kwcze985r6f0tg",
    )

    // Action preserves raw bytes verbatim without re-encoding.
    const action = universalStateInit({ stateInit: unsortedData, deposit: 0n })
    expect(action.universalStateInit.stateInit).toBe(unsortedData)
  })

  test("rejects duplicate storage keys and invalid code account IDs", () => {
    const dupData = new Map<Uint8Array, Uint8Array>([
      [encoder.encode("key"), encoder.encode("1")],
      [encoder.encode("key"), encoder.encode("2")],
    ])
    expect(() => createUniversalStateInit({ data: dupData })).toThrow(
      /compare equal/,
    )
    expect(() =>
      createUniversalStateInit({ code: { accountId: "INVALID!" } }),
    ).toThrow(InvalidAccountIdError)
  })
})

describe("isUniversalAccountId and UniversalAccountIdSchema", () => {
  test("accepts valid 0u universal account IDs", () => {
    const valid = [
      "0u0000000000000000000000000000000000000000000000000000",
      "0uzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzg",
      "0u000g40r40m30e209185gr38e1w8124gk2gahc5rr34d1p70x3rfg",
      "0u003gw58w4cn32e1z8s6n8pv2d5r7ezm5hj9sn8d8nyvbvh6btbcg",
      "0ur4hp47xzeqz730v3a6mnkwrccrq5j8012ekb7635js7fct47kpd0",
    ]
    for (const id of valid) {
      expect(isUniversalAccountId(id)).toBe(true)
      expect(UniversalAccountIdSchema.parse(id)).toBe(id)
    }
  })

  test("rejects non-universal and malformed account IDs", () => {
    const valid = "0ur4hp47xzeqz730v3a6mnkwrccrq5j8012ekb7635js7fct47kpd0"
    const invalid = [
      "alice.near",
      "0s1234567890abcdef1234567890abcdef12345678",
      "0x1234567890abcdef1234567890abcdef12345678",
      "0".repeat(64),
      valid.slice(0, -1), // 53 chars
      `${valid}0`, // 55 chars
      `0s${valid.slice(2)}`, // wrong prefix
      `${valid}.near`, // named subaccount
      valid.toUpperCase(), // uppercase
      `${valid.slice(0, 10)}i${valid.slice(11)}`, // forbidden Crockford glyph 'i'
      `${valid.slice(0, 10)}l${valid.slice(11)}`, // forbidden Crockford glyph 'l'
      `${valid.slice(0, 10)}o${valid.slice(11)}`, // forbidden Crockford glyph 'o'
      `${valid.slice(0, 10)}u${valid.slice(11)}`, // forbidden Crockford glyph 'u'
      `${valid.slice(0, -1)}1`, // non-zero padding bits in final symbol
      `${valid.slice(0, -1)}z`, // non-zero padding bits in final symbol
    ]
    for (const id of invalid) {
      expect(isUniversalAccountId(id)).toBe(false)
      expect(() => UniversalAccountIdSchema.parse(id)).toThrow()
    }
  })
})

describe("Borsh ActionSchema, DelegateAction, and Transaction serialization", () => {
  test("serializes UniversalStateInit at discriminant 15 across Transaction, V1, Delegate, and DelegateV2", () => {
    const action = universalStateInit({
      accessKeys: [ML_DSA_HANDLE],
      deposit: 1000n,
    })
    const actionBytes = ActionSchema.serialize(action)
    expect(actionBytes[0]).toBe(15)

    // Round-trip via UniversalStateInitSchema
    const decoded = UniversalStateInitSchema.deserialize(actionBytes.slice(1))
    expect(decoded.deposit).toBe(1000n)
    expect(decoded.stateInit).toEqual(action.universalStateInit.stateInit)

    const key = Ed25519KeyPair.fromRandom()
    const accountId = deriveUniversalAccountId(ML_DSA_HANDLE)

    const txBytes = serializeTransaction({
      signerId: "sponsor.near",
      publicKey: key.publicKey,
      nonce: 1n,
      receiverId: accountId,
      blockHash: new Uint8Array(32).fill(1),
      actions: [action],
    })
    expect(hex.encode(txBytes)).toContain(hex.encode(actionBytes))

    const txV1Bytes = serializeTransactionV1({
      signerId: "sponsor.near",
      publicKey: key.publicKey,
      nonce: { nonce: { nonce: 1n } },
      receiverId: accountId,
      blockHash: new Uint8Array(32).fill(1),
      actions: [action],
      nonceMode: { strict: {} },
    })
    expect(hex.encode(txV1Bytes)).toContain(hex.encode(actionBytes))

    const delegate = new DelegateAction(
      "sponsor.near",
      accountId,
      [action],
      1n,
      1000n,
      key.publicKey,
    )
    expect(hex.encode(serializeDelegateAction(delegate))).toContain(
      hex.encode(actionBytes),
    )

    const delegateV2 = new DelegateActionV2(
      "sponsor.near",
      accountId,
      [action],
      { nonce: { nonce: 1n } },
      1000n,
      key.publicKey,
    )
    expect(
      hex.encode(serializeDelegateActionV2(delegateV2.toBorsh())),
    ).toContain(hex.encode(actionBytes))
  })
})

describe("TransactionBuilder.universalStateInit", () => {
  const createBuilder = (signerId = "sponsor.near") => {
    const rpc = new RpcClient("https://rpc.testnet.fastnear.com")
    const keyStore = new InMemoryKeyStore()
    return new TransactionBuilder(signerId, rpc, keyStore)
  }

  test("auto-derives receiverId and builds action with structured options", () => {
    const expectedId = deriveUniversalAccountId(ML_DSA_KEYPAIR.publicKey)
    const builder = createBuilder()
      .universalStateInit({
        accessKeys: [ML_DSA_KEYPAIR.publicKey],
        deposit: "0.1 NEAR",
      })
      .transfer(expectedId, "2 NEAR")

    // @ts-expect-error - inspecting private builder fields in unit test
    expect(builder.receiverId).toBe(expectedId)
    // @ts-expect-error - inspecting private builder fields in unit test
    expect(builder.actions).toHaveLength(2)
    // @ts-expect-error - inspecting private builder fields in unit test
    expect(builder.actions[0].universalStateInit.deposit).toBe(
      100000000000000000000000n,
    )
  })

  test("accepts raw Uint8Array verbatim and defaults deposit to 0n", () => {
    const raw = serializeUniversalStateInit({ accessKeys: [ED25519_PK_1] })
    const builder = createBuilder().universalStateInit({ stateInit: raw })

    // @ts-expect-error - inspecting private builder fields in unit test
    expect(builder.receiverId).toBe(deriveUniversalAccountId(raw))
    // @ts-expect-error - inspecting private builder fields in unit test
    expect(builder.actions[0].universalStateInit.stateInit).toBe(raw)
    // @ts-expect-error - inspecting private builder fields in unit test
    expect(builder.actions[0].universalStateInit.deposit).toBe(0n)
  })

  test("allows chaining after transfer to the same derived receiverId", () => {
    const accountId = deriveUniversalAccountId(ML_DSA_KEYPAIR.publicKey)
    const builder = createBuilder()
      .transfer(accountId, "1 NEAR")
      .universalStateInit({ accessKeys: [ML_DSA_KEYPAIR.publicKey] })

    // @ts-expect-error - inspecting private builder fields in unit test
    expect(builder.receiverId).toBe(accountId)
    // @ts-expect-error - inspecting private builder fields in unit test
    expect(builder.actions).toHaveLength(2)
  })

  test("rejects when receiverId is already set to a different account", () => {
    expect(() =>
      createBuilder()
        .transfer("other.near", "1 NEAR")
        .universalStateInit({ accessKeys: [ED25519_PK_1] }),
    ).toThrow(NearError)
  })

  test("resolves bootstrap_nonce + 1 on self-signed bootstrap without poisoning NonceManager", async () => {
    const accountId = deriveUniversalAccountId(ML_DSA_KEYPAIR.publicKey)
    const blockHash = base58.encode(new Uint8Array(32).fill(9))
    const bootstrapNonce = 42_000_000

    for (const accessKeyError of [
      new UninitializedAccountError(accountId),
      new AccessKeyDoesNotExistError(
        accountId,
        ML_DSA_KEYPAIR.publicKey.toString(),
      ),
    ]) {
      const rpc = new RpcClient("http://127.0.0.1:0")
      vi.spyOn(rpc, "getAccessKey").mockRejectedValue(accessKeyError)
      vi.spyOn(rpc, "getAccount").mockResolvedValue({
        amount: "1000000000000000000000000",
        locked: "0",
        code_hash: "11111111111111111111111111111111",
        storage_usage: 0,
        storage_paid_at: 0,
        state: "uninitialized",
        bootstrap_nonce: bootstrapNonce,
        block_height: 43,
        block_hash: blockHash,
      })

      const keyStore = new InMemoryKeyStore({
        [accountId]: ML_DSA_KEYPAIR.secretKey,
      })

      // First build (e.g., signed and dropped before broadcast).
      const tx1 = await new TransactionBuilder(accountId, rpc, keyStore)
        .universalStateInit({ accessKeys: [ML_DSA_KEYPAIR.publicKey] })
        .build()
      expect(tx1.nonce).toBe(BigInt(bootstrapNonce) + 1n)
      expect(tx1.receiverId).toBe(accountId)

      // Second build must still get bootstrap_nonce + 1 (not + 2 from cache).
      const tx2 = await new TransactionBuilder(accountId, rpc, keyStore)
        .universalStateInit({ accessKeys: [ML_DSA_KEYPAIR.publicKey] })
        .build()
      expect(tx2.nonce).toBe(BigInt(bootstrapNonce) + 1n)
    }
  })

  test("does not fall back to bootstrap_nonce when signing key is not in stateInit", async () => {
    const otherKey = Secp256k1KeyPair.fromRandom()
    const accountId = deriveUniversalAccountId(ML_DSA_KEYPAIR.publicKey)
    const rpc = new RpcClient("http://127.0.0.1:0")
    vi.spyOn(rpc, "getAccessKey").mockRejectedValue(
      new UninitializedAccountError(accountId),
    )
    const getAccountSpy = vi.spyOn(rpc, "getAccount")

    const keyStore = new InMemoryKeyStore({
      [accountId]: otherKey.secretKey,
    })

    await expect(
      new TransactionBuilder(accountId, rpc, keyStore)
        .universalStateInit({ accessKeys: [ML_DSA_KEYPAIR.publicKey] })
        .build(),
    ).rejects.toBeInstanceOf(UninitializedAccountError)
    expect(getAccountSpy).not.toHaveBeenCalled()
  })

  test("recovers from InvalidNonceError via NonceManager for an already-initialized universal account", async () => {
    const keyPair = MlDsa65KeyPair.fromRandom()
    const accountId = deriveUniversalAccountId(keyPair.publicKey)
    const blockHash = base58.encode(new Uint8Array(32).fill(7))
    const rpc = new RpcClient("http://127.0.0.1:0")

    const getAccessKeySpy = vi.spyOn(rpc, "getAccessKey").mockResolvedValue({
      nonce: 10,
      permission: "FullAccess",
      block_height: 100,
      block_hash: blockHash,
    })
    vi.spyOn(rpc, "getBlock").mockResolvedValue({
      header: { hash: blockHash, height: 100 },
    } as never)

    const sentNonces: bigint[] = []
    const sendSpy = vi
      .spyOn(rpc, "sendTransaction")
      .mockImplementation(async (signedTxBytes) => {
        const parsed = SignedTransactionSchema.deserialize(signedTxBytes)
        sentNonces.push(parsed.transaction.nonce)
        if (sentNonces.length === 1) {
          throw new InvalidNonceError(Number(parsed.transaction.nonce), 50)
        }
        return {
          final_execution_status: "EXECUTED_OPTIMISTIC",
          status: { SuccessValue: "" },
          transaction: { hash: "tx-hash" },
          transaction_outcome: {
            id: "tx-hash",
            outcome: { status: { SuccessValue: "" } },
          },
          receipts_outcome: [],
        } as never
      })

    const keyStore = new InMemoryKeyStore({
      [accountId]: keyPair.secretKey,
    })

    await new TransactionBuilder(accountId, rpc, keyStore)
      .universalStateInit({ accessKeys: [keyPair.publicKey] })
      .send()

    expect(getAccessKeySpy).toHaveBeenCalledTimes(1)
    expect(sendSpy).toHaveBeenCalledTimes(2)
    expect(sentNonces[0]).toBe(11n)
    expect(sentNonces[1]).toBeGreaterThan(50n)
  })

  test("keeps NonceManager unpoisoned when self-signed bootstrap fails with InvalidNonceError", async () => {
    const keyPair = MlDsa65KeyPair.fromRandom()
    const accountId = deriveUniversalAccountId(keyPair.publicKey)
    const blockHash = base58.encode(new Uint8Array(32).fill(8))
    const rpc = new RpcClient("http://127.0.0.1:0")

    vi.spyOn(rpc, "getAccessKey").mockRejectedValue(
      new UninitializedAccountError(accountId),
    )
    const getAccountSpy = vi
      .spyOn(rpc, "getAccount")
      .mockResolvedValueOnce({
        amount: "1000000000000000000000000",
        locked: "0",
        code_hash: "11111111111111111111111111111111",
        storage_usage: 0,
        storage_paid_at: 0,
        state: "uninitialized",
        bootstrap_nonce: 42_000_000,
        block_height: 43,
        block_hash: blockHash,
      })
      .mockResolvedValueOnce({
        amount: "1000000000000000000000000",
        locked: "0",
        code_hash: "11111111111111111111111111111111",
        storage_usage: 0,
        storage_paid_at: 0,
        state: "uninitialized",
        bootstrap_nonce: 42_000_005,
        block_height: 44,
        block_hash: blockHash,
      })

    const sentNonces: bigint[] = []
    const sendSpy = vi
      .spyOn(rpc, "sendTransaction")
      .mockImplementation(async (signedTxBytes) => {
        const parsed = SignedTransactionSchema.deserialize(signedTxBytes)
        sentNonces.push(parsed.transaction.nonce)
        if (sentNonces.length === 1) {
          throw new InvalidNonceError(
            Number(parsed.transaction.nonce),
            42_000_005,
          )
        }
        return {
          final_execution_status: "EXECUTED_OPTIMISTIC",
          status: { SuccessValue: "" },
          transaction: { hash: "tx-hash" },
          transaction_outcome: {
            id: "tx-hash",
            outcome: { status: { SuccessValue: "" } },
          },
          receipts_outcome: [],
        } as never
      })

    const keyStore = new InMemoryKeyStore({
      [accountId]: keyPair.secretKey,
    })

    await new TransactionBuilder(accountId, rpc, keyStore)
      .universalStateInit({ accessKeys: [keyPair.publicKey] })
      .send()

    expect(getAccountSpy).toHaveBeenCalledTimes(2)
    expect(sendSpy).toHaveBeenCalledTimes(2)
    expect(sentNonces).toEqual([42_000_001n, 42_000_006n])
  })
})

describe("RPC schemas and ViewStateInit integration", () => {
  test("RpcActionSchema and RpcTransactionSchema parse UniversalStateInit action view", () => {
    const stateInitB64 = base64.encode(
      serializeUniversalStateInit({ accessKeys: [ML_DSA_HANDLE] }),
    )
    const actionView = {
      UniversalStateInit: {
        state_init: stateInitB64,
        deposit: "100000000000000000000000",
      },
    }
    expect(RpcActionSchema.parse(actionView)).toEqual(actionView)

    const txView = RpcTransactionSchema.parse({
      signer_id: "sponsor.near",
      public_key: ED25519_PK_1,
      nonce: 1,
      receiver_id: deriveUniversalAccountId(ML_DSA_HANDLE),
      actions: [actionView],
      signature: "ed25519:sig",
      hash: "11111111111111111111111111111111",
    })
    expect(txView.actions).toEqual([actionView])
  })

  test("encodeViewStateInit accepts both raw bytes and structured universal options", () => {
    const opts = {
      code: { codeHash: CODE_HASH_0X22 },
      accessKeys: [ML_DSA_KEYPAIR.publicKey],
    }
    const raw = serializeUniversalStateInit(opts)

    expect(encodeViewStateInit({ universal: raw })).toEqual({
      universal: base64.encode(raw),
    })
    expect(encodeViewStateInit({ universal: opts })).toEqual({
      universal: base64.encode(raw),
    })
    expect(
      encodeViewStateInit({ universal: createUniversalStateInit(opts) }),
    ).toEqual({
      universal: base64.encode(raw),
    })
  })
})
