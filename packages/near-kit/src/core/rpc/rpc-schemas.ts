/**
 * Zod schemas for NEAR RPC responses
 * Provides runtime validation and type inference
 */

import { z } from "zod"

// ==================== Permissions ====================

/**
 * Function call permission details schema
 */
export const FunctionCallPermissionDetailsSchema = z.object({
  receiver_id: z.string(),
  method_names: z.array(z.string()),
  allowance: z.string().nullable().optional(),
})

/**
 * Gas-key function-call permission details (nearcore 2.13).
 *
 * A `FunctionCall` permission that is also funded as a gas key: `balance`
 * (yoctoNEAR string) and `num_nonces` (number of parallel nonce slots) sit
 * alongside the usual function-call fields.
 */
export const GasKeyFunctionCallPermissionDetailsSchema = z.object({
  balance: z.string(),
  num_nonces: z.number(),
  receiver_id: z.string(),
  method_names: z.array(z.string()),
  allowance: z.string().nullable().optional(),
})

/**
 * Gas-key full-access permission details (nearcore 2.13): a funded full-access
 * key with `balance` (yoctoNEAR string) and `num_nonces` parallel nonce slots.
 */
export const GasKeyFullAccessPermissionDetailsSchema = z.object({
  balance: z.string(),
  num_nonces: z.number(),
})

/**
 * Access key permission schema.
 *
 * `"FullAccess"` (string) or one of the object variants: `FunctionCall`, or the
 * gas-key variants added in nearcore 2.13 (`GasKeyFunctionCall` /
 * `GasKeyFullAccess`).
 */
export const AccessKeyPermissionSchema = z.union([
  z.literal("FullAccess"),
  z.object({
    FunctionCall: FunctionCallPermissionDetailsSchema,
  }),
  z.object({
    GasKeyFunctionCall: GasKeyFunctionCallPermissionDetailsSchema,
  }),
  z.object({
    GasKeyFullAccess: GasKeyFullAccessPermissionDetailsSchema,
  }),
])

// ==================== RPC Response Schemas ====================

/**
 * View function call result schema
 */
export const ViewFunctionCallResultSchema = z.object({
  result: z.array(z.number()),
  logs: z.array(z.string()),
  block_height: z.number(),
  block_hash: z.string(),
})

/**
 * Account view schema
 */
export const AccountViewSchema = z.object({
  amount: z.string(),
  locked: z.string(),
  code_hash: z.string(),
  global_contract_hash: z.string().nullable().optional(),
  global_contract_account_id: z.string().nullable().optional(),
  storage_usage: z.number(),
  storage_paid_at: z.number(),
  /**
   * "uninitialized" for a universal account no state init has reached yet
   * (nearcore 2.15+). Omitted for initialized accounts.
   */
  state: z.enum(["initialized", "uninitialized"]).optional(),
  /**
   * While the account is uninitialized: the nonce its self-signed state init
   * must exceed by exactly one.
   */
  bootstrap_nonce: z.number().optional(),
  block_height: z.number(),
  block_hash: z.string(),
})

/**
 * Contract code view schema (from `view_code` and
 * `view_global_contract_code` / `view_global_contract_code_by_account_id`
 * queries). `hash` is the base58-encoded SHA-256 of the code.
 */
export const ContractCodeViewSchema = z.object({
  code_base64: z.string(),
  hash: z.string(),
  block_height: z.number(),
  block_hash: z.string(),
})

/**
 * Access key view schema
 */
export const AccessKeyViewSchema = z.object({
  nonce: z.number(),
  permission: AccessKeyPermissionSchema,
  block_height: z.number(),
  block_hash: z.string(),
})

/**
 * Access key info view schema
 */
export const AccessKeyInfoViewSchema = z.object({
  public_key: z.string(),
  access_key: AccessKeyViewSchema,
})

/**
 * Block header view schema
 */
export const BlockHeaderViewSchema = z.object({
  height: z.number(),
  prev_height: z.number().nullable().optional(),
  epoch_id: z.string(),
  next_epoch_id: z.string(),
  hash: z.string(),
  prev_hash: z.string(),
  prev_state_root: z.string(),
  chunk_receipts_root: z.string(),
  chunk_headers_root: z.string(),
  chunk_tx_root: z.string(),
  outcome_root: z.string(),
  chunks_included: z.number(),
  challenges_root: z.string(),
  timestamp: z.number(),
  timestamp_nanosec: z.string(),
  random_value: z.string(),
  validator_proposals: z.array(z.any()),
  chunk_mask: z.array(z.boolean()),
  gas_price: z.string(),
  block_ordinal: z.number().nullable().optional(),
  total_supply: z.string(),
  challenges_result: z.array(z.any()),
  last_final_block: z.string(),
  last_ds_final_block: z.string(),
  next_bp_hash: z.string(),
  block_merkle_root: z.string(),
  epoch_sync_data_hash: z.string().nullable().optional(),
  approvals: z.array(z.string().nullable()),
  signature: z.string(),
  latest_protocol_version: z.number(),
})

/**
 * Chunk header view schema (simplified)
 */
