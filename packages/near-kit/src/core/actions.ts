/**
 * Transaction action factories.
 *
 * Provides low-level, type-safe helpers for creating NEAR transaction actions.
 * Most applications should use {@link TransactionBuilder} rather than calling
 * these functions directly; they are exported for advanced and custom tooling.
 */

import { base58 } from "@scure/base"
import { parseCodeHash } from "../utils/state-init.js"
import {
  type PublicKeyLike,
  serializeUniversalStateInit,
  type UniversalStateInit,
} from "../utils/universal-state-init.js"
import type {
  AccessKeyPermissionBorsh,
  AddKeyAction,
  ClassicAction,
  CreateAccountAction,
  DelegateV2Action,
  DeleteAccountAction,
  DeleteKeyAction,
  DeployContractAction,
  DeployGlobalContractAction,
  DeterministicStateInitAction,
  FunctionCallAction,
  FunctionCallPermissionBorsh,
  GasKeyInfoBorsh,
  NonDelegateActionBorsh,
  SignedDelegateAction,
  StakeAction,
  TransactionNonceBorsh,
  TransferAction,
  TransferToGasKeyAction,
  UniversalStateInitAction,
  UseGlobalContractAction,
  WithdrawFromGasKeyAction,
} from "./schema.js"
import { publicKeyToZorsh, signatureToZorsh } from "./schema.js"
import type {
  Ed25519PublicKey,
  GlobalContractReference,
  PublicKey,
  Secp256k1PublicKey,
  Signature,
} from "./types.js"

// ==================== Delegate Actions ====================

/**
 * Delegate action for NEP-366 meta-transactions.
 *
 * Represents a set of classic actions signed by one account to be executed
 * by another (typically a relayer).
 */
export class DelegateAction {
  senderId: string
  receiverId: string
  actions: ClassicAction[]
  nonce: bigint
  maxBlockHeight: bigint
  publicKey: PublicKey

  constructor(
    senderId: string,
    receiverId: string,
    actions: ClassicAction[],
    nonce: bigint,
    maxBlockHeight: bigint,
    publicKey: PublicKey,
  ) {
    this.senderId = senderId
    this.receiverId = receiverId
    this.actions = actions
    this.nonce = nonce
    this.maxBlockHeight = maxBlockHeight
    this.publicKey = publicKey
  }
}

/**
 * Delegate action V2 for gas-key meta-transactions (NEP-611 / NEAR 2.13).
 *
 * Like {@link DelegateAction} but its `nonce` is a {@link TransactionNonceBorsh}
 * (so it can target a gas key's nonce slot), and it is signed under a DISTINCT
 * NEP-461 domain tag — a V1 delegate signature is never valid for a V2 action.
 * The `actions` are full (non-delegate) actions and must already be in
 * Borsh-ready form (as returned by the action factories).
 *
 * @deprecated nearcore rejects `Action::DelegateV2` from protocol version 87
 * (NEAR 2.14) with `RemovedProtocolFeatureError`. Use `DelegateAction` instead.
 */
export class DelegateActionV2 {
  senderId: string
  receiverId: string
  actions: NonDelegateActionBorsh[]
  nonce: TransactionNonceBorsh
  maxBlockHeight: bigint
  publicKey: PublicKey

  constructor(
    senderId: string,
    receiverId: string,
    actions: NonDelegateActionBorsh[],
    nonce: TransactionNonceBorsh,
    maxBlockHeight: bigint,
    publicKey: PublicKey,
  ) {
    this.senderId = senderId
    this.receiverId = receiverId
    this.actions = actions
    this.nonce = nonce
    this.maxBlockHeight = maxBlockHeight
    this.publicKey = publicKey
  }

  /**
   * Convert to the Borsh-ready shape consumed by
   * {@link serializeDelegateActionV2} and {@link signedDelegateV2}.
   * @internal
   */
  toBorsh() {
    return {
      senderId: this.senderId,
      receiverId: this.receiverId,
      actions: this.actions,
      nonce: this.nonce,
      maxBlockHeight: this.maxBlockHeight,
      publicKey: publicKeyToZorsh(this.publicKey),
    }
  }
}

