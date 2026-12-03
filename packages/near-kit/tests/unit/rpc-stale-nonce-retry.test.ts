/**
 * Regression tests for issue #250:
 * RpcClient should not retry identical signed transaction bytes on stale
 * or equal InvalidNonceError (txNonce <= akNonce), while still retrying
 * strict future nonces (txNonce > akNonce) and preserving builder-level
 * cache recovery.
 */

import { base64 } from "@scure/base"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { RpcClient } from "../../src/core/rpc/rpc.js"
import { SignedTransactionSchema } from "../../src/core/schema.js"
import { TransactionBuilder } from "../../src/core/transaction.js"
import { InvalidNonceError } from "../../src/errors/index.js"
import { InMemoryKeyStore } from "../../src/keys/index.js"
import { generateKey } from "../../src/utils/key.js"

const BLOCK_HASH = "GVgoqd4XN1r7VEde3bpw2qH1FYvjJR3z8dXJ5C5FQuUL"

function mockBlockView() {
  return {
    author: "validator.near",
    header: {
      height: 1,
      epoch_id: BLOCK_HASH,
      next_epoch_id: BLOCK_HASH,
      hash: BLOCK_HASH,
      prev_hash: BLOCK_HASH,
      prev_state_root: BLOCK_HASH,
      chunk_receipts_root: BLOCK_HASH,
      chunk_headers_root: BLOCK_HASH,
      chunk_tx_root: BLOCK_HASH,
      outcome_root: BLOCK_HASH,
      chunks_included: 1,
      challenges_root: BLOCK_HASH,
      timestamp: 0,
      timestamp_nanosec: "0",
      random_value: BLOCK_HASH,
      validator_proposals: [],
      chunk_mask: [true],
      gas_price: "100000000",
      total_supply: "1000000000000000000000000",
      challenges_result: [],
      last_final_block: BLOCK_HASH,
      last_ds_final_block: BLOCK_HASH,
      next_bp_hash: BLOCK_HASH,
      block_merkle_root: BLOCK_HASH,
      approvals: [],
      signature: "ed25519:11111111111111111111111111111111",
      latest_protocol_version: 70,
    },
    chunks: [],
  }
}

function rpcResult(id: number | string, result: unknown): Response {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id, result }), {
    status: 200,
  })
}

function invalidNonceRpcError(
  id: number | string,
  txNonce: number,
  akNonce: number,
): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      id,
      error: {
        code: -32000,
        message: "Server error",
        name: "HANDLER_ERROR",
        cause: {
          name: "INVALID_TRANSACTION",
          info: {},
        },
        data: {
          TxExecutionError: {
            InvalidTxError: {
              InvalidNonce: {
                tx_nonce: txNonce,
                ak_nonce: akNonce,
              },
            },
          },
        },
      },
    }),
    { status: 200 },
  )
}

function successOutcome() {
  return {
    final_execution_status: "EXECUTED_OPTIMISTIC",
    status: { SuccessValue: "" },
    transaction: {
      signer_id: "alice.near",
      public_key: "ed25519:11111111111111111111111111111111",
      nonce: 1,
      receiver_id: "bob.near",
      actions: [],
      signature: "ed25519:11111111111111111111111111111111",
      hash: "11111111111111111111111111111111",
    },
    transaction_outcome: {
      id: "tx-outcome-id",
      block_hash: BLOCK_HASH,
      proof: [],
      outcome: {
        logs: [],
        receipt_ids: [],
        gas_burnt: 0,
        tokens_burnt: "0",
        executor_id: "alice.near",
        status: { SuccessValue: "" },
      },
    },
    receipts_outcome: [],
  }
}