export const ChunkHeaderViewSchema = z.object({
  chunk_hash: z.string(),
  prev_block_hash: z.string(),
  outcome_root: z.string(),
  prev_state_root: z.string(),
  encoded_merkle_root: z.string(),
  encoded_length: z.number(),
  height_created: z.number(),
  height_included: z.number(),
  shard_id: z.number(),
  gas_used: z.number(),
  gas_limit: z.number(),
  validator_reward: z.string(),
  balance_burnt: z.string(),
  outgoing_receipts_root: z.string(),
  tx_root: z.string(),
  validator_proposals: z.array(z.any()),
  signature: z.string(),
})

/**
 * Block view schema
 */
export const BlockViewSchema = z.object({
  author: z.string(),
  header: BlockHeaderViewSchema,
  chunks: z.array(ChunkHeaderViewSchema),
})

/**
 * Status response schema
 */
export const StatusResponseSchema = z.object({
  version: z.object({
    version: z.string(),
    build: z.string(),
    commit: z.string().optional(),
    rustc_version: z.string().optional(),
  }),
  chain_id: z.string(),
  genesis_hash: z.string(),
  protocol_version: z.number(),
  latest_protocol_version: z.number(),
  rpc_addr: z.string(),
  node_public_key: z.string(),
  node_key: z.string().nullable(),
  validator_account_id: z.string().nullable(),
  validator_public_key: z.string().nullable(),
  validators: z.array(
    z.object({
      account_id: z.string(),
    }),
  ),
  sync_info: z.object({
    latest_block_hash: z.string(),
    latest_block_height: z.number(),
    latest_state_root: z.string(),
    latest_block_time: z.string(),
    syncing: z.boolean(),
    earliest_block_hash: z.string().optional(),
    earliest_block_height: z.number().optional(),
    earliest_block_time: z.string().optional(),
    epoch_id: z.string().optional(),
    epoch_start_height: z.number().optional(),
  }),
  uptime_sec: z.number().optional(),
})

/**
 * Gas price response schema
 */
export const GasPriceResponseSchema = z.object({
  gas_price: z.string(),
})

/**
 * Access key list response schema
 */
export const AccessKeyListResponseSchema = z.object({
  block_hash: z.string(),
  block_height: z.number(),
  keys: z.array(
    z.object({
      public_key: z.string(),
      access_key: z.object({
        nonce: z.number(),
        permission: AccessKeyPermissionSchema,
      }),
    }),
  ),
})

/**
 * Gas-key nonces response schema (nearcore 2.13).
 *
 * Response of a `view_gas_key_nonces` query: `nonces` is the gas key's parallel
 * per-lane nonces (one `u64` per nonce slot, indexed by lane), alongside the
 * usual `block_height` / `block_hash` the query was answered against. Nonces are
 * typed as `z.number()` to match how `AccessKeyViewSchema` types the `u64` key
 * nonce.
 */
export const GasKeyNoncesResponseSchema = z.object({
  nonces: z.array(z.number()),
  block_height: z.number(),
  block_hash: z.string(),
})

/**
 * Receipt-to-transaction response schema (for EXPERIMENTAL_receipt_to_tx)
 *
 * Maps a receipt ID back to its originating transaction. Both fields are
 * required by the RPC (nearcore >= 2.12).
 */
export const ReceiptToTxResponseSchema = z.object({
  transaction_hash: z.string(),
  sender_account_id: z.string(),
})

/**
 * RPC error response schema
 * Follows the NEAR RPC error structure with name, cause, code, message, and data
 */
export const RpcErrorResponseSchema = z.object({
  name: z.string(), // ERROR_TYPE (e.g., "HANDLER_ERROR", "REQUEST_VALIDATION_ERROR", "INTERNAL_ERROR")
  code: z.number(), // Legacy field (e.g., -32000)
  message: z.string(), // Error message
  data: z.any().optional(), // Optional additional data (can be string or object with error details)
  cause: z
    .object({
      name: z.string(), // ERROR_CAUSE (e.g., "UNKNOWN_ACCOUNT", "TIMEOUT_ERROR")
      info: z
        .object({
          // Common fields
          requested_account_id: z.string().optional(),
          contract_id: z.string().optional(),
          method_name: z.string().optional(),
          // Transaction-specific fields
          ShardCongested: z.boolean().optional(),
          ShardStuck: z.boolean().optional(),
        })
        .catchall(z.any()) // Allow any other fields
        .optional(),
    })
    .optional(),
})

// ==================== Transaction Schemas ====================

/**
 * Transaction execution status enum
 */
export const TxExecutionStatusSchema = z.enum([
  "NONE",
  "INCLUDED",
  "EXECUTED_OPTIMISTIC",
  "INCLUDED_FINAL",
  "EXECUTED",
  "FINAL",
])

/**
 * Execution status - can be success with value/receipt or failure
 *
 * Variants returned depend on waitUntil level:
 * - NONE/INCLUDED: Unknown or Pending (execution not started/incomplete)
 * - EXECUTED_OPTIMISTIC/EXECUTED/FINAL: SuccessValue, SuccessReceiptId, or Failure
 */
export const ExecutionStatusSchema = z.union([
  z.literal("Unknown"),
  z.literal("Pending"),
  z.object({ SuccessValue: z.string() }),
  z.object({ SuccessReceiptId: z.string() }),
  z.object({
    Failure: z
      .object({
        error_message: z.string().optional(),
        error_type: z.string().optional(),
      })
      .catchall(z.any()),
  }),
])

/**
 * Gas profile entry (for metadata)
 */