// ==================== Action Factory Functions ====================

/**
 * Create a transfer action.
 *
 * @param deposit - Amount in yoctoNEAR as bigint.
 */
export function transfer(deposit: bigint): TransferAction {
  return {
    transfer: { deposit },
  }
}

/**
 * Create a function call action.
 *
 * @param methodName - Contract method name.
 * @param args - Serialized arguments as bytes.
 * @param gas - Gas attached (raw units).
 * @param deposit - Attached deposit in yoctoNEAR.
 */
export function functionCall(
  methodName: string,
  args: Uint8Array,
  gas: bigint,
  deposit: bigint,
): FunctionCallAction {
  return {
    functionCall: { methodName, args, gas, deposit },
  }
}

/**
 * Create an account creation action.
 */
export function createAccount(): CreateAccountAction {
  return {
    createAccount: {},
  }
}

/**
 * Create a delete account action.
 */
export function deleteAccount(beneficiaryId: string): DeleteAccountAction {
  return {
    deleteAccount: { beneficiaryId },
  }
}

/**
 * Create a deploy contract action.
 *
 * @param code - WASM bytes of the contract to deploy.
 */
export function deployContract(code: Uint8Array): DeployContractAction {
  return {
    deployContract: { code },
  }
}

/**
 * Create a stake action.
 *
 * @param amount - Amount to stake in yoctoNEAR.
 * @param publicKey - Validator public key.
 */
export function stake(
  amount: bigint,
  publicKey: Ed25519PublicKey,
): { stake: { stake: bigint; publicKey: { ed25519Key: { data: number[] } } } }
export function stake(
  amount: bigint,
  publicKey: Secp256k1PublicKey,
): { stake: { stake: bigint; publicKey: { secp256k1Key: { data: number[] } } } }
export function stake(amount: bigint, publicKey: PublicKey): StakeAction
export function stake(amount: bigint, publicKey: PublicKey): StakeAction {
  return {
    stake: {
      stake: amount,
      publicKey: publicKeyToZorsh(publicKey),
    },
  }
}

/**
 * Create an add key action.
 *
 * @param publicKey - Public key to add.
 * @param permission - Access key permission in Borsh format.
 */
export function addKey(
  publicKey: Ed25519PublicKey,
  permission: AccessKeyPermissionBorsh,
): {
  addKey: {
    publicKey: { ed25519Key: { data: number[] } }
    accessKey: { nonce: bigint; permission: AccessKeyPermissionBorsh }
  }
}
export function addKey(
  publicKey: Secp256k1PublicKey,
  permission: AccessKeyPermissionBorsh,
): {
  addKey: {
    publicKey: { secp256k1Key: { data: number[] } }
    accessKey: { nonce: bigint; permission: AccessKeyPermissionBorsh }
  }
}
export function addKey(
  publicKey: PublicKey,
  permission: AccessKeyPermissionBorsh,
): AddKeyAction
export function addKey(
  publicKey: PublicKey,
  permission: AccessKeyPermissionBorsh,
): AddKeyAction {
  return {
    addKey: {
      publicKey: publicKeyToZorsh(publicKey),
      accessKey: { nonce: BigInt(0), permission },
    },
  }
}

/**
 * Create a delete key action.
 *
 * @param publicKey - Public key to remove.
 */
export function deleteKey(publicKey: Ed25519PublicKey): {
  deleteKey: { publicKey: { ed25519Key: { data: number[] } } }
}
export function deleteKey(publicKey: Secp256k1PublicKey): {
  deleteKey: { publicKey: { secp256k1Key: { data: number[] } } }
}
export function deleteKey(publicKey: PublicKey): DeleteKeyAction
export function deleteKey(publicKey: PublicKey): DeleteKeyAction {
  return {
    deleteKey: {
      publicKey: publicKeyToZorsh(publicKey),
    },
  }
}

// ==================== Gas Key Actions (protocol v85 / NEAR 2.13) ====================