describe("RpcClient stale InvalidNonce retry behavior (#250)", () => {
  let originalFetch: typeof global.fetch

  beforeEach(() => {
    originalFetch = global.fetch
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  test("sendTransaction fails fast after 1 HTTP request when txNonce < akNonce", async () => {
    let sendTxCount = 0
    global.fetch = vi.fn(async (_url, init) => {
      const body = JSON.parse(String(init?.body))
      if (body.method === "send_tx") {
        sendTxCount++
        return invalidNonceRpcError(body.id, 42, 50)
      }
      throw new Error(`Unexpected RPC method: ${body.method}`)
    }) as unknown as typeof global.fetch

    const rpc = new RpcClient(
      "https://test.rpc.near.org",
      {},
      { maxRetries: 4, initialDelayMs: 0 },
    )

    const err = await rpc
      .sendTransaction(new Uint8Array([1, 2, 3]))
      .catch((e: unknown) => e)

    expect(err).toBeInstanceOf(InvalidNonceError)
    expect((err as InvalidNonceError).txNonce).toBe(42)
    expect((err as InvalidNonceError).akNonce).toBe(50)
    expect((err as InvalidNonceError).retryable).toBe(true)
    expect(sendTxCount).toBe(1)
  })

  test("sendTransaction fails fast after 1 HTTP request when txNonce === akNonce", async () => {
    let sendTxCount = 0
    global.fetch = vi.fn(async (_url, init) => {
      const body = JSON.parse(String(init?.body))
      if (body.method === "send_tx") {
        sendTxCount++
        return invalidNonceRpcError(body.id, 50, 50)
      }
      throw new Error(`Unexpected RPC method: ${body.method}`)
    }) as unknown as typeof global.fetch

    const rpc = new RpcClient(
      "https://test.rpc.near.org",
      {},
      { maxRetries: 4, initialDelayMs: 0 },
    )

    const err = await rpc
      .sendTransaction(new Uint8Array([1, 2, 3]))
      .catch((e: unknown) => e)

    expect(err).toBeInstanceOf(InvalidNonceError)
    expect((err as InvalidNonceError).txNonce).toBe(50)
    expect((err as InvalidNonceError).akNonce).toBe(50)
    expect(sendTxCount).toBe(1)
  })

  test("explicit ordinary-key nonce fails after 1 HTTP submission and 1 sign call (stale & equal)", async () => {
    for (const [txNonce, akNonce] of [
      [42, 50],
      [50, 50],
    ] as const) {
      const accountId = `explicit-ord-${Math.random().toString(36).slice(2)}.near`
      const keyPair = generateKey()
      const keyStore = new InMemoryKeyStore()
      await keyStore.add(accountId, keyPair)
      const signSpy = vi.spyOn(keyPair, "sign")

      let sendTxCount = 0
      global.fetch = vi.fn(async (_url, init) => {
        const body = JSON.parse(String(init?.body))
        if (body.method === "block") {
          return rpcResult(body.id, mockBlockView())
        }
        if (body.method === "send_tx") {
          sendTxCount++
          return invalidNonceRpcError(body.id, txNonce, akNonce)
        }
        throw new Error(`Unexpected RPC method: ${body.method}`)
      }) as unknown as typeof global.fetch

      const rpc = new RpcClient(
        "https://test.rpc.near.org",
        {},
        { maxRetries: 4, initialDelayMs: 0 },
      )
      const builder = new TransactionBuilder(accountId, rpc, keyStore)

      await expect(
        builder.nonce(BigInt(txNonce)).transfer("bob.near", "1 NEAR").send(),
      ).rejects.toThrow(InvalidNonceError)

      expect(sendTxCount).toBe(1)
      expect(signSpy).toHaveBeenCalledTimes(1)
    }
  })

  test("explicit gas-key nonce fails after 1 HTTP submission and 1 sign call (stale & equal)", async () => {
    for (const [txNonce, akNonce] of [
      [42, 50],
      [50, 50],
    ] as const) {
      const accountId = `explicit-gk-${Math.random().toString(36).slice(2)}.near`
      const keyPair = generateKey()
      const keyStore = new InMemoryKeyStore()
      await keyStore.add(accountId, keyPair)
      const signSpy = vi.spyOn(keyPair, "sign")

      let sendTxCount = 0
      global.fetch = vi.fn(async (_url, init) => {
        const body = JSON.parse(String(init?.body))
        if (body.method === "EXPERIMENTAL_view_gas_key_nonces") {
          return rpcResult(body.id, { nonces: [100, 200, 300] })
        }
        if (body.method === "block") {
          return rpcResult(body.id, mockBlockView())
        }
        if (body.method === "send_tx") {
          sendTxCount++
          return invalidNonceRpcError(body.id, txNonce, akNonce)
        }
        throw new Error(`Unexpected RPC method: ${body.method}`)
      }) as unknown as typeof global.fetch

      const rpc = new RpcClient(
        "https://test.rpc.near.org",
        {},
        { maxRetries: 4, initialDelayMs: 0 },
      )
      const builder = new TransactionBuilder(accountId, rpc, keyStore)

      await expect(
        builder
          .useGasKey(1)
          .nonce(BigInt(txNonce))
          .transfer("bob.near", "1 NEAR")
          .send(),
      ).rejects.toThrow(InvalidNonceError)

      expect(sendTxCount).toBe(1)
      expect(signSpy).toHaveBeenCalledTimes(1)
    }
  })

  test("automatic nonce allocation fails fast at RPC layer, updates cache, rebuilds, and succeeds", async () => {
    const accountId = `auto-nonce-${Math.random().toString(36).slice(2)}.near`
    const keyPair = generateKey()
    const keyStore = new InMemoryKeyStore()
    await keyStore.add(accountId, keyPair)
    const signSpy = vi.spyOn(keyPair, "sign")

    const chainNonce = 15
    const submittedPayloads: string[] = []
    const submittedNonces: bigint[] = []
    global.fetch = vi.fn(async (_url, init) => {
      const body = JSON.parse(String(init?.body))
      if (
        body.method === "query" &&
        body.params?.request_type === "view_access_key"
      ) {
        return rpcResult(body.id, {
          nonce: 10,
          permission: "FullAccess",
          block_height: 1,
          block_hash: BLOCK_HASH,
        })
      }
      if (body.method === "block") {
        return rpcResult(body.id, mockBlockView())
      }
      if (body.method === "send_tx") {
        const payload = body.params.signed_tx_base64 as string
        submittedPayloads.push(payload)
        const decoded = SignedTransactionSchema.deserialize(
          base64.decode(payload),
        )
        const txNonce = decoded.transaction.nonce
        submittedNonces.push(txNonce)
        if (txNonce <= BigInt(chainNonce)) {
          // Chain advanced to 15, so any nonce <= 15 is stale
          return invalidNonceRpcError(body.id, Number(txNonce), chainNonce)
        }
        return rpcResult(body.id, successOutcome())
      }
      throw new Error(`Unexpected RPC method: ${body.method}`)
    }) as unknown as typeof global.fetch

    const rpc = new RpcClient(
      "https://test.rpc.near.org",
      {},
      { maxRetries: 4, initialDelayMs: 0 },
    )
    const builder = new TransactionBuilder(accountId, rpc, keyStore)

    const result = await builder.transfer("bob.near", "1 NEAR").send()
    expect(result).toBeDefined()

    // 1st send_tx (nonce 11) failed fast (not retried 4x), 2nd send_tx (rebuilt nonce > 15) succeeded
    expect(submittedPayloads).toHaveLength(2)
    expect(submittedNonces).toHaveLength(2)
    expect(submittedNonces[0]).toBe(11n)
    expect(submittedNonces[1]).toBeGreaterThan(BigInt(chainNonce))
    expect(signSpy).toHaveBeenCalledTimes(2)
  })

  test("strict future nonce (txNonce > akNonce) retries with identical bytes and succeeds", async () => {
    const accountId = `strict-future-${Math.random().toString(36).slice(2)}.near`
    const keyPair = generateKey()
    const keyStore = new InMemoryKeyStore()
    await keyStore.add(accountId, keyPair)
    const signSpy = vi.spyOn(keyPair, "sign")

    const submittedPayloads: string[] = []
    global.fetch = vi.fn(async (_url, init) => {
      const body = JSON.parse(String(init?.body))
      if (body.method === "block") {
        return rpcResult(body.id, mockBlockView())
      }
      if (body.method === "send_tx") {
        submittedPayloads.push(body.params.signed_tx_base64)
        if (submittedPayloads.length === 1) {
          // Predecessor (nonce 11) has not landed yet: tx_nonce 12 > ak_nonce 10
          return invalidNonceRpcError(body.id, 12, 10)
        }
        // Predecessor landed; identical signed bytes now succeed
        return rpcResult(body.id, successOutcome())
      }
      throw new Error(`Unexpected RPC method: ${body.method}`)
    }) as unknown as typeof global.fetch

    const rpc = new RpcClient(
      "https://test.rpc.near.org",
      {},
      { maxRetries: 4, initialDelayMs: 0 },
    )
    const builder = new TransactionBuilder(accountId, rpc, keyStore)

    const result = await builder
      .nonce(12n)
      .strictNonceMode()
      .transfer("bob.near", "1 NEAR")
      .send()

    expect(result).toBeDefined()
    expect(submittedPayloads).toHaveLength(2)
    expect(submittedPayloads[0]).toBe(submittedPayloads[1])
    expect(signSpy).toHaveBeenCalledTimes(1)
  })
})