export const GasProfileEntrySchema = z
  .object({
    cost: z.string().optional(),
    cost_category: z.string().optional(),
    gas_used: z.string().optional(),
  })
  .catchall(z.any())

/**
 * The contract attached to a receiver account immediately before an action ran,
 * as reported per-action by ExecutionMetadata V4.
 *
 * Externally tagged by contract kind:
 * - `{ local }` - a contract deployed directly on the account (code hash)
 * - `{ global_hash }` - a global contract referenced by its code hash
 * - `{ global_account_id }` - a global contract referenced by the account that published it
 *
 * A `null` entry means the account had no contract (e.g. no code, or it did not
 * yet exist) for that action.
 */
export const AccountContractSchema = z.union([
  z.object({ local: z.string() }),
  z.object({ global_hash: z.string() }),
  z.object({ global_account_id: z.string() }),
])

const ExecutionMetadataBaseSchema = z.object({
  gas_profile: z.array(GasProfileEntrySchema).nullable().optional(),
})

/**
 * Execution metadata, discriminated by `version`.
 *
 * V1-V3 carry only the gas profile. V4 (nearcore 2.13+) additionally exposes
 * `contracts`: one entry per action in the receipt, recording the contract
 * attached to the receiver account immediately before that action ran (or
 * `null` when none). Unknown future versions fall back to the base shape so
 * parsing never throws on a newer node.
 */
const KNOWN_METADATA_VERSIONS = new Set([1, 2, 3, 4])

export const ExecutionMetadataSchema = z.union([
  // V4: typed per-action contracts.
  ExecutionMetadataBaseSchema.extend({
    version: z.literal(4),
    contracts: z.array(AccountContractSchema.nullable()).nullable().optional(),
  }),
  // V1-V3: gas profile only, no contracts field.
  ExecutionMetadataBaseSchema.extend({
    version: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  }),
  // Forward-compatible fallback for any *unknown* future version only.
  // Known versions are excluded so a malformed known-version payload (e.g. a V4
  // with a bad `contracts` array) fails validation loudly here instead of being
  // silently accepted and stripped — and so `version === 4` reliably narrows to
  // the typed V4 branch above.
  ExecutionMetadataBaseSchema.extend({
    version: z.number().refine((v) => !KNOWN_METADATA_VERSIONS.has(v), {
      message: "expected a typed metadata version branch",
    }),
  }),
])

/**
 * Execution outcome
 */
export const ExecutionOutcomeSchema = z.object({
  logs: z.array(z.string()),
  receipt_ids: z.array(z.string()),
  gas_burnt: z.number(),
  tokens_burnt: z.string(),
  executor_id: z.string(),
  status: ExecutionStatusSchema,
  metadata: ExecutionMetadataSchema.optional(),
})

/**
 * Merkle path item for cryptographic proofs
 */
export const MerklePathItemSchema = z.object({
  hash: z.string(),
  direction: z.enum(["Left", "Right"]),
})

/**
 * Execution outcome with ID (used in transaction results)
 */
export const ExecutionOutcomeWithIdSchema = z.object({
  id: z.string(),
  outcome: ExecutionOutcomeSchema,
  block_hash: z.string(),
  proof: z.array(MerklePathItemSchema),
})

/**
 * Action schemas - matches RPC response format
 * Note: RPC returns actions with no parameters as strings (e.g., "CreateAccount")
 * instead of objects (e.g., { "CreateAccount": {} })
 */
export const ActionSchema = z.union([
  // CreateAccount can be either a string or an object (when no params, RPC returns string)
  z.literal("CreateAccount"),
  z.object({ CreateAccount: z.object({}) }),
  z.object({ Transfer: z.object({ deposit: z.string() }) }),
  z.object({
    FunctionCall: z.object({
      method_name: z.string(),
      args: z.string(),
      gas: z.number(),
      deposit: z.string(),
    }),
  }),
  z.object({
    DeployContract: z.object({
      code: z.string(), // base64 encoded
    }),
  }),
  z.object({
    // DeployGlobalContract: deploy by code hash (immutable)
    DeployGlobalContract: z.object({
      code: z.string(), // base64 encoded contract code
    }),
  }),
  z.object({
    // DeployGlobalContractByAccountId: deploy by account (upgradeable)
    DeployGlobalContractByAccountId: z.object({
      code: z.string(), // base64 encoded contract code
    }),
  }),
  z.object({
    Stake: z.object({
      stake: z.string(),
      public_key: z.string(),
    }),
  }),
  z.object({
    AddKey: z.object({
      public_key: z.string(),
      access_key: z.object({
        nonce: z.number(),
        permission: AccessKeyPermissionSchema,
      }),
    }),
  }),
  z.object({
    DeleteKey: z.object({
      public_key: z.string(),
    }),
  }),
  z.object({
    DeleteAccount: z.object({
      beneficiary_id: z.string(),
    }),
  }),
  z.object({
    // UseGlobalContract: use by code hash
    UseGlobalContract: z.object({
      code_hash: z.string(),
    }),
  }),
  z.object({
    // UseGlobalContractByAccountId: use by account
    UseGlobalContractByAccountId: z.object({
      account_id: z.string(),
    }),
  }),
  z.object({
    Delegate: z.object({
      delegate_action: z.object({
        sender_id: z.string(),
        receiver_id: z.string(),
        actions: z.array(z.any()),
        nonce: z.number(),
        max_block_height: z.number(),
        public_key: z.string(),
      }),
      signature: z.string(),
    }),
  }),
  z.object({
    DeterministicStateInit: z.object({
      // Note: The RPC only returns deposit, not state_init data
      // StateInit is only needed during transaction construction
      deposit: z.string(), // yoctoNEAR as string
    }),
  }),
  z.object({
    // Gas-key actions (nearcore 2.13)
    TransferToGasKey: z.object({
      public_key: z.string(),
      deposit: z.string(), // yoctoNEAR as string
    }),
  }),
  z.object({
    WithdrawFromGasKey: z.object({
      public_key: z.string(),
      amount: z.string(), // yoctoNEAR as string
    }),
  }),
  // DelegateV2 (NEAR 2.13). The node echoes the versioned payload externally
  // tagged as { V2: {...} }; the nonce is a TransactionNonce view
  // ({ Nonce: { nonce } } | { GasKeyNonce: { nonce, nonce_index } }).
  z.object({
    DelegateV2: z.object({
      delegate_action: z.object({
        V2: z.object({
          sender_id: z.string(),
          receiver_id: z.string(),
          actions: z.array(z.any()),
          nonce: z.union([
            z.object({ Nonce: z.object({ nonce: z.number() }) }),
            z.object({
              GasKeyNonce: z.object({
                nonce: z.number(),
                nonce_index: z.number(),
              }),
            }),
          ]),
          max_block_height: z.number(),
          public_key: z.string(),
        }),
      }),
      signature: z.string(),
    }),
  }),
  z.object({
    UniversalStateInit: z.object({
      state_init: z.string(), // base64 encoded RawStateInit
      deposit: z.string(), // yoctoNEAR as string
    }),
  }),
])