/**
 * Fund a gas key's prepaid balance.
 *
 * Gas keys are access keys that carry a prepaid balance used to pay for gas, so
 * the account's main balance is not touched when the key signs transactions.
 *
 * @param publicKey - The gas key to fund.
 * @param deposit - Amount in yoctoNEAR to add to the gas key balance.
 */
export function transferToGasKey(
  publicKey: PublicKey,
  deposit: bigint,
): TransferToGasKeyAction {
  return {
    transferToGasKey: {
      publicKey: publicKeyToZorsh(publicKey),
      deposit,
    },
  }
}

/**
 * Withdraw NEAR from a gas key's balance back to the account.
 *
 * @param publicKey - The gas key to withdraw from.
 * @param amount - Amount in yoctoNEAR to move from the gas key balance to the account.
 */
export function withdrawFromGasKey(
  publicKey: PublicKey,
  amount: bigint,
): WithdrawFromGasKeyAction {
  return {
    withdrawFromGasKey: {
      publicKey: publicKeyToZorsh(publicKey),
      amount,
    },
  }
}

// ==================== Gas Key Permissions (protocol v85 / NEAR 2.13) ====================

/**
 * Build a `GasKeyFullAccess` permission in Borsh format.
 *
 * A gas key with full access can sign any action, paying for gas from its
 * prepaid balance. The key is added with `balance: 0`; fund it afterwards with
 * {@link transferToGasKey}.
 *
 * @param numNonces - Number of independent nonce slots to allocate (1..=1024),
 *   enabling that many transactions to be signed in parallel by this key.
 */
export function gasKeyFullAccess(numNonces: number): AccessKeyPermissionBorsh {
  return {
    gasKeyFullAccess: {
      gasKeyInfo: gasKeyInfo(numNonces),
    },
  }
}

/**
 * Build a `GasKeyFunctionCall` permission in Borsh format.
 *
 * Like {@link gasKeyFullAccess} but restricted to function calls on a single
 * contract (and optionally a set of methods), the same way a regular function
 * call access key is restricted.
 *
 * A gas function-call key must NOT carry an allowance — the protocol rejects an
 * `AddKey` with one. The `allowance` field is therefore forced to `null`, and a
 * non-null value (e.g. from a JS caller) is rejected with a clear error rather
 * than silently producing an invalid permission.
 *
 * @param numNonces - Number of independent nonce slots to allocate (1..=1024).
 * @param functionCall - The function call restriction (receiver, methods). Any
 *   `allowance` must be `null`/omitted.
 */
export function gasKeyFunctionCall(
  numNonces: number,
  functionCall: FunctionCallPermissionBorsh,
): AccessKeyPermissionBorsh {
  if (functionCall.allowance != null) {
    throw new Error(
      "Gas function-call keys must not set an allowance (rejected on-chain); pass allowance: null",
    )
  }
  return {
    gasKeyFunctionCall: {
      gasKeyInfo: gasKeyInfo(numNonces),
      functionCall: { ...functionCall, allowance: null },
    },
  }
}

/**
 * Construct a {@link GasKeyInfoBorsh} with a zero balance and validated nonce count.
 *
 * The on-chain balance starts at zero regardless of what is requested here
 * (it is funded via {@link transferToGasKey}), so only `numNonces` is taken.
 * @internal
 */
function gasKeyInfo(numNonces: number): GasKeyInfoBorsh {
  if (!Number.isInteger(numNonces) || numNonces < 1 || numNonces > 1024) {
    throw new Error(
      `Gas key numNonces must be an integer in 1..=1024, got ${numNonces}`,
    )
  }
  return { balance: 0n, numNonces }
}

/**
 * Publish a global contract that can be reused by multiple accounts.
 *
 * Global contracts are deployed once and referenced by multiple accounts,
 * saving storage costs. Two modes are available:
 *
 * - **"account" (default)** - Contract is identified by the signer's account ID. The signer
 *   can update the contract later, and all accounts using it will automatically
 *   use the updated version. Use this when you need to push updates to users.
 *
 * - **"hash"** - Contract is identified by its code hash. This creates
 *   an immutable contract that cannot be updated. Other accounts reference it by
 *   the hash. Use this when you want guaranteed immutability.
 *
 * @param code - The compiled contract code bytes (WASM)
 * @param options - Optional configuration
 * @param options.identifiedBy - How the contract is identified and referenced:
 *   - `"account"` (default): Updatable by signer, identified by signer's account ID
 *   - `"hash"`: Immutable, identified by code hash
 * @returns DeployGlobalContractAction
 *
 * @example
 * ```typescript
 * // Publish updatable contract (identified by your account) - default
 * publishContract(contractCode)
 * publishContract(contractCode, { identifiedBy: "account" })
 *
 * // Publish immutable contract (identified by its hash)
 * publishContract(contractCode, { identifiedBy: "hash" })
 * ```
 */
