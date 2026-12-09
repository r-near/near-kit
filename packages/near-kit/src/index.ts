/**
 * near-kit - A simple, intuitive TypeScript library for interacting with NEAR Protocol
 */

// Contract types
export type { Contract, ContractMethods } from "./contracts/contract.js"
// Delegate actions
export { DelegateAction, DelegateActionV2 } from "./core/actions.js"
// Constants
export { STORAGE_AMOUNT_PER_BYTE } from "./core/constants.js"
// External contract calls (NEP-667)
export {
  decodeExternalCall,
  EXTERNAL_CALL_METHOD_NAME,
  type ExternalCall,
  encodeExternalCall,
  externalCallHash,
  externalCallUniqueId,
} from "./core/external-call.js"
// Main class
export { Near } from "./core/near.js"
export type {
  ViewFunctionOptions,
  ViewStateInit,
} from "./core/rpc/rpc.js"
export {
  DELEGATE_ACTION_PREFIX,
  DELEGATE_ACTION_V2_PREFIX,
  type DelegateActionPayloadFormat,
  type DelegateV2Action,
  decodeSignedDelegateAction,
  decodeSignedDelegateActionV2,
  encodeSignedDelegateAction,
  encodeSignedDelegateActionV2,
  type SignedDelegateAction,
  serializeDelegateAction,
  serializeDelegateActionV2,
  type UniversalStateInitAction,
} from "./core/schema.js"
export type {
  DelegateActionResult,
  DelegateV2ActionResult,
  UniversalStateInitBuilderOptions,
} from "./core/transaction.js"
export { TransactionBuilder } from "./core/transaction.js"
// Types
export type {
  AccessKeyView,
  AccountState,
  AuthorizationContext,
  CallOptions,
  ContractCodeResult,
  ContractCodeView,
  ExternalCallOutcome,
  ExternalCallOutcomeMap,
  ExternalCallOutcomeWithReceipts,
  ExternalCallOutcomeWithReceiptsMap,
  ExternalCallsConfig,
  FinalExecutionOutcome,
  GasKeyNoncesResponse,
  GlobalContractReference,
  KeyConfig,
  KeyPair,
  KeyStore,
  MlDsa65PublicKey,
  NearConfig,
  NetworkConfig,
  ProtocolConfigResponse,
  PublicKey,
  ReceiptToTxResponse,
  ReceiptView,
  RpcChunkTransaction,
  RpcExternalCallTransaction,
  RpcTransactionEnvelope,
  SendOptions,
  Signature,
  SignDelegateActionsParams,
  SignDelegateActionsResult,
  SignedMessage,
  SignMessageParams,
  StateChangeCause,
  StatusResponse,
  TxExecutionStatus,
  WalletAccount,
  WalletConnection,
  WalletSignInOptions,
} from "./core/types.js"
// KeyType enum is a runtime value (used to discriminate PublicKey/Signature)
export { KeyType } from "./core/types.js"
// Errors
export {
  AccessKeyDoesNotExistError,
  AccountDoesNotExistError,
  ContractNotDeployedError,
  ExternalCallRefusedError,
  ExternalCallTimeoutError,
  FunctionCallError,
  GasLimitExceededError,
  GlobalContractNotFoundError,
  InsufficientBalanceError,
  InvalidAccountIdError,
  InvalidKeyError,
  InvalidNonceError,
  InvalidStateInitError,
  InvalidTransactionError,
  NearError,
  NetworkError,
  RemovedProtocolFeatureError,
  ReservedMethodNameError,
  ShardUnavailableError,
  SignatureError,
  TimeoutError,
  TransactionTimeoutError,
  TransferToUniversalAccountNotAllowedError,
  UninitializedAccountError,
  UnknownTransactionError,
  WalletError,
} from "./errors/index.js"
// Credential schemas and types
export type {
  LegacyCredential,
  NearCliCredential,
  Network,
} from "./keys/index.js"
// Key stores
export {
  InMemoryKeyStore,
  RotatingKeyStore,
  // Node.js-only keystores not exported by default (browser environments don't support them)
  // For Node.js/Bun:
  //   import { FileKeyStore } from "near-kit/keys/file"
  //   import { NativeKeyStore } from "near-kit/keys/native"
} from "./keys/index.js"
// Sandbox is not exported by default (requires Node.js)
// For Node.js/Bun: import { Sandbox } from "near-kit/sandbox"
export type {
  SandboxOptions,
  StateRecord,
  StateSnapshot,
} from "./sandbox/index.js"
// Utilities
export {
  Amount,
  type ContractCode,
  createStateInit,
  createUniversalStateInit,
  decodeUniversalStateInit,
  deriveAccountId,
  deriveUniversalAccountId,
  formatAmount,
  formatGas,
  Gas,
  type GenerateSeedPhraseOptions,
  generateKey,
  generateNonce,
  generateSeedPhrase,
  isDeterministicAccountId,
  isPrivateKey,
  isUniversalAccountId,
  isValidAccountId,
  isValidPublicKey,
  MlDsa65KeyPair,
  type MlDsa65PublicKeyHandle,
  type ParseSeedPhraseOptions,
  type PrivateKey,
  type PublicKeyHandle,
  type PublicKeyLike,
  parseAmount,
  parseGas,
  parseKey,
  parseMlDsa65Handle,
  parsePublicKey,
  parseSeedPhrase,
  type SeedPhraseWordCount,
  type StateInit,
  type StateInitOptions,
  serializeStateInit,
  serializeUniversalStateInit,
  toPublicKeyHandle,
  type UniversalStateInit,
  type UniversalStateInitInput,
  type UniversalStateInitOptions,
  type VerifyNep413Options,
  validatePrivateKey,
  verifyDeterministicAccountId,
  verifyNep413Signature,
  verifyUniversalAccountId,
} from "./utils/index.js"
// Wallet adapters
export {
  fromHotConnect,
  fromNearConnect,
  fromWalletSelector,
} from "./wallets/index.js"