/**
 * Nonce mode (new in nearcore 2.12)
 *
 * Controls how the transaction nonce relates to the access key nonce:
 * - "monotonic": any nonce strictly greater than the current access key nonce
 *   is accepted (default behavior)
 * - "strict": nonce must be exactly `ak_nonce + 1`, enforcing sequential ordering
 */
export const NonceModeSchema = z.enum(["monotonic", "strict"])

/**
 * Transaction schema (as returned by RPC)
 */
export const TransactionSchema = z.object({
  /**
   * `"signed"` from nearcore 2.15, which tags every transaction view with its
   * kind. Absent on older nodes.
   */
  kind: z.literal("signed").optional(),
  signer_id: z.string(),
  public_key: z.string(),
  nonce: z.number(),
  receiver_id: z.string(),
  actions: z.array(ActionSchema),
  signature: z.string(),
  hash: z.string(),
  priority_fee: z.number().optional(),
  nonce_mode: NonceModeSchema.nullable().optional(),
})

/**
 * Minimal transaction schema for NONE/INCLUDED/INCLUDED_FINAL responses.
 *
 * This contains just enough information for transaction tracking:
 * - hash: Transaction hash for lookups
 * - signer_id: Account that signed the transaction
 * - receiver_id: Account receiving the transaction
 * - nonce: Transaction nonce for debugging
 *
 * Note: The client library injects this object for NONE/INCLUDED/INCLUDED_FINAL
 * responses to ensure transaction.hash is always available.
 */
export const MinimalTransactionSchema = z.object({
  hash: z.string(),
  signer_id: z.string(),
  receiver_id: z.string(),
  nonce: z.number(),
})

/**
 * An external contract call (NEP-667, nearcore 2.15) as a transaction view, in
 * `tx` / `EXPERIMENTAL_tx_status` / `send_tx` results. It has no signer, key,
 * nonce, signature or actions.
 */
export const ExternalCallTransactionSchema = z.object({
  kind: z.literal("external_call"),
  /** The contract that authorized, paid for and received the call. */
  contract_id: z.string(),
  /** The call's payload, base64. */
  payload: z.string(),
  /** The unique id of this copy of the call: its outcome id. */
  transaction_id: z.string(),
  /** The universal account state init this copy carries, base64, or `null`. */
  state_init: z.string().nullable(),
})

/**
 * A transaction of either kind, as nearcore 2.15 writes it in transaction
 * views. A view without `kind` (from an older node) is a signed transaction.
 */
export const TransactionEnvelopeSchema = z.union([
  ExternalCallTransactionSchema,
  TransactionSchema,
])

/**
 * An external call as a chunk holds it. `transaction_id` is `null` when no
 * block on the canonical chain includes the chunk.
 */
export const ChunkExternalCallTransactionSchema =
  ExternalCallTransactionSchema.extend({
    transaction_id: z.string().nullable(),
  })

/**
 * A transaction in a chunk's `transactions`, of either kind.
 */
export const ChunkTransactionSchema = z.union([
  ChunkExternalCallTransactionSchema,
  TransactionSchema,
])

/**
 * Final execution outcome schema - the response from send_tx
 *
 * Uses discriminated union based on final_execution_status for type safety:
 * - NONE: Transaction submitted but not executed yet (minimal response with transaction hash)
 * - INCLUDED: Transaction included in block (minimal response with transaction hash)
 * - EXECUTED_OPTIMISTIC/EXECUTED/FINAL: Transaction executed (full response)
 *
 * Note: For NONE/INCLUDED/INCLUDED_FINAL, `send_tx` doesn't return transaction
 * details, but the client library injects a minimal transaction object to ensure
 * hash tracking. `EXPERIMENTAL_tx_status`, however, returns the full execution
 * status, transaction outcome, and receipt outcomes at these early levels too
 * (wait_until only controls how long the node blocks, not what it returns). Those
 * fields are therefore declared here as optional so partial execution data
 * survives parsing on the tx-status path while the send_tx path still validates.
 */