export function publishContract(
  code: Uint8Array,
  options?: { identifiedBy?: "hash" | "account" },
): DeployGlobalContractAction {
  const deployMode =
    options?.identifiedBy === "hash" ? { CodeHash: {} } : { AccountId: {} }

  return {
    deployGlobalContract: {
      code,
      deployMode,
    },
  }
}

/**
 * Deploy a contract to this account from previously published code in the global registry
 *
 * @param reference - Reference to the published contract, either:
 *                    - { codeHash: Uint8Array | string } - Reference by code hash (Uint8Array or base58 string)
 *                    - { accountId: string } - Reference by the account that published it
 * @returns UseGlobalContractAction
 *
 * @example
 * ```typescript
 * // Deploy from code hash (Uint8Array)
 * deployFromPublished({ codeHash: hashBytes })
 *
 * // Deploy from code hash (base58 string)
 * deployFromPublished({ codeHash: "5FzD8..." })
 *
 * // Deploy from account ID
 * deployFromPublished({ accountId: "contract-publisher.near" })
 * ```
 */
export function deployFromPublished(
  reference: GlobalContractReference,
): UseGlobalContractAction {
  let contractIdentifier: { CodeHash: number[] } | { AccountId: string }

  if ("accountId" in reference) {
    contractIdentifier = { AccountId: reference.accountId }
  } else {
    // Handle codeHash - could be string (base58) or Uint8Array
    const hashBytes =
      typeof reference.codeHash === "string"
        ? base58.decode(reference.codeHash)
        : reference.codeHash

    // Validate hash is 32 bytes
    if (hashBytes.length !== 32) {
      throw new Error(
        `Code hash must be 32 bytes, got ${hashBytes.length} bytes`,
      )
    }

    contractIdentifier = { CodeHash: Array.from(hashBytes) as number[] }
  }

  return {
    useGlobalContract: {
      contractIdentifier,
    },
  }
}

/**
 * Create a signed delegate action for meta-transactions
 */
export function signedDelegate(
  delegateAction: DelegateAction,
  signature: Signature,
): SignedDelegateAction {
  return {
    signedDelegate: {
      delegateAction: {
        senderId: delegateAction.senderId,
        receiverId: delegateAction.receiverId,
        actions: delegateAction.actions,
        nonce: delegateAction.nonce,
        maxBlockHeight: delegateAction.maxBlockHeight,
        publicKey: publicKeyToZorsh(delegateAction.publicKey),
      },
      signature: signatureToZorsh(signature),
    },
  }
}

/**
 * Create a V2 signed delegate action (gas-key meta-transactions, NEAR 2.13).
 *
 * Wraps the signed V2 payload in `Action::DelegateV2` (discriminant 14). The
 * signature must have been produced over {@link serializeDelegateActionV2} of
 * the same delegate action.
 *
 * @deprecated nearcore rejects `Action::DelegateV2` from protocol version 87
 * (NEAR 2.14) with `RemovedProtocolFeatureError`. Use `signedDelegate` instead.
 */
export function signedDelegateV2(
  delegateAction: DelegateActionV2,
  signature: Signature,
): DelegateV2Action {
  return {
    delegateV2: {
      delegateAction: { v2: delegateAction.toBorsh() },
      signature: signatureToZorsh(signature),
    },
  }
}

// ==================== NEP-616 Deterministic Account Actions ====================

/**
 * Options for creating a StateInit action
 */
