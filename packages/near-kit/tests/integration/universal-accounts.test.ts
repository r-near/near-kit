/**
 * Integration tests for NEP-655 `0u` universal accounts and `UniversalStateInit`
 * against a nearcore >= 2.14 sandbox with `universal_accounts` enabled.
 */

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { sha256 } from "@noble/hashes/sha2.js"
import { base64 } from "@scure/base"
import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { Near } from "../../src/core/near.js"
import { Sandbox } from "../../src/sandbox/sandbox.js"
import { generateKey, MlDsa65KeyPair } from "../../src/utils/key.js"
import {
  deriveUniversalAccountId,
  isUniversalAccountId,
  toPublicKeyHandle,
} from "../../src/utils/universal-state-init.js"

const GUESTBOOK_WASM = readFileSync(
  resolve(__dirname, "../contracts/guestbook.wasm"),
)

async function isUniversalAccountsEnabled(near: Near): Promise<boolean> {
  const status = await near.getStatus()
  if (status.protocol_version < 88) return false
  const config = await near.rpc.call<{
    runtime_config?: { wasm_config?: { universal_accounts?: boolean } }
  }>("EXPERIMENTAL_protocol_config", { finality: "final" })
  return config.runtime_config?.wasm_config?.universal_accounts === true
}