export const FinalExecutionOutcomeSchema = z.discriminatedUnion(
  "final_execution_status",
  [
    // NONE: Transaction submitted, no execution yet on send_tx (transaction is
    // injected client-side). EXPERIMENTAL_tx_status may still return execution
    // data here, so status/outcomes are optional.
    z.object({
      final_execution_status: z.literal("NONE"),
      transaction: MinimalTransactionSchema.optional(),
      status: ExecutionStatusSchema.optional(),
      transaction_outcome: ExecutionOutcomeWithIdSchema.optional(),
      receipts_outcome: z.array(ExecutionOutcomeWithIdSchema).optional(),
    }),
    // INCLUDED: Transaction in block (transaction is injected client-side).
    // EXPERIMENTAL_tx_status may still return execution data here.
    z.object({
      final_execution_status: z.literal("INCLUDED"),
      transaction: MinimalTransactionSchema.optional(),
      status: ExecutionStatusSchema.optional(),
      transaction_outcome: ExecutionOutcomeWithIdSchema.optional(),
      receipts_outcome: z.array(ExecutionOutcomeWithIdSchema).optional(),
    }),
    // INCLUDED_FINAL: Alternative name for INCLUDED with finality (transaction is
    // injected client-side). EXPERIMENTAL_tx_status may still return execution data here.
    z.object({
      final_execution_status: z.literal("INCLUDED_FINAL"),
      transaction: MinimalTransactionSchema.optional(),
      status: ExecutionStatusSchema.optional(),
      transaction_outcome: ExecutionOutcomeWithIdSchema.optional(),
      receipts_outcome: z.array(ExecutionOutcomeWithIdSchema).optional(),
    }),
    // EXECUTED_OPTIMISTIC: Executed but not finalized
    z.object({
      final_execution_status: z.literal("EXECUTED_OPTIMISTIC"),
      status: ExecutionStatusSchema,
      transaction: TransactionSchema,
      transaction_outcome: ExecutionOutcomeWithIdSchema,
      receipts_outcome: z.array(ExecutionOutcomeWithIdSchema),
    }),
    // EXECUTED: Executed (legacy)
    z.object({
      final_execution_status: z.literal("EXECUTED"),
      status: ExecutionStatusSchema,
      transaction: TransactionSchema,
      transaction_outcome: ExecutionOutcomeWithIdSchema,
      receipts_outcome: z.array(ExecutionOutcomeWithIdSchema),
    }),
    // FINAL: Fully finalized
    z.object({
      final_execution_status: z.literal("FINAL"),
      status: ExecutionStatusSchema,
      transaction: TransactionSchema,
      transaction_outcome: ExecutionOutcomeWithIdSchema,
      receipts_outcome: z.array(ExecutionOutcomeWithIdSchema),
    }),
  ],
)

/**
 * What authorized an action receipt's chain (nearcore 2.15): the access key
 * that signed the transaction, or an external contract call.
 */
export const AuthorizationContextSchema = z.union([
  z.literal("ExternalContractCall"),
  z.object({ AccessKey: z.string() }),
])

const ActionReceiptFields = {
  signer_id: z.string(),
  gas_price: z.string(),
  output_data_receivers: z.array(z.any()),
  input_data_ids: z.array(z.string()),
  actions: z.array(ActionSchema),
  is_promise_yield: z.boolean().optional(),
  refund_to: z.string().nullable().optional(),
  /**
   * What authorized the chain. Present on `ActionReceiptV3`, the version of
   * every action receipt created from protocol version 89.
   */
  authorization_context: AuthorizationContextSchema.optional(),
  /** The protocol version the receipt was created at (`ActionReceiptV3`). */
  creation_protocol_version: z.number().optional(),
}

const DataReceiptSchema = z.object({
  Data: z.object({
    data_id: z.string(),
    data: z.string().nullable().optional(),
    is_promise_resume: z.boolean().optional(),
  }),
})

/**
 * Receipt schema (for EXPERIMENTAL_tx_status of a signed transaction, whose
 * action receipts all carry the signer's public key)
 */
export const ReceiptSchema = z.object({
  predecessor_id: z.string(),
  receiver_id: z.string(),
  receipt_id: z.string(),
  receipt: z.union([
    z.object({
      Action: z.object({
        ...ActionReceiptFields,
        signer_public_key: z.string(),
      }),
    }),
    DataReceiptSchema,
  ]),
  priority: z.number().optional(),
})

/**
 * Receipt schema for any receipt, including those an external call started:
 * they have no `signer_public_key`, and their `authorization_context` is
 * `"ExternalContractCall"`.
 */
export const ReceiptViewSchema = z.object({
  predecessor_id: z.string(),
  receiver_id: z.string(),
  receipt_id: z.string(),
  receipt: z.union([
    z.object({
      Action: z.object({
        ...ActionReceiptFields,
        signer_public_key: z.string().optional(),
      }),
    }),
    DataReceiptSchema,
  ]),
  priority: z.number().optional(),
})