export interface StateInitOptions {
  /**
   * Code reference - either a code hash or account ID that published the global contract
   */
  code: { codeHash: string | Uint8Array } | { accountId: string }
  /**
   * Initial key-value pairs to populate in the contract's storage
   * Keys and values should be Borsh-serialized bytes
   */
  data?: Map<Uint8Array, Uint8Array>
  /**
   * Amount to attach for storage costs (in yoctoNEAR)
   */
  deposit: bigint
}

/**
 * Create a StateInit action for deploying a contract with a deterministically derived account ID.
 *
 * This enables NEP-616 deterministic AccountIds where the account ID is derived from:
 * `"0s" + hex(keccak256(borsh(state_init))[12..32])`
 *
 * @param options - StateInit configuration
 * @returns DeterministicStateInitAction
 *
 * @example
 * ```typescript
 * // Deploy from a published global contract by account ID
 * stateInit({
 *   code: { accountId: "publisher.near" },
 *   deposit: BigInt("1000000000000000000000000"), // 1 NEAR
 * })
 *
 * // Deploy from a code hash
 * stateInit({
 *   code: { codeHash: hashBytes },
 *   deposit: BigInt("1000000000000000000000000"),
 * })
 * ```
 */
export function stateInit(
  options: StateInitOptions,
): DeterministicStateInitAction {
  let codeIdentifier: { CodeHash: number[] } | { AccountId: string }

  if ("accountId" in options.code) {
    codeIdentifier = { AccountId: options.code.accountId }
  } else {
    const hashBytes = parseCodeHash(options.code.codeHash)
    codeIdentifier = { CodeHash: Array.from(hashBytes) as number[] }
  }

  return {
    deterministicStateInit: {
      stateInit: {
        V1: {
          code: codeIdentifier,
          data: options.data ?? new Map(),
        },
      },
      deposit: options.deposit,
    },
  }
}

// ==================== NEP-655 Universal Account Actions ====================

/**
 * Options for creating a {@link UniversalStateInitAction}.
 *
 * Pass either raw/pre-built `stateInit` bytes (carried verbatim so opaque or
 * future-version payloads keep their exact derived `0u` account ID) or
 * structured V1 fields (`code`, `data`, `accessKeys`).
 */
export type UniversalStateInitActionOptions =
  | {
      /**
       * Raw Borsh `UniversalStateInit` bytes (carried verbatim) or a
       * {@link UniversalStateInit} object (encoded canonically).
       */
      stateInit: Uint8Array | UniversalStateInit
      /**
       * Amount to attach for storage staking (in yoctoNEAR). Defaults to `0n`.
       */
      deposit?: bigint
    }
  | {
      stateInit?: never
      /**
       * Optional global contract reference (by code hash or publisher account ID).
       */
      code?: { codeHash: string | Uint8Array } | { accountId: string }
      /**
       * Optional initial storage entries (raw bytes). Sorted bytewise on encoding.
       */
      data?:
        | Map<Uint8Array, Uint8Array>
        | Iterable<readonly [Uint8Array, Uint8Array]>
      /**
       * Optional initial full-access keys or handles. Full ML-DSA-65 keys are
       * automatically hashed into `ml-dsa-65-hash:` handles.
       */
      accessKeys?: Iterable<PublicKeyLike>
      /**
       * Amount to attach for storage staking (in yoctoNEAR). Defaults to `0n`.
       */
      deposit?: bigint
    }

/**
 * Create a `UniversalStateInit` action (NEP-655, protocol v88 / NEAR 2.14) to
 * initialize a `0u` universal account.
 *
 * The transaction receiver must equal the account ID derived from the carried
 * `stateInit` bytes via {@link deriveUniversalAccountId}.
 */
export function universalStateInit(
  options: UniversalStateInitActionOptions = {},
): UniversalStateInitAction {
  const bytes =
    "stateInit" in options && options.stateInit !== undefined
      ? options.stateInit instanceof Uint8Array
        ? options.stateInit
        : serializeUniversalStateInit(options.stateInit)
      : serializeUniversalStateInit(options)

  return {
    universalStateInit: {
      stateInit: bytes,
      deposit: options.deposit ?? 0n,
    },
  }
}