describe("NEP-655 Universal Accounts (0u) - Integration Tests", () => {
  let sandbox: Sandbox
  let near: Near
  let supported = false

  beforeAll(async () => {
    sandbox = await Sandbox.start()
    near = new Near({ network: sandbox })
    supported = await isUniversalAccountsEnabled(near)
  }, 120000)

  afterAll(async () => {
    await sandbox?.stop()
  })

  test("creates and funds a 0u key-only account with ML-DSA-65 and signs an outbound transfer", async (ctx) => {
    if (!supported) ctx.skip()

    const mlKey = MlDsa65KeyPair.fromRandom()
    const accountId = deriveUniversalAccountId(mlKey.publicKey)
    expect(isUniversalAccountId(accountId)).toBe(true)

    // Initialize via UniversalStateInit and fund liquid balance via Transfer in one tx.
    const outcome = await near
      .transaction(sandbox.rootAccount.id)
      .universalStateInit({
        accessKeys: [mlKey.publicKey],
        deposit: "0.1 NEAR",
      })
      .transfer(accountId, "2 NEAR")
      .send({ waitUntil: "FINAL" })

    expect(outcome.status).toHaveProperty("SuccessValue")

    const accountView = await near.rpc.getAccount(accountId, {
      finality: "final",
    })
    expect(accountView.state).toBeUndefined()
    expect(accountView.bootstrap_nonce).toBeUndefined()

    const keys = await near.rpc.getAccessKeys(accountId, { finality: "final" })
    const expectedHandle = toPublicKeyHandle(mlKey.publicKey).toString()
    expect(keys.keys.map((k) => k.public_key)).toContain(expectedHandle)

    // Sign and send an outbound transfer from the 0u account using its ML-DSA-65 key.
    const beneficiary = `u0-recv-${Date.now()}.${sandbox.rootAccount.id}`
    await near
      .transaction(sandbox.rootAccount.id)
      .createAccount(beneficiary)
      .transfer(beneficiary, "1 NEAR")
      .send({ waitUntil: "FINAL" })

    const nearUniversal = new Near({
      network: sandbox,
      keyStore: { [accountId]: mlKey.secretKey },
    })

    const before = Number.parseFloat(await near.getBalance(beneficiary))
    await nearUniversal
      .transaction(accountId)
      .transfer(beneficiary, "0.5 NEAR")
      .send({ waitUntil: "FINAL" })
    const after = Number.parseFloat(await near.getBalance(beneficiary))
    expect(after).toBeGreaterThan(before)
  }, 60000)

  test("funds a 0u ML-DSA-65 address first and self-bootstraps via bootstrap_nonce", async (ctx) => {
    if (!supported) ctx.skip()

    const mlKey = MlDsa65KeyPair.fromRandom()
    const accountId = deriveUniversalAccountId(mlKey.publicKey)

    // Fund before initialization: creates an uninitialized 0u account with bootstrap_nonce.
    await near
      .transaction(sandbox.rootAccount.id)
      .transfer(accountId, "2 NEAR")
      .send({ waitUntil: "FINAL" })

    const uninitialized = await near.rpc.getAccount(accountId, {
      finality: "final",
    })
    expect(uninitialized.state).toBe("uninitialized")
    expect(uninitialized.bootstrap_nonce).toBeTypeOf("number")

    const nearUniversal = new Near({
      network: sandbox,
      keyStore: { [accountId]: mlKey.secretKey },
    })

    // Sign and drop one bootstrap transaction to confirm NonceManager is not poisoned.
    await nearUniversal
      .transaction(accountId)
      .universalStateInit({ accessKeys: [mlKey.publicKey] })
      .sign()

    const bootstrapOutcome = await nearUniversal
      .transaction(accountId)
      .universalStateInit({ accessKeys: [mlKey.publicKey] })
      .send({ waitUntil: "FINAL" })
    expect(bootstrapOutcome.status).toHaveProperty("SuccessValue")

    const initialized = await near.rpc.getAccount(accountId, {
      finality: "final",
    })
    expect(initialized.state).toBeUndefined()
    expect(initialized.bootstrap_nonce).toBeUndefined()

    // Now execute a normal transaction from the bootstrapped 0u account.
    const txOutcome = await nearUniversal
      .transaction(accountId)
      .transfer(sandbox.rootAccount.id, "0.1 NEAR")
      .send({ waitUntil: "FINAL" })
    expect(txOutcome.status).toHaveProperty("SuccessValue")
  }, 60000)

  test("deploys a 0u contract account with global contract code, out-of-order storage, and mixed keys", async (ctx) => {
    if (!supported) ctx.skip()

    await near
      .transaction(sandbox.rootAccount.id)
      .publishContract(GUESTBOOK_WASM, { identifiedBy: "hash" })
      .send({ waitUntil: "FINAL" })

    const codeHash = sha256(GUESTBOOK_WASM)
    const edKey = generateKey()
    const mlKey = MlDsa65KeyPair.fromRandom()
    const encoder = new TextEncoder()
    const decoder = new TextDecoder()

    const data = new Map<Uint8Array, Uint8Array>([
      [encoder.encode("zeta"), encoder.encode("last")],
      [encoder.encode("alpha"), encoder.encode("first")],
    ])

    const stateInitOptions = {
      code: { codeHash },
      data,
      accessKeys: [mlKey.publicKey, edKey.publicKey],
    }
    const accountId = deriveUniversalAccountId(stateInitOptions)

    const outcome = await near
      .transaction(sandbox.rootAccount.id)
      .universalStateInit({
        ...stateInitOptions,
        deposit: "1 NEAR",
      })
      .send({ waitUntil: "FINAL" })
    expect(outcome.status).toHaveProperty("SuccessValue")

    const state = await near.viewState(accountId)
    const entries = new Map(
      state.values.map(({ key, value }) => [
        decoder.decode(base64.decode(key)),
        decoder.decode(base64.decode(value)),
      ]),
    )
    expect(entries.get("alpha")).toBe("first")
    expect(entries.get("zeta")).toBe("last")

    const keys = await near.rpc.getAccessKeys(accountId, { finality: "final" })
    const keyStrings = keys.keys.map((k) => k.public_key)
    expect(keyStrings).toContain(edKey.publicKey.toString())
    expect(keyStrings).toContain(toPublicKeyHandle(mlKey.publicKey).toString())

    // Call the deployed global contract on the 0u account.
    const callOutcome = await near
      .transaction(sandbox.rootAccount.id)
      .functionCall(accountId, "add_message", {
        text: "Hello from 0u universal account!",
      })
      .send({ waitUntil: "FINAL" })
    expect(callOutcome.status).toHaveProperty("SuccessValue")
  }, 60000)
})