/**
 * Final execution outcome with receipts (EXPERIMENTAL_tx_status response)
 * Uses intersection since we can't extend discriminated unions
 */
export const FinalExecutionOutcomeWithReceiptsSchema = z.intersection(
  FinalExecutionOutcomeSchema,
  z.object({
    receipts: z.array(ReceiptSchema),
  }),
)

// ==================== External calls (NEP-667) ====================

const ExternalCallEarlyOutcomeFields = {
  transaction: ExternalCallTransactionSchema.optional(),
  status: ExecutionStatusSchema.optional(),
  transaction_outcome: ExecutionOutcomeWithIdSchema.optional(),
  receipts_outcome: z.array(ExecutionOutcomeWithIdSchema).optional(),
}

const ExternalCallExecutedOutcomeFields = {
  status: ExecutionStatusSchema,
  transaction: ExternalCallTransactionSchema,
  transaction_outcome: ExecutionOutcomeWithIdSchema,
  receipts_outcome: z.array(ExecutionOutcomeWithIdSchema),
}

/**
 * The outcome of an external call's copy, from `send_tx` with
 * `external_call_base64` or from `tx` / `EXPERIMENTAL_tx_status` by its unique
 * id. `transaction_outcome.id` and `transaction.transaction_id` are the copy's
 * unique id. At `NONE` the node returns no outcome.
 */
export const ExternalCallOutcomeSchema = z.discriminatedUnion(
  "final_execution_status",
  [
    z.object({
      final_execution_status: z.literal("NONE"),
      ...ExternalCallEarlyOutcomeFields,
    }),
    z.object({
      final_execution_status: z.literal("INCLUDED"),
      ...ExternalCallEarlyOutcomeFields,
    }),
    z.object({
      final_execution_status: z.literal("INCLUDED_FINAL"),
      ...ExternalCallEarlyOutcomeFields,
    }),
    z.object({
      final_execution_status: z.literal("EXECUTED_OPTIMISTIC"),
      ...ExternalCallExecutedOutcomeFields,
    }),
    z.object({
      final_execution_status: z.literal("EXECUTED"),
      ...ExternalCallExecutedOutcomeFields,
    }),
    z.object({
      final_execution_status: z.literal("FINAL"),
      ...ExternalCallExecutedOutcomeFields,
    }),
  ],
)

/**
 * An external call's outcome with its receipts (`EXPERIMENTAL_tx_status`).
 */
export const ExternalCallOutcomeWithReceiptsSchema = z.intersection(
  ExternalCallOutcomeSchema,
  z.object({
    receipts: z.array(ReceiptViewSchema),
  }),
)

/**
 * Why a state change happened, as `EXPERIMENTAL_changes` and the indexer
 * report it, internally tagged by `type`. nearcore 2.15 adds
 * `external_call_processing` for the changes an accepted external call made.
 */
export const StateChangeCauseSchema = z.union([
  z.object({
    type: z.enum([
      "not_writable_to_disk",
      "initial_state",
      "updated_delayed_receipts",
      "validator_accounts_update",
      "migration",
      "bandwidth_scheduler_state_update",
      "contract_compilation_status_update",
    ]),
  }),
  z.object({ type: z.literal("transaction_processing"), tx_hash: z.string() }),
  z.object({
    type: z.enum([
      "action_receipt_processing_started",
      "action_receipt_gas_reward",
      "receipt_processing",
      "postponed_receipt",
    ]),
    receipt_hash: z.string(),
  }),
  z.object({
    type: z.literal("external_call_processing"),
    transaction_id: z.string(),
  }),
])

// ==================== EXPERIMENTAL_protocol_config ====================

/** A `[numerator, denominator]` ratio. */
const RatioSchema = z.tuple([z.number(), z.number()])

/**
 * Limits on external calls (`runtime_config.external_calls_config`, nearcore
 * 2.15). Each chunk share is a `[numerator, denominator]` ratio of the chunk's
 * limit that all its external calls together may use.
 */
export const ExternalCallsConfigSchema = z
  .object({
    max_call_size: z.number(),
    max_call_recorded_size: z.number(),
    chunk_compute_share: RatioSchema,
    chunk_storage_proof_share: RatioSchema,
    chunk_transactions_size_share: RatioSchema,
    max_calls_per_chunk: z.number(),
  })
  .catchall(z.any())

/**
 * Response of `EXPERIMENTAL_protocol_config`.
 *
 * Only the commonly used fields and the external-call limits are typed; every
 * other field is preserved as returned.
 */
export const ProtocolConfigResponseSchema = z
  .object({
    protocol_version: z.number(),
    chain_id: z.string(),
    genesis_height: z.number().optional(),
    epoch_length: z.number().optional(),
    runtime_config: z
      .object({
        storage_amount_per_byte: z.string().optional(),
        wasm_config: z
          .object({
            limit_config: z
              .object({
                max_gas_burnt: z.number().optional(),
                /** Gas budget of one external call's run (20 Tgas). */
                max_gas_burnt_external: z.number().optional(),
                max_transaction_size: z.number().optional(),
              })
              .catchall(z.any())
              .optional(),
          })
          .catchall(z.any())
          .optional(),
        external_calls_config: ExternalCallsConfigSchema.optional(),
      })
      .catchall(z.any()),
  })
  .catchall(z.any())

