import { beforeEach, describe, expect, test, vi } from "vitest"
import { KeyType } from "../../src/core/types.js"
import { NativeKeyStore } from "../../src/keys/native-keystore.js"
import {
  Ed25519KeyPair,
  MlDsa65KeyPair,
  Secp256k1KeyPair,
} from "../../src/utils/key.js"

const WINDOWS_CRED_BLOB_MAX_BYTES = 2560
const store = new Map<string, string>()

vi.mock("@napi-rs/keyring", () => ({
  Entry: class MockEntry {
    private readonly key: string

    constructor(service: string, account: string) {
      this.key = `${service}:${account}`
    }

    setPassword(password: string): void {
      if (password.length * 2 > WINDOWS_CRED_BLOB_MAX_BYTES) {
        throw new Error(
          `Value of 'password encoded as UTF-16' is longer than the platform limit of ${WINDOWS_CRED_BLOB_MAX_BYTES} chars`,
        )
      }
      store.set(this.key, password)
    }

    getPassword(): string | null {
      return store.get(this.key) ?? null
    }

    deletePassword(): boolean {
      return store.delete(this.key)
    }
  },
}))

describe("NativeKeyStore", () => {
  beforeEach(() => {
    store.clear()
  })

  test("omits public_key for ML-DSA-65 to stay under Windows 2560-byte blob limit and derives it on read", async () => {
    const keyStore = new NativeKeyStore("test-service")
    const key = MlDsa65KeyPair.fromRandom()

    await keyStore.add("pq.testnet", key)

    const raw = store.get("test-service:pq.testnet")
    if (!raw) {
      throw new Error("Expected ML-DSA-65 credential to be stored")
    }
    expect(raw.length * 2).toBeLessThanOrEqual(WINDOWS_CRED_BLOB_MAX_BYTES)

    const parsed = JSON.parse(raw) as Record<string, unknown>
    expect(parsed["public_key"]).toBeUndefined()
    expect(parsed["private_key"]).toBe(key.secretKey)

    const retrieved = await keyStore.get("pq.testnet")
    expect(retrieved?.publicKey.keyType).toBe(KeyType.ML_DSA_65)
    expect(retrieved?.publicKey.toString()).toBe(key.publicKey.toString())
    expect(retrieved?.secretKey).toBe(key.secretKey)
  })

  test("keeps public_key for Ed25519 and Secp256k1 entries", async () => {
    const keyStore = new NativeKeyStore("test-service")
    const ed = Ed25519KeyPair.fromRandom()
    const secp = Secp256k1KeyPair.fromRandom()

    await keyStore.add("ed.testnet", ed)
    await keyStore.add("secp.testnet", secp)

    const edRaw = store.get("test-service:ed.testnet")
    const secpRaw = store.get("test-service:secp.testnet")
    if (!edRaw || !secpRaw) {
      throw new Error("Expected classical credentials to be stored")
    }
    const edStored = JSON.parse(edRaw) as Record<string, unknown>
    const secpStored = JSON.parse(secpRaw) as Record<string, unknown>
    expect(edStored["public_key"]).toBe(ed.publicKey.toString())
    expect(secpStored["public_key"]).toBe(secp.publicKey.toString())

    expect((await keyStore.get("ed.testnet"))?.publicKey.toString()).toBe(
      ed.publicKey.toString(),
    )
    expect((await keyStore.get("secp.testnet"))?.publicKey.toString()).toBe(
      secp.publicKey.toString(),
    )
  })

  test("reads existing ML-DSA-65 entries that include public_key", async () => {
    const keyStore = new NativeKeyStore("test-service")
    const key = MlDsa65KeyPair.fromRandom()

    store.set(
      "test-service:existing.testnet",
      JSON.stringify({
        account_id: "existing.testnet",
        public_key: key.publicKey.toString(),
        private_key: key.secretKey,
      }),
    )

    const retrieved = await keyStore.get("existing.testnet")
    expect(retrieved?.publicKey.toString()).toBe(key.publicKey.toString())
  })
})