// ==================== view_state ====================

/**
 * A single key/value entry from a `view_state` query.
 * `key` and `value` are base64-encoded byte strings.
 */
export const StateItemSchema = z.object({
  key: z.string(),
  value: z.string(),
})

/**
 * Result of a `view_state` query.
 *
 * `last_key` is a base64 continuation cursor: pass it as `after_key_base64` on
 * the next request to fetch the following page. It is absent on the last page.
 * `proof` is present only when the query requested inclusion proofs.
 */
export const ViewStateResultSchema = z.object({
  values: z.array(StateItemSchema),
  proof: z.array(z.string()).optional(),
  last_key: z.string().optional(),
  block_height: z.number().optional(),
  block_hash: z.string().optional(),
})

// ==================== block_effects / changes_in_block ====================

/**
 * A single state-change kind from `block_effects`
 * (`EXPERIMENTAL_changes_in_block`), internally tagged by `type`.
 */
export const StateChangeKindSchema = z.object({
  type: z.enum([
    "account_touched",
    "access_key_touched",
    "data_touched",
    "contract_code_touched",
  ]),
  account_id: z.string(),
})

/**
 * Response of `block_effects` / `EXPERIMENTAL_changes_in_block`: the kinds of
 * state changes that occurred in a block (without the changed values).
 */
export const BlockEffectsResponseSchema = z.object({
  block_hash: z.string(),
  changes: z.array(StateChangeKindSchema),
})

// ==================== maintenance_windows ====================

/**
 * A maintenance window as a half-open block-height range `[start, end)` during
 * which the given validator is not expected to produce or validate.
 */
export const MaintenanceWindowSchema = z.object({
  start: z.number(),
  end: z.number(),
})

/**
 * Response of `maintenance_windows`: the upcoming maintenance windows for a
 * validator account, ordered by block height.
 */
export const MaintenanceWindowsResponseSchema = z.array(MaintenanceWindowSchema)

// ==================== genesis_config ====================

/**
 * Response of `genesis_config` / `EXPERIMENTAL_genesis_config`.
 *
 * The genesis config is a large, version-dependent object; only the most
 * commonly used fields are typed. Unknown fields are preserved via passthrough
 * so callers can read everything the node returns.
 */
export const GenesisConfigResponseSchema = z
  .object({
    protocol_version: z.number(),
    chain_id: z.string(),
    genesis_height: z.number(),
    genesis_time: z.string().optional(),
    epoch_length: z.number().optional(),
    num_block_producer_seats: z.number().optional(),
    total_supply: z.string().optional(),
  })
  .catchall(z.any()) // Preserve all other genesis fields

// ==================== Type Inference ====================

/**
 * Infer TypeScript types from schemas
 */
export type FunctionCallPermissionDetails = z.infer<
  typeof FunctionCallPermissionDetailsSchema
>
export type GasKeyFunctionCallPermissionDetails = z.infer<
  typeof GasKeyFunctionCallPermissionDetailsSchema
>
export type GasKeyFullAccessPermissionDetails = z.infer<
  typeof GasKeyFullAccessPermissionDetailsSchema
>
export type AccessKeyPermission = z.infer<typeof AccessKeyPermissionSchema>
export type ViewFunctionCallResult = z.infer<
  typeof ViewFunctionCallResultSchema
>
export type AccountView = z.infer<typeof AccountViewSchema>
export type ContractCodeView = z.infer<typeof ContractCodeViewSchema>
export type AccessKeyView = z.infer<typeof AccessKeyViewSchema>
export type AccessKeyInfoView = z.infer<typeof AccessKeyInfoViewSchema>
export type BlockHeaderView = z.infer<typeof BlockHeaderViewSchema>
export type ChunkHeaderView = z.infer<typeof ChunkHeaderViewSchema>
export type BlockView = z.infer<typeof BlockViewSchema>
export type StatusResponse = z.infer<typeof StatusResponseSchema>
export type GasPriceResponse = z.infer<typeof GasPriceResponseSchema>
export type AccessKeyListResponse = z.infer<typeof AccessKeyListResponseSchema>
export type GasKeyNoncesResponse = z.infer<typeof GasKeyNoncesResponseSchema>
export type ReceiptToTxResponse = z.infer<typeof ReceiptToTxResponseSchema>
export type StateItem = z.infer<typeof StateItemSchema>
export type ViewStateResult = z.infer<typeof ViewStateResultSchema>
export type StateChangeKind = z.infer<typeof StateChangeKindSchema>
export type BlockEffectsResponse = z.infer<typeof BlockEffectsResponseSchema>
export type MaintenanceWindow = z.infer<typeof MaintenanceWindowSchema>
export type MaintenanceWindowsResponse = z.infer<
  typeof MaintenanceWindowsResponseSchema
>
export type GenesisConfigResponse = z.infer<typeof GenesisConfigResponseSchema>
export type RpcErrorResponse = z.infer<typeof RpcErrorResponseSchema>

/**
 * Transaction-related types
 */
export type TxExecutionStatus = z.infer<typeof TxExecutionStatusSchema>
export type ExecutionStatus = z.infer<typeof ExecutionStatusSchema>
export type ExecutionMetadata = z.infer<typeof ExecutionMetadataSchema>
export type AccountContract = z.infer<typeof AccountContractSchema>
export type ExecutionOutcome = z.infer<typeof ExecutionOutcomeSchema>
export type MerklePathItem = z.infer<typeof MerklePathItemSchema>
export type ExecutionOutcomeWithId = z.infer<
  typeof ExecutionOutcomeWithIdSchema
>
export type RpcAction = z.infer<typeof ActionSchema>
export type NonceMode = z.infer<typeof NonceModeSchema>
export type RpcTransaction = z.infer<typeof TransactionSchema>
export type RpcMinimalTransaction = z.infer<typeof MinimalTransactionSchema>
export type FinalExecutionOutcome = z.infer<typeof FinalExecutionOutcomeSchema>
export type Receipt = z.infer<typeof ReceiptSchema>
export type ReceiptView = z.infer<typeof ReceiptViewSchema>
export type AuthorizationContext = z.infer<typeof AuthorizationContextSchema>
export type RpcExternalCallTransaction = z.infer<
  typeof ExternalCallTransactionSchema
>
export type RpcTransactionEnvelope = z.infer<typeof TransactionEnvelopeSchema>
export type RpcChunkExternalCallTransaction = z.infer<
  typeof ChunkExternalCallTransactionSchema
>
export type RpcChunkTransaction = z.infer<typeof ChunkTransactionSchema>
export type ExternalCallOutcome = z.infer<typeof ExternalCallOutcomeSchema>
export type ExternalCallOutcomeWithReceipts = z.infer<
  typeof ExternalCallOutcomeWithReceiptsSchema
>
export type StateChangeCause = z.infer<typeof StateChangeCauseSchema>
export type ExternalCallsConfig = z.infer<typeof ExternalCallsConfigSchema>
export type ProtocolConfigResponse = z.infer<
  typeof ProtocolConfigResponseSchema
>
export type FinalExecutionOutcomeWithReceipts = z.infer<
  typeof FinalExecutionOutcomeWithReceiptsSchema
>

/**
 * Mapped type for looking up the specific FinalExecutionOutcome variant based on wait mode.
 * This enables precise type inference when using waitUntil parameter.
 *
 * @example
 * ```typescript
 * type NoneResult = FinalExecutionOutcomeMap["NONE"]
 * // { final_execution_status: "NONE" }
 *
 * type FinalResult = FinalExecutionOutcomeMap["FINAL"]
 * // { final_execution_status: "FINAL"; status: ...; transaction: ...; ... }
 * ```
 */
export type FinalExecutionOutcomeMap = {
  NONE: Extract<FinalExecutionOutcome, { final_execution_status: "NONE" }>
  INCLUDED: Extract<
    FinalExecutionOutcome,
    { final_execution_status: "INCLUDED" }
  >
  INCLUDED_FINAL: Extract<
    FinalExecutionOutcome,
    { final_execution_status: "INCLUDED_FINAL" }
  >
  EXECUTED_OPTIMISTIC: Extract<
    FinalExecutionOutcome,
    { final_execution_status: "EXECUTED_OPTIMISTIC" }
  >
  EXECUTED: Extract<
    FinalExecutionOutcome,
    { final_execution_status: "EXECUTED" }
  >
  FINAL: Extract<FinalExecutionOutcome, { final_execution_status: "FINAL" }>
}

/**
 * Mapped type for looking up the specific FinalExecutionOutcomeWithReceipts variant based on wait mode.
 * This enables precise type inference when using waitUntil parameter with EXPERIMENTAL_tx_status.
 *
 * @example
 * ```typescript
 * type NoneResult = FinalExecutionOutcomeWithReceiptsMap["NONE"]
 * // { final_execution_status: "NONE"; receipts: Receipt[] }
 *
 * type FinalResult = FinalExecutionOutcomeWithReceiptsMap["FINAL"]
 * // { final_execution_status: "FINAL"; status: ...; transaction: ...; receipts: Receipt[]; ... }
 * ```
 */
export type FinalExecutionOutcomeWithReceiptsMap = {
  NONE: Extract<
    FinalExecutionOutcomeWithReceipts,
    { final_execution_status: "NONE" }
  >
  INCLUDED: Extract<
    FinalExecutionOutcomeWithReceipts,
    { final_execution_status: "INCLUDED" }
  >
  INCLUDED_FINAL: Extract<
    FinalExecutionOutcomeWithReceipts,
    { final_execution_status: "INCLUDED_FINAL" }
  >
  EXECUTED_OPTIMISTIC: Extract<
    FinalExecutionOutcomeWithReceipts,
    { final_execution_status: "EXECUTED_OPTIMISTIC" }
  >
  EXECUTED: Extract<
    FinalExecutionOutcomeWithReceipts,
    { final_execution_status: "EXECUTED" }
  >
  FINAL: Extract<
    FinalExecutionOutcomeWithReceipts,
    { final_execution_status: "FINAL" }
  >
}

/**
 * The {@link ExternalCallOutcome} variant for each wait level.
 */
export type ExternalCallOutcomeMap = {
  [W in TxExecutionStatus]: Extract<
    ExternalCallOutcome,
    { final_execution_status: W }
  >
}

/**
 * The {@link ExternalCallOutcomeWithReceipts} variant for each wait level.
 */
export type ExternalCallOutcomeWithReceiptsMap = {
  [W in TxExecutionStatus]: Extract<
    ExternalCallOutcomeWithReceipts,
    { final_execution_status: W }
  >
}
